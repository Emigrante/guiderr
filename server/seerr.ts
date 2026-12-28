import type { MediaRequest, MediaType, RequestStatus, SeerrImportResult, SeerrUserPreview, UserAccount } from '../src/types.ts';
import { findArrId, serviceFor } from './arr.ts';
import { cleanBaseUrl, fetchWithTimeout, HttpError, mapLimit } from './http.ts';
import { ALL_PERMISSIONS, UNLIMITED_QUOTA, isEndpointReady, type StoredDatabase } from './store.ts';
import { accountName } from './userName.ts';
import { getDetails, isTmdbReady } from './tmdb.ts';
import { trSystem } from './i18n.ts';
import { serverUserIdFor } from '../src/utils/mediaServer.ts';
import { addressCandidates, findAddress, type ContainerGuess, type HostEnv } from './docker.ts';

/**
 * One-off import of users and their request history from Seerr (Overseerr / Jellyseerr).
 * Nothing is stored about the Seerr server itself: URL and API key are sent with each call.
 */

export interface SeerrConnection {
  url: string;
  apiKey: string;
  /** Set by connectSeerr: url is the address to use. */
  resolved?: boolean;
  /** Other addresses connectSeerr tried without finding Seerr. */
  tried?: string[];
}

interface SeerrUser {
  id: number;
  email?: string;
  plexUsername?: string | null;
  /** Jellyseerr: the Jellyfin or Emby account (userType 3 or 4). */
  jellyfinUserId?: string | null;
  jellyfinUsername?: string | null;
  username?: string | null;
  displayName?: string;
  plexId?: number | null;
  /** 1 = Plex, 2 = local, 3 = Jellyfin, 4 = Emby. */
  userType?: number;
  requestCount?: number;
}

interface SeerrRequest {
  id: number;
  /** 1 pending, 2 approved, 3 declined, 4 failed, 5 completed. */
  status: number;
  is4k?: boolean;
  createdAt: string;
  updatedAt?: string;
  media?: {
    tmdbId?: number;
    tvdbId?: number | null;
    mediaType?: 'movie' | 'tv';
    /** 1 unknown, 2 pending, 3 processing, 4 partially available, 5 available. */
    status?: number;
    status4k?: number;
    mediaAddedAt?: string | null;
  };
  requestedBy?: { id: number };
  modifiedBy?: { id: number } | null;
  seasons?: Array<{ seasonNumber: number }>;
}

interface SeerrPage<T> {
  pageInfo?: { pages?: number; results?: number };
  results?: T[];
}

const PAGE_SIZE = 100;

/**
 * Status for "Seerr failed". Not 502: proxies in front of Guiderr (Cloudflare, Synology, custom error
 * pages) replace a 502 with their own page, and the explanation never reaches the admin.
 */
const SEERR_FAILED = 422;

/** Why a request did not reach Seerr at all, from the error Node's fetch gives. */
function networkReason(err: unknown): string {
  if (err instanceof Error && err.name === 'AbortError') return trSystem('seerrTimeout');
  const cause = err instanceof Error ? (err.cause as { code?: string; message?: string } | undefined) : undefined;
  return cause?.code || cause?.message || (err instanceof Error ? err.message : trSystem('connectionError'));
}

/** The Seerr address without a trailing slash, /api/v1 or a page path typed by mistake. */
export function seerrBaseUrl(url: string): string {
  let base = cleanBaseUrl(url);
  if (base && !/^https?:\/\//i.test(base)) base = `http://${base}`;
  return base.replace(/\/api\/v1(\/.*)?$/i, '').replace(/\/(login|settings|requests|users|discover)(\/.*)?$/i, '');
}

/** Seerr's own port inside its container. */
/** Usual Seerr container names; Seerr listens on 5055 inside its container. */
const SEERR_CONTAINERS: ContainerGuess[] = ['seerr', 'overseerr', 'jellyseerr'].map((name) => ({ name, port: '5055' }));

/** The addresses tried for a typed Seerr address (see addressCandidates). */
export function seerrCandidates(base: string, env?: HostEnv): string[] {
  return addressCandidates(base, SEERR_CONTAINERS, env);
}

/** Whether Seerr answers at this address (its status page needs no API key). */
async function isSeerrAt(base: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(`${base}/api/v1/status`, { headers: { Accept: 'application/json' } }, 5000);
    if (!res.ok) return false;
    const data = (await res.json()) as { version?: unknown };
    return typeof data.version === 'string';
  } catch {
    return false;
  }
}

