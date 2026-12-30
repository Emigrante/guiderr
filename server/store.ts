import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppNotification,
  ArrServiceKey,
  BrandingConfig,
  DiscoveredPlexServer,
  IntegrationsPublicView,
  LanguageCode,
  MediaRequest,
  MediaServerType,
  OperationalLog,
  EmailEvent,
  EmailTemplate,
  QuotaSetting,
  RequestPermissions,
  SystemSettings,
  UserAccount,
} from '../src/types.ts';
import { EMAIL_EVENT_IDS, defaultEmailTemplates, isDefaultTemplate, withCover } from '../src/utils/emailTemplate.ts';
import { LANGUAGE_CODES, parseLanguage } from '../src/i18n/languages.ts';
import { isMediaServerType } from '../src/utils/mediaServer.ts';
import { decryptSecret, encryptSecret, generateToken, maskSecret } from './crypto.ts';

export const VALID_LANGS: LanguageCode[] = LANGUAGE_CODES;
export const ARR_SERVICES: ArrServiceKey[] = ['sonarr', 'sonarr4k', 'radarr', 'radarr4k'];

export interface StoredIntegrationEndpoint {
  enabled: boolean;
  url: string;
  secretEncrypted: string;
  lastTestedAt: string | null;
  lastStatus: 'untested' | 'ok' | 'error';
  lastMessage: string;
  extra: Record<string, string | number | boolean>;
}

export interface StoredPlexServer extends DiscoveredPlexServer {
  accessTokenEncrypted?: string;
}

export interface StoredEmailSettings {
  enabled: boolean;
  provider: 'gmail' | 'smtp';
  host: string;
  port: number;
  security: 'ssl' | 'starttls' | 'none';
  username: string;
  passwordEncrypted: string;
  fromName: string;
  fromAddress: string;
  adminRecipients: string;
  publicUrl: string;
  templates: Record<EmailEvent, EmailTemplate>;
  /** Set once <cover> has been added to templates written before the macro existed. */
  coverAdded?: boolean;
}

