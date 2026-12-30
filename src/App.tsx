import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe } from 'lucide-react';
import type {
  AppNotification,
  BootstrapPayload,
  BrandingConfig,
  DiscoveredPlexServer,
  EmailSettingsView,
  IntegrationsPublicView,
  LanguageCode,
  MediaRequest,
  MediaServerType,
  MediaType,
  OperationalLog,
  ServiceKey,
  SystemSettings,
  UserAccount,
  UpdateInfo,
} from './types';
import { SUPPORTED_LANGUAGES, TRANSLATIONS, setTimeFormat, withMediaServer } from './i18n/translations';
import { mediaServerName } from './utils/mediaServer';
import { applyBrandPaletteToDocument } from './utils/paletteExtractor';
import { TopNav, type ActiveView } from './components/TopNav';
import { GuideView } from './components/GuideView';
import { DiscoverView } from './components/DiscoverView';
import { UpcomingView } from './components/UpcomingView';
import { TitleDetailModal } from './components/TitleDetailModal';
import { RequestsView, isWaitingForAdmin, type RegretAction } from './components/RequestsView';
import { WhatsNewModal } from './components/WhatsNewModal';
import { UpdateBanner, UpdateDialog, fetchUpdateInfo } from './components/UpdatePanel';
import { unseenChangelog, type ChangelogSection } from './changelog';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { BrandMark, DEFAULT_ICON, usesDefaultLogo } from './components/BrandMark';
import { Watermark } from './components/Watermark';
import { Notice, makeNotice, type NoticeMessage } from './components/Notice';

const SESSION_STORAGE_KEY = 'guiderr_session_id';
/** Personal language override chosen in the top menu. Absent = follow the system language. */
const LANG_STORAGE_KEY = 'guiderr_language';
const LOGGED_OUT_KEY = 'guiderr_logged_out';
/** The version whose update banner the admin hid. */
const UPDATE_HIDDEN_KEY = 'guiderr_update_hidden';

const DEFAULT_SETTINGS: SystemSettings = {
  defaultLanguage: 'en',
  guideDaysAhead: 14,
  timeFormat: '24h',
  defaultMovieQuota: { limit: 5, period: 'month', unlimited: false },
  defaultTvQuota: { limit: 3, period: 'month', unlimited: false },
  defaultPermissions: { movie: true, movie4k: false, series: true, series4k: false },
};

function storedLanguage(): LanguageCode | null {
  const saved = localStorage.getItem(LANG_STORAGE_KEY) as LanguageCode | null;
  return saved && TRANSLATIONS[saved] ? saved : null;
}

/**
 * After an update the server may have a newer frontend than the one this tab loaded (from the browser
 * cache or a proxy). Compare the server's main script with ours and reload once to get the new app.
 */
