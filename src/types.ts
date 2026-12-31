/** UI language. 'en' is English (UK); 'pt' is Portuguese (Brazil). The list is in src/i18n/languages.ts. */
export type LanguageCode = 'en' | 'en-US' | 'no' | 'sv' | 'da' | 'fi' | 'de' | 'fr' | 'es' | 'it' | 'pt' | 'nl' | 'pl';

export type UserRole = 'admin' | 'user';

export type MediaType = 'movie' | 'series';

/** removed: the user regretted the wish and the admin deleted it (or it was kept only for other users). */
export type RequestStatus = 'pending' | 'approved' | 'downloading' | 'available' | 'declined' | 'failed' | 'removed';

/** Integrations that are Sonarr/Radarr instances (regular and 4K). */
export type ArrServiceKey = 'sonarr' | 'sonarr4k' | 'radarr' | 'radarr4k';

/** The media server the users sign in with. Each installation uses one. */
export type MediaServerType = 'plex' | 'jellyfin' | 'emby';

/** Jellyfin and Emby: the same API, sign-in with username and password on the server. */
export type JellyfinLikeType = Exclude<MediaServerType, 'plex'>;

export type ServiceKey = MediaServerType | 'tmdb' | 'trakt' | 'omdb' | ArrServiceKey;

export type QuotaPeriod = 'day' | 'week' | 'month' | 'year';

/** How many wishes a user may send per calendar period (or unlimited). */
export interface QuotaSetting {
  limit: number;
  period: QuotaPeriod;
  unlimited: boolean;
}

/** What a user is allowed to wish for. */
export interface RequestPermissions {
  movie: boolean;
  movie4k: boolean;
  series: boolean;
  series4k: boolean;
}

export interface UserAccount {
  id: string;
  /** The account on the media server: plex-<id>, jellyfin-<id> or emby-<id>. */
  serverUserId: string;
  /** The name shown in Guiderr: the one on the media server, or one chosen by an administrator (customName). */
  username: string;
  /** The name on the media server at the last sign-in. */
  serverUsername?: string;
  /** An administrator chose the name, so it no longer follows the media server. */
  customName?: boolean;
  email: string;
  avatarInitials: string;
  role: UserRole;
  /** Turned off by the admin: the user may not sign in. */
  hasServerAccess: boolean;
  /** Personal language override. null = follow the system language chosen by the admin. */
  language: LanguageCode | null;
  movieQuota: QuotaSetting;
  tvQuota: QuotaSetting;
  permissions: RequestPermissions;
  /** Computed by the server: wishes counted in the current quota period. */
  movieQuotaUsed: number;
  tvQuotaUsed: number;
  /** Computed by the server: set up this installation, and is always an administrator. */
  isOwner?: boolean;
  lastLoginAt: string;
  /** Admins: the quality profile they last approved a new title with, in each Sonarr/Radarr. */
  lastProfiles?: Partial<Record<ArrServiceKey, number>>;
  /** Admins: the newest version whose "What's new" window they have closed. */
  changelogSeen?: string | null;
  /** Set when the user was imported (or linked) from Seerr. */
  seerrUserId?: number;
}

export interface MediaRequest {
  id: string;
  tmdbId: number;
  tvdbId?: number;
  mediaType: MediaType;
  mediaTitle: string;
  year: number;
  posterUrl?: string;
  /** Legacy local artwork key from older installations. */
  posterKey?: string;
  userId: string;
  username: string;
  status: RequestStatus;
  is4k: boolean;
  requestedSeasons?: number[];
  /** Id of the movie/series in Sonarr/Radarr once added. */
  arrId?: number;
  /** Id of the request in Seerr, for wishes imported from there. They do not count towards the quota. */
  seerrId?: number;
  /** A 4K wish for a title that was already in HD in the same Sonarr/Radarr: it was upgraded, and is kept if the wish is regretted. */
  wasOnServer?: boolean;
  statusMessage?: string;
  /** Why the admin declined the wish (optional, shown to the user). */
  declineReason?: string;
  /** A 4K wish the admin declined in 4K and approved in standard quality instead (is4k is then false). */
  declined4k?: { reason?: string; at: string };
  /** The user regrets a wish they got and asks the admin to delete it. */
  regret?: WishRegret;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string | null;
  availableAt?: string | null;
}

export interface WishRegret {
  /** pending: waiting for the admin. approved: deleted. declined: kept. */
  status: 'pending' | 'approved' | 'declined';
  /** Why the user regrets it (optional). */
  reason?: string;
  requestedAt: string;
  decidedAt?: string;
  /** The admin's answer to the user (optional). */
  answer?: string;
}