export interface StoredDatabase {
  /** serverUserId of the person who set up the installation. */
  ownerUserId: string | null;
  /** Plex, Jellyfin or Emby: chosen by the first admin, the same for everyone after that. */
  mediaServer: MediaServerType | null;
  email: StoredEmailSettings;
  discoveredPlexServers: StoredPlexServer[];
  users: UserAccount[];
  branding: BrandingConfig;
  settings: SystemSettings;
  integrations: {
    plex: StoredIntegrationEndpoint;
    /** Jellyfin and Emby: url, an API key (or the setting-up admin's token), extra.serverName and extra.serverId. */
    jellyfin: StoredIntegrationEndpoint;
    emby: StoredIntegrationEndpoint;
    tmdb: StoredIntegrationEndpoint;
    trakt: StoredIntegrationEndpoint;
    omdb: StoredIntegrationEndpoint;
    sonarr: StoredIntegrationEndpoint;
    sonarr4k: StoredIntegrationEndpoint;
    radarr: StoredIntegrationEndpoint;
    radarr4k: StoredIntegrationEndpoint;
    notifications: {
      ntfyUrl: string;
      ntfyTopic: string;
      fcmEnabled: boolean;
      fcmServerKeyEncrypted: string;
      webhookSecretEncrypted: string;
      notifyOnApproved: boolean;
      notifyOnAvailable: boolean;
    };
    lastFullSyncAt: string | null;
  };
  requests: MediaRequest[];
  notifications: AppNotification[];
  logs: OperationalLog[];
  sessions: Record<string, { userId: string; createdAt: string }>;
  /** Newest Guiderr version the admins have been told about. */
  updateNotified?: string;
  /** Version that ran last, to log updates. */
  lastRunVersion?: string;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

export const DEFAULT_SETTINGS: SystemSettings = {
  // The language chosen in the installer (GUIDERR_LANGUAGE), shown on the first-visit page.
  defaultLanguage: parseLanguage(process.env.GUIDERR_LANGUAGE) ?? 'en',
  guideDaysAhead: 14,
  timeFormat: '24h',
  defaultMovieQuota: { limit: 5, period: 'month', unlimited: false },
  defaultTvQuota: { limit: 3, period: 'month', unlimited: false },
  defaultPermissions: { movie: true, movie4k: false, series: true, series4k: false },
};

export const UNLIMITED_QUOTA: QuotaSetting = { limit: 0, period: 'month', unlimited: true };
export const ALL_PERMISSIONS: RequestPermissions = { movie: true, movie4k: true, series: true, series4k: true };

export function defaultEmailSettings(lang: LanguageCode = DEFAULT_SETTINGS.defaultLanguage): StoredEmailSettings {
  return {
    enabled: false,
    provider: 'gmail',
    host: '',
    port: 587,
    security: 'starttls',
    username: '',
    passwordEncrypted: '',
    fromName: 'Guiderr',
    fromAddress: '',
    adminRecipients: '',
    publicUrl: '',
    templates: defaultEmailTemplates(lang),
    coverAdded: true,
  };
}

/**
 * Templates nobody has changed follow the system language (and get <cover>, which older defaults lacked).
 * Templates written by the admin are kept, but get <cover> added once after the macro was introduced.
 */
export function syncDefaultEmailTemplates(db: StoredDatabase): void {
  const defaults = defaultEmailTemplates(db.settings.defaultLanguage);
  for (const ev of EMAIL_EVENT_IDS) {
    const current = db.email.templates[ev];
    if (!current) {
      // An e-mail added in a newer version (e.g. for regretted wishes).
      db.email.templates[ev] = { ...defaults[ev] };
    } else if (isDefaultTemplate(ev, current)) {
      db.email.templates[ev] = { ...defaults[ev], enabled: current.enabled };
    } else if (!db.email.coverAdded) {
      db.email.templates[ev] = { ...current, body: withCover(current.body) };
    }
  }
  db.email.coverAdded = true;
}

/** A quota from an older version stored only the number. */
function toQuota(value: unknown, fallback: QuotaSetting): QuotaSetting {
  if (typeof value === 'number') return { limit: Math.max(0, value), period: 'month', unlimited: false };
  if (value && typeof value === 'object') return { ...fallback, ...(value as Partial<QuotaSetting>) };
  return { ...fallback };
}

function emptyEndpoint(extra: Record<string, string | number | boolean> = {}): StoredIntegrationEndpoint {
  return {
    enabled: false,
    url: '',
    secretEncrypted: '',
    lastTestedAt: null,
    lastStatus: 'untested',
    // Empty: the admin panel shows its own translated "not tested" text.
    lastMessage: '',
    extra,
  };
}

function createSeedStore(): StoredDatabase {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  const defaultUsers: UserAccount[] = [
    {
      id: 'usr-admin',
      serverUserId: 'plex-1001',
      username: 'henrik_admin',
      email: 'admin@guiderr.local',
      avatarInitials: 'HA',
      role: 'admin',
      hasServerAccess: true,
      language: null,
      movieQuota: { ...UNLIMITED_QUOTA },
      tvQuota: { ...UNLIMITED_QUOTA },
      permissions: { ...ALL_PERMISSIONS },
      movieQuotaUsed: 0,
      tvQuotaUsed: 0,
      lastLoginAt: hoursAgo(1),
    },
    {
      id: 'usr-standard',
      serverUserId: 'plex-2042',
      username: 'astrid_plex',
      email: 'astrid@guiderr.local',
      avatarInitials: 'AP',
      role: 'user',
      hasServerAccess: true,
      language: null,
      movieQuota: { ...DEFAULT_SETTINGS.defaultMovieQuota },
      tvQuota: { ...DEFAULT_SETTINGS.defaultTvQuota },
      permissions: { ...DEFAULT_SETTINGS.defaultPermissions },
      movieQuotaUsed: 0,
      tvQuotaUsed: 0,
      lastLoginAt: hoursAgo(4),
    },
  ];

  const defaultRequests: MediaRequest[] = [
    {
      id: 'req-demo-1',
      tmdbId: 882104,
      mediaType: 'movie',
      mediaTitle: 'Solaris Orbit',
      year: 2026,
      posterKey: 'poster_solaris_orbit',
      userId: 'usr-standard',
      username: 'astrid_plex',
      status: 'pending',
      is4k: false,
      createdAt: hoursAgo(2),
      updatedAt: hoursAgo(2),
      approvedAt: null,
      availableAt: null,
    },
    {
      id: 'req-demo-2',
      tmdbId: 259102,
      mediaType: 'series',
      mediaTitle: 'Arktisk Signal',
      year: 2026,
      posterKey: 'poster_arctic_signal',
      userId: 'usr-admin',
      username: 'henrik_admin',
      status: 'approved',
      is4k: true,
      requestedSeasons: [1],
      createdAt: hoursAgo(9),
      updatedAt: hoursAgo(5),
      approvedAt: hoursAgo(5),
      availableAt: null,
    },
  ];

  return {
    ownerUserId: null,
    mediaServer: null,
    email: defaultEmailSettings(),
    discoveredPlexServers: [],
    users: defaultUsers,
    branding: {
      appName: 'Guiderr',
      serverName: 'Plex',
      logoDataUrl: null,
      palette: {
        primary: '#E5A00D',
        primaryHover: '#F5B526',
        contrast: '#0B0F17',
        accent: '#38BDF8',
        surfaceTint: 'rgba(229, 160, 13, 0.08)',
      },
      updatedAt: hoursAgo(24),
    },
    settings: { ...DEFAULT_SETTINGS },
    integrations: {
      plex: emptyEndpoint({
        serverName: 'Plex',
        machineIdentifier: '',
        clientId: process.env.PLEX_CLIENT_ID || crypto.randomUUID(),
      }),
      jellyfin: emptyEndpoint({ serverName: '', serverId: '' }),
      emby: emptyEndpoint({ serverName: '', serverId: '' }),
      tmdb: emptyEndpoint(),
      trakt: emptyEndpoint(),
      omdb: emptyEndpoint(),
      sonarr: emptyEndpoint(),
      sonarr4k: emptyEndpoint(),
      radarr: emptyEndpoint(),
      radarr4k: emptyEndpoint(),
      notifications: {
        ntfyUrl: 'https://ntfy.sh',
        ntfyTopic: 'guiderr-alerts',
        fcmEnabled: false,
        fcmServerKeyEncrypted: '',
        webhookSecretEncrypted: encryptSecret(generateToken(16)),
        notifyOnApproved: true,
        notifyOnAvailable: true,
      },
      lastFullSyncAt: null,
    },
    requests: defaultRequests,
    notifications: [],
    logs: [
      {
        id: 'log-init',
        level: 'info',
        source: 'system',
        message: 'Guiderr backend initialized with local encrypted secret store.',
        createdAt: hoursAgo(24),
      },
    ],
    sessions: {},
  };
}

function createCleanProductionStore(): StoredDatabase {
  const base = createSeedStore();
  base.users = [];
  base.requests = [];
  base.notifications = [];
  base.logs = [
    {
      id: 'log-init',
      level: 'info',
      source: 'system',
      message: 'Guiderr initialized — ready for the first administrator to sign in.',
      createdAt: new Date().toISOString(),
    },
  ];
  return base;
}

/**
 * Brings a store written by an older version up to the current shape.
 * Safe to run on every load.
 */
function migrateStore(raw: Record<string, unknown>): StoredDatabase {
  const db = raw as unknown as StoredDatabase & {
    media?: Array<{ id: string; tmdbId?: number; tvdbId?: number }>;
    integrations: StoredDatabase['integrations'] & { overseerr?: StoredIntegrationEndpoint };
    ownerPlexId?: string | null;
  };

  // Before 2.0 Guiderr only knew Plex: the owner and the users had Plex ids.
  if (db.ownerUserId === undefined) db.ownerUserId = db.ownerPlexId ?? null;
  delete db.ownerPlexId;
  if (!isMediaServerType(db.mediaServer)) db.mediaServer = db.ownerUserId ? 'plex' : null;
  if (!Array.isArray(db.discoveredPlexServers)) db.discoveredPlexServers = [];
  if (!Array.isArray(db.requests)) db.requests = [];
  if (!Array.isArray(db.notifications)) db.notifications = [];
  if (!Array.isArray(db.logs)) db.logs = [];
  if (!db.sessions) db.sessions = {};

  // Settings (quotas used to live on the Overseerr integration).
  const legacyOverseerr = db.integrations.overseerr;
  const legacySettings = (db.settings || {}) as Partial<SystemSettings>;
  db.settings = {
    ...DEFAULT_SETTINGS,
    ...legacySettings,
    defaultMovieQuota: toQuota(
      legacySettings.defaultMovieQuota ?? legacyOverseerr?.extra?.defaultMovieQuota,
      DEFAULT_SETTINGS.defaultMovieQuota
    ),
    defaultTvQuota: toQuota(
      legacySettings.defaultTvQuota ?? legacyOverseerr?.extra?.defaultTvQuota,
      DEFAULT_SETTINGS.defaultTvQuota
    ),
    defaultPermissions: { ...DEFAULT_SETTINGS.defaultPermissions, ...(legacySettings.defaultPermissions || {}) },
  };
  if (!VALID_LANGS.includes(db.settings.defaultLanguage)) db.settings.defaultLanguage = DEFAULT_SETTINGS.defaultLanguage;

  // E-mail settings; templates added in later versions get their defaults.
  const emailDefaults = defaultEmailSettings(db.settings.defaultLanguage);
  db.email = {
    ...emailDefaults,
    ...(db.email || {}),
    coverAdded: db.email?.coverAdded ?? false,
    templates: { ...emailDefaults.templates, ...(db.email?.templates || {}) },
  };
  syncDefaultEmailTemplates(db);

  // Integrations: add new endpoints, drop Overseerr (requests now go straight to Sonarr/Radarr).
  for (const key of ['jellyfin', 'emby'] as const) {
    if (!db.integrations[key]) db.integrations[key] = emptyEndpoint({ serverName: '', serverId: '' });
  }
  for (const key of ['tmdb', 'trakt', 'omdb', 'sonarr', 'sonarr4k', 'radarr', 'radarr4k'] as const) {
    if (!db.integrations[key]) db.integrations[key] = emptyEndpoint();
    // Older versions stored a Norwegian placeholder; the panel now shows its own text.
    if (db.integrations[key].lastMessage === 'Ikke konfigurert') db.integrations[key].lastMessage = '';
    if (!db.integrations[key].extra) db.integrations[key].extra = {};
  }
  delete db.integrations.overseerr;
  if (db.integrations.plex.lastMessage === 'Ikke konfigurert') db.integrations.plex.lastMessage = '';
  if (!db.integrations.plex.extra.clientId) {
    db.integrations.plex.extra.clientId = process.env.PLEX_CLIENT_ID || crypto.randomUUID();
  }
  if (!db.branding.serverName) {
    db.branding.serverName = String(db.integrations.plex.extra.serverName || 'Plex');
  }

  // Users: languages that are no longer offered fall back to the system language.
  for (const u of db.users) {
    const old = u as UserAccount & { plexId?: string; hasPlexServerAccess?: boolean };
    if (old.serverUserId === undefined) old.serverUserId = old.plexId || '';
    if (old.hasServerAccess === undefined) old.hasServerAccess = old.hasPlexServerAccess ?? true;
    delete old.plexId;
    delete old.hasPlexServerAccess;
    if (u.language && !VALID_LANGS.includes(u.language)) u.language = null;
    if (u.language === undefined) u.language = null;
    // Quotas used to be plain numbers with no period.
    const legacy = u as UserAccount & { movieQuotaLimit?: number; tvQuotaLimit?: number };
    // The owner of the instance gets unlimited wishes, as new owners do.
    const isOwner = Boolean(db.ownerUserId) && u.serverUserId === db.ownerUserId;
    if (!u.movieQuota) u.movieQuota = isOwner ? { ...UNLIMITED_QUOTA } : toQuota(legacy.movieQuotaLimit, db.settings.defaultMovieQuota);
    if (!u.tvQuota) u.tvQuota = isOwner ? { ...UNLIMITED_QUOTA } : toQuota(legacy.tvQuotaLimit, db.settings.defaultTvQuota);
    if (!u.permissions) u.permissions = { ...(u.role === 'admin' ? ALL_PERMISSIONS : db.settings.defaultPermissions) };
    delete legacy.movieQuotaLimit;
    delete legacy.tvQuotaLimit;
  }

  // Requests: older ones referenced the removed local media catalogue.
  const legacyMedia = db.media || [];
  for (const r of db.requests as Array<MediaRequest & { mediaId?: string; overseerrRequestId?: number }>) {
    if (!r.tmdbId) {
      const m = legacyMedia.find((x) => x.id === r.mediaId);
      r.tmdbId = m?.tmdbId || 0;
      if (m?.tvdbId) r.tvdbId = m.tvdbId;
    }
    if (typeof r.is4k !== 'boolean') r.is4k = false;
    delete r.mediaId;
    delete r.overseerrRequestId;
  }
  delete db.media;

  return db;
}

let cachedDb: StoredDatabase | null = null;

export function loadStore(): StoredDatabase {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const useCleanProd = process.env.NODE_ENV === 'production' && process.env.DEMO_SEED !== 'true';
    const initial = useCleanProd ? createCleanProductionStore() : createSeedStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    cachedDb = initial;
    return initial;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Record<string, unknown>;
    cachedDb = migrateStore(raw);
    return cachedDb;
  } catch {
    const seed = createSeedStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seed, null, 2), 'utf8');
    cachedDb = seed;
    return seed;
  }
}

