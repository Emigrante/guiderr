import type { ArrOptions, ArrServiceKey, MediaRequest, RegretPlan, SeasonRepairItem } from '../src/types.ts';
import { createHash } from 'node:crypto';
import { decryptSecret } from './crypto.ts';
import { findAddress, forgetAddress, type ContainerGuess, type FoundAddress } from './docker.ts';
import { HttpError, cached, cleanBaseUrl, clearCache, fetchWithTimeout, mapLimit } from './http.ts';
import { trSystem } from './i18n.ts';
import { ARR_SERVICES, isEndpointReady, type StoredDatabase, type StoredIntegrationEndpoint } from './store.ts';

const MINUTE = 60 * 1000;

export type ArrKind = 'sonarr' | 'radarr';

export function arrKind(service: ArrServiceKey): ArrKind {
  return service.startsWith('sonarr') ? 'sonarr' : 'radarr';
}

export function is4kService(service: ArrServiceKey): boolean {
  return service.endsWith('4k');
}

export function readyArrServices(db: StoredDatabase, kind?: ArrKind): ArrServiceKey[] {
  return ARR_SERVICES.filter((s) => (!kind || arrKind(s) === kind) && isEndpointReady(db.integrations[s]));
}

export function serviceFor(kind: ArrKind, is4k: boolean): ArrServiceKey {
  return `${kind}${is4k ? '4k' : ''}` as ArrServiceKey;
}

type Quality = 'hd' | '4k';

/**
 * Whether the regular and the 4K entry are the same Sonarr/Radarr, e.g. one server with a quality profile for each.
 * It holds one copy of a title, so the title's quality profile says whether that is HD or 4K.
 */
export function isSharedArr(db: StoredDatabase, kind: ArrKind): boolean {
  if (readyArrServices(db, kind).length < 2) return false;
  const address = (service: ArrServiceKey) => cleanBaseUrl(db.integrations[service].url).toLowerCase();
  return address(serviceFor(kind, false)) === address(serviceFor(kind, true));
}

interface ArrQuality {
  resolution?: number;
}

interface ArrQualityProfile {
  id: number;
  name: string;
  upgradeAllowed?: boolean;
  /** Id of the quality or group it stops upgrading at. */
  cutoff?: number;
  /** A single quality, or a group (with its own id) of several. */
  items?: Array<{ id?: number; allowed?: boolean; quality?: ArrQuality & { id: number }; items?: Array<{ quality?: ArrQuality }> }>;
}

const is2160 = (q: ArrQuality | undefined) => (q?.resolution || 0) >= 2160;

/** Whether a profile aims for 4K: what it upgrades to is 2160p, or all it allows when it does not upgrade. */
function is4kProfile(profile: ArrQualityProfile): boolean {
  const allowed = (profile.items || []).filter((i) => i.allowed);
  const aim = profile.upgradeAllowed ? allowed.filter((i) => (i.quality?.id ?? i.id) === profile.cutoff) : allowed;
  const qualities = aim.flatMap((i) => (i.quality ? [i.quality] : (i.items || []).map((x) => x.quality)));
  return qualities.length > 0 && qualities.every(is2160);
}

/** Says whether a title in this Sonarr/Radarr is HD or 4K, from its quality profile when the server is used for both. */
export async function titleQuality(db: StoredDatabase, service: ArrServiceKey): Promise<(qualityProfileId?: number) => Quality> {
  if (!isSharedArr(db, arrKind(service))) return () => (is4kService(service) ? '4k' : 'hd');
  const profiles = await cached(`arr:profiles:${service}`, 5 * MINUTE, () =>
    arrFetch<ArrQualityProfile[]>(db.integrations[service], '/api/v3/qualityprofile')
  );
  const in4k = new Set(profiles.filter(is4kProfile).map((p) => p.id));
  return (id) => (id !== undefined && in4k.has(id) ? '4k' : 'hd');
}

/** Usual container names and the port each app listens on inside its container. */
const ARR_CONTAINERS: ContainerGuess[] = [
  ...['sonarr', 'sonarr4k', 'sonarr-4k'].map((name) => ({ name, port: '8989' })),
  ...['radarr', 'radarr4k', 'radarr-4k'].map((name) => ({ name, port: '7878' })),
];

/** Whether Sonarr/Radarr answers at this address with this API key. Each instance has its own key, so only the right one does. */
async function isArrAt(base: string, apiKey: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      `${base}/api/v3/system/status`,
      { headers: { Accept: 'application/json', 'X-Api-Key': apiKey } },
      5000
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { appName?: unknown };
    return typeof data.appName === 'string';
  } catch {
    return false;
  }
}

/**
 * The address that reaches this Sonarr/Radarr from where Guiderr runs. Usually the typed one; inside
 * Docker, localhost or an unknown container name is looked for on the Docker host and the usual names.
 */
function arrAddress(ep: StoredIntegrationEndpoint): { key: string; typed: string; found: Promise<FoundAddress> } {
  const typed = cleanBaseUrl(ep.url);
  const apiKey = decryptSecret(ep.secretEncrypted);
  const key = `arr|${typed}|${createHash('sha256').update(apiKey).digest('hex').slice(0, 16)}`;
  return { key, typed, found: findAddress(key, typed, ARR_CONTAINERS, (base) => isArrAt(base, apiKey)) };
}