/** What deleting a regretted wish will do, worked out before the admin decides. */
export interface RegretPlan {
  /** deleteTitle: the movie/series and its files. deleteSeasons: the files of some seasons, which are then unmonitored. keep: other users still want it (or it was there before the wish), only the wish is removed. */
  action: 'deleteTitle' | 'deleteSeasons' | 'keep';
  /** Seasons whose files are deleted (deleteSeasons), or seasons kept for other users. */
  seasons: number[];
  /** Other users with an active wish for the same title. */
  otherUsers: string[];
  /** Sonarr/Radarr (4K) the title is in. */
  service: ArrServiceKey;
  /** False when the title is no longer in Sonarr/Radarr (only the wish is then removed). */
  inArr: boolean;
  /** Kept because it was on the server before the wish, which only upgraded it to 4K. */
  wasOnServer?: boolean;
}

export interface AppNotification {
  id: string;
  userId: string;
  type:
    | 'request_submitted'
    | 'request_approved'
    | 'request_declined'
    | 'request_declined_4k'
    | 'media_available'
    | 'regret_submitted'
    | 'regret_approved'
    | 'regret_declined'
    | 'update_available';
  /** Empty for notices that are not about a title (a new Guiderr version). */
  mediaId: string;
  mediaTitle: string;
  mediaType?: MediaType;
  message: string;
  channels: ('in_app' | 'ntfy' | 'fcm' | 'webhook')[];
  read: boolean;
  createdAt: string;
}

export interface BrandPalette {
  primary: string;
  primaryHover: string;
  contrast: string;
  accent: string;
  surfaceTint: string;
}

export interface BrandingConfig {
  appName: string;
  serverName?: string;
  logoDataUrl: string | null;
  /** Custom browser tab icon (served at /favicon.ico). */
  faviconDataUrl?: string | null;
  /** Logo used in e-mails via the <logo> macro. Falls back to the main logo (unless SVG). */
  emailLogoDataUrl?: string | null;
  /** The logo as a faint, fixed watermark in the middle of every page. Defaults to on, 6 %. */
  watermark?: { enabled: boolean; opacity: number };
  palette: BrandPalette;
  updatedAt: string;
}

export interface SystemSettings {
  defaultLanguage: LanguageCode;
  guideDaysAhead: number;
  defaultMovieQuota: QuotaSetting;
  defaultTvQuota: QuotaSetting;
  /** Clock used for times in the app and in e-mails. */
  timeFormat: '24h' | '12h';
  /** Access given to users the first time they sign in. */
  defaultPermissions: RequestPermissions;
}

// --- E-mail ---

export type EmailEvent =
  | 'request_created'
  | 'request_approved'
  | 'request_declined'
  /** Declined in 4K, approved in standard quality. */
  | 'request_declined_4k'
  | 'request_available'
  | 'regret_created'
  | 'regret_approved'
  | 'regret_declined';

export interface EmailTemplate {
  enabled: boolean;
  subject: string;
  body: string;
}

export interface EmailSettingsView {
  enabled: boolean;
  provider: 'gmail' | 'smtp';
  host: string;
  port: number;
  security: 'ssl' | 'starttls' | 'none';
  username: string;
  hasPassword: boolean;
  maskedPassword: string;
  fromName: string;
  fromAddress: string;
  /** Comma separated. Empty = the e-mail addresses of all administrators. */
  adminRecipients: string;
  /** Address of this portal, used for links in e-mails. */
  publicUrl: string;
  templates: Record<EmailEvent, EmailTemplate>;
}

export interface ServiceEndpointView {
  enabled: boolean;
  url: string;
  hasSecret: boolean;
  maskedSecret: string;
  lastTestedAt: string | null;
  lastStatus: 'untested' | 'ok' | 'error';
  lastMessage: string;
  extra?: Record<string, string | number | boolean>;
}

export interface DiscoveredPlexServer {
  name: string;
  machineIdentifier: string;
  owned: boolean;
  connections: Array<{ uri: string; local: boolean; relay: boolean }>;
}

