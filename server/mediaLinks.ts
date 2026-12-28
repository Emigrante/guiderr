import type { JellyfinLikeType, MediaType } from '../src/types.ts';
import { compareVersions } from '../src/utils/version.ts';
import { decryptSecret } from './crypto.ts';
import { isBareName, isLoopbackHost, runningInDocker } from './docker.ts';
import { cached, clearCache, fetchWithTimeout } from './http.ts';
import { jellyfinLikeTitles } from './jellyfin.ts';
import type { StoredDatabase } from './store.ts';

/**
 * Links from a title in Guiderr to its page on the media server. The server has its own ids, so its library is
 * listed once and looked up by TMDB and TVDB id. Only titles that are found get a link: none leads nowhere.
 */
const LIBRARY_TTL = 10 * 60 * 1000;
/** Listing a big library takes a while; the pages do not wait for it. */
const LIBRARY_TIMEOUT = 30000;

/** A title in the media server's library. */
export interface LibraryTitle {
  type: MediaType;
  /** The server's own id. */
  id: string;
  tmdbId?: string;
  tvdbId?: string;
}

export interface TitleRef {
  type: MediaType;
  tmdbId: number;
  tvdbId?: number;
}

interface Library {
  /** The server's own id, which is part of every link. */
  serverId: string;
  /** Jellyfin and Emby: decides how their web page is addressed. */
  version?: string;
  /** "movie:tmdb:603" → the title's id on the server. */
  ids: Map<string, string>;
}

/**
 * The address users open the media server on: what the admin typed, without a page such as /web/index.html#/home.
 * Null when it is not a web address.
 */
export function cleanPublicUrl(value: string): string | null {
  const typed = value.trim();
  if (!typed) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(typed) ? typed : `http://${typed}`);
    return `${url.origin}${url.pathname}`.replace(/\/web(\/.*)?$/i, '').replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/**
 * Where a browser reaches Jellyfin or Emby. Without an address for users, Guiderr's own is used, unless that one
 * only works from where Guiderr runs (localhost, or the name of a container). Null when there is none to use.
 */
export function browserBase(db: StoredDatabase, type: JellyfinLikeType, inDocker = runningInDocker()): string | null {
  const ep = db.integrations[type];
  const forUsers = cleanPublicUrl(String(ep.extra.publicUrl || ''));
  const base = (forUsers || cleanPublicUrl(ep.url) || '').replace(/\/emby$/i, '');
  if (!base) return null;
  if (forUsers) return base;
  const host = new URL(base).hostname;
  const onlyFromGuiderr = isLoopbackHost(host) || (inDocker && (isBareName(host) || host === 'host.docker.internal'));
  return onlyFromGuiderr ? null : base;
}

/** The page of a title in the web client. Jellyfin left the "#!" it shared with Emby behind in 10.9. */
function titlePage(type: JellyfinLikeType, version = ''): string {
  if (type === 'emby') return '#!/item';
  return version && compareVersions(version, '10.9.0') < 0 ? '#!/details' : '#/details';
}

/** The ids in Plex: "tmdb://603" from today's agents, "com.plexapp.agents.themoviedb://603?lang=en" from the old ones. */
function plexIds(item: { guid?: string; Guid?: Array<{ id?: string }> }): Pick<LibraryTitle, 'tmdbId' | 'tvdbId'> {
  const all = [...(item.Guid || []).map((g) => g.id || ''), item.guid || ''].join(' ');
  return {
    tmdbId: /(?:tmdb|themoviedb):\/\/(\d+)/.exec(all)?.[1],
    tvdbId: /tvdb:\/\/(\d+)/.exec(all)?.[1],
  };
}

async function plexTitles(db: StoredDatabase): Promise<{ serverId: string; titles: LibraryTitle[] }> {
  const base = db.integrations.plex.url.trim().replace(/\/+$/, '');
  const headers = { Accept: 'application/json', 'X-Plex-Token': decryptSecret(db.integrations.plex.secretEncrypted) };
  const get = async <T>(path: string): Promise<T> => {
    const res = await fetchWithTimeout(`${base}${path}`, { headers }, LIBRARY_TIMEOUT);
    if (!res.ok) throw new Error(`HTTP ${res.status} (${path.split('?')[0]})`);
    return ((await res.json()) as { MediaContainer: T }).MediaContainer;
  };
  const [identity, sections] = await Promise.all([
    get<{ machineIdentifier?: string }>('/identity'),
    get<{ Directory?: Array<{ key: string; type: string }> }>('/library/sections'),
  ]);
  const titles: LibraryTitle[] = [];
  for (const section of sections.Directory || []) {
    if (section.type !== 'movie' && section.type !== 'show') continue;
    // Only the ids are needed; the rest of each title would make the answer many times larger.
    const list = await get<{ Metadata?: Array<{ ratingKey: string; guid?: string; Guid?: Array<{ id?: string }> }> }>(
      `/library/sections/${encodeURIComponent(section.key)}/all?type=${section.type === 'movie' ? 1 : 2}&includeGuids=1` +
        '&excludeElements=Media,Genre,Country,Role,Director,Writer,Collection&excludeFields=summary,tagline'
    );
    for (const item of list.Metadata || []) {
      titles.push({ type: section.type === 'movie' ? 'movie' : 'series', id: String(item.ratingKey), ...plexIds(item) });
    }
  }
  return { serverId: identity.machineIdentifier || String(db.integrations.plex.extra.machineIdentifier || ''), titles };
}