/**
 * Works out which address reaches Seerr from where Guiderr runs (see findAddress). The result's url
 * is the address that answered; when none did, it is the typed one and `tried` lists the others.
 */
export async function connectSeerr(conn: SeerrConnection): Promise<SeerrConnection> {
  if (conn.resolved) return conn;
  const base = seerrBaseUrl(conn.url);
  if (!base) throw new HttpError(trSystem('urlMissing'), 400);
  if (!conn.apiKey.trim()) throw new HttpError(trSystem('apiKeyMissing'), 400);
  const { base: url, tried } = await findAddress(`seerr|${base}`, base, SEERR_CONTAINERS, isSeerrAt);
  return { ...conn, url, resolved: true, ...(tried.length ? { tried } : {}) };
}

async function seerrFetch<T>(input: SeerrConnection, path: string): Promise<T> {
  const conn = await connectSeerr(input);
  const base = conn.url;
  const fail = (message: string) =>
    new HttpError(
      conn.tried?.length ? `${message} ${trSystem('alsoTried', { list: conn.tried.join(', ') })}` : message,
      SEERR_FAILED
    );
  let res: Response;
  try {
    res = await fetchWithTimeout(`${base}/api/v1${path}`, {
      headers: { Accept: 'application/json', 'X-Api-Key': conn.apiKey.trim() },
    }, 20000);
  } catch (err) {
    throw fail(trSystem('seerrUnreachable', { url: base, reason: networkReason(err) }));
  }
  if (res.status === 401 || res.status === 403) throw new HttpError(`Seerr: ${trSystem('wrongApiKey')}`, SEERR_FAILED);
  // A web page instead of the API: wrong address, or a login page from a proxy in front of Seerr.
  const notApi = () => fail(trSystem('seerrNotApi', { url: base }));
  if (res.status === 404) throw notApi();
  if (!res.ok) throw new HttpError(`Seerr: HTTP ${res.status}`, SEERR_FAILED);
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw notApi();
  }
}

/** Fetches every page of a Seerr list endpoint. */
async function fetchAll<T>(conn: SeerrConnection, path: string): Promise<T[]> {
  const all: T[] = [];
  const sep = path.includes('?') ? '&' : '?';
  for (let page = 0; page < 1000; page++) {
    const data = await seerrFetch<SeerrPage<T>>(conn, `${path}${sep}take=${PAGE_SIZE}&skip=${page * PAGE_SIZE}`);
    const results = data.results || [];
    all.push(...results);
    const pages = data.pageInfo?.pages;
    if (results.length < PAGE_SIZE || (pages !== undefined && page + 1 >= pages)) break;
  }
  return all;
}

function seerrName(u: SeerrUser): string {
  return (u.plexUsername || u.jellyfinUsername || u.username || u.displayName || u.email || `seerr_user_${u.id}`).trim();
}

/**
 * The Seerr user's account on this installation's media server, as Guiderr writes it (plex-…, jellyfin-…,
 * emby-…), or null when they have none and so can not sign in here. Jellyseerr keeps Emby ids in
 * jellyfinUserId too, and tells them apart with userType.
 */
function serverUserIdOf(db: StoredDatabase, u: SeerrUser): string | null {
  const media = db.mediaServer || 'plex';
  if (media === 'plex') return u.plexId ? serverUserIdFor('plex', u.plexId) : null;
  if (!u.jellyfinUserId) return null;
  if (u.userType === 3 && media !== 'jellyfin') return null;
  if (u.userType === 4 && media !== 'emby') return null;
  return serverUserIdFor(media, u.jellyfinUserId);
}