async function arrFetch<T>(ep: StoredIntegrationEndpoint, path: string, init: RequestInit = {}, timeoutMs = 15000): Promise<T> {
  const address = arrAddress(ep);
  const { base, tried } = await address.found;
  let res: Response;
  try {
    res = await fetchWithTimeout(
      `${base}${path}`,
      {
        ...init,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Api-Key': decryptSecret(ep.secretEncrypted),
          ...(init.headers || {}),
        },
      },
      timeoutMs
    );
  } catch (err) {
    // The address found earlier stopped answering: look again next time.
    if (base !== address.typed) forgetAddress(address.key);
    if (tried.length && err instanceof Error) {
      err.message = `${err.message} ${trSystem('alsoTried', { list: tried.join(', ') })}`;
    }
    throw err;
  }
  if (!res.ok) {
    let detail = '';
    try {
      const body = (await res.json()) as Array<{ errorMessage?: string }> | { message?: string };
      detail = Array.isArray(body) ? body.map((e) => e.errorMessage).filter(Boolean).join('; ') : body.message || '';
    } catch {
      // no JSON body
    }
    if (res.status === 401) throw new HttpError(trSystem('wrongApiKey'), 401);
    throw new HttpError(`HTTP ${res.status}${detail ? `: ${detail}` : ''}`, res.status);
  }
  // DELETE answers with an empty body.
  const text = res.status === 204 ? '' : await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function testArr(db: StoredDatabase, service: ArrServiceKey): Promise<{ ok: boolean; message: string }> {
  try {
    const ep = db.integrations[service];
    const status = await arrFetch<{ appName?: string; version?: string }>(ep, '/api/v3/system/status');
    const expected = arrKind(service);
    if (status.appName && status.appName.toLowerCase() !== expected) {
      return { ok: false, message: trSystem('wrongApp', { actual: status.appName, expected: expected === 'sonarr' ? 'Sonarr' : 'Radarr' }) };
    }
    const connected = trSystem('connectedTo', { name: `${status.appName || expected} ${status.version || ''}`.trim() });
    // Tell the admin when Guiderr reaches it on another address than the one typed.
    const address = arrAddress(ep);
    const { base } = await address.found;
    return { ok: true, message: base !== address.typed ? `${connected} ${trSystem('foundAt', { address: base })}` : connected };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : trSystem('connectionError') };
  }
}

/** Disk the root folder lives on: the disk entry with the longest path that the folder starts with. */
function diskFor(folder: string, disks: Array<{ path: string; totalSpace?: number }>) {
  const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const f = norm(folder);
  return disks
    .filter((d) => {
      const p = norm(d.path);
      return p === '' || f === p || f.startsWith(`${p}/`);
    })
    .sort((a, b) => b.path.length - a.path.length)[0];
}

export async function getArrOptions(db: StoredDatabase, service: ArrServiceKey): Promise<ArrOptions> {
  const ep = db.integrations[service];
  const [profiles, folders, disks, tags] = await Promise.all([
    arrFetch<ArrQualityProfile[]>(ep, '/api/v3/qualityprofile'),
    arrFetch<Array<{ path: string; freeSpace?: number }>>(ep, '/api/v3/rootfolder'),
    // Only used for "free of total"; an older server without it still works.
    arrFetch<Array<{ path: string; freeSpace?: number; totalSpace?: number }>>(ep, '/api/v3/diskspace').catch(() => []),
    arrFetch<Array<{ id: number; label: string }>>(ep, '/api/v3/tag').catch(() => []),
  ]);
  // With one server for both, "Automatic" for 4K is the first 4K profile, not just the first one.
  const profiles4k = is4kService(service) && isSharedArr(db, arrKind(service)) ? profiles.filter(is4kProfile).map((p) => p.id) : undefined;
  return {
    qualityProfiles: profiles.map((p) => ({ id: p.id, name: p.name })),
    rootFolders: folders.map((f) => ({
      path: f.path,
      freeSpace: f.freeSpace,
      totalSpace: diskFor(f.path, disks)?.totalSpace,
    })),
    tags: tags.map((t) => ({ id: t.id, label: t.label })).sort((a, b) => a.label.localeCompare(b.label)),
    defaults: {
      qualityProfileId: Number(ep.extra.qualityProfileId) || profiles4k?.[0],
      rootFolder: String(ep.extra.rootFolder || '') || undefined,
    },
    profiles4k,
  };
}

/** The 4K profile an HD title gets when it is wished for in 4K on the same server, or undefined when that does not apply. */
export function upgradeProfile(options: ArrOptions, current: number | undefined): number | undefined {
  const target = options.defaults?.qualityProfileId;
  if (!options.profiles4k || !current || !target) return undefined;
  return options.profiles4k.includes(target) && !options.profiles4k.includes(current) ? target : undefined;
}

export interface AddTargetChoice {
  rootFolder?: string;
  qualityProfileId?: number;
  /** Sonarr/Radarr tag ids to put on the title. */
  tags?: number[];
}

/**
 * Root folder and quality profile for a new title: what the admin picked when approving,
 * else what is set in the admin panel, else the server's first ones.
 */