export interface IntegrationsPublicView {
  plex: ServiceEndpointView;
  jellyfin: ServiceEndpointView;
  emby: ServiceEndpointView;
  tmdb: ServiceEndpointView;
  trakt: ServiceEndpointView;
  omdb: ServiceEndpointView;
  sonarr: ServiceEndpointView;
  sonarr4k: ServiceEndpointView;
  radarr: ServiceEndpointView;
  radarr4k: ServiceEndpointView;
  notifications: {
    ntfyUrl: string;
    ntfyTopic: string;
    fcmEnabled: boolean;
    hasFcmKey: boolean;
    hasWebhookSecret: boolean;
    maskedWebhookSecret: string;
    notifyOnApproved: boolean;
    notifyOnAvailable: boolean;
  };
  lastFullSyncAt: string | null;
}

export interface ArrOptions {
  qualityProfiles: Array<{ id: number; name: string }>;
  rootFolders: Array<{ path: string; freeSpace?: number; totalSpace?: number }>;
  /** Tags defined in Sonarr/Radarr. */
  tags: Array<{ id: number; label: string }>;
  /** What the admin panel has chosen as default (empty = the first one). */
  defaults?: { qualityProfileId?: number; rootFolder?: string };
  /** The quality profile this admin chose the last time they approved a new title here, if it still exists. */
  lastProfileId?: number;
  /** Set when the title is already in this Sonarr/Radarr: its current quality profile and folder, and the 4K profile a 4K wish upgrades it to. */
  existing?: { qualityProfileId?: number; path?: string; upgradeProfileId?: number };
  /** The profiles that aim for 4K, when the same Sonarr/Radarr is used for HD and 4K (only for the 4K entry). */
  profiles4k?: number[];
}

export interface OperationalLog {
  id: string;
  level: 'info' | 'warn' | 'error';
  source: MediaServerType | 'tmdb' | 'trakt' | 'omdb' | 'sonarr' | 'radarr' | 'ntfy' | 'email' | 'auth' | 'system';
  message: string;
  createdAt: string;
}

/** An update of a git install, run by the server. */
export interface UpdateJob {
  state: 'running' | 'restarting' | 'done' | 'failed';
  step: 'fetch' | 'install' | 'build' | 'restart' | 'rollback' | 'done';
  from: string;
  to: string | null;
  startedAt: string;
  /** Commands run and their last lines of output. */
  log: string[];
  error: string | null;
}

/** New versions and how this installation is updated (admin only). */
export interface UpdateInfo {
  current: string;
  /** Newest release on GitHub, null before the first check or when it failed. */
  latest: string | null;
  available: boolean;
  releaseUrl: string | null;
  /** Download of the Windows installer, when the release has one. */
  installerUrl: string | null;
  publishedAt: string | null;
  checkedAt: string | null;
  checkError: string | null;
  /** False when GUIDERR_UPDATE_CHECK=false. */
  checkEnabled: boolean;
  /** docker: pull the new image. git: a git clone that can update itself. source: files without git.
   * windows: installed as a service with the Windows installer; a newer installer is run on top. */
  install: 'docker' | 'git' | 'source' | 'windows';
  canUpdate: boolean;
  /** Why the update button cannot be used. */
  blocker: null | 'docker' | 'windows' | 'disabled' | 'noGit' | 'development' | 'readOnly' | 'branch' | 'localChanges';
  /** How Guiderr comes back after updating: systemd/pm2 restart it, otherwise it starts a copy of itself. */
  restart: 'systemd' | 'pm2' | 'self';
  job: UpdateJob | null;
}

export interface BootstrapPayload {
  currentUser: UserAccount | null;
  ownerClaimed: boolean;
  /** The media server of this installation; null until the first admin has signed in. */
  mediaServer: MediaServerType | null;
  discoveredPlexServers: DiscoveredPlexServer[];
  branding: BrandingConfig;
  settings: SystemSettings;
  /** Running version, shown in the admin panel. */
  appInfo: { version: string; commit: string | null; buildDate: string | null; frontendBuild?: string | null };
  capabilities: {
    tmdb: boolean;
    /** Trakt lists (most watched / most collected) on "Add a wish". */
    trakt: boolean;
    /** IMDb ratings, from OMDb. */
    omdb: boolean;
    sonarr: boolean;
    radarr: boolean;
    sonarr4k: boolean;
    radarr4k: boolean;
  };
  requests: MediaRequest[];
  notifications: AppNotification[];
  users: UserAccount[];
  integrations: IntegrationsPublicView | null;
  email: EmailSettingsView | null;
  logs: OperationalLog[];
}

// --- Import from Seerr (Overseerr / Jellyseerr) ---

