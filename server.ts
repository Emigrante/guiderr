import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ArrServiceKey,
  BrandingConfig,
  JellyfinLikeType,
  DiscoverResponse,
  EmailEvent,
  LanguageCode,
  MediaRequest,
  MediaType,
  RequestStatus,
  SeasonalTheme,
  ServiceKey,
  TitleDetails,
  UserAccount,
} from './src/types.ts';
import { renderTemplate, sampleMacroValues } from './src/utils/emailTemplate.ts';
import { requestLang, systemLang, tr, type MessageKey } from './server/i18n.ts';
import {
  addMovie,
  addSeries,
  carryOutRegret,
  existingTitle,
  findSeasonRepairs,
  getArrOptions,
  getLibraryIndex,
  isSharedArr,
  isUpgradeTo4k,
  planRegret,
  repairSeasons,
  serviceFor,
  seriesSeasonsOnServer,
  upgradeProfile,
  type LibraryIndex,
} from './server/arr.ts';
import { decryptSecret, encryptSecret, generateToken, secretsMatch } from './server/crypto.ts';
import { applyEmailPatch, emailLogo, requestMacroValues, sendEmail, sendRequestEmail, toPublicEmail } from './server/email.ts';
import { accountName, followServerName, setCustomName } from './server/userName.ts';
import { canRequest, mergePermissions, mergeQuota, publicUser, quotaRemaining } from './server/quota.ts';
import { buildGuide } from './server/guide.ts';
import { buildUpcoming } from './server/upcoming.ts';
import { APP_INFO, frontendBuild } from './server/version.ts';
import { checkLatestRelease, ensureChecked, setHttpServer, startSelfUpdate, startUpdateChecks, updateInfo } from './server/update.ts';
import { HttpError, clearCache, mapLimit } from './server/http.ts';
import { connectSeerr, importFromSeerr, previewSeerrUsers } from './server/seerr.ts';
import {
  createNotificationForRequestEvent,
  createPlexAuthPin,
  dispatchNtfyNotification,
  markRequestAvailable,
  notifyRegret,
  pollPlexAuthPin,
  refreshMediaLibraries,
  refreshRequestStatuses,
  requestMediaId,
  runFullIntegrationSync,
  testServiceConnection,
} from './server/integrations.ts';
import {
  ALL_PERMISSIONS,
  ARR_SERVICES,
  UNLIMITED_QUOTA,
  VALID_LANGS,
  appendLog,
  isEndpointReady,
  loadStore,
  resetStoreToFreshSetup,
  saveStore,
  syncDefaultEmailTemplates,
  toPublicDiscoveredServers,
  toPublicIntegrations,
  type StoredDatabase,
} from './server/store.ts';
import { discoverTitles, getDetails, isTmdbReady, parseImdbId, searchTitles, seasonalThemeFor, streamingProviders } from './server/tmdb.ts';
import { findGenre, findList } from './src/utils/discoverFilters.ts';
import { isTraktReady, traktTvdbId } from './server/trakt.ts';
import { imdbRating, isOmdbReady } from './server/omdb.ts';
import {
  MediaServerError,
  deviceId,
  publicServerInfo,
  quickConnectPoll,
  quickConnectStart,
  signIn,
  signOut,
  type MediaServerSignIn,
} from './server/jellyfin.ts';
import { cleanPublicUrl, mediaLinks, type TitleRef } from './server/mediaLinks.ts';
import { isJellyfinLike, isMediaServerType, mediaServerName } from './src/utils/mediaServer.ts';

const PORT = Number(process.env.PORT || 3000);
/** Address to listen on. 127.0.0.1 keeps the port closed to the network, e.g. behind a reverse proxy. */
const HOST = process.env.HOST || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';
const SERVICES: ServiceKey[] = ['plex', 'jellyfin', 'emby', 'tmdb', 'trakt', 'omdb', ...ARR_SERVICES];
const THEMES: SeasonalTheme[] = ['christmas', 'easter', 'halloween', 'valentine', 'summer'];

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
}

function getSessionUser(req: Request, db: StoredDatabase): UserAccount | null {
  const headerSid = req.header('x-session-id');
  const cookies = parseCookies(req.headers.cookie);
  const sid = headerSid || cookies['guiderr_sid'];
  if (!sid) return null;
  const session = db.sessions[sid];
  if (!session) return null;
  const user = db.users.find((u) => u.id === session.userId);
  // The admin took away this user's access.
  if (!user || (!user.hasServerAccess && user.serverUserId !== db.ownerUserId)) return null;
  return user;
}

/** Logged-in user, or the demo admin in local development before anyone has claimed the instance. */
function getEffectiveUser(req: Request, db: StoredDatabase): UserAccount | null {
  const user = getSessionUser(req, db);
  if (user) return user;
  if (!IS_PROD && !db.ownerUserId && req.header('x-logged-out') !== '1') {
    return db.users.find((u) => u.role === 'admin') || db.users[0] || null;
  }
  return null;
}