function reloadIfOutdated(serverBuild: string | null | undefined): boolean {
  if (!serverBuild) return false;
  const running = Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]'))
    .map((s) => s.src.split('/').pop() || '')
    .find((name) => name.startsWith('index-'));
  if (!running || running === serverBuild) return false;
  const key = 'guiderr-reloaded-for';
  if (sessionStorage.getItem(key) === serverBuild) return false; // already tried; don't loop
  sessionStorage.setItem(key, serverBuild);
  window.location.reload();
  return true;
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<ActiveView>('guide');
  const [personalLanguage, setPersonalLanguage] = useState<LanguageCode | null>(storedLanguage);

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [ownerClaimed, setOwnerClaimed] = useState<boolean>(true);
  const [mediaServer, setMediaServer] = useState<MediaServerType | null>(null);
  const [discoveredPlexServers, setDiscoveredPlexServers] = useState<DiscoveredPlexServer[]>([]);
  const [branding, setBranding] = useState<BrandingConfig>({
    appName: 'Guiderr',
    logoDataUrl: null,
    palette: {
      primary: '#E5A00D',
      primaryHover: '#F5B526',
      contrast: '#0B0F17',
      accent: '#38BDF8',
      surfaceTint: 'rgba(229, 160, 13, 0.08)',
    },
    updatedAt: new Date().toISOString(),
  });
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [appInfo, setAppInfo] = useState<BootstrapPayload['appInfo']>({ version: '', commit: null, buildDate: null });
  const [capabilities, setCapabilities] = useState<BootstrapPayload['capabilities']>({
    tmdb: false,
    trakt: false,
    omdb: false,
    sonarr: false,
    radarr: false,
    sonarr4k: false,
    radarr4k: false,
  });
  const [requests, setRequests] = useState<MediaRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationsPublicView | null>(null);
  const [email, setEmail] = useState<EmailSettingsView | null>(null);
  const [logs, setLogs] = useState<OperationalLog[]>([]);

  const [selectedTitle, setSelectedTitle] = useState<{ type: MediaType; tmdbId: number } | null>(null);
  const [discoverRefresh, setDiscoverRefresh] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  // "What's new" for the admin after an update; checked once per page load.
  const [whatsNew, setWhatsNew] = useState<ChangelogSection[]>([]);
  const whatsNewChecked = useRef(false);

  // Personal choice > the user's saved choice > the system language set by the admin.
  const language: LanguageCode = personalLanguage ?? currentUser?.language ?? settings.defaultLanguage;
  const baseTexts = TRANSLATIONS[language] || TRANSLATIONS.en;
  // {media} in the texts is the installation's media server. Before one is chosen, "Sign in with …" is just "Sign in".
  const t = useMemo(() => {
    const filled = withMediaServer(baseTexts, mediaServerName(mediaServer));
    return mediaServer ? filled : { ...filled, signInMedia: filled.signInButton };
  }, [baseTexts, mediaServer]);
  const textsFor = useCallback((media: MediaServerType) => withMediaServer(baseTexts, mediaServerName(media)), [baseTexts]);
  // Applied during render so every time shown below uses the chosen 12/24-hour clock.
  setTimeFormat(settings.timeFormat || '24h');

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Browser tab icon: the uploaded favicon (served by the server at /favicon.ico), refreshed when it changes,
  // or the built-in Guiderr icon when none is uploaded.
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = branding.faviconDataUrl ? `/favicon.ico?v=${encodeURIComponent(branding.updatedAt)}` : DEFAULT_ICON;
  }, [branding.faviconDataUrl, branding.updatedAt]);

  /** Message pinned to the top of the screen (green on success, red on failure). */
  const showToast = useCallback((msg: string, ok = true) => setNotice(makeNotice(msg, ok)), []);
  const closeNotice = useCallback(() => setNotice(null), []);

  // Read by requestHeaders, which stays the same function so effects that depend on it do not re-run.
  const languageRef = useRef(language);
  languageRef.current = language;

  /** Headers for every API call: the session, a marker after an explicit logout, and the language for messages. */
  const requestHeaders = useCallback((): Record<string, string> => {
    const sid = localStorage.getItem(SESSION_STORAGE_KEY);
    return {
      ...(sid ? { 'x-session-id': sid } : {}),
      ...(localStorage.getItem(LOGGED_OUT_KEY) ? { 'x-logged-out': '1' } : {}),
      'x-language': languageRef.current,
    };
  }, []);

  const jsonHeaders = useCallback(
    () => ({ 'Content-Type': 'application/json', ...requestHeaders() }),
    [requestHeaders]
  );

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap', { headers: requestHeaders() });
      if (!res.ok) return;
      const data = (await res.json()) as BootstrapPayload;
      if (reloadIfOutdated(data.appInfo.frontendBuild)) return;
      setCurrentUser(data.currentUser);
      setOwnerClaimed(data.ownerClaimed);
      setMediaServer(data.mediaServer ?? null);
      setDiscoveredPlexServers(data.discoveredPlexServers || []);
      setBranding(data.branding);
      applyBrandPaletteToDocument(data.branding.palette);
      setSettings(data.settings);
      setCapabilities(data.capabilities);
      setAppInfo(data.appInfo);
      setRequests(data.requests);
      setNotifications(data.notifications);
      setUsers(data.users);
      setIntegrations(data.integrations);
      setEmail(data.email);
      setLogs(data.logs);
    } finally {
      setLoading(false);
    }
  }, [requestHeaders]);

  useEffect(() => {
    void fetchBootstrap();
  }, [fetchBootstrap]);

  // While signed in and the tab is visible, fetch wishes and notifications every minute so the
  // menu badges (new wishes for the admin, the bell) stay current without a page reload.
  const signedIn = Boolean(currentUser);
  const role = currentUser?.role;
  useEffect(() => {
    if (!signedIn) return;
    const timer = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/requests', { headers: requestHeaders() });
        if (!res.ok) return;
        const data = (await res.json()) as { requests: MediaRequest[]; notifications: AppNotification[]; role?: UserAccount['role'] };
        // Made an administrator, or no longer one: fetch everything that goes with it.
        if (data.role && data.role !== role) {
          await fetchBootstrap();
          return;
        }
        setRequests(data.requests);
        setNotifications(data.notifications);
      } catch {
        // Offline for a moment: try again on the next tick.
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [signedIn, role, requestHeaders, fetchBootstrap]);

  // Coming back to a tab that was left open: pick up new data, and a new app version if the server was updated.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && void fetchBootstrap();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [fetchBootstrap]);

  const handleChangeLanguage = async (newLang: LanguageCode | null) => {
    setPersonalLanguage(newLang);
    if (newLang) localStorage.setItem(LANG_STORAGE_KEY, newLang);
    else localStorage.removeItem(LANG_STORAGE_KEY);
    if (currentUser) {
      setCurrentUser({ ...currentUser, language: newLang });
      await fetch('/api/user/language', {
        method: 'PATCH',
        headers: jsonHeaders(),
        body: JSON.stringify({ language: newLang }),
      });
    }
  };

  const handleDemoLogin = async (role: 'admin' | 'user') => {
    const res = await fetch('/api/auth/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const data = (await res.json()) as { sessionId?: string; user?: UserAccount };
    if (data.sessionId) {
      localStorage.setItem(SESSION_STORAGE_KEY, data.sessionId);
      localStorage.removeItem(LOGGED_OUT_KEY);
      await fetchBootstrap();
      if (role !== 'admin' && (activeView === 'admin' || activeView === 'userRequests')) setActiveView('guide');
    }
  };

  const handleAuthSuccess = async (sessionId: string, media: MediaServerType) => {
    localStorage.setItem(SESSION_STORAGE_KEY, sessionId);
    localStorage.removeItem(LOGGED_OUT_KEY);
    // The language picked before the admin existed became the system language; follow it from now on.
    if (!ownerClaimed) {
      localStorage.removeItem(LANG_STORAGE_KEY);
      setPersonalLanguage(null);
    }
    await fetchBootstrap();
    showToast(textsFor(media).mediaAccessGranted);
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', headers: requestHeaders() });
    localStorage.removeItem(SESSION_STORAGE_KEY);
    localStorage.setItem(LOGGED_OUT_KEY, '1');
    setCurrentUser(null);
    if (activeView === 'admin' || activeView === 'userRequests') setActiveView('guide');
    await fetchBootstrap();
  };

  const handleRequested = (request: MediaRequest, user?: UserAccount) => {
    setRequests((prev) => [request, ...prev.filter((r) => r.id !== request.id)]);
    if (user) setCurrentUser(user);
    setDiscoverRefresh((n) => n + 1);
    showToast(`${t.requestSentToast}: ${request.mediaTitle}`);
    void fetchBootstrap();
  };

  const handleUpdateRequestStatus = async (
    requestId: string,
    status: 'approved' | 'available' | 'declined',
    choice?: {
      rootFolder?: string;
      qualityProfileId?: number;
      tags?: number[];
      seasons?: number[];
      reason?: string;
      standardInstead?: boolean;
    }
  ) => {
    const res = await fetch(`/api/admin/requests/${requestId}/status`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ status, ...(choice || {}) }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    await fetchBootstrap();
    if (!res.ok) {
      showToast(data.error || t.errorGeneric, false);
      return;
    }
    showToast(
      status === 'available'
        ? t.statusAvailable
        : status === 'declined'
          ? t.statusDeclined
          : choice?.standardInstead
            ? t.declined4kShown
            : t.statusApproved
    );
  };

  const handleRegret = async (requestId: string, action: RegretAction, text = '') => {
    const own = action === 'send' || action === 'withdraw';
    const res = await fetch(own ? `/api/requests/${requestId}/regret` : `/api/admin/requests/${requestId}/regret`, {
      method: action === 'withdraw' ? 'DELETE' : 'POST',
      headers: jsonHeaders(),
      body: action === 'withdraw' ? undefined : JSON.stringify(own ? { reason: text } : { decision: action, answer: text }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    await fetchBootstrap();
    if (!res.ok) {
      showToast(data.error || t.errorGeneric, false);
      return;
    }
    const done: Record<RegretAction, string> = {
      send: t.regretSentToast,
      withdraw: t.regretWithdrawnToast,
      approve: t.regretDeletedToast,
      decline: t.regretKeptToast,
    };
    showToast(done[action]);
  };

  const handleMarkNotificationsRead = async () => {
    await fetch('/api/notifications/read', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({}),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleSaveIntegrations = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/admin/integrations', {
      method: 'PATCH',
      headers: jsonHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(data?.error || t.errorGeneric);
    }
    await fetchBootstrap();
  };

  const handleSaveSettings = async (patch: Partial<SystemSettings>) => {
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: jsonHeaders(),
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as SystemSettings & { error?: string };
    if (!res.ok) throw new Error(data.error || t.errorGeneric);
    setSettings(data);
  };

  /** Tests a service with the values typed in the admin form (saved values are used for empty fields). */
  const handleTestService = async (service: ServiceKey | 'ntfy', formValues?: { url?: string; apiKey?: string }) => {
    try {
      const res = await fetch(`/api/admin/integrations/${service}/test`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify(formValues || {}),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        unsaved?: boolean;
        integrations?: IntegrationsPublicView;
      };
      if (data.integrations) setIntegrations(data.integrations);
      return { ok: Boolean(data.ok), message: data.message || data.error || t.errorGeneric, unsaved: data.unsaved };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : t.errorGeneric };
    }
  };

  /** Saves e-mail settings; returns false (and shows the error) when the server refuses. */
  const handleSaveEmail = async (patch: Record<string, unknown>) => {
    const res = await fetch('/api/admin/email', { method: 'PATCH', headers: jsonHeaders(), body: JSON.stringify(patch) });
    const data = (await res.json().catch(() => ({}))) as EmailSettingsView & { error?: string };
    if (!res.ok) {
      showToast(data.error || t.errorGeneric, false);
      return false;
    }
    setEmail(data);
    return true;
  };

  /** Sends a test e-mail with the (unsaved) form values. */
  const handleTestEmail = async (body: Record<string, unknown>) => {
    try {
      const res = await fetch('/api/admin/email/test', { method: 'POST', headers: jsonHeaders(), body: JSON.stringify(body) });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      return { ok: Boolean(data.ok), message: data.message || data.error || t.errorGeneric };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : t.errorGeneric };
    }
  };

  const handleRunSync = async () => {
    const res = await fetch('/api/admin/sync', { method: 'POST', headers: requestHeaders() });
    if (res.ok) await fetchBootstrap();
  };

  const handleSaveBranding = async (patch: Partial<BrandingConfig>) => {
    const res = await fetch('/api/admin/branding', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(patch),
    });
    const data = (await res.json().catch(() => ({}))) as BrandingConfig & { error?: string };
    if (!res.ok) throw new Error(data.error || t.errorGeneric);
    setBranding(data);
    applyBrandPaletteToDocument(data.palette);
  };

  const handleUpdateUser = async (userId: string, patch: Partial<UserAccount>) => {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: jsonHeaders(),
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(data?.error || t.errorGeneric);
    }
    await fetchBootstrap();
  };

  const handleSelectPlexServer = async (machineIdentifier: string, connectionUri: string) => {
    const res = await fetch('/api/admin/plex/select-server', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ machineIdentifier, connectionUri }),
    });
    if (res.ok) await fetchBootstrap();
  };

  const handleResetFreshSetup = async () => {
    const res = await fetch('/api/admin/setup/reset', { method: 'POST', headers: requestHeaders() });
    if (res.ok) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.setItem(LOGGED_OUT_KEY, '1');
      setActiveView('guide');
      await fetchBootstrap();
      setAuthModalOpen(true);
    }
  };

  const needsLogin = !loading && !currentUser;

  useEffect(() => {
    if (whatsNewChecked.current || loading || currentUser?.role !== 'admin' || !appInfo.version) return;
    whatsNewChecked.current = true;
    setWhatsNew(unseenChangelog(appInfo.version, currentUser.changelogSeen));
  }, [loading, currentUser, appInfo.version]);

  const closeWhatsNew = () => {
    // Remember the running version, not the newest news: later news in the same series is then still new.
    const newest = appInfo.version || whatsNew[0]?.version;
    setWhatsNew([]);
    if (!newest) return;
    setCurrentUser((u) => (u ? { ...u, changelogSeen: newest } : u));
    void fetch('/api/user/changelog-seen', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ version: newest }),
    });
  };
  const isAdmin = currentUser?.role === 'admin';
  // No longer an administrator, taken away by themselves or by another one: leave the pages only they have.
  useEffect(() => {
    if (currentUser && !isAdmin) setActiveView((view) => (view === 'admin' || view === 'userRequests' ? 'guide' : view));
  }, [currentUser, isAdmin]);

  // New Guiderr versions: the admin sees a banner until they update or hide it for that version.
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateOpen, setUpdateOpen] = useState(false);
  const [updateHidden, setUpdateHidden] = useState(() => localStorage.getItem(UPDATE_HIDDEN_KEY) || '');
  useEffect(() => {
    if (!isAdmin) return;
    const load = () => void fetchUpdateInfo(requestHeaders()).then((info) => info && setUpdateInfo(info));
    load();
    const timer = window.setInterval(load, 30 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [isAdmin, requestHeaders]);
  const showUpdateBanner = isAdmin && Boolean(updateInfo?.available) && updateHidden !== updateInfo?.latest;
  // The admin sees everyone's wishes from the server: their own under "My wishes", the rest under "User wishes".
  const ownRequests = currentUser ? requests.filter((r) => r.userId === currentUser.id) : [];
  const otherRequests = isAdmin ? requests.filter((r) => r.userId !== currentUser.id) : [];
  const userRequestsWaiting = otherRequests.filter(isWaitingForAdmin).length;

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      <TopNav
        branding={branding}
        activeView={activeView}
        onSelectView={setActiveView}
        currentUser={currentUser}
        userRequestsWaiting={userRequestsWaiting}
        language={language}
        personalLanguage={personalLanguage}
        systemLanguage={settings.defaultLanguage}
        onChangeLanguage={(lang) => void handleChangeLanguage(lang)}
        notifications={notifications}
        onMarkNotificationsRead={() => void handleMarkNotificationsRead()}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onLogout={() => void handleLogout()}
        t={t}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-8">
        {showUpdateBanner && updateInfo && (
          <UpdateBanner
            info={updateInfo}
            t={t}
            onOpen={() => setUpdateOpen(true)}
            onDismiss={() => {
              const version = updateInfo.latest || '';
              localStorage.setItem(UPDATE_HIDDEN_KEY, version);
              setUpdateHidden(version);
            }}
          />
        )}
        {!loading && !ownerClaimed && !currentUser && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-5 py-4">
            <div className="space-y-1">
              <p className="font-display text-sm font-bold text-white">{t.firstSetupTitle}</p>
              <p className="text-xs text-amber-100/90">{t.firstSetupDescription}</p>
            </div>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="rounded-lg px-4 py-2 text-xs font-semibold shrink-0 cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
            >
              {t.signInMedia}
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 rounded-xl border border-white/[0.06] bg-[#131924] animate-pulse" />
            ))}
          </div>
        ) : needsLogin ? (
          <div className="mx-auto max-w-md rounded-2xl border border-white/[0.08] bg-[#131924] p-8 text-center space-y-5">
            <div className="flex flex-col items-center gap-3">
              <BrandMark branding={branding} size="lg" />
              {!usesDefaultLogo(branding) && (
                <p className="font-display text-2xl font-bold text-white">{branding.appName}</p>
              )}
            </div>
            {!ownerClaimed && (
              <div className="space-y-1.5 text-left">
                <label htmlFor="first-setup-language" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  <Globe className="h-3.5 w-3.5 text-slate-400" />
                  {t.firstSetupLanguage}
                </label>
                <select
                  id="first-setup-language"
                  value={language}
                  onChange={(e) => void handleChangeLanguage(e.target.value as LanguageCode)}
                  className="w-full rounded-lg border border-white/[0.12] bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-[var(--brand-primary)] focus:outline-none cursor-pointer"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">{t.firstSetupLanguageHint}</p>
              </div>
            )}
            <p className="text-sm text-slate-300">{ownerClaimed ? t.mediaAuthDescription : t.chooseMediaServerHint}</p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
            >
              {t.signInMedia}
            </button>
          </div>
        ) : activeView === 'guide' ? (
          <GuideView
            language={language}
            serverName={branding.serverName || mediaServerName(mediaServer)}
            t={t}
            requestHeaders={requestHeaders}
            onSelectTitle={(type, tmdbId) => setSelectedTitle({ type, tmdbId })}
          />
        ) : activeView === 'upcoming' ? (
          <UpcomingView
            language={language}
            t={t}
            requestHeaders={requestHeaders}
            onSelectTitle={(type, tmdbId) => setSelectedTitle({ type, tmdbId })}
          />
        ) : activeView === 'discover' ? (
          <DiscoverView
            language={language}
            t={t}
            requestHeaders={requestHeaders}
            onSelectTitle={(type, tmdbId) => setSelectedTitle({ type, tmdbId })}
            refreshToken={discoverRefresh}
            traktEnabled={capabilities.trakt}
            imdbEnabled={capabilities.omdb}
          />
        ) : activeView === 'requests' || (activeView === 'userRequests' && isAdmin) ? (
          <RequestsView
            key={activeView}
            mode={activeView === 'requests' ? 'own' : 'others'}
            requests={activeView === 'requests' ? ownRequests : otherRequests}
            notifications={notifications}
            currentUser={currentUser}
            language={language}
            t={t}
            onUpdateRequestStatus={handleUpdateRequestStatus}
            onRegret={handleRegret}
            onMarkAllRead={handleMarkNotificationsRead}
            requestHeaders={requestHeaders}
            standardServers={{ movie: capabilities.radarr, series: capabilities.sonarr }}
          />
        ) : (
          <AdminView
            integrations={integrations}
            discoveredPlexServers={discoveredPlexServers}
            ownerClaimed={ownerClaimed}
            mediaServer={mediaServer || 'plex'}
            branding={branding}
            settings={settings}
            appInfo={appInfo}
            users={users}
            currentUserId={currentUser?.id}
            logs={logs}
            t={t}
            language={language}
            requestHeaders={requestHeaders}
            onSaveIntegrations={handleSaveIntegrations}
            onSaveSettings={handleSaveSettings}
            email={email}
            onSaveEmail={handleSaveEmail}
            onTestEmail={handleTestEmail}
            onSelectPlexServer={handleSelectPlexServer}
            onResetFreshSetup={handleResetFreshSetup}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onTestService={handleTestService}
            notify={showToast}
            onRunSync={handleRunSync}
            onSaveBranding={handleSaveBranding}
            onUpdateUser={handleUpdateUser}
            onReload={fetchBootstrap}
          />
        )}
      </main>

      {selectedTitle && (
        <TitleDetailModal
          type={selectedTitle.type}
          tmdbId={selectedTitle.tmdbId}
          language={language}
          serverName={branding.serverName || mediaServerName(mediaServer)}
          currentUser={currentUser}
          capabilities={capabilities}
          t={t}
          requestHeaders={requestHeaders}
          onClose={() => setSelectedTitle(null)}
          onRequested={handleRequested}
          onOpenAuthModal={() => {
            setSelectedTitle(null);
            setAuthModalOpen(true);
          }}
        />
      )}

      {authModalOpen && (
        <AuthModal
          textsFor={textsFor}
          mediaServer={mediaServer}
          language={language}
          branding={branding}
          currentUser={currentUser}
          ownerClaimed={ownerClaimed}
          hasDemoUsers={!import.meta.env.PROD && !ownerClaimed}
          onClose={() => setAuthModalOpen(false)}
          onDemoLogin={handleDemoLogin}
          onAuthSuccess={(sid, media) => void handleAuthSuccess(sid, media)}
        />
      )}

      {updateOpen && isAdmin && (
        <UpdateDialog t={t} language={language} requestHeaders={requestHeaders} onInfo={setUpdateInfo} onClose={() => setUpdateOpen(false)} />
      )}
      {whatsNew.length > 0 && !authModalOpen && (
        <WhatsNewModal entries={whatsNew} language={language} t={t} onClose={closeWhatsNew} />
      )}

      <Watermark branding={branding} />
      <Notice notice={notice} onClose={closeNotice} closeLabel={t.closeModal} />
    </div>
  );
}
