import crypto from 'node:crypto';
import type { ArrServiceKey, MediaRequest, ServiceKey, UserAccount } from '../src/types.ts';
import { arrKind, isRequestComplete, serviceFor, testArr } from './arr.ts';
import { decryptSecret, encryptSecret } from './crypto.ts';
import { sendRequestEmail } from './email.ts';
import { cleanBaseUrl, clearCache, fetchWithTimeout } from './http.ts';
import { ARR_SERVICES, appendLog, isEndpointReady, type StoredDatabase, type StoredPlexServer } from './store.ts';
import { testTmdb } from './tmdb.ts';
import { testTrakt } from './trakt.ts';
import { testOmdb } from './omdb.ts';
import { refreshJellyfinLikeLibraries, testJellyfinLike } from './jellyfin.ts';
import { forgetLibrary } from './mediaLinks.ts';
import { tr, trSystem } from './i18n.ts';

const PLEX_PRODUCT = 'Guiderr';

function getPlexClientId(db: StoredDatabase): string {
  const configured = String(db.integrations.plex.extra?.clientId || '').trim();
  if (configured) return configured;
  const envId = String(process.env.PLEX_CLIENT_ID || '').trim();
  if (envId) return envId;
  const generated = crypto.randomUUID();
  db.integrations.plex.extra.clientId = generated;
  return generated;
}

export async function createPlexAuthPin(
  db: StoredDatabase
): Promise<{ pinId: number; code: string; authUrl: string }> {
  const clientId = getPlexClientId(db);
  const res = await fetchWithTimeout('https://plex.tv/api/v2/pins?strong=true', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'X-Plex-Product': PLEX_PRODUCT,
      'X-Plex-Client-Identifier': clientId,
      'X-Plex-Version': '1.0.0',
      'X-Plex-Platform': 'Web',
    },
  });
  if (!res.ok) {
    throw new Error(`Plex PIN request failed (${res.status})`);
  }
  const data = (await res.json()) as { id: number; code: string };
  const params = new URLSearchParams({
    clientID: clientId,
    code: data.code,
    'context[device][product]': PLEX_PRODUCT,
  });
  return {
    pinId: data.id,
    code: data.code,
    authUrl: `https://app.plex.tv/auth#?${params.toString()}`,
  };
}

export async function pollPlexAuthPin(
  pinId: number,
  db: StoredDatabase
): Promise<{
  authenticated: boolean;
  user?: {
    serverUserId: string;
    username: string;
    email: string;
    hasServerAccess: boolean;
  };
  discoveredServers?: StoredPlexServer[];
}> {
  const clientId = getPlexClientId(db);
  const pinRes = await fetchWithTimeout(`https://plex.tv/api/v2/pins/${pinId}`, {
    headers: {
      Accept: 'application/json',
      'X-Plex-Client-Identifier': clientId,
    },
  });
  if (!pinRes.ok) {
    throw new Error(`Plex PIN poll failed (${pinRes.status})`);
  }
  const pinData = (await pinRes.json()) as { authToken?: string | null };
  if (!pinData.authToken) {
    return { authenticated: false };
  }

  const userRes = await fetchWithTimeout('https://plex.tv/api/v2/user', {
    headers: {
      Accept: 'application/json',
      'X-Plex-Token': pinData.authToken,
      'X-Plex-Client-Identifier': clientId,
    },
  });
  if (!userRes.ok) {
    throw new Error(`Plex user profile fetch failed (${userRes.status})`);
  }
  const plexUser = (await userRes.json()) as {
    id: number;
    username?: string;
    title?: string;
    email?: string;
  };

  let hasServerAccess = true;
  let discoveredServers: StoredPlexServer[] = [];

  try {
    const resourcesRes = await fetchWithTimeout('https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1', {
      headers: {
        Accept: 'application/json',
        'X-Plex-Token': pinData.authToken,
        'X-Plex-Client-Identifier': clientId,
      },
    });
    if (resourcesRes.ok) {
      const resources = (await resourcesRes.json()) as Array<{
        name: string;
        clientIdentifier: string;
        provides: string;
        owned: boolean;
        accessToken?: string;
        connections?: Array<{ uri: string; local: boolean; relay: boolean }>;
      }>;
      const serverResources = resources.filter((r) => r.provides?.includes('server'));
      discoveredServers = serverResources.map((r) => ({
        name: r.name,
        machineIdentifier: r.clientIdentifier,
        owned: Boolean(r.owned),
        connections: (r.connections || []).map((c) => ({
          uri: c.uri,
          local: Boolean(c.local),
          relay: Boolean(c.relay),
        })),
        accessTokenEncrypted: r.accessToken ? encryptSecret(r.accessToken) : undefined,
      }));

      const configuredMachineId = String(db.integrations.plex.extra?.machineIdentifier || '').trim();
      if (configuredMachineId && db.ownerUserId && db.ownerUserId !== `plex-${plexUser.id}`) {
        hasServerAccess = serverResources.some((r) => r.clientIdentifier === configuredMachineId);
      }
    }
  } catch {
    if (String(db.integrations.plex.extra?.machineIdentifier || '').trim() && db.ownerUserId) {
      hasServerAccess = false;
    }
  }

  return {
    authenticated: true,
    user: {
      serverUserId: `plex-${plexUser.id}`,
      username: plexUser.username || plexUser.title || `plex_user_${plexUser.id}`,
      email: plexUser.email || '',
      hasServerAccess,
    },
    discoveredServers,
  };
}

