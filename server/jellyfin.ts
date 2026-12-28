import crypto from 'node:crypto';
import type { JellyfinLikeType } from '../src/types.ts';
import { MEDIA_SERVER_NAMES, serverUserIdFor } from '../src/utils/mediaServer.ts';
import { decryptSecret } from './crypto.ts';
import { cleanBaseUrl, fetchWithTimeout } from './http.ts';
import { trSystem, type MessageKey } from './i18n.ts';
import type { LibraryTitle } from './mediaLinks.ts';
import type { StoredDatabase } from './store.ts';
import { APP_INFO } from './version.ts';

/**
 * Jellyfin and Emby. Jellyfin started as a fork of Emby, so the API is the same for what Guiderr needs:
 * public server info, sign-in with username and password, the signed-in user's rights, a library scan
 * and (Jellyfin only) Quick Connect. They differ in how the client identifies itself and in Emby's
 * /emby path prefix.
 */

/**
 * A failure the person signing in should see (wrong password, server not reachable …), not a bug.
 * It carries the message key, so the route can answer in the language of the person signing in.
 */
export class MediaServerError extends Error {
  readonly code: 'unreachable' | 'credentials' | 'notAdmin' | 'quickConnectDisabled' | 'expired' | 'failed';
  readonly key: MessageKey;
  readonly vars: Record<string, string>;

  constructor(code: MediaServerError['code'], key: MessageKey, vars: Record<string, string>) {
    super(trSystem(key, vars));
    this.code = code;
    this.key = key;
    this.vars = vars;
  }
}

function fail(
  type: JellyfinLikeType,
  code: MediaServerError['code'],
  key: MessageKey,
  vars: Record<string, string> = {}
): MediaServerError {
  return new MediaServerError(code, key, { media: MEDIA_SERVER_NAMES[type], ...vars });
}

export interface MediaServerInfo {
  name: string;
  version: string;
  /** The server's own id, the same whatever address it is reached on. */
  id: string;
}

export interface MediaServerSignIn {
  serverUserId: string;
  username: string;
  isAdmin: boolean;
  token: string;
  serverId: string;
}

interface AuthenticationResult {
  User?: { Id?: string; Name?: string; Policy?: { IsAdministrator?: boolean; IsDisabled?: boolean } };
  AccessToken?: string;
  ServerId?: string;
}

/** The address of the API: Emby serves it under /emby; a /emby the admin typed is not doubled. */
function apiBase(type: JellyfinLikeType, url: string): string {
  const base = cleanBaseUrl(url).replace(/\/emby$/i, '');
  return type === 'emby' ? `${base}/emby` : base;
}

/**
 * This installation's device id on the media server. The server connection and the sign-ins use their
 * own, because the server ends a user's older session on the same device when they sign in again.
 */
export function deviceId(db: StoredDatabase, type: JellyfinLikeType, purpose: 'server' | 'login'): string {
  const extra = db.integrations[type].extra;
  if (!extra.deviceId) extra.deviceId = `guiderr-${crypto.randomUUID()}`;
  return `${extra.deviceId}-${purpose}`;
}

/** How Guiderr introduces itself to the server, with a token when it has one. */
function headers(type: JellyfinLikeType, device: string, token?: string): Record<string, string> {
  const client = `Client="Guiderr", Device="Guiderr", DeviceId="${device}", Version="${APP_INFO.version || '2.0.0'}"`;
  if (type === 'emby') {
    return {
      Accept: 'application/json',
      'X-Emby-Authorization': `Emby UserId="", ${client}`,
      ...(token ? { 'X-Emby-Token': token } : {}),
    };
  }
  return {
    Accept: 'application/json',
    Authorization: `MediaBrowser ${client}${token ? `, Token="${token}"` : ''}`,
  };
}