export function saveStore(db: StoredDatabase): void {
  cachedDb = db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function appendLog(
  db: StoredDatabase,
  level: OperationalLog['level'],
  source: OperationalLog['source'],
  message: string
): void {
  db.logs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    level,
    source,
    message,
    createdAt: new Date().toISOString(),
  });
  if (db.logs.length > 100) {
    db.logs = db.logs.slice(0, 100);
  }
}

export function toPublicDiscoveredServers(db: StoredDatabase): DiscoveredPlexServer[] {
  return (db.discoveredPlexServers || []).map((s) => ({
    name: s.name,
    machineIdentifier: s.machineIdentifier,
    owned: s.owned,
    connections: s.connections,
  }));
}

export function resetStoreToFreshSetup(): StoredDatabase {
  const useCleanProd = process.env.NODE_ENV === 'production' && process.env.DEMO_SEED !== 'true';
  const fresh = useCleanProd ? createCleanProductionStore() : createSeedStore();
  fresh.users = [];
  fresh.requests = [];
  fresh.notifications = [];
  fresh.sessions = {};
  fresh.ownerUserId = null;
  fresh.mediaServer = null;
  fresh.discoveredPlexServers = [];
  saveStore(fresh);
  return fresh;
}

/** True when the endpoint is switched on and has both URL and API key. */
export function isEndpointReady(ep: StoredIntegrationEndpoint, needsUrl = true): boolean {
  return ep.enabled && (!needsUrl || ep.url.trim() !== '') && Boolean(decryptSecret(ep.secretEncrypted));
}