async function testPlex(db: StoredDatabase): Promise<{ ok: boolean; message: string }> {
  const endpoint = db.integrations.plex;
  const baseUrl = cleanBaseUrl(endpoint.url);
  const token = decryptSecret(endpoint.secretEncrypted);
  if (!baseUrl) return { ok: false, message: trSystem('urlMissing') };
  try {
    const res = await fetchWithTimeout(`${baseUrl}/identity`, {
      headers: {
        Accept: 'application/json',
        'X-Plex-Client-Identifier': getPlexClientId(db),
        ...(token ? { 'X-Plex-Token': token } : {}),
      },
    });
    if (!res.ok) return { ok: false, message: `HTTP ${res.status}` };
    const data = (await res.json()) as { MediaContainer?: { machineIdentifier?: string; version?: string } };
    const machineId = data.MediaContainer?.machineIdentifier;
    if (machineId) endpoint.extra.machineIdentifier = machineId;
    return { ok: true, message: trSystem('connectedTo', { name: `Plex ${data.MediaContainer?.version || ''}`.trim() }) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : trSystem('connectionError') };
  }
}

export async function testServiceConnection(service: ServiceKey, db: StoredDatabase): Promise<{ ok: boolean; message: string }> {
  if (service === 'plex') return testPlex(db);
  if (service === 'jellyfin' || service === 'emby') return testJellyfinLike(db, service);
  if (service === 'tmdb') {
    if (!decryptSecret(db.integrations.tmdb.secretEncrypted)) return { ok: false, message: trSystem('apiKeyMissing') };
    return testTmdb(db);
  }
  if (service === 'trakt') {
    if (!decryptSecret(db.integrations.trakt.secretEncrypted)) return { ok: false, message: trSystem('apiKeyMissing') };
    return testTrakt(db);
  }
  if (service === 'omdb') {
    if (!decryptSecret(db.integrations.omdb.secretEncrypted)) return { ok: false, message: trSystem('apiKeyMissing') };
    return testOmdb(db);
  }
  const ep = db.integrations[service];
  if (!ep.url.trim()) return { ok: false, message: trSystem('urlMissing') };
  if (!decryptSecret(ep.secretEncrypted)) return { ok: false, message: trSystem('apiKeyMissing') };
  return testArr(db, service);
}

export async function dispatchNtfyNotification(
  db: StoredDatabase,
  title: string,
  message: string,
  priority: 'default' | 'high' = 'default'
): Promise<boolean> {
  const ntfyUrl = cleanBaseUrl(db.integrations.notifications.ntfyUrl);
  const topic = db.integrations.notifications.ntfyTopic.trim();
  if (!ntfyUrl || !topic) return false;

  try {
    const res = await fetchWithTimeout(
      `${ntfyUrl}/${encodeURIComponent(topic)}`,
      {
        method: 'POST',
        headers: {
          Title: title,
          Priority: priority,
          Tags: 'clapper,bell',
        },
        body: message,
      },
      5000
    );
    if (res.ok) {
      appendLog(db, 'info', 'ntfy', `Dispatched push notification to ${ntfyUrl}/${topic}: ${title}`);
      return true;
    }
    appendLog(db, 'warn', 'ntfy', `ntfy returned HTTP ${res.status} for topic ${topic}`);
    return false;
  } catch (err) {
    appendLog(db, 'warn', 'ntfy', `ntfy delivery failed: ${err instanceof Error ? err.message : 'network error'}`);
    return false;
  }
}