async function call(
  type: JellyfinLikeType,
  url: string,
  path: string,
  init: { method?: string; device: string; token?: string; body?: unknown; timeoutMs?: number }
): Promise<Response> {
  const base = apiBase(type, url);
  if (!/^https?:\/\/[^/]/i.test(base)) throw fail(type, 'unreachable', 'mediaServerUnreachable', { url });
  try {
    return await fetchWithTimeout(`${base}${path}`, {
      method: init.method || 'GET',
      headers: {
        ...headers(type, init.device, init.token),
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    }, init.timeoutMs);
  } catch {
    throw fail(type, 'unreachable', 'mediaServerUnreachable', { url });
  }
}

/** Name, version and id of the server, without signing in. Also tells whether the address is right. */
export async function publicServerInfo(type: JellyfinLikeType, url: string): Promise<MediaServerInfo> {
  const res = await call(type, url, '/System/Info/Public', { device: 'guiderr-probe' });
  const data = res.ok
    ? ((await res.json().catch(() => null)) as { ServerName?: string; Version?: string; Id?: string } | null)
    : null;
  if (!data?.Id) throw fail(type, 'unreachable', 'mediaServerUnreachable', { url });
  return { name: data.ServerName || MEDIA_SERVER_NAMES[type], version: data.Version || '', id: data.Id };
}

function toSignIn(type: JellyfinLikeType, data: AuthenticationResult): MediaServerSignIn {
  const user = data.User;
  if (!user?.Id || !data.AccessToken) throw fail(type, 'failed', 'mediaSignInFailed', { detail: 'no token' });
  if (user.Policy?.IsDisabled) throw fail(type, 'credentials', 'mediaWrongCredentials');
  return {
    serverUserId: serverUserIdFor(type, user.Id),
    username: user.Name || user.Id,
    isAdmin: Boolean(user.Policy?.IsAdministrator),
    token: data.AccessToken,
    serverId: data.ServerId || '',
  };
}

/** Signs in with username and password. Throws MediaServerError('credentials') when they are wrong. */
export async function signIn(
  type: JellyfinLikeType,
  url: string,
  username: string,
  password: string,
  device: string
): Promise<MediaServerSignIn> {
  const res = await call(type, url, '/Users/AuthenticateByName', {
    method: 'POST',
    device,
    body: { Username: username, Pw: password },
  });
  if (res.status === 401 || res.status === 403) throw fail(type, 'credentials', 'mediaWrongCredentials');
  if (!res.ok) throw fail(type, 'failed', 'mediaSignInFailed', { detail: `HTTP ${res.status}` });
  return toSignIn(type, (await res.json()) as AuthenticationResult);
}

/** Ends a session Guiderr only needed to check who someone is, so it does not stay in the server's device list. */
export async function signOut(type: JellyfinLikeType, url: string, token: string, device: string): Promise<void> {
  await call(type, url, '/Sessions/Logout', { method: 'POST', device, token }).catch(() => undefined);
}

// --- Quick Connect (Jellyfin) ---

/** Starts Quick Connect: the code is shown to the user, who approves it in a Jellyfin app where they are signed in. */
export async function quickConnectStart(url: string, device: string): Promise<{ secret: string; code: string }> {
  const enabled = await call('jellyfin', url, '/QuickConnect/Enabled', { device });
  if (enabled.ok && (await enabled.json().catch(() => true)) === false) {
    throw fail('jellyfin', 'quickConnectDisabled', 'quickConnectDisabled');
  }
  // POST since Jellyfin 10.9, GET before.
  let res = await call('jellyfin', url, '/QuickConnect/Initiate', { method: 'POST', device });
  if (res.status === 404 || res.status === 405) res = await call('jellyfin', url, '/QuickConnect/Initiate', { device });
  if (res.status === 401 || res.status === 403) throw fail('jellyfin', 'quickConnectDisabled', 'quickConnectDisabled');
  if (!res.ok) throw fail('jellyfin', 'failed', 'mediaSignInFailed', { detail: `HTTP ${res.status}` });
  const data = (await res.json()) as { Secret?: string; Code?: string };
  if (!data.Secret || !data.Code) throw fail('jellyfin', 'failed', 'mediaSignInFailed', { detail: 'no code' });
  return { secret: data.Secret, code: data.Code };
}

/** null while the code is not yet approved; the signed-in user once it is. */
export async function quickConnectPoll(url: string, secret: string, device: string): Promise<MediaServerSignIn | null> {
  const state = await call('jellyfin', url, `/QuickConnect/Connect?Secret=${encodeURIComponent(secret)}`, { device });
  if (state.status === 404) throw fail('jellyfin', 'expired', 'quickConnectExpired');
  if (!state.ok) throw fail('jellyfin', 'failed', 'mediaSignInFailed', { detail: `HTTP ${state.status}` });
  const { Authenticated } = (await state.json()) as { Authenticated?: boolean };
  if (!Authenticated) return null;
  const res = await call('jellyfin', url, '/Users/AuthenticateWithQuickConnect', {
    method: 'POST',
    device,
    body: { Secret: secret },
  });
  if (!res.ok) throw fail('jellyfin', 'failed', 'mediaSignInFailed', { detail: `HTTP ${res.status}` });
  return toSignIn('jellyfin', (await res.json()) as AuthenticationResult);
}

// --- The server connection the admin set up ---

function connection(db: StoredDatabase, type: JellyfinLikeType): { url: string; token: string } {
  const ep = db.integrations[type];
  return { url: ep.url, token: decryptSecret(ep.secretEncrypted) };
}

/** Checks the address and the API key (or token): "Connected to Jellyfin 10.10.7 (Home)". */
export async function testJellyfinLike(db: StoredDatabase, type: JellyfinLikeType): Promise<{ ok: boolean; message: string }> {
  const { url, token } = connection(db, type);
  if (!cleanBaseUrl(url)) return { ok: false, message: trSystem('urlMissing') };
  if (!token) return { ok: false, message: trSystem('apiKeyMissing') };
  try {
    const res = await call(type, url, '/System/Info', { device: deviceId(db, type, 'server'), token });
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: trSystem('mediaApiKeyRejected', { media: MEDIA_SERVER_NAMES[type] }) };
    }
    if (!res.ok) return { ok: false, message: `HTTP ${res.status}` };
    const data = (await res.json()) as { ServerName?: string; Version?: string; Id?: string };
    if (data.Id) db.integrations[type].extra.serverId = data.Id;
    const name = `${MEDIA_SERVER_NAMES[type]} ${data.Version || ''}`.trim();
    return { ok: true, message: trSystem('connectedTo', { name: data.ServerName ? `${name} (${data.ServerName})` : name }) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : trSystem('connectionError') };
  }
}