async function resolveAddTarget(db: StoredDatabase, service: ArrServiceKey, choice: AddTargetChoice = {}) {
  const ep = db.integrations[service];
  const options = await getArrOptions(db, service);
  if (choice.rootFolder && !options.rootFolders.some((f) => f.path === choice.rootFolder)) {
    throw new Error(trSystem('folderGone', { folder: choice.rootFolder, service }));
  }
  if (choice.qualityProfileId && !options.qualityProfiles.some((p) => p.id === choice.qualityProfileId)) {
    throw new Error(trSystem('profileGone', { service }));
  }
  const unknownTag = (choice.tags || []).find((id) => !options.tags.some((t) => t.id === id));
  if (unknownTag !== undefined) throw new Error(trSystem('tagGone', { service }));
  const profileId = choice.qualityProfileId || options.defaults?.qualityProfileId || options.qualityProfiles[0]?.id;
  const rootFolder = choice.rootFolder || String(ep.extra.rootFolder || '') || options.rootFolders[0]?.path;
  if (!profileId) throw new Error(trSystem('noProfile'));
  if (!rootFolder) throw new Error(trSystem('noRootFolder'));
  return { profileId, rootFolder };
}

// --- Calendar ---------------------------------------------------------------

export interface SonarrCalendarEpisode {
  id: number;
  seriesId: number;
  seasonNumber: number;
  episodeNumber: number;
  title?: string;
  airDateUtc?: string;
  hasFile?: boolean;
  episodeFile?: { dateAdded?: string };
  monitored?: boolean;
  /** Sonarr v4: "series" | "season" | "midseason". Absent on Sonarr v3. */
  finaleType?: string | null;
  series?: {
    title: string;
    qualityProfileId?: number;
    year?: number;
    tvdbId?: number;
    tmdbId?: number;
    network?: string;
    overview?: string;
    images?: Array<{ coverType: string; remoteUrl?: string }>;
  };
}

export interface RadarrCalendarMovie {
  id: number;
  title: string;
  year?: number;
  tmdbId: number;
  overview?: string;
  hasFile?: boolean;
  monitored?: boolean;
  qualityProfileId?: number;
  digitalRelease?: string;
  movieFile?: { dateAdded?: string };
  physicalRelease?: string;
  studio?: string;
  images?: Array<{ coverType: string; remoteUrl?: string }>;
}

export function getCalendar<T>(db: StoredDatabase, service: ArrServiceKey, start: Date, end: Date): Promise<T[]> {
  const params = new URLSearchParams({
    start: start.toISOString(),
    end: end.toISOString(),
    unmonitored: 'false',
    ...(arrKind(service) === 'sonarr' ? { includeSeries: 'true', includeEpisodeFile: 'true' } : {}),
  });
  return cached(`arr:calendar:${service}:${params.toString()}`, 5 * MINUTE, () =>
    arrFetch<T[]>(db.integrations[service], `/api/v3/calendar?${params.toString()}`)
  );
}

// --- Library index ----------------------------------------------------------

export interface LibraryIndex {
  /** Movies in Radarr, downloaded or not. */
  movies: { hd: Set<number>; '4k': Set<number> };
  /** Movies Radarr has downloaded (actually on the media server). */
  movieFiles: { hd: Set<number>; '4k': Set<number> };
  seriesTvdb: { hd: Set<number>; '4k': Set<number> };
  seriesTmdb: { hd: Set<number>; '4k': Set<number> };
}

/** The file of a movie or episode, with the quality it has. */
interface ArrFile {
  quality?: { quality?: ArrQuality };
}

/**
 * Everything that already exists in Sonarr/Radarr, used to hide titles that are already on the server.
 * A 4K title on a server used for both counts as HD too, since there is nothing more to get in HD.
 */
export function getLibraryIndex(db: StoredDatabase): Promise<LibraryIndex> {
  const services = readyArrServices(db);
  return cached(`arr:library:${services.join(',')}`, 5 * MINUTE, async () => {
    const index: LibraryIndex = {
      movies: { hd: new Set(), '4k': new Set() },
      movieFiles: { hd: new Set(), '4k': new Set() },
      seriesTvdb: { hd: new Set(), '4k': new Set() },
      seriesTmdb: { hd: new Set(), '4k': new Set() },
    };
    await Promise.all(
      services.map(async (service) => {
        const shared = isSharedArr(db, arrKind(service));
        try {
          const quality = await titleQuality(db, service);
          const countsAs = (profileId?: number): Quality[] => {
            const q = quality(profileId);
            return shared && q === '4k' ? ['hd', '4k'] : [q];
          };
          if (arrKind(service) === 'radarr') {
            const movies = await arrFetch<Array<{ tmdbId: number; hasFile?: boolean; qualityProfileId?: number; movieFile?: ArrFile }>>(
              db.integrations[service],
              '/api/v3/movie',
              {},
              30000
            );
            for (const m of movies) {
              for (const q of countsAs(m.qualityProfileId)) {
                index.movies[q].add(m.tmdbId);
                // On its way from HD to 4K: the file there now is still the HD one.
                const stillHd = shared && q === '4k' && !is2160(m.movieFile?.quality?.quality);
                if (m.hasFile && !stillHd) index.movieFiles[q].add(m.tmdbId);
              }
            }
          } else {
            const series = await arrFetch<Array<{ tvdbId?: number; tmdbId?: number; qualityProfileId?: number }>>(
              db.integrations[service],
              '/api/v3/series',
              {},
              30000
            );
            for (const s of series) {
              for (const q of countsAs(s.qualityProfileId)) {
                if (s.tvdbId) index.seriesTvdb[q].add(s.tvdbId);
                if (s.tmdbId) index.seriesTmdb[q].add(s.tmdbId);
              }
            }
          }
        } catch {
          // An unreachable server should not break the whole page.
        }
      })
    );
    return index;
  });
}