export function requestMediaId(req: Pick<MediaRequest, 'mediaType' | 'tmdbId'>): string {
  return `${req.mediaType}-${req.tmdbId}`;
}

export function createNotificationForRequestEvent(
  db: StoredDatabase,
  req: MediaRequest,
  user: UserAccount | undefined,
  eventType: 'request_approved' | 'request_declined' | 'request_declined_4k' | 'media_available'
): void {
  const isAvailable = eventType === 'media_available';
  // In the language the user has chosen, else the system language.
  const lang = user?.language ?? db.settings.defaultLanguage;
  const service = `${req.mediaType === 'movie' ? 'Radarr' : 'Sonarr'}${req.is4k ? ' (4K)' : ''}`;
  const message =
    eventType === 'request_declined'
      ? req.declineReason
        ? tr(lang, 'notifDeclinedReason', { title: req.mediaTitle, reason: req.declineReason })
        : tr(lang, 'notifDeclined', { title: req.mediaTitle })
      : eventType === 'request_declined_4k'
        ? req.declined4k?.reason
          ? tr(lang, 'notifDeclined4kReason', { title: req.mediaTitle, service, reason: req.declined4k.reason })
          : tr(lang, 'notifDeclined4k', { title: req.mediaTitle, service })
        : isAvailable
          ? tr(lang, 'notifAvailable', { title: req.mediaTitle })
          : tr(lang, 'notifApproved', { title: req.mediaTitle, service });

  db.notifications.unshift({
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: req.userId,
    type: eventType,
    mediaId: requestMediaId(req),
    mediaTitle: req.mediaTitle,
    mediaType: req.mediaType,
    message,
    // Declined wishes are not pushed (see below), so they are only in the app.
    channels: eventType === 'request_declined' ? ['in_app'] : ['in_app', 'ntfy'],
    read: false,
    createdAt: new Date().toISOString(),
  });

  // Push (ntfy) only for approved and available, as set under Webhooks & Push.
  if (
    eventType !== 'request_declined' &&
    user &&
    ((isAvailable && db.integrations.notifications.notifyOnAvailable) ||
      (!isAvailable && db.integrations.notifications.notifyOnApproved))
  ) {
    void dispatchNtfyNotification(
      db,
      isAvailable ? `Tilgjengelig: ${req.mediaTitle}` : `Godkjent: ${req.mediaTitle}`,
      message,
      isAvailable ? 'high' : 'default'
    );
  }
}

/**
 * Asks Plex to scan its movie or series libraries, so a title whose files were deleted disappears.
 * Plex removes it when "Empty trash automatically after every scan" is on (the default). The trash is
 * not emptied from here: that would also drop everything else that is missing, e.g. from a disk that
 * is not mounted. Returns false when Plex is not set up or did not answer.
 */
/** Asks the media server to scan its libraries after a title's files were deleted. */
export async function refreshMediaLibraries(db: StoredDatabase, type: MediaRequest['mediaType']): Promise<boolean> {
  if (db.mediaServer === 'jellyfin' || db.mediaServer === 'emby') return refreshJellyfinLikeLibraries(db, db.mediaServer);
  return refreshPlexLibraries(db, type);
}

async function refreshPlexLibraries(db: StoredDatabase, type: MediaRequest['mediaType']): Promise<boolean> {
  const base = cleanBaseUrl(db.integrations.plex.url);
  const token = decryptSecret(db.integrations.plex.secretEncrypted);
  if (!base || !token) return false;
  const headers = { Accept: 'application/json', 'X-Plex-Token': token, 'X-Plex-Client-Identifier': getPlexClientId(db) };
  try {
    const res = await fetchWithTimeout(`${base}/library/sections`, { headers });
    if (!res.ok) return false;
    const data = (await res.json()) as { MediaContainer?: { Directory?: Array<{ key: string; type: string }> } };
    const wanted = type === 'movie' ? 'movie' : 'show';
    const sections = (data.MediaContainer?.Directory || []).filter((d) => d.type === wanted);
    for (const s of sections) {
      await fetchWithTimeout(`${base}/library/sections/${encodeURIComponent(s.key)}/refresh`, { headers });
    }
    return sections.length > 0;
  } catch {
    return false;
  }
}

