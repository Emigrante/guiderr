import { decryptSecret } from './crypto.ts';
import { HttpError, cached, fetchWithTimeout } from './http.ts';
import { isEndpointReady, type StoredDatabase } from './store.ts';
import { trSystem } from './i18n.ts';

/**
 * OMDb (omdbapi.com): the IMDb rating of a title, shown next to TMDB's. Optional; needs a free API key, which
 * allows 1,000 lookups a day, so only titles someone opens are looked up and the answer is kept for a day.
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

/** The IMDb rating of a title. Undefined when OMDb is not set up, does not answer or has no rating for it. */
export async function imdbRating(db: StoredDatabase, imdbId: string | undefined): Promise<number | undefined> {
  if (!imdbId || !isOmdbReady(db)) return undefined;
  try {
    return await cached(`omdb:rating:${imdbId}`, DAY, async () => {
      const rating = Number((await omdbTitle(db, imdbId, LOOKUP_TIMEOUT)).imdbRating);
      return rating > 0 ? rating : undefined;
    });
  } catch (err) {
    console.warn(`OMDb: no rating for ${imdbId}:`, err instanceof Error ? err.message : err);
    return undefined;
  }
}