/** Every movie and series in the server's library, with the ids other services know them by. */
export async function jellyfinLikeTitles(
  db: StoredDatabase,
  type: JellyfinLikeType,
  timeoutMs: number
): Promise<{ serverId: string; version: string; titles: LibraryTitle[] }> {
  const { url, token } = connection(db, type);
  const query =
    'Recursive=true&IncludeItemTypes=Movie,Series&Fields=ProviderIds&EnableImages=false&EnableUserData=false' +
    '&EnableTotalRecordCount=false&CollapseBoxSetItems=false';
  const [info, res] = await Promise.all([
    publicServerInfo(type, url),
    call(type, url, `/Items?${query}`, { device: deviceId(db, type, 'server'), token, timeoutMs }),
  ]);
  if (!res.ok) throw new Error(`HTTP ${res.status} (/Items)`);
  const { Items } = (await res.json()) as { Items?: Array<{ Id: string; Type: string; ProviderIds?: Record<string, string> }> };
  const titles = (Items || []).map((item): LibraryTitle => {
    // The names are written differently from one version and plugin to another: Tmdb, TMDB …
    const ids = Object.fromEntries(Object.entries(item.ProviderIds || {}).map(([name, id]) => [name.toLowerCase(), id]));
    return { type: item.Type === 'Movie' ? 'movie' : 'series', id: item.Id, tmdbId: ids.tmdb, tvdbId: ids.tvdb };
  });
  return { serverId: info.id, version: info.version, titles };
}

/** Asks the server to scan its libraries, so a title whose files were deleted disappears. */
export async function refreshJellyfinLikeLibraries(db: StoredDatabase, type: JellyfinLikeType): Promise<boolean> {
  const { url, token } = connection(db, type);
  if (!cleanBaseUrl(url) || !token) return false;
  try {
    const res = await call(type, url, '/Library/Refresh', { method: 'POST', device: deviceId(db, type, 'server'), token });
    return res.ok;
  } catch {
    return false;
  }
}