/** The Guiderr user that already belongs to this Seerr user, if any (same server account, else same name or e-mail). */
function findExistingUser(db: StoredDatabase, u: SeerrUser): UserAccount | undefined {
  const serverUserId = serverUserIdOf(db, u);
  const name = seerrName(u).toLowerCase();
  const email = (u.email || '').trim().toLowerCase();
  return (
    db.users.find((x) => x.seerrUserId === u.id) ||
    (serverUserId ? db.users.find((x) => x.serverUserId === serverUserId) : undefined) ||
    db.users.find((x) => accountName(x).toLowerCase() === name) ||
    (email ? db.users.find((x) => x.email && x.email.toLowerCase() === email) : undefined)
  );
}


export async function previewSeerrUsers(db: StoredDatabase, input: SeerrConnection): Promise<SeerrUserPreview[]> {
  const conn = await connectSeerr(input);
  const [users, requests] = await Promise.all([
    fetchAll<SeerrUser>(conn, '/user'),
    fetchAll<SeerrRequest>(conn, '/request?filter=all&sort=added'),
  ]);
  const imported = new Set(db.requests.filter((r) => r.seerrId).map((r) => r.seerrId));
  const counts = new Map<number, { total: number; imported: number }>();
  for (const r of requests) {
    const by = r.requestedBy?.id;
    if (!by) continue;
    const c = counts.get(by) || { total: 0, imported: 0 };
    c.total++;
    if (imported.has(r.id)) c.imported++;
    counts.set(by, c);
  }
  return users
    .map((u) => {
      const existing = findExistingUser(db, u);
      const c = counts.get(u.id) || { total: u.requestCount || 0, imported: 0 };
      return {
        seerrId: u.id,
        username: seerrName(u),
        email: u.email || '',
        serverUser: serverUserIdOf(db, u) !== null,
        requestCount: c.total,
        importedCount: c.imported,
        existingUserId: existing?.id ?? null,
        existingUsername: existing?.username ?? null,
      };
    })
    .sort((a, b) => a.username.localeCompare(b.username));
}

function mapStatus(r: SeerrRequest): RequestStatus {
  if (r.status === 1) return 'pending';
  if (r.status === 3) return 'declined';
  if (r.status === 4) return 'failed';
  if (r.status === 5) return 'available';
  const mediaStatus = r.is4k ? r.media?.status4k : r.media?.status;
  return mediaStatus === 5 ? 'available' : 'approved';
}

interface TitleInfo {
  title: string;
  year?: number;
  posterUrl?: string;
  tvdbId?: number;
}

