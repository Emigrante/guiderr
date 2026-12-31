import fs from 'node:fs';
import path from 'node:path';
import { decryptSecret } from './crypto.ts';
import { DATA_DIR } from './dataDir.ts';
import { HttpError, cached, fetchWithTimeout } from './http.ts';
import { isEndpointReady, type StoredDatabase } from './store.ts';
import { trSystem } from './i18n.ts';

/**
 * OMDb (omdbapi.com): the IMDb rating of a title, shown next to TMDB's. Optional; needs a free API key, which
 * allows 1,000 lookups a day, so the answers are kept in a file and also last through a restart.
 */
const OMDB_BASE = 'https://www.omdbapi.com/';
const DAY = 24 * 60 * 60 * 1000;
/** The rating is only an extra: it must not hold up the title window when OMDb is slow. */
const LOOKUP_TIMEOUT = 3000;
/** Breaking Bad, looked up to test the key. */
const TEST_ID = 'tt0903747';

interface OmdbTitle {
  /** "False" when the title is unknown or the key is refused; `Error` then says why. */
  Response?: string;
  Error?: string;
  /** "9.5", or "N/A" when the title has no rating yet. */
  imdbRating?: string;
}

export function isOmdbReady(db: StoredDatabase): boolean {
  return isEndpointReady(db.integrations.omdb, false);
}

async function omdbTitle(db: StoredDatabase, imdbId: string, timeoutMs?: number): Promise<OmdbTitle> {
  const apiKey = decryptSecret(db.integrations.omdb.secretEncrypted);
  if (!apiKey) throw new HttpError(trSystem('apiKeyMissing'), 400);
  const url = new URL(OMDB_BASE);
  url.searchParams.set('i', imdbId);
  url.searchParams.set('apikey', apiKey);
  const res = await fetchWithTimeout(url.toString(), {}, timeoutMs);
  if (res.status === 401) {
    // Both a wrong key and a used-up daily limit give 401; only the text tells them apart.
    const body = (await res.json().catch(() => ({}))) as OmdbTitle;
    throw new HttpError(trSystem(/limit/i.test(body.Error || '') ? 'omdbLimit' : 'omdbWrongKey'), 401);
  }
  if (!res.ok) throw new HttpError(trSystem('omdbHttp', { status: res.status }), res.status);
  return (await res.json()) as OmdbTitle;
}

export async function testOmdb(db: StoredDatabase): Promise<{ ok: boolean; message: string }> {
  try {
    const title = await omdbTitle(db, TEST_ID);
    if (title.Response !== 'True') return { ok: false, message: title.Error || trSystem('connectionError') };
    return { ok: true, message: trSystem('connectedTo', { name: 'OMDb' }) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : trSystem('connectionError') };
  }
}

/** Ratings already looked up, by IMDb id. `rating` is null for titles without one; `at` is when it was looked up. */
type SavedRatings = Record<string, { rating: number | null; at: number }>;

const RATINGS_PATH = path.join(DATA_DIR, 'imdb-ratings.json');
/** A rating shown on a poster may be this old. New titles soon get one, so "no rating" is asked again sooner. */
const POSTER_AGE = 7 * DAY;
/** Not looked at for this long: dropped from the file. */
const FORGET_AGE = 60 * DAY;
/** Lookups a day for posters. The rest of a free key's 1,000 is left for titles someone opens. */
const POSTER_LOOKUPS = 800;
/** Pause after OMDb has refused the key or the daily limit is used up. */
const REFUSED_PAUSE = 30 * 60 * 1000;

let saved: SavedRatings | null = null;
let writeTimer: NodeJS.Timeout | null = null;
let posterLookups = { day: '', count: 0 };
let refused = { key: '', until: 0 };

function savedRatings(): SavedRatings {
  if (!saved) {
    try {
      saved = JSON.parse(fs.readFileSync(RATINGS_PATH, 'utf8')) as SavedRatings;
    } catch {
      saved = {}; // no file yet, or a damaged one: the ratings are looked up again
    }
  }
  return saved;
}

/** Writes the file shortly after, so a page full of new ratings is written once. */
function saveRating(imdbId: string, rating: number | null): void {
  savedRatings()[imdbId] = { rating, at: Date.now() };
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    try {
      const recent = Object.entries(savedRatings()).filter(([, r]) => Date.now() - r.at < FORGET_AGE);
      saved = Object.fromEntries(recent);
      fs.writeFileSync(`${RATINGS_PATH}.tmp`, JSON.stringify(saved), 'utf8');
      fs.renameSync(`${RATINGS_PATH}.tmp`, RATINGS_PATH);
    } catch (err) {
      console.warn('OMDb: could not save the ratings:', err instanceof Error ? err.message : err);
    }
  }, 2000);
  writeTimer.unref();
}

/** May one more poster be looked up today? Counts it when it may. */
function takePosterLookup(): boolean {
  const day = new Date().toISOString().slice(0, 10);
  if (posterLookups.day !== day) posterLookups = { day, count: 0 };
  if (posterLookups.count >= POSTER_LOOKUPS) return false;
  posterLookups.count++;
  return true;
}

/**
 * The IMDb rating of a title. Undefined when OMDb is not set up, does not answer or has no rating for it.
 * An older rating is used when there is no new one to get. `poster` is for lists of titles, which use saved
 * ratings for longer and only a share of the daily lookups.
 */
export async function imdbRating(
  db: StoredDatabase,
  imdbId: string | undefined,
  { poster = false }: { poster?: boolean } = {}
): Promise<number | undefined> {
  if (!imdbId || !isOmdbReady(db)) return undefined;
  const known = savedRatings()[imdbId];
  const maxAge = poster && known?.rating ? POSTER_AGE : DAY;
  if (known && Date.now() - known.at < maxAge) return known.rating ?? undefined;
  const key = db.integrations.omdb.secretEncrypted || '';
  if (refused.key === key && Date.now() < refused.until) return known?.rating ?? undefined;
  try {
    // Kept for a moment only, so two people opening the same page share the lookup.
    return await cached(`omdb:rating:${imdbId}`, 60 * 1000, async () => {
      if (poster && !takePosterLookup()) return known?.rating ?? undefined;
      const rating = Number((await omdbTitle(db, imdbId, LOOKUP_TIMEOUT)).imdbRating);
      saveRating(imdbId, rating > 0 ? rating : null);
      return rating > 0 ? rating : undefined;
    });
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) refused = { key, until: Date.now() + REFUSED_PAUSE };
    console.warn(`OMDb: no rating for ${imdbId}:`, err instanceof Error ? err.message : err);
    return known?.rating ?? undefined;
  }
}