/** In-app notice about a regretted wish: to the admins when it is sent, to the user when it is decided. */
export function notifyRegret(db: StoredDatabase, req: MediaRequest, kind: 'regret_submitted' | 'regret_approved' | 'regret_declined'): void {
  const recipients =
    kind === 'regret_submitted' ? db.users.filter((u) => u.role === 'admin') : db.users.filter((u) => u.id === req.userId);
  const now = new Date().toISOString();
  for (const user of recipients) {
    const lang = user.language ?? db.settings.defaultLanguage;
    const extra = kind === 'regret_submitted' ? req.regret?.reason : req.regret?.answer;
    const key = kind === 'regret_submitted' ? 'notifRegretSubmitted' : kind === 'regret_approved' ? 'notifRegretApproved' : 'notifRegretDeclined';
    let message = tr(lang, key, { title: req.mediaTitle, user: req.username });
    if (extra) message += ` ${tr(lang, kind === 'regret_submitted' ? 'notifReason' : 'notifAnswer', { text: extra })}`;
    db.notifications.unshift({
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      type: kind,
      mediaId: requestMediaId(req),
      mediaTitle: req.mediaTitle,
      mediaType: req.mediaType,
      message,
      channels: ['in_app'],
      read: false,
      createdAt: now,
    });
  }
}

export function markRequestAvailable(db: StoredDatabase, req: MediaRequest): void {
  if (req.status === 'available') return;
  const nowIso = new Date().toISOString();
  req.status = 'available';
  req.availableAt = nowIso;
  req.updatedAt = nowIso;
  if (!req.approvedAt) req.approvedAt = nowIso;
  forgetLibrary();
  createNotificationForRequestEvent(
    db,
    req,
    db.users.find((u) => u.id === req.userId),
    'media_available'
  );
  void sendRequestEmail(db, 'request_available', req);
}

/** Checks approved/downloading requests against Sonarr/Radarr and marks finished ones as available. */
export async function refreshRequestStatuses(db: StoredDatabase): Promise<number> {
  let changed = 0;
  const open = db.requests.filter((r) => (r.status === 'approved' || r.status === 'downloading') && r.arrId);
  for (const req of open) {
    const service: ArrServiceKey = serviceFor(req.mediaType === 'movie' ? 'radarr' : 'sonarr', req.is4k);
    if (!isEndpointReady(db.integrations[service])) continue;
    try {
      if (await isRequestComplete(db, service, req.arrId!, req.requestedSeasons)) {
        markRequestAvailable(db, req);
        appendLog(db, 'info', arrKind(service), tr(db.settings.defaultLanguage, 'logDownloaded', { title: req.mediaTitle }));
        changed++;
      }
    } catch {
      // try again on the next round
    }
  }
  return changed;
}

export async function runFullIntegrationSync(db: StoredDatabase): Promise<{
  syncedSources: string[];
  updatedCount: number;
}> {
  const syncedSources: string[] = [];
  clearCache();

  for (const service of ['plex', 'tmdb', 'trakt', 'omdb', ...ARR_SERVICES] as ServiceKey[]) {
    const ep = db.integrations[service];
    if (!ep.enabled) continue;
    const result = await testServiceConnection(service, db);
    ep.lastTestedAt = new Date().toISOString();
    ep.lastStatus = result.ok ? 'ok' : 'error';
    ep.lastMessage = result.message;
    if (result.ok) syncedSources.push(service);
  }

  const updatedCount = await refreshRequestStatuses(db);
  db.integrations.lastFullSyncAt = new Date().toISOString();
  appendLog(db, 'info', 'system', tr(db.settings.defaultLanguage, 'logSync', {
      sources: syncedSources.join(', ') || tr(db.settings.defaultLanguage, 'noServices'),
      count: updatedCount,
    }));
  return { syncedSources, updatedCount };
}