// --- Adding requested titles ------------------------------------------------

/** Existing tags plus the newly chosen ones, without duplicates. */
function mergeTags(existing: number[] | undefined, added: number[] | undefined): number[] {
  return [...new Set([...(existing || []), ...(added || [])])];
}

type ArrMovie = Record<string, unknown> & {
  id?: number;
  monitored?: boolean;
  tags?: number[];
  qualityProfileId?: number;
  path?: string;
};
type ArrSeries = Record<string, unknown> & {
  id?: number;
  monitored?: boolean;
  qualityProfileId?: number;
  path?: string;
  seasons?: Array<{ seasonNumber: number; monitored: boolean }>;
  tags?: number[];
};

/**
 * A title that is already in Sonarr/Radarr keeps its folder, but gets the quality profile the admin picked
 * (or a 4K one, when none was picked and it is in HD on a server used for both).
 * Returns the profile to set, or undefined when it stays as it is.
 */
async function changedProfile(
  db: StoredDatabase,
  service: ArrServiceKey,
  current: number | undefined,
  wanted: number | undefined
): Promise<number | undefined> {
  if (wanted === current) return undefined;
  if (!wanted && !(is4kService(service) && isSharedArr(db, arrKind(service)))) return undefined;
  const options = await getArrOptions(db, service);
  if (!wanted) return upgradeProfile(options, current);
  if (!options.qualityProfiles.some((p) => p.id === wanted)) throw new Error(trSystem('profileGone', { service }));
  return wanted;
}

/** Quality profile and folder of a title that is already in this Sonarr/Radarr, or null. */
export async function existingTitle(
  db: StoredDatabase,
  service: ArrServiceKey,
  type: 'movie' | 'series',
  tmdbId: number | undefined,
  tvdbId: number | undefined
): Promise<{ qualityProfileId?: number; path?: string } | null> {
  const ep = db.integrations[service];
  let found: ArrMovie | ArrSeries | undefined;
  if (type === 'movie' && tmdbId) [found] = await arrFetch<ArrMovie[]>(ep, `/api/v3/movie?tmdbId=${tmdbId}`);
  if (type === 'series' && tvdbId) [found] = await arrFetch<ArrSeries[]>(ep, `/api/v3/series?tvdbId=${tvdbId}`);
  return found?.id ? { qualityProfileId: found.qualityProfileId, path: found.path } : null;
}

/** Whether a 4K wish is for a title that is in HD on the same server, so approving it upgrades what is there. */
export async function isUpgradeTo4k(
  db: StoredDatabase,
  service: ArrServiceKey,
  type: 'movie' | 'series',
  tmdbId: number,
  tvdbId: number | undefined
): Promise<boolean> {
  if (!is4kService(service) || !isSharedArr(db, arrKind(service))) return false;
  const existing = await existingTitle(db, service, type, tmdbId, tvdbId);
  return existing !== null && (await titleQuality(db, service))(existing.qualityProfileId) === 'hd';
}