function setSessionCookie(res: Response, sid: string): void {
  res.cookie('guiderr_sid', sid, {
    httpOnly: true,
    sameSite: 'none',
    secure: true,
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

/** A message in the language of the person making the request. */
function msg(req: Request, db: StoredDatabase, key: MessageKey, vars?: Record<string, string | number>): string {
  return tr(requestLang(req, db), key, vars);
}

/** A message in the system language (logs, e-mails). */
function sysMsg(db: StoredDatabase, key: MessageKey, vars?: Record<string, string | number>): string {
  return tr(systemLang(db), key, vars);
}

function langParam(req: Request, db: StoredDatabase): LanguageCode {
  const q = String(req.query.lang || '') as LanguageCode;
  return VALID_LANGS.includes(q) ? q : db.settings.defaultLanguage;
}

function capabilities(db: StoredDatabase) {
  return {
    tmdb: isTmdbReady(db),
    // Trakt lists still need TMDB for posters and titles.
    trakt: isTmdbReady(db) && isTraktReady(db),
    // The IMDb id a rating is looked up by comes from TMDB.
    omdb: isTmdbReady(db) && isOmdbReady(db),
    sonarr: isEndpointReady(db.integrations.sonarr),
    radarr: isEndpointReady(db.integrations.radarr),
    sonarr4k: isEndpointReady(db.integrations.sonarr4k),
    radarr4k: isEndpointReady(db.integrations.radarr4k),
  };
}

function onServer(index: LibraryIndex, type: MediaType, tmdbId: number, tvdbId?: number) {
  if (type === 'movie') {
    return { hd: index.movies.hd.has(tmdbId), '4k': index.movies['4k'].has(tmdbId) };
  }
  const has = (q: 'hd' | '4k') =>
    index.seriesTmdb[q].has(tmdbId) || (tvdbId !== undefined && index.seriesTvdb[q].has(tvdbId));
  return { hd: has('hd'), '4k': has('4k') };
}

/** Movies that are in Radarr but not downloaded yet (shown under "Upcoming movies"). */
function comingToServer(index: LibraryIndex, type: MediaType, tmdbId: number) {
  const waiting = (q: 'hd' | '4k') => type === 'movie' && index.movies[q].has(tmdbId) && !index.movieFiles[q].has(tmdbId);
  return { hd: waiting('hd'), '4k': waiting('4k') };
}

function activeRequestFor(db: StoredDatabase, type: MediaType, tmdbId: number): MediaRequest | undefined {
  return db.requests.find(
    (r) => r.mediaType === type && r.tmdbId === tmdbId && r.status !== 'declined' && r.status !== 'failed' && r.status !== 'removed'
  );
}

/**
 * An active wish in the same quality that a new one for these seasons would repeat. Movies: any active wish for the
 * title. Series: one that asks for any of the seasons, or where either asks for every season (no list).
 */
function overlappingWish(
  db: StoredDatabase,
  type: MediaType,
  tmdbId: number,
  is4k: boolean,
  seasons: number[],
  exceptId?: string
): MediaRequest | undefined {
  return db.requests.find(
    (r) =>
      r.id !== exceptId &&
      r.mediaType === type &&
      r.tmdbId === tmdbId &&
      r.is4k === is4k &&
      r.status !== 'declined' &&
      r.status !== 'failed' &&
      r.status !== 'removed' &&
      (type === 'movie' || !seasons.length || !r.requestedSeasons?.length || seasons.some((n) => r.requestedSeasons!.includes(n)))
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), ...APP_INFO });
  });

  // --- New Guiderr versions (admin) ---
  app.get('/api/admin/update', async (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    if (req.query.check === '1') await checkLatestRelease();
    else await ensureChecked();
    res.json(await updateInfo());
  });

  app.post('/api/admin/update', async (req, res) => {
    const db = loadStore();
    const admin = requireAdmin(req, res, db);
    if (!admin) return;
    try {
      await checkLatestRelease();
      const job = await startSelfUpdate((ok, message) => {
        if (ok) return;
        const fresh = loadStore();
        appendLog(fresh, 'error', 'system', sysMsg(fresh, 'logUpdateFailed', { message: message.trim().split(/\r?\n/).pop() || message }));
        saveStore(fresh);
      });
      appendLog(db, 'info', 'system', sysMsg(db, 'logUpdateStarted', { user: admin.username, from: APP_INFO.version }));
      saveStore(db);
      res.json({ job });
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : msg(req, db, 'unknownError') });
    }
  });

  app.get('/api/branding', (_req, res) => {
    const db = loadStore();
    res.json(db.branding);
  });

  /** The favicon uploaded in the admin panel, or 404 so the browser uses its default. */
  app.get('/favicon.ico', (_req, res) => {
    const match = /^data:(image\/[\w.+-]+);base64,(.*)$/s.exec(loadStore().branding.faviconDataUrl || '');
    if (!match) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', match[1]);
    res.setHeader('Cache-Control', 'no-cache');
    // An uploaded SVG must never run as a page on this site.
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(Buffer.from(match[2], 'base64'));
  });

  // API answers are always fresh; routes that may be cached (images) set their own header afterwards.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/bootstrap', (req, res) => {
    const db = loadStore();
    const currentUser = req.query.auto === '0' ? getSessionUser(req, db) : getEffectiveUser(req, db);
    const isAdmin = currentUser?.role === 'admin';
    const userNotifications = currentUser
      ? db.notifications.filter((n) => n.userId === currentUser.id || isAdmin)
      : [];

    res.json({
      currentUser: currentUser ? publicUser(db, currentUser) : null,
      ownerClaimed: Boolean(db.ownerUserId),
      mediaServer: db.mediaServer,
      discoveredPlexServers: isAdmin ? toPublicDiscoveredServers(db) : [],
      branding: db.branding,
      settings: db.settings,
      capabilities: capabilities(db),
      appInfo: { ...APP_INFO, frontendBuild: frontendBuild() },
      requests: isAdmin ? db.requests : currentUser ? db.requests.filter((r) => r.userId === currentUser.id) : [],
      notifications: userNotifications,
      users: isAdmin ? db.users.map((u) => publicUser(db, u)) : [],
      integrations: isAdmin ? toPublicIntegrations(db) : null,
      email: isAdmin ? toPublicEmail(db) : null,
      logs: isAdmin ? db.logs.slice(0, 40) : [],
    });
  });

  app.get('/api/plex/thumb', async (req, res) => {
    const thumbPath = String(req.query.path || '');
    if (!thumbPath.startsWith('/library/')) {
      res.status(400).json({ error: 'Invalid Plex thumb path' });
      return;
    }
    const db = loadStore();
    const baseUrl = db.integrations.plex.url.trim().replace(/\/+$/, '');
    const token = decryptSecret(db.integrations.plex.secretEncrypted);
    if (!baseUrl || !token) {
      res.status(404).end();
      return;
    }
    try {
      const upstream = await fetch(`${baseUrl}${thumbPath}`, {
        headers: { 'X-Plex-Token': token },
      });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // --- Sign-in ---
  // Each installation uses one media server: Plex (PIN sign-in on plex.tv) or Jellyfin/Emby (username and
  // password, or Quick Connect, on the server itself). The first person to sign in becomes the owner and
  // decides which one; after that, the others are refused with a message that names the right one.

  interface ServerAccount {
    serverUserId: string;
    username: string;
    email: string;
  }

  /**
   * Signs in someone the media server has vouched for: finds or creates the Guiderr user and starts a session.
   * firstClaim: the installation had no owner, and this person becomes it (the caller has set up the server).
   */
  function completeSignIn(req: Request, res: Response, db: StoredDatabase, account: ServerAccount, firstClaim: boolean, how: string): void {
    if (firstClaim) {
      db.ownerUserId = account.serverUserId;
      // The language chosen on the first-visit page becomes the system language.
      const chosenLang = String(req.query.lang || (req.body as { lang?: string } | undefined)?.lang || '') as LanguageCode;
      if (VALID_LANGS.includes(chosenLang)) {
        db.settings.defaultLanguage = chosenLang;
        syncDefaultEmailTemplates(db);
      }
      appendLog(db, 'info', 'auth', `First administrator set up this ${mediaServerName(db.mediaServer)} installation: ${account.username} (${account.serverUserId}).`);
    }
    const isOwner = db.ownerUserId === account.serverUserId;

    // Users imported from Seerr before they ever signed in may lack the server id; they are matched by name.
    let user =
      db.users.find((u) => u.serverUserId === account.serverUserId) ||
      db.users.find((u) => !u.serverUserId && accountName(u).toLowerCase() === account.username.toLowerCase());
    if (user && !user.hasServerAccess && !isOwner) {
      appendLog(db, 'warn', 'auth', `Denied sign-in for ${account.username}: the admin has turned off their access.`);
      saveStore(db);
      res.status(403).json({ authenticated: false, code: 'no_server_access', error: msg(req, db, 'userNoServerAccess') });
      return;
    }
    if (!user) {
      const isAdminUser = isOwner || db.users.length === 0;
      user = {
        id: `usr-${Date.now()}`,
        serverUserId: account.serverUserId,
        username: account.username,
        serverUsername: account.username,
        email: account.email,
        avatarInitials: account.username.slice(0, 2).toUpperCase(),
        role: isAdminUser ? 'admin' : 'user',
        hasServerAccess: true,
        language: null,
        // The owner may wish for anything; everyone else starts with the defaults from the admin panel.
        movieQuota: { ...(isAdminUser ? UNLIMITED_QUOTA : db.settings.defaultMovieQuota) },
        tvQuota: { ...(isAdminUser ? UNLIMITED_QUOTA : db.settings.defaultTvQuota) },
        permissions: { ...(isAdminUser ? ALL_PERMISSIONS : db.settings.defaultPermissions) },
        movieQuotaUsed: 0,
        tvQuotaUsed: 0,
        lastLoginAt: new Date().toISOString(),
      };
      db.users.push(user);
    } else {
      user.serverUserId = account.serverUserId;
      followServerName(db, user, account.username);
      if (account.email && !user.email) user.email = account.email;
      if (isOwner) {
        user.role = 'admin';
        user.hasServerAccess = true;
      }
      user.lastLoginAt = new Date().toISOString();
    }

    const sid = generateToken(24);
    db.sessions[sid] = { userId: user.id, createdAt: new Date().toISOString() };
    appendLog(db, 'info', 'auth', `${user.username} (${user.role}) signed in with ${how}.`);
    saveStore(db);
    setSessionCookie(res, sid);
    res.json({ authenticated: true, sessionId: sid, user: publicUser(db, user), ownerClaimed: true });
  }

  /** Refuses a sign-in for the media server this installation does not use. */
  function wrongMediaServer(req: Request, res: Response, db: StoredDatabase, attempted: string): boolean {
    if (!db.mediaServer || db.mediaServer === attempted) return false;
    res.status(409).json({ code: 'wrong_media_server', mediaServer: db.mediaServer, error: msg(req, db, 'wrongMediaServer') });
    return true;
  }

  // Plex: PIN sign-in on plex.tv.
  app.post('/api/auth/plex/pin', async (req, res) => {
    const db = loadStore();
    if (wrongMediaServer(req, res, db, 'plex')) return;
    try {
      const pin = await createPlexAuthPin(db);
      res.json(pin);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Could not create a Plex PIN',
      });
    }
  });

  app.get('/api/auth/plex/pin/:pinId', async (req, res) => {
    const pinId = Number(req.params.pinId);
    if (!Number.isFinite(pinId)) {
      res.status(400).json({ error: 'Invalid pinId' });
      return;
    }
    const db = loadStore();
    if (wrongMediaServer(req, res, db, 'plex')) return;
    try {
      const result = await pollPlexAuthPin(pinId, db);
      if (!result.authenticated || !result.user) {
        res.json({ authenticated: false });
        return;
      }

      const firstClaim = !db.ownerUserId;
      const isOwner = db.ownerUserId === result.user.serverUserId;

      if (!firstClaim && !isOwner && !result.user.hasServerAccess) {
        appendLog(db, 'warn', 'auth', `Denied Plex login for ${result.user.username} (no server access).`);
        saveStore(db);
        res.status(403).json({
          authenticated: false,
          code: 'no_server_access',
          error: msg(req, db, 'userNoServerAccess'),
        });
        return;
      }

      if (firstClaim) {
        db.mediaServer = 'plex';
        db.discoveredPlexServers = result.discoveredServers || [];
        // Auto-populate the admin's first owned Plex server if none is configured yet
        if (!db.integrations.plex.secretEncrypted && db.discoveredPlexServers.length > 0) {
          const preferred = db.discoveredPlexServers.find((s) => s.owned) || db.discoveredPlexServers[0];
          const preferredConn =
            preferred.connections.find((c) => !c.relay && c.uri.startsWith('https://')) ||
            preferred.connections.find((c) => !c.relay) ||
            preferred.connections[0];
          db.integrations.plex.enabled = true;
          db.integrations.plex.url = preferredConn?.uri || db.integrations.plex.url;
          db.integrations.plex.extra.serverName = preferred.name;
          db.branding.serverName = preferred.name;
          db.branding.updatedAt = new Date().toISOString();
          db.integrations.plex.extra.machineIdentifier = preferred.machineIdentifier;
          if (preferred.accessTokenEncrypted) {
            db.integrations.plex.secretEncrypted = preferred.accessTokenEncrypted;
          }
        }
      } else if (isOwner) {
        db.discoveredPlexServers = result.discoveredServers || [];
      }

      completeSignIn(req, res, db, result.user, firstClaim, 'Plex');
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Plex auth poll error' });
    }
  });

  // Jellyfin and Emby: username and password (both), or Quick Connect (Jellyfin), on the server itself.

  /**
   * Which server a Jellyfin/Emby sign-in goes to: the installation's own, or, before anyone has set it up,
   * the one the first admin names. Answers the request and returns null when that is not possible.
   */
  function jellyfinTarget(
    req: Request,
    res: Response,
    db: StoredDatabase
  ): { type: JellyfinLikeType; url: string; firstClaim: boolean } | null {
    const body = (req.body || {}) as { type?: string; url?: string };
    if (db.ownerUserId) {
      const type = db.mediaServer;
      // A page that still thinks this is another server (it was set up again since) is told so.
      if (!isJellyfinLike(type) || (body.type !== undefined && body.type !== type)) {
        wrongMediaServer(req, res, db, String(body.type || 'jellyfin'));
        return null;
      }
      return { type, url: db.integrations[type].url, firstClaim: false };
    }
    if (!isJellyfinLike(body.type)) {
      res.status(400).json({ error: msg(req, db, 'invalidMediaServer') });
      return null;
    }
    const url = String(body.url || '').trim();
    if (!url) {
      res.status(400).json({ code: 'url', error: msg(req, db, 'mediaUrlMissing', { media: mediaServerName(body.type) }) });
      return null;
    }
    return { type: body.type, url: /^https?:\/\//i.test(url) ? url : `http://${url}`, firstClaim: true };
  }

  function sendMediaError(req: Request, res: Response, db: StoredDatabase, err: unknown): void {
    if (err instanceof MediaServerError) {
      const status = err.code === 'credentials' ? 401 : err.code === 'notAdmin' ? 403 : err.code === 'unreachable' ? 502 : 400;
      res.status(status).json({ code: err.code, error: msg(req, db, err.key, err.vars) });
      return;
    }
    res.status(502).json({ error: err instanceof Error ? err.message : msg(req, db, 'unknownError') });
  }

  /**
   * After the server has said who someone is. The first admin's session becomes Guiderr's connection to the
   * server (it was opened as the "server" device, so their later sign-ins do not end it); everyone else's
   * session is closed again at once, since Guiderr only needed to know who they are.
   */
  async function finishJellyfinSignIn(
    req: Request,
    res: Response,
    db: StoredDatabase,
    target: { type: JellyfinLikeType; url: string; firstClaim: boolean },
    account: MediaServerSignIn,
    device: string
  ): Promise<void> {
    const media = mediaServerName(target.type);
    if (target.firstClaim) {
      if (db.ownerUserId) {
        // Someone else finished setting up while this person was signing in.
        await signOut(target.type, target.url, account.token, device);
        res.status(409).json({ error: msg(req, db, 'wrongMediaServer') });
        return;
      }
      if (!account.isAdmin) {
        await signOut(target.type, target.url, account.token, device);
        res.status(403).json({ code: 'notAdmin', error: msg(req, db, 'mediaNotServerAdmin', { media }) });
        return;
      }
      const info = await publicServerInfo(target.type, target.url).catch(() => null);
      const ep = db.integrations[target.type];
      db.mediaServer = target.type;
      ep.enabled = true;
      ep.url = target.url;
      ep.secretEncrypted = encryptSecret(account.token);
      ep.extra.serverName = info?.name || media;
      ep.extra.serverId = info?.id || account.serverId;
      ep.lastTestedAt = new Date().toISOString();
      ep.lastStatus = 'ok';
      ep.lastMessage = sysMsg(db, 'connectedTo', { name: `${media} ${info?.version || ''}`.trim() });
      db.branding.serverName = info?.name || media;
      db.branding.updatedAt = new Date().toISOString();
    } else {
      await signOut(target.type, target.url, account.token, device);
    }
    completeSignIn(req, res, db, { serverUserId: account.serverUserId, username: account.username, email: '' }, target.firstClaim, media);
  }

  app.post('/api/auth/media/login', async (req, res) => {
    const db = loadStore();
    const target = jellyfinTarget(req, res, db);
    if (!target) return;
    const { username, password } = (req.body || {}) as { username?: string; password?: string };
    if (!String(username || '').trim()) {
      res.status(400).json({ code: 'username', error: msg(req, db, 'mediaUsernameMissing') });
      return;
    }
    const device = deviceId(db, target.type, target.firstClaim ? 'server' : 'login');
    try {
      const account = await signIn(target.type, target.url, String(username).trim(), String(password || ''), device);
      await finishJellyfinSignIn(req, res, db, target, account, device);
    } catch (err) {
      if (err instanceof MediaServerError && err.code === 'credentials') {
        appendLog(db, 'warn', 'auth', `Failed ${mediaServerName(target.type)} sign-in for "${String(username).trim()}".`);
        saveStore(db);
      }
      sendMediaError(req, res, db, err);
    }
  });

  /** Quick Connect codes waiting for approval: secret → where and how the sign-in was started. */
  const pendingQuickConnect = new Map<string, { target: { type: JellyfinLikeType; url: string; firstClaim: boolean }; device: string; startedAt: number }>();
  const QUICK_CONNECT_TTL_MS = 10 * 60 * 1000;

  app.post('/api/auth/media/quickconnect', async (req, res) => {
    const db = loadStore();
    const target = jellyfinTarget(req, res, db);
    if (!target) return;
    if (target.type !== 'jellyfin') {
      res.status(400).json({ error: msg(req, db, 'quickConnectJellyfinOnly') });
      return;
    }
    for (const [secret, p] of pendingQuickConnect) {
      if (Date.now() - p.startedAt > QUICK_CONNECT_TTL_MS) pendingQuickConnect.delete(secret);
    }
    const device = deviceId(db, target.type, target.firstClaim ? 'server' : 'login');
    try {
      if (target.firstClaim) await publicServerInfo(target.type, target.url);
      const { secret, code } = await quickConnectStart(target.url, device);
      pendingQuickConnect.set(secret, { target, device, startedAt: Date.now() });
      saveStore(db); // the device id
      res.json({ secret, code });
    } catch (err) {
      sendMediaError(req, res, db, err);
    }
  });

  app.get('/api/auth/media/quickconnect/:secret', async (req, res) => {
    const db = loadStore();
    const pending = pendingQuickConnect.get(req.params.secret);
    if (!pending || Date.now() - pending.startedAt > QUICK_CONNECT_TTL_MS) {
      pendingQuickConnect.delete(req.params.secret);
      res.status(404).json({ code: 'expired', error: msg(req, db, 'quickConnectExpired') });
      return;
    }
    try {
      const account = await quickConnectPoll(pending.target.url, req.params.secret, pending.device);
      if (!account) {
        res.json({ authenticated: false });
        return;
      }
      pendingQuickConnect.delete(req.params.secret);
      await finishJellyfinSignIn(req, res, db, pending.target, account, pending.device);
    } catch (err) {
      pendingQuickConnect.delete(req.params.secret);
      sendMediaError(req, res, db, err);
    }
  });

  app.post('/api/auth/demo', (req, res) => {
    const db = loadStore();
    if (IS_PROD || db.ownerUserId) {
      res.status(403).json({ error: msg(req, db, 'demoDisabled') });
      return;
    }
    const { userId, role } = req.body as { userId?: string; role?: 'admin' | 'user' };
    let user: UserAccount | undefined;
    if (userId) {
      user = db.users.find((u) => u.id === userId);
    } else if (role) {
      user = db.users.find((u) => u.role === role);
    }
    if (!user) {
      user = db.users[0];
    }
    if (!user) {
      res.status(404).json({ error: msg(req, db, 'noUserFound') });
      return;
    }
    if (!user.hasServerAccess) {
      res.status(403).json({ error: msg(req, db, 'userNoServerAccess') });
      return;
    }
    user.lastLoginAt = new Date().toISOString();
    const sid = generateToken(24);
    db.sessions[sid] = { userId: user.id, createdAt: new Date().toISOString() };
    appendLog(db, 'info', 'auth', `Active session switched to ${user.username} (${user.role}).`);
    saveStore(db);
    setSessionCookie(res, sid);
    res.json({ sessionId: sid, user: publicUser(db, user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const db = loadStore();
    const headerSid = req.header('x-session-id');
    const cookies = parseCookies(req.headers.cookie);
    const sid = headerSid || cookies['guiderr_sid'];
    if (sid && db.sessions[sid]) {
      delete db.sessions[sid];
      saveStore(db);
    }
    res.clearCookie('guiderr_sid');
    res.json({ ok: true });
  });

  /** A user's personal language; null = follow the system language. */
  app.patch('/api/user/language', (req, res) => {
    const db = loadStore();
    const user = getSessionUser(req, db);
    const { language } = req.body as { language?: LanguageCode | null };
    if (language !== null && (!language || !VALID_LANGS.includes(language))) {
      res.status(400).json({ error: msg(req, db, 'invalidLanguage') });
      return;
    }
    if (user) {
      user.language = language;
      saveStore(db);
    }
    res.json({ language });
  });

  /** The admin closed the "What's new" window: remember the newest version they have seen. */
  app.post('/api/user/changelog-seen', (req, res) => {
    const db = loadStore();
    const user = getSessionUser(req, db);
    const { version } = req.body as { version?: string };
    if (!user || typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
      res.status(400).json({ error: msg(req, db, 'invalidRequest') });
      return;
    }
    user.changelogSeen = version;
    saveStore(db);
    res.json({ ok: true });
  });

  // --- Guide (front page) ---
  app.get('/api/guide', async (req, res) => {
    const db = loadStore();
    if (!getEffectiveUser(req, db)) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    try {
      res.json(await buildGuide(db, langParam(req, db), !IS_PROD));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : msg(req, db, 'guideFailed') });
    }
  });

  // --- Movies waiting for a digital release ("Filmer som kommer") ---
  app.get('/api/upcoming', async (req, res) => {
    const db = loadStore();
    if (!getEffectiveUser(req, db)) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    try {
      res.json(await buildUpcoming(db, langParam(req, db)));
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : msg(req, db, 'moviesFailed') });
    }
  });

  // --- Discover ("Legg til ønske") ---
  app.get('/api/discover', async (req, res) => {
    const db = loadStore();
    if (!getEffectiveUser(req, db)) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    const suggestedTheme = seasonalThemeFor(new Date());
    // No theme unless the user picks one; 'auto' (the season's theme) is still accepted.
    const rawTheme = String(req.query.theme ?? 'general');
    const theme: SeasonalTheme | null =
      rawTheme === 'auto' ? suggestedTheme : THEMES.includes(rawTheme as SeasonalTheme) ? (rawTheme as SeasonalTheme) : null;
    const type: MediaType | 'all' = req.query.type === 'series' ? 'series' : req.query.type === 'movie' ? 'movie' : 'all';
    const page = Math.max(1, Math.min(500, Number(req.query.page) || 1));
    const query = String(req.query.q || '').trim();
    // An IMDb link or id points to one title: show it even when the other type is chosen.
    const anyType = type === 'all' || parseImdbId(query) !== null;
    // Only titles originally in Norwegian, Swedish or Danish.
    const nordic = req.query.nordic === '1';
    // The user has chosen to include Asian titles that are popular mostly in Asia.
    const asian = req.query.asian === '1';
    // Top list, genre and streaming service; unknown values fall back to the weekly trending list.
    const chosenList = findList(String(req.query.list || ''));
    // Trakt lists only when Trakt is set up.
    const list = chosenList && (!chosenList.trakt || isTraktReady(db)) ? chosenList.id : 'trending';
    const genre = findGenre(String(req.query.genre || ''))?.id || null;
    const provider = Number(req.query.provider) > 0 ? Math.floor(Number(req.query.provider)) : null;

    if (!isTmdbReady(db)) {
      const empty: DiscoverResponse = { items: [], page: 1, totalPages: 0, theme, suggestedTheme, configured: false };
      res.json(empty);
      return;
    }

    try {
      const lang = langParam(req, db);
      const fetchPage = (p: number) =>
        query
          ? searchTitles(db, query, p, lang, nordic)
          : discoverTitles(db, { type, theme, page: p, lang, nordic, asian, list, genre, provider });
      const [first, index] = await Promise.all([fetchPage(page), getLibraryIndex(db)]);
      // Hide everything that is already on the server (in Sonarr/Radarr, regular or 4K).
      const notOnServer = (list: typeof first.items) =>
        list
          .filter((item) => anyType || item.type === type)
          .filter((item) => {
            const has = onServer(index, item.type, item.tmdbId);
            return !has.hd && !has['4k'];
          });
      const items = notOnServer(first.items);
      // Popular lists can be mostly on the server already: read a few more pages so the page is not empty.
      let result = first;
      for (let extra = 0; extra < 3 && items.length < 12 && result.page < result.totalPages; extra++) {
        result = await fetchPage(result.page + 1);
        const seen = new Set(items.map((i) => `${i.type}-${i.tmdbId}`));
        items.push(...notOnServer(result.items).filter((i) => !seen.has(`${i.type}-${i.tmdbId}`)));
      }
      const response: DiscoverResponse = {
        items: items.map((item) => ({ ...item, requested: Boolean(activeRequestFor(db, item.type, item.tmdbId)) })),
        // The last page read, so "Load more" continues after it.
        page: result.page,
        totalPages: result.totalPages,
        theme: query ? null : theme,
        suggestedTheme,
        configured: true,
      };
      res.json(response);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : msg(req, db, 'tmdbTitlesFailed') });
    }
  });

  /** Streaming services in the user's country, for the filter on "Add a wish". */
  app.get('/api/discover/providers', async (req, res) => {
    const db = loadStore();
    if (!getEffectiveUser(req, db)) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    if (!isTmdbReady(db)) {
      res.json({ providers: [] });
      return;
    }
    try {
      res.json({ providers: await streamingProviders(db, langParam(req, db)) });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : msg(req, db, 'tmdbTitlesFailed') });
    }
  });

  app.get('/api/titles/:type/:tmdbId', async (req, res) => {
    const db = loadStore();
    const user = getEffectiveUser(req, db);
    if (!user) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    const type: MediaType = req.params.type === 'series' ? 'series' : 'movie';
    const tmdbId = Number(req.params.tmdbId);
    if (!Number.isFinite(tmdbId) || !isTmdbReady(db)) {
      res.status(404).json({ error: msg(req, db, 'titleNotFound') });
      return;
    }
    try {
      const [details, index] = await Promise.all([getDetails(db, type, tmdbId, langParam(req, db)), getLibraryIndex(db)]);
      const { numberOfSeasons: _n, originalLanguage: _l, voteCount: _v, adult: _a, ...rest } = details;
      // Looked up alongside the rest; never fails, and is left out when OMDb is slow.
      const rating = imdbRating(db, details.imdbId);
      const tvdbId = details.tvdbId ?? (type === 'series' ? await traktTvdbId(db, tmdbId) : undefined);
      const existing = activeRequestFor(db, type, tmdbId);
      const body: TitleDetails = {
        ...rest,
        tvdbId,
        onServer:
          type === 'movie'
            ? { hd: index.movieFiles.hd.has(tmdbId), '4k': index.movieFiles['4k'].has(tmdbId) }
            : onServer(index, type, tmdbId, tvdbId),
        comingToServer: comingToServer(index, type, tmdbId),
        existingRequest: existing && (user.role === 'admin' || existing.userId === user.id) ? existing : existing ? { ...existing, username: '' } : undefined,
      };
      if (type === 'series') {
        body.serverSeasons = await seriesSeasonsOnServer(db, tvdbId);
        const active = db.requests.filter(
          (r) =>
            r.mediaType === 'series' &&
            r.tmdbId === tmdbId &&
            r.status !== 'declined' &&
            r.status !== 'failed' &&
            r.status !== 'removed'
        );
        body.requestedSeasons = {
          hd: [...new Set(active.filter((r) => !r.is4k).flatMap((r) => r.requestedSeasons || []))],
          '4k': [...new Set(active.filter((r) => r.is4k).flatMap((r) => r.requestedSeasons || []))],
        };
      }
      body.imdbRating = await rating;
      res.json(body);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : msg(req, db, 'detailsFailed') });
    }
  });

  /** IMDb ratings for the posters on "Add a wish", asked for after the titles are shown. */
  app.post('/api/imdb/ratings', async (req, res) => {
    const db = loadStore();
    if (!getEffectiveUser(req, db)) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    const ratings: Record<string, number> = {};
    if (isTmdbReady(db) && isOmdbReady(db)) {
      const lang = langParam(req, db);
      const { titles } = (req.body || {}) as { titles?: unknown };
      await mapLimit((Array.isArray(titles) ? titles : []).slice(0, 50), 6, async (entry) => {
        const { type, tmdbId } = (entry || {}) as { type?: unknown; tmdbId?: unknown };
        if ((type !== 'movie' && type !== 'series') || !Number.isInteger(tmdbId)) return;
        try {
          const { imdbId } = await getDetails(db, type, tmdbId as number, lang);
          const rating = await imdbRating(db, imdbId, { poster: true });
          if (rating) ratings[`${type}:${tmdbId}`] = rating;
        } catch {
          // The poster is shown without an IMDb rating.
        }
      });
    }
    res.json({ ratings });
  });

  /** Where the titles are on the media server, for those that are there (see mediaLinks.ts). */
  app.post('/api/media/links', async (req, res) => {
    const db = loadStore();
    if (!getEffectiveUser(req, db)) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    const { titles } = (req.body || {}) as { titles?: unknown };
    const wanted = (Array.isArray(titles) ? titles : []).slice(0, 5000).flatMap((entry): TitleRef[] => {
      const { type, tmdbId, tvdbId } = (entry || {}) as { type?: unknown; tmdbId?: unknown; tvdbId?: unknown };
      if ((type !== 'movie' && type !== 'series') || !Number(tmdbId)) return [];
      return [{ type, tmdbId: Number(tmdbId), tvdbId: Number(tvdbId) || undefined }];
    });
    res.json({ links: await mediaLinks(db, wanted) });
  });

  // --- Requests ---
  /** Wishes and notifications only (same rules as /api/bootstrap), polled so the menu badges stay current. */
  app.get('/api/requests', (req, res) => {
    const db = loadStore();
    const user = getEffectiveUser(req, db);
    if (!user) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    const isAdmin = user.role === 'admin';
    res.json({
      requests: isAdmin ? db.requests : db.requests.filter((r) => r.userId === user.id),
      notifications: db.notifications.filter((n) => n.userId === user.id || isAdmin),
      // So an open page notices that the role was given or taken away.
      role: user.role,
    });
  });

  app.post('/api/requests', async (req, res) => {
    const db = loadStore();
    const user = getEffectiveUser(req, db);
    if (!user) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    const { tmdbId, type, seasons, is4k } = req.body as {
      tmdbId?: number;
      type?: MediaType;
      seasons?: number[];
      is4k?: boolean;
    };
    const mediaType: MediaType = type === 'series' ? 'series' : 'movie';
    const wants4k = Boolean(is4k);
    if (!tmdbId || !Number.isFinite(Number(tmdbId))) {
      res.status(400).json({ error: msg(req, db, 'missingTmdbId') });
      return;
    }
    if (!isTmdbReady(db)) {
      res.status(503).json({ error: msg(req, db, 'tmdbNotSetUp') });
      return;
    }
    const target = serviceFor(mediaType === 'movie' ? 'radarr' : 'sonarr', wants4k);
    if (!isEndpointReady(db.integrations[target])) {
      res.status(400).json({ error: msg(req, db, wants4k ? 'no4kServer' : 'noServer') });
      return;
    }

    if (!canRequest(user, mediaType, wants4k)) {
      const key: MessageKey =
        mediaType === 'movie'
          ? wants4k ? 'noPermissionMovie4k' : 'noPermissionMovie'
          : wants4k ? 'noPermissionSeries4k' : 'noPermissionSeries';
      res.status(403).json({ error: msg(req, db, key) });
      return;
    }
    if (quotaRemaining(db, user, mediaType) <= 0) {
      res.status(429).json({ error: msg(req, db, mediaType === 'movie' ? 'movieQuotaUsed' : 'seriesQuotaUsed') });
      return;
    }
    // Movies: one active wish. Series: a new wish is fine as long as it asks for other seasons.
    const requestedNow = (seasons || []).filter((n) => Number.isInteger(n) && n > 0);
    const duplicate = overlappingWish(db, mediaType, Number(tmdbId), wants4k, requestedNow);
    if (duplicate) {
      res.status(409).json({ error: msg(req, db, mediaType === 'series' ? 'duplicateSeasons' : 'duplicateTitle') });
      return;
    }

    let details;
    try {
      details = await getDetails(db, mediaType, Number(tmdbId), db.settings.defaultLanguage);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : msg(req, db, 'tmdbTitleFailed') });
      return;
    }
    const tvdbId = details.tvdbId ?? (mediaType === 'series' ? await traktTvdbId(db, details.tmdbId) : undefined);
    if (mediaType === 'series' && !tvdbId) {
      res.status(422).json({ error: msg(req, db, 'missingTvdb') });
      return;
    }
    const index = await getLibraryIndex(db);
    if (onServer(index, mediaType, details.tmdbId, tvdbId)[wants4k ? '4k' : 'hd'] && mediaType === 'movie') {
      res.status(409).json({ error: msg(req, db, 'alreadyOnServer') });
      return;
    }

    const nowIso = new Date().toISOString();
    let validSeasons = requestedNow;
    if (mediaType === 'series') {
      // Leave out seasons that are already on the chosen server.
      const onServerSeasons = (await seriesSeasonsOnServer(db, tvdbId))[wants4k ? '4k' : 'hd'];
      const wanted = validSeasons.length ? validSeasons : (details.seasons || []).map((s) => s.seasonNumber);
      validSeasons = wanted.filter((n) => !onServerSeasons.includes(n));
      if (!validSeasons.length) {
        res.status(409).json({ error: msg(req, db, 'seasonsOnServer') });
        return;
      }
    }
    const record: MediaRequest = {
      id: `req-${Date.now()}`,
      tmdbId: details.tmdbId,
      tvdbId,
      mediaType,
      mediaTitle: details.title,
      year: details.year || new Date().getFullYear(),
      posterUrl: details.posterUrl,
      userId: user.id,
      username: user.username,
      status: 'pending',
      is4k: wants4k,
      requestedSeasons: mediaType === 'series' ? validSeasons : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
      approvedAt: null,
      availableAt: null,
    };

    db.requests.unshift(record);
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      userId: user.id,
      type: 'request_submitted',
      mediaId: requestMediaId(record),
      mediaTitle: record.mediaTitle,
      mediaType,
      message: tr(user.language ?? systemLang(db), 'notifRequestSent', { title: `${record.mediaTitle}${wants4k ? ' (4K)' : ''}` }),
      channels: ['in_app'],
      read: false,
      createdAt: nowIso,
    });
    appendLog(db, 'info', 'system', sysMsg(db, 'logRequested', { user: user.username, title: `${record.mediaTitle}${wants4k ? ' (4K)' : ''}` }));
    saveStore(db);
    void sendRequestEmail(db, 'request_created', record);
    res.status(201).json({ request: record, user: publicUser(db, user) });
  });

  app.post('/api/notifications/read', (req, res) => {
    const db = loadStore();
    const user = getSessionUser(req, db);
    const { id } = req.body as { id?: string };
    for (const n of db.notifications) {
      if (!user || n.userId === user.id || user.role === 'admin') {
        if (!id || n.id === id) {
          n.read = true;
        }
      }
    }
    saveStore(db);
    res.json({ ok: true });
  });

  // --- Admin Endpoints ---
  function requireAdmin(req: Request, res: Response, db: StoredDatabase): UserAccount | null {
    const user = getEffectiveUser(req, db);
    if (!user || user.role !== 'admin') {
      res.status(403).json({ error: msg(req, db, 'adminOnly') });
      return null;
    }
    return user;
  }

  app.patch('/api/admin/integrations', (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;

    type ServicePatch = {
      enabled?: boolean;
      url?: string;
      apiKey?: string;
      serverName?: string;
      /** Jellyfin and Emby: the address users open the server on, when it is not the one Guiderr uses. */
      publicUrl?: string;
      machineIdentifier?: string;
      clientId?: string;
      qualityProfileId?: number | null;
      rootFolder?: string;
    };
    const body = req.body as Partial<Record<ServiceKey, ServicePatch>> & {
      notifications?: {
        ntfyUrl?: string;
        ntfyTopic?: string;
        fcmEnabled?: boolean;
        fcmServerKey?: string;
        webhookSecret?: string;
        notifyOnApproved?: boolean;
        notifyOnAvailable?: boolean;
      };
    };

    // Checked before anything is changed, so a mistake here does not save half of the form.
    const publicUrls: Partial<Record<JellyfinLikeType, string>> = {};
    for (const svc of ['jellyfin', 'emby'] as const) {
      const typed = body[svc]?.publicUrl;
      if (typeof typed !== 'string') continue;
      const clean = cleanPublicUrl(typed);
      if (clean === null) {
        res.status(400).json({ error: msg(req, db, 'invalidUserAddress', { url: typed }) });
        return;
      }
      publicUrls[svc] = clean;
    }

    for (const svc of SERVICES) {
      const incoming = body[svc];
      if (!incoming) continue;
      const target = db.integrations[svc];
      if (isJellyfinLike(svc) && publicUrls[svc] !== undefined) target.extra.publicUrl = publicUrls[svc];
      if (typeof incoming.enabled === 'boolean') target.enabled = incoming.enabled;
      const oldUrl = target.url;
      if (typeof incoming.url === 'string') target.url = incoming.url.trim();
      if (typeof incoming.apiKey === 'string' && incoming.apiKey.trim() !== '') {
        target.secretEncrypted = encryptSecret(incoming.apiKey.trim());
      }
      // The name of the installation's own media server is also the name in the guide heading.
      if (isMediaServerType(svc) && typeof incoming.serverName === 'string') {
        const cleanName = incoming.serverName.trim() || mediaServerName(svc);
        target.extra.serverName = cleanName;
        if (svc === (db.mediaServer || 'plex')) {
          db.branding.serverName = cleanName;
          db.branding.updatedAt = new Date().toISOString();
        }
      }
      if (svc === 'plex') {
        if (typeof incoming.machineIdentifier === 'string') target.extra.machineIdentifier = incoming.machineIdentifier;
        if (typeof incoming.clientId === 'string' && incoming.clientId.trim() !== '') {
          target.extra.clientId = incoming.clientId.trim();
        }
      }
      if ((ARR_SERVICES as string[]).includes(svc)) {
        const before = `${target.extra.qualityProfileId || ''} ${oldUrl}`;
        if (incoming.qualityProfileId === null) delete target.extra.qualityProfileId;
        else if (typeof incoming.qualityProfileId === 'number') target.extra.qualityProfileId = incoming.qualityProfileId;
        if (typeof incoming.rootFolder === 'string') target.extra.rootFolder = incoming.rootFolder.trim();
        // A new default should be used, and on another server the ids mean other profiles.
        if (before !== `${target.extra.qualityProfileId || ''} ${target.url}`) {
          for (const u of db.users) delete u.lastProfiles?.[svc as ArrServiceKey];
        }
      }
    }

    if (body.notifications) {
      const n = body.notifications;
      if (typeof n.ntfyUrl === 'string') db.integrations.notifications.ntfyUrl = n.ntfyUrl.trim();
      if (typeof n.ntfyTopic === 'string') db.integrations.notifications.ntfyTopic = n.ntfyTopic.trim();
      if (typeof n.fcmEnabled === 'boolean') db.integrations.notifications.fcmEnabled = n.fcmEnabled;
      if (typeof n.notifyOnApproved === 'boolean') db.integrations.notifications.notifyOnApproved = n.notifyOnApproved;
      if (typeof n.notifyOnAvailable === 'boolean') db.integrations.notifications.notifyOnAvailable = n.notifyOnAvailable;
      if (typeof n.fcmServerKey === 'string' && n.fcmServerKey.trim() !== '') {
        db.integrations.notifications.fcmServerKeyEncrypted = encryptSecret(n.fcmServerKey.trim());
      }
      if (typeof n.webhookSecret === 'string' && n.webhookSecret.trim() !== '') {
        db.integrations.notifications.webhookSecretEncrypted = encryptSecret(n.webhookSecret.trim());
      }
    }

    clearCache();
    appendLog(db, 'info', 'system', 'Admin updated integration configuration and encrypted secrets.');
    saveStore(db);
    res.json(toPublicIntegrations(db));
  });

  app.patch('/api/admin/settings', (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    const body = req.body as Partial<typeof db.settings>;
    if (body.defaultLanguage !== undefined) {
      if (!VALID_LANGS.includes(body.defaultLanguage)) {
        res.status(400).json({ error: msg(req, db, 'invalidLanguage') });
        return;
      }
      db.settings.defaultLanguage = body.defaultLanguage;
      // E-mail templates that are still a default follow the system language.
      syncDefaultEmailTemplates(db);
    }
    if (body.guideDaysAhead !== undefined) {
      const days = Math.round(Number(body.guideDaysAhead));
      if (!Number.isFinite(days) || days < 1 || days > 90) {
        res.status(400).json({ error: msg(req, db, 'guideDaysRange') });
        return;
      }
      db.settings.guideDaysAhead = days;
    }
    if (body.timeFormat === '24h' || body.timeFormat === '12h') db.settings.timeFormat = body.timeFormat;
    if (body.defaultMovieQuota) db.settings.defaultMovieQuota = mergeQuota(db.settings.defaultMovieQuota, body.defaultMovieQuota);
    if (body.defaultTvQuota) db.settings.defaultTvQuota = mergeQuota(db.settings.defaultTvQuota, body.defaultTvQuota);
    if (body.defaultPermissions) {
      db.settings.defaultPermissions = mergePermissions(db.settings.defaultPermissions, body.defaultPermissions);
    }
    appendLog(db, 'info', 'system', sysMsg(db, 'logSettingsUpdated', { lang: db.settings.defaultLanguage, days: db.settings.guideDaysAhead }));
    saveStore(db);
    res.json(db.settings);
  });

  /**
   * A copy of the store where one service uses the URL/API key typed in the admin form,
   * so connections can be tested before anything is saved. `unsaved` is true when the
   * values differ from what is stored.
   */
  function withFormValues(db: StoredDatabase, service: ServiceKey, body: unknown): { db: StoredDatabase; unsaved: boolean } {
    const { url, apiKey } = (body || {}) as { url?: string; apiKey?: string };
    const stored = db.integrations[service];
    const newUrl = typeof url === 'string' ? url.trim() : stored.url;
    const newKey = typeof apiKey === 'string' && apiKey.trim() !== '' ? apiKey.trim() : null;
    const unsaved = newUrl !== stored.url || (newKey !== null && newKey !== decryptSecret(stored.secretEncrypted));
    if (!unsaved) return { db, unsaved: false };
    const endpoint = {
      ...stored,
      extra: { ...stored.extra },
      url: newUrl,
      secretEncrypted: newKey !== null ? encryptSecret(newKey) : stored.secretEncrypted,
    };
    return { db: { ...db, integrations: { ...db.integrations, [service]: endpoint } }, unsaved: true };
  }

  app.post('/api/admin/arr/:service/options', async (req, res) => {
    const stored = loadStore();
    const admin = requireAdmin(req, res, stored);
    if (!admin) return;
    const service = req.params.service as ArrServiceKey;
    if (!ARR_SERVICES.includes(service)) {
      res.status(400).json({ error: msg(req, stored, 'invalidService') });
      return;
    }
    const { db } = withFormValues(stored, service, req.body);
    if (!db.integrations[service].url || !decryptSecret(db.integrations[service].secretEncrypted)) {
      res.status(400).json({ error: msg(req, stored, 'fillUrlAndKey') });
      return;
    }
    // From the approve dialog: also tell whether the title is already there (it then keeps its folder).
    const { type, tmdbId, tvdbId } = (req.body || {}) as { type?: string; tmdbId?: number; tvdbId?: number };
    try {
      const options = await getArrOptions(db, service);
      options.lastProfileId = options.qualityProfiles.find((p) => p.id === admin.lastProfiles?.[service])?.id;
      if (type === 'movie' || type === 'series') {
        const found = await existingTitle(db, service, type, Number(tmdbId) || undefined, Number(tvdbId) || undefined).catch(() => null);
        if (found) options.existing = { ...found, upgradeProfileId: upgradeProfile(options, found.qualityProfileId) };
      }
      res.json(options);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : msg(req, stored, 'profilesFailed') });
    }
  });

  app.post('/api/admin/plex/select-server', (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;

    const { machineIdentifier, connectionUri } = req.body as {
      machineIdentifier?: string;
      connectionUri?: string;
    };
    const server = (db.discoveredPlexServers || []).find((s) => s.machineIdentifier === machineIdentifier);
    if (!server) {
      res.status(404).json({ error: msg(req, db, 'plexServerNotFound') });
      return;
    }

    const fallbackConn =
      server.connections.find((c) => !c.relay && c.uri.startsWith('https://')) ||
      server.connections.find((c) => !c.relay) ||
      server.connections[0];
    const chosenUri = (connectionUri && connectionUri.trim()) || fallbackConn?.uri || db.integrations.plex.url;

    db.integrations.plex.enabled = true;
    db.integrations.plex.url = chosenUri;
    db.integrations.plex.extra.serverName = server.name;
    db.branding.serverName = server.name;
    db.branding.updatedAt = new Date().toISOString();
    db.integrations.plex.extra.machineIdentifier = server.machineIdentifier;
    if (server.accessTokenEncrypted) {
      db.integrations.plex.secretEncrypted = server.accessTokenEncrypted;
    }
    db.integrations.plex.lastStatus = 'untested';
    db.integrations.plex.lastMessage = sysMsg(db, 'plexServerChosen', { name: server.name });

    appendLog(db, 'info', 'plex', `Admin selected Plex server "${server.name}" (${chosenUri}).`);
    saveStore(db);
    res.json({
      integrations: toPublicIntegrations(db),
      discoveredPlexServers: toPublicDiscoveredServers(db),
    });
  });

  app.post('/api/admin/setup/reset', (req, res) => {
    const db = loadStore();
    if (db.ownerUserId && !requireAdmin(req, res, db)) return;
    resetStoreToFreshSetup();
    clearCache();
    res.clearCookie('guiderr_sid');
    res.json({ ok: true });
  });

  app.post('/api/admin/integrations/:service/test', async (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    const service = req.params.service as ServiceKey | 'ntfy';

    if (service === 'ntfy') {
      const ok = await dispatchNtfyNotification(
        db,
        sysMsg(db, 'ntfyTestTitle'),
        sysMsg(db, 'ntfyTestBody'),
        'default'
      );
      saveStore(db);
      res.json({ ok, message: msg(req, db, ok ? 'ntfySent' : 'ntfyFailed') });
      return;
    }

    if (!SERVICES.includes(service)) {
      res.status(400).json({ error: msg(req, db, 'invalidService') });
      return;
    }

    // Test what is typed in the form; only record the result when it matches the saved settings.
    const { db: testDb, unsaved } = withFormValues(db, service, req.body);
    const result = await testServiceConnection(service, testDb);
    const logSource =
      isMediaServerType(service) || service === 'tmdb' || service === 'trakt' || service === 'omdb'
        ? service
        : service.startsWith('sonarr')
          ? 'sonarr'
          : 'radarr';
    appendLog(
      db,
      result.ok ? 'info' : 'warn',
      logSource,
      sysMsg(db, unsaved ? 'logConnectionTestUnsaved' : 'logConnectionTest', { service, message: result.message })
    );
    if (!unsaved) {
      const ep = db.integrations[service];
      ep.lastTestedAt = new Date().toISOString();
      ep.lastStatus = result.ok ? 'ok' : 'error';
      ep.lastMessage = result.message;
    }
    saveStore(db);
    res.json({ ...result, unsaved, integrations: toPublicIntegrations(db) });
  });

  app.post('/api/admin/sync', async (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    const summary = await runFullIntegrationSync(db);
    saveStore(db);
    res.json({
      ...summary,
      integrations: toPublicIntegrations(db),
      logs: db.logs.slice(0, 40),
    });
  });

  app.post('/api/admin/branding', (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    const incoming = req.body as Partial<BrandingConfig>;
    const media = db.mediaServer || 'plex';
    const cleanServerName =
      typeof incoming.serverName === 'string'
        ? incoming.serverName.trim() || mediaServerName(media)
        : db.branding.serverName || String(db.integrations[media].extra.serverName || mediaServerName(media));

    // Images: undefined = keep, null = remove, otherwise a data URL of an allowed image type.
    const image = (
      value: string | null | undefined,
      current: string | null | undefined,
      allowed: RegExp,
      errorKey: MessageKey
    ): string | null => {
      if (value === undefined) return current ?? null;
      if (value === null || value === '') return null;
      if (typeof value !== 'string' || !allowed.test(value)) {
        throw new Error(msg(req, db, errorKey));
      }
      return value;
    };
    let logoDataUrl: string | null;
    let faviconDataUrl: string | null;
    let emailLogoDataUrl: string | null;
    try {
      logoDataUrl = image(incoming.logoDataUrl, db.branding.logoDataUrl, /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/, 'logoWrongType');
      faviconDataUrl = image(
        incoming.faviconDataUrl,
        db.branding.faviconDataUrl,
        /^data:image\/(x-icon|vnd\.microsoft\.icon|png|svg\+xml);base64,/,
        'faviconWrongType'
      );
      // E-mail clients do not show SVG, so the e-mail logo must be a bitmap.
      emailLogoDataUrl = image(
        incoming.emailLogoDataUrl,
        db.branding.emailLogoDataUrl,
        /^data:image\/(png|jpe?g|gif);base64,/,
        'emailLogoWrongType'
      );
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : msg(req, db, 'invalidImage') });
      return;
    }

    db.integrations[media].extra.serverName = cleanServerName;
    db.branding = {
      appName: incoming.appName?.trim() || db.branding.appName,
      serverName: cleanServerName,
      logoDataUrl,
      faviconDataUrl,
      emailLogoDataUrl,
      watermark: incoming.watermark
        ? {
            enabled: Boolean(incoming.watermark.enabled),
            opacity: Math.min(30, Math.max(1, Math.round(Number(incoming.watermark.opacity) || 6))),
          }
        : db.branding.watermark,
      palette: incoming.palette || db.branding.palette,
      updatedAt: new Date().toISOString(),
    };
    appendLog(
      db,
      'info',
      'system',
      `Branding updated (${db.branding.appName}, server "${cleanServerName}", primary ${db.branding.palette.primary}).`
    );
    saveStore(db);
    res.json(db.branding);
  });

  // --- Regretted wishes: the user asks for a wish they got to be deleted, the admin decides ---
  /** Longest regret reason or admin answer kept. */
  const MAX_REGRET_TEXT = 500;
  const regretText = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX_REGRET_TEXT) : '') || undefined;
  const arrLabel = (service: string) => `${service.startsWith('sonarr') ? 'Sonarr' : 'Radarr'}${service.endsWith('4k') ? ' 4K' : ''}`;

  app.post('/api/requests/:id/regret', (req, res) => {
    const db = loadStore();
    const user = getEffectiveUser(req, db);
    if (!user) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    const wish = db.requests.find((r) => r.id === req.params.id && r.userId === user.id);
    if (!wish) {
      res.status(404).json({ error: msg(req, db, 'requestNotFound') });
      return;
    }
    if (wish.status !== 'approved' && wish.status !== 'downloading' && wish.status !== 'available') {
      res.status(400).json({ error: msg(req, db, 'regretNotAllowed') });
      return;
    }
    if (wish.regret?.status === 'pending') {
      res.status(409).json({ error: msg(req, db, 'regretAlreadySent') });
      return;
    }
    if (wish.regret?.status === 'declined') {
      // The admin chose to keep it; the user cannot ask again for the same wish.
      res.status(409).json({ error: msg(req, db, 'regretDecided') });
      return;
    }
    const now = new Date().toISOString();
    wish.regret = { status: 'pending', reason: regretText((req.body as { reason?: unknown }).reason), requestedAt: now };
    wish.updatedAt = now;
    notifyRegret(db, wish, 'regret_submitted');
    appendLog(db, 'info', 'system', sysMsg(db, 'logRegretSent', { user: wish.username, title: wish.mediaTitle }));
    saveStore(db);
    void sendRequestEmail(db, 'regret_created', wish);
    res.json({ request: wish });
  });

  /** The user takes back a regret the admin has not decided on yet. */
  app.delete('/api/requests/:id/regret', (req, res) => {
    const db = loadStore();
    const user = getEffectiveUser(req, db);
    if (!user) {
      res.status(401).json({ error: msg(req, db, 'signInRequired') });
      return;
    }
    const wish = db.requests.find((r) => r.id === req.params.id && r.userId === user.id);
    if (!wish || wish.regret?.status !== 'pending') {
      res.status(400).json({ error: msg(req, db, 'regretNotPending') });
      return;
    }
    delete wish.regret;
    wish.updatedAt = new Date().toISOString();
    saveStore(db);
    res.json({ request: wish });
  });

  /** What approving a regret would delete, shown to the admin before deciding. */
  app.get('/api/admin/requests/:id/regret-plan', async (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    const wish = db.requests.find((r) => r.id === req.params.id);
    if (!wish) {
      res.status(404).json({ error: msg(req, db, 'requestNotFound') });
      return;
    }
    try {
      res.json(await planRegret(db, wish));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : msg(req, db, 'unknownError') });
    }
  });

  app.post('/api/admin/requests/:id/regret', async (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    const wish = db.requests.find((r) => r.id === req.params.id);
    if (!wish || wish.regret?.status !== 'pending') {
      res.status(400).json({ error: msg(req, db, 'regretNotPending') });
      return;
    }
    const { decision, answer } = req.body as { decision?: unknown; answer?: unknown };
    if (decision !== 'approve' && decision !== 'decline') {
      res.status(400).json({ error: msg(req, db, 'invalidStatus') });
      return;
    }
    const now = new Date().toISOString();
    const regret = wish.regret;
    regret.answer = regretText(answer);
    regret.decidedAt = now;
    wish.updatedAt = now;

    if (decision === 'approve') {
      const plan = await planRegret(db, wish);
      try {
        await carryOutRegret(db, wish, plan);
      } catch (err) {
        // Nothing is saved: the regret stays waiting, so the admin can try again.
        const message = err instanceof Error ? err.message : sysMsg(db, 'unknownError');
        res.status(422).json({ error: msg(req, db, 'regretDeleteFailed', { service: arrLabel(plan.service), message }) });
        return;
      }
      const deleted = plan.inArr && plan.action !== 'keep';
      if (deleted) void refreshMediaLibraries(db, wish.mediaType);
      if (plan.action === 'deleteTitle') wish.arrId = undefined;
      regret.status = 'approved';
      wish.status = 'removed';
      const what =
        plan.action === 'deleteTitle' && plan.inArr
          ? sysMsg(db, 'regretDidTitle', { service: arrLabel(plan.service) })
          : plan.action === 'deleteSeasons'
            ? sysMsg(db, 'regretDidSeasons', { seasons: plan.seasons.join(', '), service: arrLabel(plan.service) })
            : sysMsg(db, 'regretDidKeep');
      appendLog(db, 'info', wish.mediaType === 'movie' ? 'radarr' : 'sonarr', sysMsg(db, 'logRegretApproved', { title: wish.mediaTitle, user: wish.username, what }));
      notifyRegret(db, wish, 'regret_approved');
      saveStore(db);
      void sendRequestEmail(db, 'regret_approved', wish);
      res.json({ request: wish, plan });
      return;
    }

    regret.status = 'declined';
    appendLog(db, 'info', 'system', sysMsg(db, 'logRegretDeclined', { title: wish.mediaTitle, user: wish.username }));
    notifyRegret(db, wish, 'regret_declined');
    saveStore(db);
    void sendRequestEmail(db, 'regret_declined', wish);
    res.json({ request: wish });
  });

  /** Longest decline reason kept (the dialog stops at the same length). */
  const MAX_DECLINE_REASON = 500;

  app.post('/api/admin/requests/:id/status', async (req, res) => {
    const db = loadStore();
    const admin = requireAdmin(req, res, db);
    if (!admin) return;
    const { status, rootFolder, qualityProfileId, tags, seasons, reason, standardInstead } = req.body as {
      status?: RequestStatus;
      reason?: unknown;
      rootFolder?: string;
      qualityProfileId?: number;
      tags?: unknown;
      seasons?: unknown;
      /** A 4K wish approved in standard quality: declined in 4K, sent to the regular Sonarr/Radarr. */
      standardInstead?: unknown;
    };
    // Folder, quality and tags picked in the approve dialog (otherwise the admin panel defaults are used).
    const choice = {
      rootFolder: typeof rootFolder === 'string' && rootFolder.trim() ? rootFolder.trim() : undefined,
      qualityProfileId: Number(qualityProfileId) || undefined,
      tags: Array.isArray(tags) ? tags.map(Number).filter((n) => Number.isInteger(n) && n > 0) : undefined,
    };
    const reqRecord = db.requests.find((r) => r.id === req.params.id);
    if (!reqRecord) {
      res.status(404).json({ error: msg(req, db, 'requestNotFound') });
      return;
    }
    if (!status || !['approved', 'available', 'declined'].includes(status)) {
      res.status(400).json({ error: msg(req, db, 'invalidStatus') });
      return;
    }

    const toStandard = status === 'approved' && standardInstead === true;
    if (toStandard && !reqRecord.is4k) {
      res.status(400).json({ error: msg(req, db, 'notA4kWish') });
      return;
    }

    const nowIso = new Date().toISOString();
    const targetUser = db.users.find((u) => u.id === reqRecord.userId);
    const service = serviceFor(reqRecord.mediaType === 'movie' ? 'radarr' : 'sonarr', reqRecord.is4k && !toStandard);

    if (status === 'approved') {
      if (!isEndpointReady(db.integrations[service])) {
        res.status(400).json({ error: msg(req, db, 'serviceNotSetUp', { service }) });
        return;
      }
      // Series: the admin may add seasons that were not wished for, or leave some out.
      let chosen: number[] | undefined;
      if (reqRecord.mediaType === 'series' && Array.isArray(seasons)) {
        chosen = [...new Set(seasons.map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
        if (!chosen.length) {
          res.status(400).json({ error: msg(req, db, 'chooseSeason') });
          return;
        }
      }
      // In standard quality the wish must not repeat one that is there already. Checked before the wish is changed:
      // the store is shared in memory.
      if (toStandard && overlappingWish(db, reqRecord.mediaType, reqRecord.tmdbId, false, chosen || reqRecord.requestedSeasons || [], reqRecord.id)) {
        res.status(409).json({ error: msg(req, db, 'standardWishExists') });
        return;
      }
      if (chosen) reqRecord.requestedSeasons = chosen;
      try {
        // Whether the title is in this Sonarr/Radarr already. The profile is remembered for the next wish, but not from
        // a title that was there: that one starts on its own profile. That is only a help, so a failed lookup does not
        // stop the approval; in standard quality instead of 4K it also decides whether a regret may delete the title.
        const before = await existingTitle(db, service, reqRecord.mediaType, reqRecord.tmdbId, reqRecord.tvdbId).catch((err) => {
          if (toStandard) throw err;
          return null;
        });
        const isNew = choice.qualityProfileId !== undefined && !before;
        // Kept from an earlier try that failed halfway, when the title may have got its 4K profile already.
        if (!toStandard) {
          reqRecord.wasOnServer ||=
            (await isUpgradeTo4k(db, service, reqRecord.mediaType, reqRecord.tmdbId, reqRecord.tvdbId)) || undefined;
        }
        reqRecord.arrId =
          reqRecord.mediaType === 'movie'
            ? await addMovie(db, service, reqRecord.tmdbId, choice)
            : await addSeries(db, service, reqRecord.tvdbId!, reqRecord.requestedSeasons || [], choice);
        if (isNew) admin.lastProfiles = { ...admin.lastProfiles, [service]: choice.qualityProfileId };
        if (toStandard) {
          // From now on a wish in standard quality. A title that was there before is kept if the wish is regretted.
          const text = typeof reason === 'string' ? reason.trim().slice(0, MAX_DECLINE_REASON) : '';
          reqRecord.is4k = false;
          reqRecord.declined4k = { reason: text || undefined, at: nowIso };
          reqRecord.wasOnServer = before ? true : undefined;
        }
        reqRecord.status = 'approved';
        reqRecord.approvedAt = nowIso;
        reqRecord.statusMessage = undefined;
        reqRecord.declineReason = undefined;
        const event = toStandard ? 'request_declined_4k' : 'request_approved';
        createNotificationForRequestEvent(db, reqRecord, targetUser, event);
        void sendRequestEmail(db, event, reqRecord);
        appendLog(db, 'info', reqRecord.mediaType === 'movie' ? 'radarr' : 'sonarr', sysMsg(db, 'logArrAdded', { title: reqRecord.mediaTitle, service }));
        clearCache('arr:');
        clearCache('guide:');
        clearCache('upcoming:');
      } catch (err) {
        const message = err instanceof Error ? err.message : sysMsg(db, 'unknownError');
        reqRecord.status = 'failed';
        reqRecord.statusMessage = message;
        reqRecord.updatedAt = nowIso;
        appendLog(db, 'error', reqRecord.mediaType === 'movie' ? 'radarr' : 'sonarr', sysMsg(db, 'logArrAddFailed', { title: reqRecord.mediaTitle, service, message }));
        saveStore(db);
        res.status(502).json({ error: msg(req, db, 'arrAddFailed', { service, message }), request: reqRecord });
        return;
      }
    } else if (status === 'available') {
      markRequestAvailable(db, reqRecord);
    } else if (status === 'declined') {
      // Declined wishes no longer count towards the quota (usage is computed from the wishes).
      reqRecord.status = 'declined';
      reqRecord.updatedAt = nowIso;
      // The reason is optional; it is shown on the wish, in the notification and in the e-mail.
      const text = typeof reason === 'string' ? reason.trim().slice(0, MAX_DECLINE_REASON) : '';
      reqRecord.declineReason = text || undefined;
      createNotificationForRequestEvent(db, reqRecord, targetUser, 'request_declined');
      void sendRequestEmail(db, 'request_declined', reqRecord);
    }
    reqRecord.updatedAt = nowIso;
    saveStore(db);
    res.json({ request: reqRecord, notifications: db.notifications });
  });

  app.patch('/api/admin/users/:id', (req, res) => {
    const db = loadStore();
    const admin = requireAdmin(req, res, db);
    if (!admin) return;
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: msg(req, db, 'userNotFound') });
      return;
    }
    const body = req.body as Partial<UserAccount>;
    // Being an administrator in Guiderr has nothing to do with the rights on the media server. The owner always is one,
    // so there is always somebody who can give the role back.
    if ((body.role === 'admin' || body.role === 'user') && body.role !== target.role && target.serverUserId !== db.ownerUserId) {
      target.role = body.role;
      appendLog(db, 'info', 'auth', sysMsg(db, target.role === 'admin' ? 'logMadeAdmin' : 'logNoLongerAdmin', { admin: admin.username, user: target.username }));
    }
    // The owner can not be shut out; anyone else is signed out at once.
    if (typeof body.hasServerAccess === 'boolean' && target.serverUserId !== db.ownerUserId) {
      target.hasServerAccess = body.hasServerAccess;
      if (!target.hasServerAccess) {
        for (const [sid, s] of Object.entries(db.sessions)) if (s.userId === target.id) delete db.sessions[sid];
      }
    }
    // Jellyfin and Emby do not share e-mail addresses, so the admin can enter one (empty removes it).
    if (typeof body.email === 'string') {
      const email = body.email.trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ code: 'invalid_email', error: msg(req, db, 'invalidEmailAddress') });
        return;
      }
      target.email = email;
    }
    // Only the name shown in Guiderr; the user still signs in with their account on the media server.
    if (typeof body.username === 'string') setCustomName(db, target, body.username);
    if (body.movieQuota) target.movieQuota = mergeQuota(target.movieQuota, body.movieQuota);
    if (body.tvQuota) target.tvQuota = mergeQuota(target.tvQuota, body.tvQuota);
    if (body.permissions) target.permissions = mergePermissions(target.permissions, body.permissions);
    saveStore(db);
    res.json(publicUser(db, target));
  });

  // --- Import from Seerr (Overseerr / Jellyseerr) ---
  function seerrConnection(body: unknown) {
    const b = (body || {}) as { url?: unknown; apiKey?: unknown };
    return { url: String(b.url || ''), apiKey: String(b.apiKey || '') };
  }

  function seerrError(req: Request, res: Response, db: StoredDatabase, err: unknown) {
    const status = err instanceof HttpError && err.status < 500 ? err.status : 500;
    res.status(status).json({ error: err instanceof Error ? err.message : msg(req, db, 'unknownError') });
  }

  /** The users in Seerr, with how many requests each has and whether they already exist here. */
  app.post('/api/admin/import/seerr/users', async (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    try {
      // The address that reached Seerr, which can differ from the typed one (see connectSeerr).
      const conn = await connectSeerr(seerrConnection(req.body));
      res.json({ users: await previewSeerrUsers(db, conn), address: conn.tried ? null : conn.url });
    } catch (err) {
      seerrError(req, res, db, err);
    }
  });

  app.post('/api/admin/import/seerr', async (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    const ids = (req.body as { userIds?: unknown }).userIds;
    const userIds = Array.isArray(ids) ? ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    if (!userIds.length) {
      res.status(400).json({ error: msg(req, db, 'seerrNoUsersChosen') });
      return;
    }
    try {
      const result = await importFromSeerr(db, seerrConnection(req.body), userIds);
      appendLog(db, 'info', 'system', sysMsg(db, 'logSeerrImport', {
        created: result.usersCreated,
        linked: result.usersLinked,
        requests: result.requestsImported,
        skipped: result.requestsSkipped,
      }));
      saveStore(db);
      res.json(result);
    } catch (err) {
      seerrError(req, res, db, err);
    }
  });

  // --- Repair wished seasons that Sonarr does not monitor ---
  /** Wished series where a wished season is not marked for download in Sonarr. */
  app.post('/api/admin/arr/season-repair/scan', async (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    try {
      res.json({ items: await findSeasonRepairs(db) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : msg(req, db, 'unknownError') });
    }
  });

  /** Repairs the chosen series. They are checked again here, so only what still needs it is changed. */
  app.post('/api/admin/arr/season-repair', async (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    const raw = (req.body as { series?: unknown }).series;
    const chosen = new Set(
      (Array.isArray(raw) ? raw : []).map((s) => {
        const item = (s || {}) as { service?: unknown; seriesId?: unknown };
        return `${String(item.service)}:${Number(item.seriesId)}`;
      })
    );
    if (!chosen.size) {
      res.status(400).json({ error: msg(req, db, 'repairNoneChosen') });
      return;
    }
    const items = (await findSeasonRepairs(db)).filter((i) => chosen.has(`${i.service}:${i.seriesId}`));
    let repaired = 0;
    let seasons = 0;
    const failed: string[] = [];
    for (const item of items) {
      try {
        await repairSeasons(db, item.service, item.seriesId, item.seasons);
        repaired++;
        seasons += item.seasons.length;
      } catch {
        failed.push(item.title);
      }
    }
    appendLog(db, failed.length ? 'warn' : 'info', 'system', sysMsg(db, 'logSeasonRepair', { series: repaired, seasons }));
    saveStore(db);
    res.json({ repaired, seasons, failed });
  });

  // --- E-mail settings ---
  app.patch('/api/admin/email', (req, res) => {
    const db = loadStore();
    if (!requireAdmin(req, res, db)) return;
    db.email = applyEmailPatch(db.email, req.body);
    appendLog(db, 'info', 'email', sysMsg(db, 'logEmailSettingsSaved', { state: sysMsg(db, db.email.enabled ? 'on' : 'off'), provider: db.email.provider }));
    saveStore(db);
    res.json(toPublicEmail(db));
  });

  /**
   * Sends a test e-mail with the settings typed in the form (not saved). With `event`, the template
   * for that event is rendered with example values (or a real wish when `requestId` is given).
   */
  app.post('/api/admin/email/test', async (req, res) => {
    const db = loadStore();
    const admin = requireAdmin(req, res, db);
    if (!admin) return;
    const { settings, to, event, requestId } = req.body as {
      settings?: unknown;
      to?: string;
      event?: EmailEvent;
      requestId?: string;
    };
    const effective = applyEmailPatch(db.email, settings);
    const recipient = (to || admin.email || '').trim();
    if (!recipient.includes('@')) {
      res.status(400).json({ ok: false, message: msg(req, db, 'invalidRecipient') });
      return;
    }
    try {
      const lang = systemLang(db);
      const logo = emailLogo(db);
      let subject = sysMsg(db, 'testEmailSubject', { app: db.branding.appName });
      let text = `${logo ? '<logo>\n' : ''}${sysMsg(db, 'testEmailText', { app: db.branding.appName })}`;
      let coverUrl: string | null = null;
      if (event && effective.templates[event]) {
        const sample = db.requests.find((r) => r.id === requestId);
        let values: Record<string, string>;
        if (sample) {
          const tpl = effective.templates[event];
          values = await requestMacroValues(db, sample, `${tpl.subject}\n${tpl.body}`);
          coverUrl = values.poster_url || null;
        } else {
          // Example values; the cover is borrowed from the newest wish that has a poster, if any.
          coverUrl = db.requests.find((r) => /^https?:\/\//.test(r.posterUrl || ''))?.posterUrl || null;
          const example = sampleMacroValues(lang, db.settings.timeFormat === '12h');
          values = {
            ...example,
            logo: logo ? example.logo : '',
            cover: coverUrl ? example.cover : '',
            server_name: db.branding.serverName || mediaServerName(db.mediaServer),
            app_name: db.branding.appName,
            link: effective.publicUrl || example.link,
          };
        }
        subject = `[Test] ${renderTemplate(effective.templates[event].subject, values).replace(/\s+/g, ' ')}`;
        text = renderTemplate(effective.templates[event].body, values);
      } else {
        text = renderTemplate(text, { logo: logo ? sampleMacroValues(lang).logo : '' });
      }
      await sendEmail(db, effective, [recipient], subject, text, { cover: coverUrl });
      appendLog(db, 'info', 'email', sysMsg(db, 'testEmailSent', { to: recipient }));
      saveStore(db);
      // The test uses the form values; real notifications only use what is saved.
      const warning = db.email.enabled ? '' : msg(req, db, 'testEmailNotEnabled');
      res.json({ ok: true, message: `${msg(req, db, 'testEmailSent', { to: recipient })}${warning}`, warning: Boolean(warning) });
    } catch (err) {
      const message = err instanceof Error ? err.message : msg(req, db, 'unknownError');
      appendLog(db, 'warn', 'email', sysMsg(db, 'logTestEmailFailed', { message }));
      saveStore(db);
      res.json({ ok: false, message });
    }
  });

  // --- Webhook receivers (Sonarr, Radarr; the media servers' are only logged) ---
  app.post('/api/webhooks/:source', (req, res) => {
    const db = loadStore();
    const source = req.params.source as 'sonarr' | 'radarr' | 'plex' | 'jellyfin' | 'emby';
    if (!['sonarr', 'radarr', 'plex', 'jellyfin', 'emby'].includes(source)) {
      res.status(400).json({ error: msg(req, db, 'unknownWebhook') });
      return;
    }

    const configuredSecret = decryptSecret(db.integrations.notifications.webhookSecretEncrypted);
    const providedSecret = req.header('x-webhook-secret') || String(req.query.secret || '');
    if (configuredSecret && !secretsMatch(providedSecret, configuredSecret)) {
      res.status(401).json({ error: msg(req, db, 'invalidWebhookSecret') });
      return;
    }

    const payload = (req.body || {}) as {
      eventType?: string;
      /** Jellyfin's webhook plugin and Emby. */
      NotificationType?: string;
      Event?: string;
      movie?: { tmdbId?: number; title?: string };
      series?: { tvdbId?: number; tmdbId?: number; title?: string };
    };
    const event = String(payload.eventType || payload.NotificationType || payload.Event || 'unknown');

    // New downloads change what the guide and "already on server" checks should show.
    clearCache('arr:');
    clearCache('guide:');
    clearCache('upcoming:');
    clearCache('media:');

    const matches = db.requests.filter((r) => {
      if (r.status === 'declined' || r.status === 'available' || r.status === 'removed') return false;
      if (source === 'radarr') return r.mediaType === 'movie' && payload.movie?.tmdbId === r.tmdbId;
      if (source === 'sonarr') {
        return (
          r.mediaType === 'series' &&
          ((payload.series?.tvdbId && payload.series.tvdbId === r.tvdbId) ||
            (payload.series?.tmdbId && payload.series.tmdbId === r.tmdbId))
        );
      }
      return false;
    });

    const nowIso = new Date().toISOString();
    let checkArr = source === 'sonarr' && event === 'Download' && matches.length > 0;
    for (const r of matches) {
      if (event === 'Grab' && r.status === 'approved') {
        r.status = 'downloading';
        r.updatedAt = nowIso;
      } else if (event === 'Download' && r.mediaType === 'movie') {
        // One Radarr for both: the file may be the HD one, so ask Radarr.
        if (r.is4k && isSharedArr(db, 'radarr')) checkArr = true;
        else markRequestAvailable(db, r);
      }
    }
    const title = payload.movie?.title || payload.series?.title || '';
    appendLog(db, 'info', source, `Webhook ${source} (${event})${title ? ` for "${title}"` : ''}.`);
    saveStore(db);

    // Series are complete only when all requested seasons are in, so check Sonarr after imports.
    if (checkArr) {
      void refreshRequestStatuses(db).then((n) => n && saveStore(db));
    }
    res.json({ received: true, source, event, matchedRequests: matches.map((r) => r.id) });
  });

  // --- Vite dev middleware or static production build ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      // Built files in /assets have a content hash in their name and never change, so they can be cached
      // for good. index.html points at the current ones and must never be cached, or a browser or proxy
      // keeps showing the old app after an update.
      app.use(
        express.static(distDir, {
          index: false,
          setHeaders: (res, filePath) => {
            if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
          },
        })
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-store, must-revalidate');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Keep request statuses in step with Sonarr/Radarr even without webhooks.
  setInterval(() => {
    const db = loadStore();
    void refreshRequestStatuses(db)
      .then((n) => n && saveStore(db))
      .catch(() => undefined);
  }, 10 * 60 * 1000).unref();

  const server = app.listen(PORT, HOST, () => {
    console.log(`Guiderr ${APP_INFO.version}${APP_INFO.commit ? ` (${APP_INFO.commit})` : ''} listening on http://${HOST}:${PORT}`);
  });
  setHttpServer(server);

  // Log when this start is a new version (updated from the admin panel, a new image, or by hand).
  {
    const db = loadStore();
    if (db.lastRunVersion && db.lastRunVersion !== APP_INFO.version) {
      appendLog(db, 'info', 'system', sysMsg(db, 'logUpdated', { from: db.lastRunVersion, to: APP_INFO.version }));
    }
    if (db.lastRunVersion !== APP_INFO.version) {
      db.lastRunVersion = APP_INFO.version;
      saveStore(db);
    }
  }

  // Tell the admins once about each new version: a notification and a line in the log.
  startUpdateChecks((version) => {
    const db = loadStore();
    if (db.updateNotified === version) return;
    db.updateNotified = version;
    const now = new Date().toISOString();
    for (const admin of db.users.filter((u) => u.role === 'admin')) {
      const lang = admin.language ?? db.settings.defaultLanguage;
      db.notifications.unshift({
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: admin.id,
        type: 'update_available',
        mediaId: '',
        mediaTitle: `Guiderr ${version}`,
        message: tr(lang, 'notifUpdateAvailable', { version, current: APP_INFO.version }),
        channels: ['in_app'],
        read: false,
        createdAt: now,
      });
    }
    appendLog(db, 'info', 'system', sysMsg(db, 'logUpdateFound', { version, current: APP_INFO.version }));
    saveStore(db);
  });
}

void startServer();
