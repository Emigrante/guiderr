import dns from 'node:dns';

/** Extra attempts when a connection is broken off, and the pause before each. */
const RETRIES = 2;
const RETRY_PAUSE_MS = 200;
/** The other side (or something on the way) cut the connection; unlike "refused", it may well work the next time. */
const BROKEN_CONNECTION = ['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET'];

/**
 * fetch that tries again when the connection is broken off. Only for requests that just read: one that changes
 * something may have been carried out before the connection broke, and must not be done twice.
 */
async function fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
  const readsOnly = ['GET', 'HEAD'].includes((init.method || 'GET').toUpperCase());
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(url, init);
    } catch (err) {
      const code = ((err as Error).cause as { code?: string } | undefined)?.code || '';
      if (!BROKEN_CONNECTION.includes(code)) throw err;
      // On some networks IPv6 connects but is then cut off, time after time. Node only falls back to IPv4 when it
      // cannot connect at all, so from now on IPv4 is tried first. Addresses with only IPv6 still work.
      if (dns.getDefaultResultOrder() !== 'ipv4first') {
        dns.setDefaultResultOrder('ipv4first');
        console.warn(`[net] Connection to ${new URL(url).host} was broken off (${code}); trying IPv4 first from now on.`);
      }
      if (!readsOnly || attempt >= RETRIES) throw err;
      await new Promise((resolve) => setTimeout(resolve, RETRY_PAUSE_MS));
    }
  }
}

/** The time limit covers all attempts together. */
export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchWithRetry(url, { ...init, signal: controller.signal });
  } catch (err) {
    // Node only says "fetch failed": add why (ENOTFOUND, ECONNREFUSED …) and where, so the admin can act on it.
    if (!(err instanceof Error)) throw err;
    let host = url;
    try {
      host = new URL(url).host;
    } catch {
      // keep the raw address
    }
    const code = (err.cause as { code?: string } | undefined)?.code;
    const message =
      err.name === 'AbortError'
        ? `no answer within ${Math.round(timeoutMs / 1000)} s (${host})`
        : `${err.message} (${code ? `${code}, ` : ''}${host})`;
    // A new error: an AbortError (DOMException) does not let its message be changed.
    const described = new Error(message, { cause: err.cause ?? err });
    described.name = err.name;
    throw described;
  } finally {
    clearTimeout(timer);
  }
}

export function cleanBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

// No TypeScript parameter properties here: production runs `node server.ts`, which only strips types.
export class HttpError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Small in-memory TTL cache with de-duplication of concurrent lookups. */
const cache = new Map<string, { expires: number; value: Promise<unknown> }>();

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expires > now) return hit.value as Promise<T>;
  const value = load();
  cache.set(key, { expires: now + ttlMs, value });
  // Failed lookups should not be cached.
  value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key);
  });
  return value;
}

export function clearCache(prefix?: string): void {
  if (!prefix) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}

/** Runs `fn` over `items` with at most `limit` in flight at once. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}