export async function addMovie(
  db: StoredDatabase,
  service: ArrServiceKey,
  tmdbId: number,
  choice: AddTargetChoice = {}
): Promise<number> {
  const ep = db.integrations[service];
  const existing = await arrFetch<ArrMovie[]>(ep, `/api/v3/movie?tmdbId=${tmdbId}`);
  if (existing[0]?.id) {
    const movie = existing[0];
    const tags = mergeTags(movie.tags, choice.tags);
    const profileId = await changedProfile(db, service, movie.qualityProfileId, choice.qualityProfileId);
    if (!movie.monitored || tags.length !== (movie.tags || []).length || profileId) {
      await arrFetch(ep, `/api/v3/movie/${movie.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...movie, monitored: true, tags, ...(profileId ? { qualityProfileId: profileId } : {}) }),
      });
    }
    await arrFetch(ep, '/api/v3/command', {
      method: 'POST',
      body: JSON.stringify({ name: 'MoviesSearch', movieIds: [movie.id] }),
    });
    return movie.id!;
  }

  const lookup = await arrFetch<ArrMovie>(ep, `/api/v3/movie/lookup/tmdb?tmdbId=${tmdbId}`);
  const { profileId, rootFolder } = await resolveAddTarget(db, service, choice);
  const created = await arrFetch<ArrMovie>(ep, '/api/v3/movie', {
    method: 'POST',
    body: JSON.stringify({
      ...lookup,
      qualityProfileId: profileId,
      rootFolderPath: rootFolder,
      tags: choice.tags || [],
      monitored: true,
      minimumAvailability: 'released',
      addOptions: { searchForMovie: true },
    }),
  });
  return created.id!;
}

export async function addSeries(
  db: StoredDatabase,
  service: ArrServiceKey,
  tvdbId: number,
  seasons: number[],
  choice: AddTargetChoice = {}
): Promise<number> {
  const ep = db.integrations[service];
  const wanted = (n: number) => (seasons.length ? seasons.includes(n) : n > 0);

  const existing = await arrFetch<ArrSeries[]>(ep, `/api/v3/series?tvdbId=${tvdbId}`);
  if (existing[0]?.id) {
    const series = existing[0];
    const profileId = await changedProfile(db, service, series.qualityProfileId, choice.qualityProfileId);
    const updated = {
      ...series,
      monitored: true,
      ...(profileId ? { qualityProfileId: profileId } : {}),
      tags: mergeTags(series.tags, choice.tags),
      seasons: (series.seasons || []).map((s) => ({ ...s, monitored: s.monitored || wanted(s.seasonNumber) })),
    };
    await arrFetch(ep, `/api/v3/series/${series.id}`, { method: 'PUT', body: JSON.stringify(updated) });
    // A season that was already marked keeps unmonitored episodes as they were: mark them explicitly.
    await monitorSeasons(ep, series.id!, wanted);
    await searchSeasons(ep, series.id!, (series.seasons || []).map((s) => s.seasonNumber).filter(wanted));
    return series.id!;
  }

  const results = await arrFetch<ArrSeries[]>(ep, `/api/v3/series/lookup?term=${encodeURIComponent(`tvdb:${tvdbId}`)}`);
  const lookup = results[0];
  if (!lookup) throw new Error(trSystem('seriesNotInSonarr', { id: tvdbId }));
  const { profileId, rootFolder } = await resolveAddTarget(db, service, choice);

  // Sonarr v3 requires a language profile; v4 removed them (the endpoint then fails and is skipped).
  let languageProfileId: number | undefined;
  try {
    const profiles = await arrFetch<Array<{ id: number }>>(ep, '/api/v3/languageprofile');
    languageProfileId = profiles[0]?.id;
  } catch {
    languageProfileId = undefined;
  }

  const body = {
    ...lookup,
    qualityProfileId: profileId,
    ...(languageProfileId ? { languageProfileId } : {}),
    rootFolderPath: rootFolder,
    tags: choice.tags || [],
    seasonFolder: true,
    monitored: true,
    seasons: (lookup.seasons || []).map((s) => ({ ...s, monitored: wanted(s.seasonNumber) })),
  };
  // Without "monitor", Sonarr runs its own monitoring when the series is added and can switch off the
  // seasons we marked. "skip" (Sonarr v4) keeps the season choices as sent; Sonarr v3 does not know it.
  let created: ArrSeries;
  try {
    created = await arrFetch<ArrSeries>(ep, '/api/v3/series', {
      method: 'POST',
      body: JSON.stringify({ ...body, addOptions: { monitor: 'skip', searchForMissingEpisodes: true } }),
    });
  } catch (err) {
    if (!(err instanceof HttpError) || err.status !== 400) throw err;
    created = await arrFetch<ArrSeries>(ep, '/api/v3/series', {
      method: 'POST',
      body: JSON.stringify({ ...body, addOptions: { searchForMissingEpisodes: true } }),
    });
  }
  // Episodes only exist once Sonarr has fetched them, so the seasons are checked again after that.
  void ensureSeasonsAfterAdd(db, service, created.id!, wanted);
  return created.id!;
}

/** Marks the series' episodes in the wanted seasons as monitored. Returns how many episodes the series has. */
async function monitorSeasons(ep: StoredIntegrationEndpoint, seriesId: number, wanted: (n: number) => boolean): Promise<number> {
  const series = await arrFetch<ArrSeries>(ep, `/api/v3/series/${seriesId}`);
  const unmarked = (series.seasons || []).filter((s) => wanted(s.seasonNumber) && !s.monitored);
  if (unmarked.length || !series.monitored) {
    await arrFetch(ep, `/api/v3/series/${seriesId}`, {
      method: 'PUT',
      body: JSON.stringify({
        ...series,
        monitored: true,
        seasons: (series.seasons || []).map((s) => ({ ...s, monitored: s.monitored || wanted(s.seasonNumber) })),
      }),
    });
  }
  const episodes = await arrFetch<Array<{ id: number; seasonNumber: number; monitored?: boolean }>>(
    ep,
    `/api/v3/episode?seriesId=${seriesId}`
  );
  const ids = episodes.filter((e) => wanted(e.seasonNumber) && !e.monitored).map((e) => e.id);
  if (ids.length) {
    await arrFetch(ep, '/api/v3/episode/monitor', { method: 'PUT', body: JSON.stringify({ episodeIds: ids, monitored: true }) });
  }
  return episodes.length;
}

async function searchSeasons(ep: StoredIntegrationEndpoint, seriesId: number, seasons: number[]): Promise<void> {
  for (const seasonNumber of seasons) {
    await arrFetch(ep, '/api/v3/command', {
      method: 'POST',
      body: JSON.stringify({ name: 'SeasonSearch', seriesId, seasonNumber }),
    });
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * After a new series is added: waits until Sonarr has fetched its episodes, then makes sure the wished
 * seasons (and their episodes) are monitored and searches for them. Runs in the background.
 */
async function ensureSeasonsAfterAdd(
  db: StoredDatabase,
  service: ArrServiceKey,
  seriesId: number,
  wanted: (n: number) => boolean,
  pollMs = 5000
): Promise<void> {
  const ep = db.integrations[service];
  try {
    // Up to five minutes for Sonarr to fetch the episodes.
    let found = false;
    for (let i = 0; i < 60 && !found; i++) {
      await sleep(pollMs);
      const episodes = await arrFetch<unknown[]>(ep, `/api/v3/episode?seriesId=${seriesId}`).catch(() => []);
      found = episodes.length > 0;
    }
    if (!found) return;
    // Give Sonarr time to finish its own handling of the new series before checking.
    await sleep(pollMs * 2);
    const before = await seasonsNeedingFix(ep, seriesId, wanted);
    await monitorSeasons(ep, seriesId, wanted);
    if (before.length) await searchSeasons(ep, seriesId, before);
  } catch {
    // Sonarr unreachable: the admin can still mark the seasons in Sonarr.
  }
}

/** Wished seasons where the season or one of its episodes is not monitored. */
async function seasonsNeedingFix(ep: StoredIntegrationEndpoint, seriesId: number, wanted: (n: number) => boolean): Promise<number[]> {
  const [series, episodes] = await Promise.all([
    arrFetch<ArrSeries>(ep, `/api/v3/series/${seriesId}`),
    arrFetch<Array<{ seasonNumber: number; monitored?: boolean }>>(ep, `/api/v3/episode?seriesId=${seriesId}`),
  ]);
  const bad = new Set<number>();
  for (const s of series.seasons || []) if (wanted(s.seasonNumber) && !s.monitored) bad.add(s.seasonNumber);
  for (const e of episodes) if (wanted(e.seasonNumber) && !e.monitored) bad.add(e.seasonNumber);
  return [...bad].sort((a, b) => a - b);
}

// --- Regretted wishes --------------------------------------------------------

/** Wishes that are on (or on the way to) the server and still wanted. */
const holdsTitle = (r: MediaRequest) =>
  (r.status === 'approved' || r.status === 'downloading' || r.status === 'available') && r.regret?.status !== 'approved';

/**
 * What deleting a regretted wish does. Other users' wishes for the same title (and quality) are kept:
 * a movie someone else also wished for stays, and so do the seasons of a series others wished for.
 * A series loses only the regretted seasons, unless nothing else of it is left, then it is deleted.
 * A server used for both HD and 4K has one copy of a title, so there the wishes count whatever the quality, and a
 * title that was there before a 4K wish upgraded it is kept.
 */
export async function planRegret(db: StoredDatabase, req: MediaRequest): Promise<RegretPlan> {
  const kind: ArrKind = req.mediaType === 'movie' ? 'radarr' : 'sonarr';
  const service = serviceFor(kind, req.is4k);
  const shared = isSharedArr(db, kind);
  const others = db.requests.filter(
    (r) =>
      r.id !== req.id && r.mediaType === req.mediaType && r.tmdbId === req.tmdbId && (shared || r.is4k === req.is4k) && holdsTitle(r)
  );
  const otherUsers = [...new Set(others.map((r) => r.username))].sort();
  const base = { service, otherUsers, inArr: false, seasons: [] as number[] };

  const arrId = isEndpointReady(db.integrations[service])
    ? req.arrId ?? (await findArrId(db, service, req.mediaType, req.tmdbId, req.tvdbId).catch(() => null))
    : null;
  if (!arrId) return { ...base, action: 'keep' };
  if (req.wasOnServer) return { ...base, inArr: true, action: 'keep', wasOnServer: true };

  if (req.mediaType === 'movie') {
    const exists = await arrFetch<{ id?: number }>(db.integrations[service], `/api/v3/movie/${arrId}`).then(() => true, () => false);
    if (!exists) return { ...base, action: 'keep' };
    return { ...base, inArr: true, action: others.length ? 'keep' : 'deleteTitle' };
  }

  let series: { seasons?: Array<{ seasonNumber: number; monitored: boolean; statistics?: { episodeFileCount?: number } }> };
  try {
    series = await arrFetch(db.integrations[service], `/api/v3/series/${arrId}`);
  } catch {
    return { ...base, action: 'keep' };
  }
  const inSonarr = (series.seasons || []).map((s) => s.seasonNumber).filter((n) => n > 0);
  const wished = req.requestedSeasons?.length ? req.requestedSeasons : inSonarr;
  // Another wish without seasons wants the whole series.
  const keepAll = others.some((r) => !r.requestedSeasons?.length);
  const keep = new Set(keepAll ? inSonarr : others.flatMap((r) => r.requestedSeasons || []));
  const remove = wished.filter((n) => !keep.has(n)).sort((a, b) => a - b);
  if (!remove.length) return { ...base, inArr: true, action: 'keep', seasons: [...wished].sort((a, b) => a - b) };
  // Anything else left in Sonarr (monitored or with files)? Then only these seasons go.
  const restLeft = (series.seasons || []).some(
    (s) => s.seasonNumber > 0 && !remove.includes(s.seasonNumber) && (s.monitored || (s.statistics?.episodeFileCount || 0) > 0)
  );
  return { ...base, inArr: true, action: restLeft ? 'deleteSeasons' : 'deleteTitle', seasons: remove };
}

/** Deletes what planRegret worked out from Sonarr/Radarr, files included. */
export async function carryOutRegret(db: StoredDatabase, req: MediaRequest, plan: RegretPlan): Promise<void> {
  if (!plan.inArr || plan.action === 'keep') return;
  const ep = db.integrations[plan.service];
  const arrId = req.arrId ?? (await findArrId(db, plan.service, req.mediaType, req.tmdbId, req.tvdbId));
  if (!arrId) return;
  if (req.mediaType === 'movie') {
    await arrFetch(ep, `/api/v3/movie/${arrId}?deleteFiles=true&addImportExclusion=false`, { method: 'DELETE' });
  } else if (plan.action === 'deleteTitle') {
    await arrFetch(ep, `/api/v3/series/${arrId}?deleteFiles=true&addImportListExclusion=false`, { method: 'DELETE' });
  } else {
    const gone = (n: number) => plan.seasons.includes(n);
    // Unmonitor the seasons and their episodes first, so Sonarr does not download them again.
    const series = await arrFetch<ArrSeries>(ep, `/api/v3/series/${arrId}`);
    await arrFetch(ep, `/api/v3/series/${arrId}`, {
      method: 'PUT',
      body: JSON.stringify({ ...series, seasons: (series.seasons || []).map((s) => (gone(s.seasonNumber) ? { ...s, monitored: false } : s)) }),
    });
    const episodes = await arrFetch<Array<{ id: number; seasonNumber: number; monitored?: boolean }>>(ep, `/api/v3/episode?seriesId=${arrId}`, {}, 20000);
    const unmonitor = episodes.filter((e) => gone(e.seasonNumber) && e.monitored).map((e) => e.id);
    if (unmonitor.length) {
      await arrFetch(ep, '/api/v3/episode/monitor', { method: 'PUT', body: JSON.stringify({ episodeIds: unmonitor, monitored: false }) });
    }
    const files = await arrFetch<Array<{ id: number; seasonNumber: number }>>(ep, `/api/v3/episodefile?seriesId=${arrId}`, {}, 20000);
    for (const f of files.filter((x) => gone(x.seasonNumber))) {
      await arrFetch(ep, `/api/v3/episodefile/${f.id}`, { method: 'DELETE' });
    }
  }
  clearCache('arr:');
  clearCache('guide:');
  clearCache('upcoming:');
}

// --- Season repair ----------------------------------------------------------

interface RepairEpisode {
  id: number;
  seasonNumber: number;
  monitored?: boolean;
  hasFile?: boolean;
}

/**
 * Wished series in Sonarr where a wished season still misses episodes but the season or those
 * episodes are not monitored, so Sonarr never downloads them. Older versions could leave series
 * like that when they were added.
 */
export async function findSeasonRepairs(db: StoredDatabase): Promise<SeasonRepairItem[]> {
  const groups = new Map<
    string,
    { service: ArrServiceKey; seriesId: number; title: string; year?: number; all: boolean; seasons: Set<number>; users: Set<string> }
  >();
  for (const r of db.requests) {
    if (r.mediaType !== 'series' || !r.arrId || (r.status !== 'approved' && r.status !== 'downloading')) continue;
    const service = serviceFor('sonarr', r.is4k);
    if (!isEndpointReady(db.integrations[service])) continue;
    const key = `${service}:${r.arrId}`;
    const group =
      groups.get(key) ||
      { service, seriesId: r.arrId, title: r.mediaTitle, year: r.year || undefined, all: false, seasons: new Set<number>(), users: new Set<string>() };
    if (r.requestedSeasons?.length) for (const n of r.requestedSeasons) group.seasons.add(n);
    else group.all = true;
    group.users.add(r.username);
    groups.set(key, group);
  }

  const found = await mapLimit([...groups.values()], 4, async (g): Promise<SeasonRepairItem | null> => {
    const wanted = (n: number) => (g.all ? n > 0 : g.seasons.has(n));
    try {
      const seasons = await seasonsToRepair(db.integrations[g.service], g.seriesId, wanted);
      if (!seasons.length) return null;
      return { service: g.service, seriesId: g.seriesId, title: g.title, year: g.year, seasons, users: [...g.users].sort() };
    } catch {
      // Series removed from Sonarr, or Sonarr unreachable: nothing to repair here.
      return null;
    }
  });
  return found.filter((i): i is SeasonRepairItem => i !== null).sort((a, b) => a.title.localeCompare(b.title));
}

/** Wished seasons with episodes that have no file where the season or such an episode is not monitored. */
async function seasonsToRepair(ep: StoredIntegrationEndpoint, seriesId: number, wanted: (n: number) => boolean): Promise<number[]> {
  const [series, episodes] = await Promise.all([
    arrFetch<ArrSeries>(ep, `/api/v3/series/${seriesId}`),
    arrFetch<RepairEpisode[]>(ep, `/api/v3/episode?seriesId=${seriesId}`, {}, 20000),
  ]);
  const bad = new Set<number>();
  for (const s of series.seasons || []) {
    if (!wanted(s.seasonNumber)) continue;
    const missing = episodes.filter((e) => e.seasonNumber === s.seasonNumber && !e.hasFile);
    if (missing.length && (!s.monitored || !series.monitored || missing.some((e) => !e.monitored))) bad.add(s.seasonNumber);
  }
  return [...bad].sort((a, b) => a - b);
}

/** Marks the given seasons (and their episodes) as monitored and searches for them. */
export async function repairSeasons(db: StoredDatabase, service: ArrServiceKey, seriesId: number, seasons: number[]): Promise<void> {
  const ep = db.integrations[service];
  await monitorSeasons(ep, seriesId, (n) => seasons.includes(n));
  await searchSeasons(ep, seriesId, seasons);
}

// --- Movies -----------------------------------------------------------------

export interface RadarrMovie {
  id: number;
  title: string;
  year?: number;
  tmdbId: number;
  overview?: string;
  monitored?: boolean;
  hasFile?: boolean;
  qualityProfileId?: number;
  status?: string;
  inCinemas?: string;
  digitalRelease?: string;
  physicalRelease?: string;
  images?: Array<{ coverType: string; remoteUrl?: string }>;
}

/** All movies in a Radarr instance (cached for a few minutes). */
export function listMovies(db: StoredDatabase, service: ArrServiceKey): Promise<RadarrMovie[]> {
  return cached(`arr:movies:${service}`, 5 * MINUTE, () =>
    arrFetch<RadarrMovie[]>(db.integrations[service], '/api/v3/movie', {}, 30000)
  );
}

// --- Series details ---------------------------------------------------------

export interface ArrEpisode {
  seasonNumber: number;
  episodeNumber: number;
  title?: string;
  airDateUtc?: string;
  hasFile?: boolean;
}

export function arrEpisodes(db: StoredDatabase, service: ArrServiceKey, seriesId: number): Promise<ArrEpisode[]> {
  return arrFetch<ArrEpisode[]>(db.integrations[service], `/api/v3/episode?seriesId=${seriesId}`, {}, 20000);
}

/** Seasons of a series that Sonarr (regular / 4K) already monitors or has files for. */
export async function seriesSeasonsOnServer(
  db: StoredDatabase,
  tvdbId: number | undefined
): Promise<{ hd: number[]; '4k': number[] }> {
  const result = { hd: [] as number[], '4k': [] as number[] };
  if (!tvdbId) return result;
  await Promise.all(
    readyArrServices(db, 'sonarr').map(async (service) => {
      try {
        const [series] = await arrFetch<
          Array<{
            qualityProfileId?: number;
            seasons?: Array<{ seasonNumber: number; monitored: boolean; statistics?: { episodeFileCount: number } }>;
          }>
        >(db.integrations[service], `/api/v3/series?tvdbId=${tvdbId}`);
        if (!series) return;
        const quality = (await titleQuality(db, service))(series.qualityProfileId);
        const seasons = (series.seasons || [])
          .filter((s) => s.seasonNumber > 0 && (s.monitored || (s.statistics?.episodeFileCount || 0) > 0))
          .map((s) => s.seasonNumber);
        result[quality] = seasons;
        // One copy for both: there is nothing more to get in HD.
        if (quality === '4k' && isSharedArr(db, 'sonarr')) result.hd = seasons;
      } catch {
        // unreachable server: treat as not on server
      }
    })
  );
  return result;
}

// --- Request status ---------------------------------------------------------

/**
 * Whether a requested title has been downloaded (movie file, or all aired episodes of the requested seasons).
 * A 4K wish on a server used for both may be for a title that was there in HD: then the files must be in 4K too.
 */
export async function isRequestComplete(
  db: StoredDatabase,
  service: ArrServiceKey,
  arrId: number,
  seasons: number[] | undefined
): Promise<boolean> {
  const ep = db.integrations[service];
  // Not when the admin chose to leave the title on an HD profile: 4K files will then never come.
  const needs4k = async (profileId?: number) =>
    is4kService(service) && isSharedArr(db, arrKind(service)) && (await titleQuality(db, service))(profileId) === '4k';
  if (arrKind(service) === 'radarr') {
    const movie = await arrFetch<{ hasFile?: boolean; qualityProfileId?: number; movieFile?: ArrFile }>(ep, `/api/v3/movie/${arrId}`);
    if (!movie.hasFile) return false;
    return is2160(movie.movieFile?.quality?.quality) || !(await needs4k(movie.qualityProfileId));
  }
  const series = await arrFetch<{
    qualityProfileId?: number;
    seasons?: Array<{ seasonNumber: number; statistics?: { episodeFileCount: number; episodeCount: number } }>;
  }>(ep, `/api/v3/series/${arrId}`);
  const relevant = (series.seasons || []).filter((s) =>
    seasons && seasons.length ? seasons.includes(s.seasonNumber) : s.seasonNumber > 0
  );
  const downloaded =
    relevant.length > 0 &&
    relevant.every((s) => s.statistics && s.statistics.episodeCount > 0 && s.statistics.episodeFileCount >= s.statistics.episodeCount);
  if (!downloaded || !(await needs4k(series.qualityProfileId))) return downloaded;
  const files = await arrFetch<Array<ArrFile & { seasonNumber: number }>>(ep, `/api/v3/episodefile?seriesId=${arrId}`, {}, 20000);
  return files.filter((f) => relevant.some((s) => s.seasonNumber === f.seasonNumber)).every((f) => is2160(f.quality?.quality));
}

/** Id of a movie/series that is already in this Sonarr/Radarr, or null. */
export async function findArrId(
  db: StoredDatabase,
  service: ArrServiceKey,
  type: 'movie' | 'series',
  tmdbId: number,
  tvdbId: number | undefined
): Promise<number | null> {
  if (type === 'movie') {
    return (await listMovies(db, service)).find((m) => m.tmdbId === tmdbId)?.id ?? null;
  }
  if (!tvdbId) return null;
  const [series] = await arrFetch<Array<{ id: number }>>(db.integrations[service], `/api/v3/series?tvdbId=${tvdbId}`);
  return series?.id ?? null;
}