export function toPublicIntegrations(db: StoredDatabase): IntegrationsPublicView {
  const mapEndpoint = (ep: StoredIntegrationEndpoint) => ({
    enabled: ep.enabled,
    url: ep.url,
    hasSecret: Boolean(decryptSecret(ep.secretEncrypted)),
    maskedSecret: maskSecret(ep.secretEncrypted, true),
    lastTestedAt: ep.lastTestedAt,
    lastStatus: ep.lastStatus,
    lastMessage: ep.lastMessage,
    extra: ep.extra,
  });

  return {
    plex: mapEndpoint(db.integrations.plex),
    jellyfin: mapEndpoint(db.integrations.jellyfin),
    emby: mapEndpoint(db.integrations.emby),
    tmdb: mapEndpoint(db.integrations.tmdb),
    trakt: mapEndpoint(db.integrations.trakt),
    omdb: mapEndpoint(db.integrations.omdb),
    sonarr: mapEndpoint(db.integrations.sonarr),
    sonarr4k: mapEndpoint(db.integrations.sonarr4k),
    radarr: mapEndpoint(db.integrations.radarr),
    radarr4k: mapEndpoint(db.integrations.radarr4k),
    notifications: {
      ntfyUrl: db.integrations.notifications.ntfyUrl,
      ntfyTopic: db.integrations.notifications.ntfyTopic,
      fcmEnabled: db.integrations.notifications.fcmEnabled,
      hasFcmKey: Boolean(decryptSecret(db.integrations.notifications.fcmServerKeyEncrypted)),
      hasWebhookSecret: Boolean(decryptSecret(db.integrations.notifications.webhookSecretEncrypted)),
      maskedWebhookSecret: maskSecret(db.integrations.notifications.webhookSecretEncrypted, true),
      notifyOnApproved: db.integrations.notifications.notifyOnApproved,
      notifyOnAvailable: db.integrations.notifications.notifyOnAvailable,
    },
    lastFullSyncAt: db.integrations.lastFullSyncAt,
  };
}