function getLibrary(db: StoredDatabase): Promise<Library> {
  const type = db.mediaServer || 'plex';
  return cached(`media:library:${type}:${db.integrations[type].url}`, LIBRARY_TTL, async () => {
    const { titles, ...server } =
      type === 'plex' ? await plexTitles(db) : await jellyfinLikeTitles(db, type, LIBRARY_TIMEOUT);
    const ids = new Map<string, string>();
    const add = (key: string, id: string) => void (ids.has(key) || ids.set(key, id));
    for (const t of titles) {
      if (t.tmdbId) add(`${t.type}:tmdb:${t.tmdbId}`, t.id);
      if (t.tvdbId) add(`${t.type}:tvdb:${t.tvdbId}`, t.id);
    }
    return { ...server, ids };
  });
}

/** A title has just arrived: list the library again the next time someone needs a link. */
export function forgetLibrary(): void {
  clearCache('media:library:');
}

/** Links for the titles that are on the media server, as "movie:603" → address. Empty when the server does not answer. */
export async function mediaLinks(db: StoredDatabase, titles: TitleRef[]): Promise<Record<string, string>> {
  return (await lookUpLinks(db, titles)) ?? {};
}

/** The link to one title on the media server, or '' when it is not there. */
export async function mediaLinkFor(db: StoredDatabase, title: TitleRef): Promise<string> {
  return (await mediaLinks(db, [title]))[`${title.type}:${title.tmdbId}`] || '';
}

/** Looks for a title that has just arrived again this often, and this many times, before it is given up. */
const ARRIVAL_PAUSE = 60 * 1000;
const ARRIVAL_TRIES = 4;
/** When a title that had not arrived last made the library be listed anew: other titles wait for that listing. */
let listedAnewAt = 0;

/**
 * The link to a title Sonarr/Radarr has just finished, for the e-mail that it is ready. The media server may not have
 * scanned the new file yet, so its library is listed again a few times, a minute apart. '' when the title is still not
 * there, or at once when there is no media server to ask.
 */
export async function awaitMediaLink(db: StoredDatabase, title: TitleRef): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    const links = await lookUpLinks(db, [title]);
    if (!links) return '';
    const found = links[`${title.type}:${title.tmdbId}`];
    if (found || attempt >= ARRIVAL_TRIES) return found || '';
    await new Promise((resolve) => setTimeout(resolve, ARRIVAL_PAUSE));
    if (Date.now() - listedAnewAt > ARRIVAL_PAUSE / 2) {
      listedAnewAt = Date.now();
      forgetLibrary();
    }
  }
}

/** As mediaLinks, but null when there is no media server to ask or it does not answer. */
async function lookUpLinks(db: StoredDatabase, titles: TitleRef[]): Promise<Record<string, string> | null> {
  const type = db.mediaServer || 'plex';
  const ep = db.integrations[type];
  const base = type === 'plex' ? 'https://app.plex.tv/desktop/' : browserBase(db, type);
  if (!titles.length || !base || !ep.enabled || !ep.url.trim() || !decryptSecret(ep.secretEncrypted)) return null;
  let library: Library;
  try {
    library = await getLibrary(db);
  } catch (err) {
    console.warn(`[media] No links to ${type}:`, err instanceof Error ? err.message : err);
    return null;
  }
  const server = encodeURIComponent(library.serverId);
  const links: Record<string, string> = {};
  for (const t of titles) {
    const found =
      library.ids.get(`${t.type}:tmdb:${t.tmdbId}`) ?? (t.type === 'series' && t.tvdbId ? library.ids.get(`series:tvdb:${t.tvdbId}`) : undefined);
    if (!found) continue;
    const id = encodeURIComponent(found);
    links[`${t.type}:${t.tmdbId}`] =
      type === 'plex'
        ? `${base}#!/server/${server}/details?key=${encodeURIComponent(`/library/metadata/${found}`)}`
        : `${base}/web/index.html${titlePage(type, library.version)}?id=${id}&serverId=${server}`;
  }
  return links;
}
