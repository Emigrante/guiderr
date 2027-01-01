import { decryptSecret } from './crypto.ts';
import { HttpError, cached, fetchWithTimeout } from './http.ts';
import { isEndpointReady, type StoredDatabase } from './store.ts';
import { trSystem } from './i18n.ts';
import { APP_INFO } from './version.ts';
import type { TmdbKind } from '../src/utils/discoverFilters.ts';

/**
 * Trakt (trakt.tv): what its users watch and add to their collections. Used for the "Most watched" and
 * "Most downloaded" lists on "Add a wish", and to fill in where TMDB falls short: searches with few hits,
 * IMDb ids TMDB does not know and series without a TVDB id.
 * Needs a free Client ID from trakt.tv → Settings → Your API Apps.
 */
const TRAKT_BASE = 'https://api.trakt.tv';
const HOUR = 60 * 60 * 1000;
/** Lookups that only fill in for TMDB must not hold up the page when Trakt is slow. */
const LOOKUP_TIMEOUT = 4000;

export function isTraktReady(db: StoredDatabase): boolean {
  return isEndpointReady(db.integrations.trakt, false);
}

async function traktFetch(
  db: StoredDatabase,
  path: string,
  params: Record<string, string | number | undefined> = {},
  timeoutMs?: number
) {
  const clientId = decryptSecret(db.integrations.trakt.secretEncrypted);
  if (!clientId) throw new HttpError(trSystem('apiKeyMissing'), 400);
  const url = new URL(`${TRAKT_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  }
  const res = await fetchWithTimeout(url.toString(), {
    headers: {
      'Content-Type': 'application/json',
      'trakt-api-version': '2',
      'trakt-api-key': clientId,
      // Trakt turns away requests without a User-Agent.
      'User-Agent': `Guiderr/${APP_INFO.version || '1'}`,
    },
  }, timeoutMs);
  if (res.status === 401 || res.status === 403) throw new HttpError(trSystem('traktWrongKey'), 401);
  if (!res.ok) throw new HttpError(trSystem('traktHttp', { status: res.status, path }), res.status);
  return res;
}

export async function testTrakt(db: StoredDatabase): Promise<{ ok: boolean; message: string }> {
  try {
    await traktFetch(db, '/genres/movies');
    return { ok: true, message: trSystem('connectedTo', { name: 'Trakt' }) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : trSystem('connectionError') };
  }
}

export type TraktList = 'watched' | 'collected';

interface TraktItem {
  movie?: { ids?: { tmdb?: number | null } };
  show?: { ids?: { tmdb?: number | null } };
}

/**
 * TMDB ids for one page of a weekly Trakt list: the titles Trakt users watched the most ("watched"),
 * or added to their collections the most ("collected"). Genre and original languages and countries narrow the list.
 */
export function traktListIds(
  db: StoredDatabase,
  kind: TmdbKind,
  list: TraktList,
  opts: { page: number; genres?: string; languages?: string; countries?: string }
): Promise<{ ids: number[]; totalPages: number }> {
  const key = `trakt:${list}:${kind}:${opts.genres || '-'}:${opts.languages || '-'}:${opts.countries || '-'}:${opts.page}`;
  return cached(key, 3 * HOUR, async () => {
    const res = await traktFetch(db, `/${kind === 'movie' ? 'movies' : 'shows'}/${list}/weekly`, {
      page: opts.page,
      limit: 20,
      genres: opts.genres,
      languages: opts.languages,
      countries: opts.countries,
    });
    const body = (await res.json()) as TraktItem[];
    const ids = body
      .map((item) => (kind === 'movie' ? item.movie : item.show)?.ids?.tmdb)
      .filter((id): id is number => typeof id === 'number' && id > 0);
    const totalPages = Number(res.headers.get('x-pagination-page-count')) || opts.page;
    return { ids, totalPages: Math.min(totalPages, 50) };
  });
}

/** A movie or series, by its TMDB id. */
export interface TitleRef {
  kind: TmdbKind;
  id: number;
}

interface TraktSearchResult {
  movie?: { ids?: { tmdb?: number | null } } | null;
  /** Also set on episodes: the series they belong to. */
  show?: { ids?: { tmdb?: number | null; tvdb?: number | null } } | null;
}

/** Search results as TMDB ids, best match first. Titles Trakt has no TMDB id for are left out. */
function toTitleRefs(results: TraktSearchResult[]): TitleRef[] {
  const refs: TitleRef[] = [];
  for (const r of results) {
    const kind: TmdbKind = r.movie ? 'movie' : 'tv';
    const id = (r.movie || r.show)?.ids?.tmdb;
    if (id && !refs.some((x) => x.kind === kind && x.id === id)) refs.push({ kind, id });
  }
  return refs;
}

/** Movies and series matching a text, searched by title, original title, translations and aliases. */
export function traktSearch(db: StoredDatabase, query: string): Promise<TitleRef[]> {
  return cached(`trakt:search:${query.toLowerCase()}`, HOUR, async () => {
    // Characters with a special meaning in Trakt's search, such as the colon in a title, must be escaped.
    const escaped = query.replace(/[\\+\-&|!(){}[\]^"~*?:/]/g, '\\$&');
    const res = await traktFetch(db, '/search/movie,show', { query: escaped, limit: 10 }, LOOKUP_TIMEOUT);
    return toTitleRefs((await res.json()) as TraktSearchResult[]);
  });
}

/** The title behind an IMDb id; an episode gives its series. */
export function traktFindByImdb(db: StoredDatabase, imdbId: string): Promise<TitleRef | null> {
  return cached(`trakt:imdb:${imdbId}`, 24 * HOUR, async () => {
    const res = await traktFetch(db, `/search/imdb/${imdbId}`, {}, LOOKUP_TIMEOUT);
    return toTitleRefs((await res.json()) as TraktSearchResult[])[0] ?? null;
  });
}

/**
 * TVDB id of a series TMDB has none for, which Sonarr needs to add it.
 * Undefined when Trakt is not set up, does not answer or does not know it either.
 */
export async function traktTvdbId(db: StoredDatabase, tmdbId: number): Promise<number | undefined> {
  if (!isTraktReady(db)) return undefined;
  try {
    return await cached(`trakt:tvdb:${tmdbId}`, 24 * HOUR, async () => {
      const res = await traktFetch(db, `/search/tmdb/${tmdbId}`, { type: 'show' }, LOOKUP_TIMEOUT);
      const results = (await res.json()) as TraktSearchResult[];
      return results.find((r) => r.show?.ids?.tmdb === tmdbId)?.show?.ids?.tvdb || undefined;
    });
  } catch (err) {
    console.warn(`Trakt: no TVDB id for TMDB series ${tmdbId}:`, err instanceof Error ? err.message : err);
    return undefined;
  }
}