export interface SeerrUserPreview {
  seerrId: number;
  username: string;
  email: string;
  /** Has an account on this installation's media server, so can sign in to Guiderr. */
  serverUser: boolean;
  requestCount: number;
  /** Requests from this user that are already in Guiderr. */
  importedCount: number;
  /** The Guiderr user the history will be added to, if one exists already. */
  existingUserId: string | null;
  existingUsername: string | null;
}

export interface SeerrImportResult {
  usersCreated: number;
  usersLinked: number;
  requestsImported: number;
  requestsSkipped: number;
}

/** A series in Sonarr where seasons that users wished for are not marked for download. */
export interface SeasonRepairItem {
  service: ArrServiceKey;
  seriesId: number;
  title: string;
  year?: number;
  /** Wished seasons that still miss episodes and are (partly) not monitored. */
  seasons: number[];
  /** Users who wished for the series. */
  users: string[];
}

// --- Guide (front page) ---

export type EpisodeMarker =
  | 'series_premiere'
  | 'season_premiere'
  | 'season_finale'
  | 'series_finale'
  | 'midseason_finale';

export type MovieReleaseKind = 'digital' | 'physical';

export interface GuideItem {
  id: string;
  type: MediaType;
  /** ISO timestamp of the air / release moment. */
  date: string;
  title: string;
  tmdbId?: number;
  tvdbId?: number;
  year?: number;
  posterUrl?: string;
  /** Local demo artwork (only in demo mode). */
  posterKey?: string;
  overview?: string;
  network?: string;
  // Series episodes
  seasonNumber?: number;
  episodeNumber?: number;
  episodeTitle?: string;
  markers: EpisodeMarker[];
  // Movies
  releaseKind?: MovieReleaseKind;
  /** Which servers track it: HD (regular) and/or 4K. */
  qualities: Array<'hd' | '4k'>;
  downloaded: boolean;
  /** When the file arrived on the server (Sonarr/Radarr import time). */
  availableAt?: string;
}

export interface GuideResponse {
  from: string;
  to: string;
  days: number;
  items: GuideItem[];
  configured: boolean;
  demo: boolean;
  warnings: string[];
}

// --- Discover ("Legg til ønske") ---

export type SeasonalTheme = 'christmas' | 'easter' | 'halloween' | 'valentine' | 'summer';

export interface DiscoverItem {
  tmdbId: number;
  type: MediaType;
  title: string;
  originalTitle?: string;
  year?: number;
  overview?: string;
  posterUrl?: string;
  backdropUrl?: string;
  rating?: number;
  requested?: boolean;
}

export interface DiscoverResponse {
  items: DiscoverItem[];
  page: number;
  totalPages: number;
  theme: SeasonalTheme | null;
  suggestedTheme: SeasonalTheme | null;
  configured: boolean;
}

export interface TitleDetails {
  tmdbId: number;
  tvdbId?: number;
  imdbId?: string;
  type: MediaType;
  title: string;
  originalTitle?: string;
  year?: number;
  overview?: string;
  posterUrl?: string;
  backdropUrl?: string;
  genres: string[];
  runtimeMinutes?: number;
  rating?: number;
  /** From OMDb, when it is set up. */
  imdbRating?: number;
  status?: string;
  seasons?: Array<{ seasonNumber: number; episodeCount: number; name?: string; airDate?: string }>;
  /** Movies: downloaded. Series: in Sonarr. */
  onServer: { hd: boolean; '4k': boolean };
  /** Movies in Radarr that are not downloaded yet. */
  comingToServer?: { hd: boolean; '4k': boolean };
  /** Series: seasons already monitored in Sonarr (regular / 4K). */
  serverSeasons?: { hd: number[]; '4k': number[] };
  releaseDate?: string;
  /** Series: seasons that already have an active wish (regular / 4K). */
  requestedSeasons?: { hd: number[]; '4k': number[] };
  existingRequest?: MediaRequest;
}

// --- Upcoming movies ("Filmer som kommer") ---

export interface UpcomingMovie {
  tmdbId: number;
  title: string;
  year?: number;
  posterUrl?: string;
  overview?: string;
  inCinemas?: string;
  digitalRelease?: string;
  qualities: Array<'hd' | '4k'>;
}

export interface UpcomingResponse {
  /** Waiting for a digital release date. */
  unknownDigital: UpcomingMovie[];
  /** Digital date known, but later than the guide shows. */
  laterDigital: UpcomingMovie[];
  /** Out digitally but not downloaded yet. */
  waiting: UpcomingMovie[];
  configured: boolean;
  guideDays: number;
  warnings: string[];
}