/** Title, year and poster: from Guiderr's own TMDB key when set up, else through Seerr (which proxies TMDB). */
async function titleInfo(db: StoredDatabase, conn: SeerrConnection, type: MediaType, tmdbId: number): Promise<TitleInfo | null> {
  if (isTmdbReady(db)) {
    try {
      const d = await getDetails(db, type, tmdbId, db.settings.defaultLanguage);
      return { title: d.title, year: d.year, posterUrl: d.posterUrl, tvdbId: d.tvdbId };
    } catch {
      // fall back to Seerr
    }
  }
  try {
    const d = await seerrFetch<{
      title?: string;
      name?: string;
      releaseDate?: string;
      firstAirDate?: string;
      posterPath?: string | null;
      externalIds?: { tvdbId?: number | null };
    }>(conn, `/${type === 'movie' ? 'movie' : 'tv'}/${tmdbId}`);
    const date = d.releaseDate || d.firstAirDate;
    return {
      title: d.title || d.name || String(tmdbId),
      year: date ? Number(date.slice(0, 4)) : undefined,
      posterUrl: d.posterPath ? `https://image.tmdb.org/t/p/w342${d.posterPath}` : undefined,
      tvdbId: d.externalIds?.tvdbId || undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Imports the chosen Seerr users and all their requests. Users that already exist in Guiderr keep their
 * settings and get the history added; requests that were imported before are skipped.
 */
export async function importFromSeerr(
  db: StoredDatabase,
  input: SeerrConnection,
  seerrUserIds: number[]
): Promise<SeerrImportResult> {
  const conn = await connectSeerr(input);
  const wanted = new Set(seerrUserIds);
  const [users, requests] = await Promise.all([
    fetchAll<SeerrUser>(conn, '/user'),
    fetchAll<SeerrRequest>(conn, '/request?filter=all&sort=added'),
  ]);
  const result: SeerrImportResult = { usersCreated: 0, usersLinked: 0, requestsImported: 0, requestsSkipped: 0 };
  // Users first, so the requests can point to them.
  const userBySeerrId = new Map<number, UserAccount>();
  for (const u of users) {
    const serverUserId = serverUserIdOf(db, u);
    if (!wanted.has(u.id) || !serverUserId) continue;
    let user = findExistingUser(db, u);
    if (user) {
      result.usersLinked++;
    } else {
      const isOwner = db.ownerUserId === serverUserId;
      const username = seerrName(u);
      user = {
        id: `usr-seerr-${u.id}-${Date.now().toString(36)}`,
        serverUserId,
        username,
        email: u.email || '',
        avatarInitials: username.slice(0, 2).toUpperCase(),
        role: isOwner ? 'admin' : 'user',
        hasServerAccess: true,
        language: null,
        movieQuota: { ...(isOwner ? UNLIMITED_QUOTA : db.settings.defaultMovieQuota) },
        tvQuota: { ...(isOwner ? UNLIMITED_QUOTA : db.settings.defaultTvQuota) },
        permissions: { ...(isOwner ? ALL_PERMISSIONS : db.settings.defaultPermissions) },
        movieQuotaUsed: 0,
        tvQuotaUsed: 0,
        // Has not signed in to Guiderr yet.
        lastLoginAt: '',
      };
      db.users.push(user);
      result.usersCreated++;
    }
    user.seerrUserId = u.id;
    userBySeerrId.set(u.id, user);
  }

  const already = new Set(db.requests.filter((r) => r.seerrId).map((r) => r.seerrId));
  const todo = requests.filter((r) => {
    if (!r.requestedBy || !userBySeerrId.has(r.requestedBy.id)) return false;
    if (already.has(r.id) || !r.media?.tmdbId || (r.media.mediaType !== 'movie' && r.media.mediaType !== 'tv')) {
      result.requestsSkipped++;
      return false;
    }
    return true;
  });

  const imported = await mapLimit(todo, 4, async (r): Promise<MediaRequest | null> => {
    const mediaType: MediaType = r.media!.mediaType === 'movie' ? 'movie' : 'series';
    const tmdbId = r.media!.tmdbId!;
    const info = await titleInfo(db, conn, mediaType, tmdbId);
    if (!info) return null;
    const user = userBySeerrId.get(r.requestedBy!.id)!;
    const status = mapStatus(r);
    const is4k = Boolean(r.is4k);
    const updatedAt = r.updatedAt || r.createdAt;
    const record: MediaRequest = {
      id: `req-seerr-${r.id}`,
      seerrId: r.id,
      tmdbId,
      tvdbId: r.media!.tvdbId || info.tvdbId,
      mediaType,
      mediaTitle: info.title,
      year: info.year || new Date(r.createdAt).getFullYear(),
      posterUrl: info.posterUrl,
      userId: user.id,
      username: user.username,
      status,
      is4k,
      requestedSeasons: mediaType === 'series' ? (r.seasons || []).map((s) => s.seasonNumber).filter((n) => n > 0) : undefined,
      createdAt: r.createdAt,
      updatedAt,
      approvedAt: status === 'approved' || status === 'available' ? updatedAt : null,
      availableAt: status === 'available' ? r.media?.mediaAddedAt || updatedAt : null,
    };
    // Approved but not downloaded yet: find it in Sonarr/Radarr so Guiderr can mark it available later.
    if (status === 'approved') {
      const service = serviceFor(mediaType === 'movie' ? 'radarr' : 'sonarr', is4k);
      if (isEndpointReady(db.integrations[service])) {
        record.arrId = (await findArrId(db, service, mediaType, tmdbId, record.tvdbId).catch(() => null)) ?? undefined;
      }
    }
    return record;
  });

  for (const record of imported) {
    if (!record) {
      result.requestsSkipped++;
      continue;
    }
    db.requests.push(record);
    result.requestsImported++;
  }
  // Newest first, as the app lists them.
  db.requests.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  return result;
}
