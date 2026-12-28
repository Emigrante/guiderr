import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  Mail,
  Palette,
  RefreshCw,
  RotateCcw,
  Server,
  Settings2,
  Shield,
  Terminal,
  Upload,
  Users,
  Webhook,
} from 'lucide-react';
import { SupportCard } from './SupportCard';
import type {
  ArrOptions,
  ArrServiceKey,
  BootstrapPayload,
  BrandingConfig,
  DiscoveredPlexServer,
  EmailSettingsView,
  IntegrationsPublicView,
  LanguageCode,
  MediaServerType,
  OperationalLog,
  QuotaPeriod,
  QuotaSetting,
  RequestPermissions,
  ServiceEndpointView,
  ServiceKey,
  SystemSettings,
  UserAccount,
} from '../types';
import { SUPPORTED_LANGUAGES, clockOptions, fill, formatServerText, type TranslationDict } from '../i18n/translations';
import { RichText } from '../i18n/RichText';
import { extractPaletteFromImageDataUrl } from '../utils/paletteExtractor';
import { MEDIA_SERVER_EXAMPLE_URLS, MEDIA_SERVER_NAMES } from '../utils/mediaServer';
import { periodLabel } from '../utils/quota';
import { EmailSettingsPanel } from './EmailSettingsPanel';
import { SeerrImportPanel } from './SeerrImportPanel';
import { SeasonRepairPanel } from './SeasonRepairPanel';
import { UpdatePanel } from './UpdatePanel';
import { DEFAULT_WATERMARK } from './Watermark';
import { DEFAULT_LOGO } from './BrandMark';
import { ScrollRow } from './ScrollRow';

interface AdminViewProps {
  integrations: IntegrationsPublicView | null;
  discoveredPlexServers: DiscoveredPlexServer[];
  ownerClaimed: boolean;
  /** The installation's media server: decides which server card is shown. */
  mediaServer: MediaServerType;
  branding: BrandingConfig;
  settings: SystemSettings;
  appInfo: BootstrapPayload['appInfo'];
  email: EmailSettingsView | null;
  onSaveEmail: (patch: Record<string, unknown>) => Promise<boolean>;
  onTestEmail: (body: Record<string, unknown>) => Promise<{ ok: boolean; message: string }>;
  users: UserAccount[];
  /** The admin using the panel: taking away their own role asks first. */
  currentUserId?: string;
  logs: OperationalLog[];
  t: TranslationDict;
  /** Language the admin panel is shown in. */
  language: LanguageCode;
  requestHeaders: () => Record<string, string>;
  onSaveIntegrations: (payload: Record<string, unknown>) => Promise<void>;
  onSaveSettings: (patch: Partial<SystemSettings>) => Promise<void>;
  onSelectPlexServer: (machineIdentifier: string, connectionUri: string) => Promise<void>;
  onResetFreshSetup: () => Promise<void>;
  onOpenAuthModal: () => void;
  onTestService: (
    service: ServiceKey | 'ntfy',
    formValues?: { url?: string; apiKey?: string }
  ) => Promise<{ ok: boolean; message: string; unsaved?: boolean }>;
  /** Shows a message pinned to the top of the screen. */
  notify: (text: string, ok?: boolean) => void;
  onRunSync: () => Promise<void>;
  onSaveBranding: (branding: Partial<BrandingConfig>) => Promise<void>;
  onUpdateUser: (userId: string, patch: Partial<UserAccount>) => Promise<void>;
  /** Reloads everything from the server (after an import). */
  onReload: () => Promise<void>;
}

type AdminTab = 'integrations' | 'settings' | 'email' | 'branding' | 'webhooks' | 'users' | 'logs';

interface ArrFormState {
  enabled: boolean;
  url: string;
  apiKey: string;
  qualityProfileId: number | null;
  rootFolder: string;
}

const ARR_CARDS: Array<{ service: ArrServiceKey; placeholder: string; is4k: boolean }> = [
  { service: 'sonarr', placeholder: 'http://sonarr:8989', is4k: false },
  { service: 'sonarr4k', placeholder: 'http://sonarr4k:8989', is4k: true },
  { service: 'radarr', placeholder: 'http://radarr:7878', is4k: false },
  { service: 'radarr4k', placeholder: 'http://radarr4k:7878', is4k: true },
];

function arrTitle(service: ArrServiceKey, t: TranslationDict): string {
  if (service === 'sonarr') return t.adminSonarrTitle;
  if (service === 'radarr') return t.adminRadarrTitle;
  return service === 'sonarr4k' ? 'Sonarr 4K' : 'Radarr 4K';
}

function arrFormFrom(view?: ServiceEndpointView): ArrFormState {
  return {
    enabled: view?.enabled ?? false,
    url: view?.url || '',
    apiKey: '',
    qualityProfileId: view?.extra?.qualityProfileId ? Number(view.extra.qualityProfileId) : null,
    rootFolder: String(view?.extra?.rootFolder || ''),
  };
}

const inputClass =
  'h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-sm text-white font-mono focus:border-[var(--brand-primary)] focus:outline-none';

export const AdminView: React.FC<AdminViewProps> = ({
  integrations,
  discoveredPlexServers,
  ownerClaimed,
  mediaServer,
  branding,
  settings,
  appInfo,
  email,
  onSaveEmail,
  onTestEmail,
  users,
  currentUserId,
  logs,
  t,
  language,
  requestHeaders,
  onSaveIntegrations,
  onSaveSettings,
  onSelectPlexServer,
  onResetFreshSetup,
  onOpenAuthModal,
  onTestService,
  notify,
  onRunSync,
  onSaveBranding,
  onUpdateUser,
  onReload,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('integrations');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  /** The admin has unticked their own role or access: it is only taken away once they confirm. */
  const [confirmSelf, setConfirmSelf] = useState<'role' | 'access' | null>(null);
  const [selectingServerId, setSelectingServerId] = useState<string | null>(null);
  const [selectedConnByServer, setSelectedConnByServer] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Plex
  const [plexUrl, setPlexUrl] = useState(integrations?.plex.url || '');
  const [plexKey, setPlexKey] = useState('');
  const [plexEnabled, setPlexEnabled] = useState(integrations?.plex.enabled ?? false);
  const [plexServerName, setPlexServerName] = useState(String(integrations?.plex.extra?.serverName || 'Plex'));
  const [plexMachineId, setPlexMachineId] = useState(String(integrations?.plex.extra?.machineIdentifier || ''));
  const [plexClientId, setPlexClientId] = useState(String(integrations?.plex.extra?.clientId || ''));

  // Refill the form only when the *saved* values change (after a save or server pick), not when a
  // connection test merely updates the status text, so typed but unsaved values are kept.
  const savedPlex = integrations?.plex;
  useEffect(() => {
    if (!savedPlex) return;
    setPlexUrl(savedPlex.url || '');
    setPlexEnabled(savedPlex.enabled);
    setPlexServerName(String(savedPlex.extra?.serverName || ''));
    setPlexMachineId(String(savedPlex.extra?.machineIdentifier || ''));
    setPlexClientId(String(savedPlex.extra?.clientId || ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    savedPlex?.url,
    savedPlex?.enabled,
    savedPlex?.extra?.serverName,
    savedPlex?.extra?.machineIdentifier,
    savedPlex?.extra?.clientId,
  ]);

  // Jellyfin or Emby (the installation uses one; Plex has its own card above)
  const mediaName = MEDIA_SERVER_NAMES[mediaServer];
  const jellyfinLike = mediaServer === 'jellyfin' || mediaServer === 'emby' ? mediaServer : null;
  const savedMedia = jellyfinLike ? integrations?.[jellyfinLike] : undefined;
  const [mediaUrl, setMediaUrl] = useState(savedMedia?.url || '');
  const [mediaKey, setMediaKey] = useState('');
  const [mediaServerName, setMediaServerName] = useState(String(savedMedia?.extra?.serverName || ''));
  const [mediaPublicUrl, setMediaPublicUrl] = useState(String(savedMedia?.extra?.publicUrl || ''));
  useEffect(() => {
    if (!savedMedia) return;
    setMediaUrl(savedMedia.url || '');
    setMediaServerName(String(savedMedia.extra?.serverName || ''));
    setMediaPublicUrl(String(savedMedia.extra?.publicUrl || ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedMedia?.url, savedMedia?.extra?.serverName, savedMedia?.extra?.publicUrl]);

  // TMDB
  const [tmdbEnabled, setTmdbEnabled] = useState(integrations?.tmdb.enabled ?? false);
  const [tmdbKey, setTmdbKey] = useState('');
  const savedTmdbEnabled = integrations?.tmdb.enabled;
  useEffect(() => {
    if (savedTmdbEnabled !== undefined) setTmdbEnabled(savedTmdbEnabled);
  }, [savedTmdbEnabled]);

  // Trakt (optional lists on "Add a wish")
  const [traktEnabled, setTraktEnabled] = useState(integrations?.trakt?.enabled ?? false);
  const [traktKey, setTraktKey] = useState('');
  const savedTraktEnabled = integrations?.trakt?.enabled;
  useEffect(() => {
    if (savedTraktEnabled !== undefined) setTraktEnabled(savedTraktEnabled);
  }, [savedTraktEnabled]);

  // OMDb (optional, IMDb ratings)
  const [omdbEnabled, setOmdbEnabled] = useState(integrations?.omdb?.enabled ?? false);
  const [omdbKey, setOmdbKey] = useState('');
  const savedOmdbEnabled = integrations?.omdb?.enabled;
  useEffect(() => {
    if (savedOmdbEnabled !== undefined) setOmdbEnabled(savedOmdbEnabled);
  }, [savedOmdbEnabled]);

  // Sonarr / Radarr (regular and 4K)
  const [arrForms, setArrForms] = useState<Record<ArrServiceKey, ArrFormState>>(() => ({
    sonarr: arrFormFrom(integrations?.sonarr),
    sonarr4k: arrFormFrom(integrations?.sonarr4k),
    radarr: arrFormFrom(integrations?.radarr),
    radarr4k: arrFormFrom(integrations?.radarr4k),
  }));
  // Same rule as for Plex: only refill a card when its saved settings (or key) changed.
  const arrSignature = (view?: ServiceEndpointView) =>
    view ? JSON.stringify([view.enabled, view.url, view.maskedSecret, view.extra?.qualityProfileId, view.extra?.rootFolder]) : '';
  const arrSignatures = ARR_CARDS.map(({ service }) => arrSignature(integrations?.[service])).join('|');
  const lastArrSignatures = useRef<Record<string, string>>({});
  useEffect(() => {
    if (!integrations) return;
    setArrForms((prev) => {
      const next = { ...prev };
      for (const { service } of ARR_CARDS) {
        const sig = arrSignature(integrations[service]);
        if (lastArrSignatures.current[service] !== sig) {
          next[service] = arrFormFrom(integrations[service]);
          lastArrSignatures.current[service] = sig;
        }
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrSignatures]);
  const updateArr = (service: ArrServiceKey, patch: Partial<ArrFormState>) =>
    setArrForms((prev) => ({ ...prev, [service]: { ...prev[service], ...patch } }));

  // System settings
  const [settingsForm, setSettingsForm] = useState<SystemSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  useEffect(() => setSettingsForm(settings), [settings]);

  // Notifications & Webhooks
  const [ntfyUrl, setNtfyUrl] = useState(integrations?.notifications.ntfyUrl || 'https://ntfy.sh');
  const [ntfyTopic, setNtfyTopic] = useState(integrations?.notifications.ntfyTopic || 'guiderr-alerts');
  const [fcmEnabled, setFcmEnabled] = useState(integrations?.notifications.fcmEnabled ?? false);
  const [fcmKey, setFcmKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [notifyApproved, setNotifyApproved] = useState(integrations?.notifications.notifyOnApproved ?? true);
  const [notifyAvailable, setNotifyAvailable] = useState(integrations?.notifications.notifyOnAvailable ?? true);

  // Branding state
  const [appName, setAppName] = useState(branding.appName);
  const [serverName, setServerName] = useState(branding.serverName || String(integrations?.[mediaServer].extra?.serverName || MEDIA_SERVER_NAMES[mediaServer]));
  const [previewLogo, setPreviewLogo] = useState<string | null>(branding.logoDataUrl);
  const [previewPalette, setPreviewPalette] = useState(branding.palette);

  useEffect(() => {
    setAppName(branding.appName);
    setServerName(branding.serverName || MEDIA_SERVER_NAMES[mediaServer]);
    setPreviewLogo(branding.logoDataUrl);
    setPreviewPalette(branding.palette);
  }, [branding]);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://media.example.com';

  const handleCopy = (key: string, value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleSaveAllIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const arrPayload = Object.fromEntries(
        ARR_CARDS.map(({ service }) => {
          const f = arrForms[service];
          return [
            service,
            {
              enabled: f.enabled,
              url: f.url,
              ...(f.apiKey ? { apiKey: f.apiKey } : {}),
              qualityProfileId: f.qualityProfileId,
              rootFolder: f.rootFolder,
            },
          ];
        })
      );
      await onSaveIntegrations({
        ...(jellyfinLike
          ? {
              [jellyfinLike]: {
                enabled: true,
                url: mediaUrl,
                ...(mediaKey ? { apiKey: mediaKey } : {}),
                serverName: mediaServerName,
                publicUrl: mediaPublicUrl,
              },
            }
          : {
              plex: {
                enabled: plexEnabled,
                url: plexUrl,
                ...(plexKey ? { apiKey: plexKey } : {}),
                serverName: plexServerName,
                machineIdentifier: plexMachineId,
                clientId: plexClientId,
              },
            }),
        tmdb: {
          enabled: tmdbEnabled,
          ...(tmdbKey ? { apiKey: tmdbKey } : {}),
        },
        trakt: {
          enabled: traktEnabled,
          ...(traktKey ? { apiKey: traktKey } : {}),
        },
        omdb: {
          enabled: omdbEnabled,
          ...(omdbKey ? { apiKey: omdbKey } : {}),
        },
        ...arrPayload,
        notifications: {
          ntfyUrl,
          ntfyTopic,
          fcmEnabled,
          ...(fcmKey ? { fcmServerKey: fcmKey } : {}),
          ...(webhookSecret ? { webhookSecret } : {}),
          notifyOnApproved: notifyApproved,
          notifyOnAvailable: notifyAvailable,
        },
      });
      setPlexKey('');
      setMediaKey('');
      setTmdbKey('');
      setTraktKey('');
      setOmdbKey('');
      setFcmKey('');
      setWebhookSecret('');
      notify(t.adminConfigSaved);
    } catch (err) {
      notify(err instanceof Error ? err.message : t.errorGeneric, false);
    } finally {
      setSaving(false);
    }
  };

  /** Saves a change to a user; a refusal (such as an invalid e-mail address) is shown. */
  const updateUser = async (userId: string, patch: Partial<UserAccount>): Promise<boolean> => {
    try {
      await onUpdateUser(userId, patch);
      return true;
    } catch (err) {
      notify(err instanceof Error ? err.message : t.errorGeneric, false);
      return false;
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSaveSettings(settingsForm);
      notify(t.settingsSaved);
    } catch (err) {
      notify(err instanceof Error ? err.message : t.errorGeneric, false);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      setPreviewLogo(dataUrl);
      const extracted = await extractPaletteFromImageDataUrl(dataUrl);
      setPreviewPalette(extracted);
      await onSaveBranding({
        appName,
        serverName,
        logoDataUrl: dataUrl,
        palette: extracted,
      });
      notify(fill(t.adminPaletteFromLogo, { file: file.name, color: extracted.primary }));
    };
    reader.readAsDataURL(file);
  };

  const handleResetBranding = async () => {
    const defaultPalette = {
      primary: '#E5A00D',
      primaryHover: '#F5B526',
      contrast: '#0B0F17',
      accent: '#38BDF8',
      surfaceTint: 'rgba(229, 160, 13, 0.08)',
    };
    setPreviewLogo(null);
    setPreviewPalette(defaultPalette);
    setAppName('Guiderr');
    setServerName(MEDIA_SERVER_NAMES[mediaServer]);
    await onSaveBranding({
      appName: 'Guiderr',
      serverName: MEDIA_SERVER_NAMES[mediaServer],
      logoDataUrl: null,
      palette: defaultPalette,
    });
    notify(t.adminBrandingReset);
  };

  const tabs: Array<{ id: AdminTab; label: string; Icon: React.FC<{ className?: string }> }> = [
    { id: 'integrations', label: t.tabIntegrations, Icon: Server },
    { id: 'settings', label: t.tabSettings, Icon: Settings2 },
    { id: 'email', label: t.tabEmail, Icon: Mail },
    { id: 'branding', label: t.tabBranding, Icon: Palette },
    { id: 'webhooks', label: t.tabWebhooks, Icon: Webhook },
    { id: 'users', label: t.tabUsers, Icon: Users },
    { id: 'logs', label: t.tabLogs, Icon: Terminal },
  ];

  const anyArr = ARR_CARDS.some(({ service }) => integrations?.[service].url);

  return (
    <div className="space-y-6">
      <SupportCard t={t} variant="banner" />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{t.adminTitle}</h1>
          <p className="mt-1.5 text-sm text-slate-400">{t.adminSubtitle}</p>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={async () => {
            setSyncing(true);
            try {
              await onRunSync();
              notify(t.adminSyncDone);
            } finally {
              setSyncing(false);
            }
          }}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/[0.12] bg-[#131924] px-4 text-xs font-semibold text-white hover:border-white/25 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} style={{ color: 'var(--brand-primary)' }} />
          <span>{t.syncNow}</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <ScrollRow activeId={activeTab} className="border-b border-white/[0.08]" rowClassName="items-center gap-2 pb-3">
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              data-active={active}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </ScrollRow>

      {/* Tab 1: Integrations */}
      {activeTab === 'integrations' && (
        <div className="space-y-6">
        <form onSubmit={handleSaveAllIntegrations} className="space-y-6">
          <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white">{t.adminStackTitle}</p>
              <p className="text-xs text-slate-400">
                {t.adminStackSteps} <span className="text-slate-200 font-medium">{t.saveConfig}</span>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs shrink-0">
              <span className={integrations?.[mediaServer].url ? 'text-emerald-400' : 'text-slate-400'}>
                {mediaName}: {integrations?.[mediaServer].url ? t.adminStatusConfigured : t.adminStatusWaiting}
              </span>
              <span className={integrations?.tmdb.hasSecret ? 'text-emerald-400' : 'text-slate-400'}>
                TMDB: {integrations?.tmdb.hasSecret ? t.adminStatusConfigured : t.adminStatusWaiting}
              </span>
              <span className={anyArr ? 'text-emerald-400' : 'text-slate-400'}>
                Sonarr/Radarr: {anyArr ? t.adminStatusConfigured : t.adminStatusWaiting}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {jellyfinLike ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-5 space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">{mediaName}</h3>
                <p className="text-xs text-slate-400">{savedMedia?.lastMessage || t.adminNotTested}</p>
              </div>
              <p className="text-xs text-slate-400">{t.adminMediaServerFixed}</p>
              <div className="space-y-3">
                <div>
                  <label htmlFor="media-server-url" className="block text-xs text-slate-400 mb-1">
                    {t.adminServerUrl}
                  </label>
                  <input
                    id="media-server-url"
                    type="url"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder={MEDIA_SERVER_EXAMPLE_URLS[mediaServer]}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="media-server-public-url" className="block text-xs text-slate-400 mb-1">
                    {t.adminMediaPublicUrl}
                  </label>
                  {/* Not type="url": the server adds http:// itself and says what is wrong. */}
                  <input
                    id="media-server-public-url"
                    type="text"
                    inputMode="url"
                    value={mediaPublicUrl}
                    onChange={(e) => setMediaPublicUrl(e.target.value)}
                    placeholder={`https://${mediaServer}.example.com`}
                    className={inputClass}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">{t.adminMediaPublicUrlHelp}</p>
                </div>
                <div>
                  <label htmlFor="media-server-key" className="block text-xs text-slate-400 mb-1">
                    {t.adminMediaApiKey} {savedMedia?.hasSecret ? `(${savedMedia.maskedSecret})` : ''}
                  </label>
                  <input
                    id="media-server-key"
                    type="password"
                    value={mediaKey}
                    onChange={(e) => setMediaKey(e.target.value)}
                    placeholder={savedMedia?.hasSecret ? t.keepKeyPlaceholder : ''}
                    className={inputClass}
                  />
                  <p className="mt-1 text-[11px] text-slate-500">{t.adminMediaApiKeyHelp}</p>
                </div>
                <div>
                  <label htmlFor="media-server-name" className="block text-xs text-slate-400 mb-1">
                    {t.serverNameLabel}
                  </label>
                  <input
                    id="media-server-name"
                    type="text"
                    value={mediaServerName}
                    onChange={(e) => setMediaServerName(e.target.value)}
                    placeholder={mediaName}
                    className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-xs text-white focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await onTestService(mediaServer, { url: mediaUrl, apiKey: mediaKey });
                  notify(`${mediaName}: ${res.message}${res.unsaved ? ` ${t.unsavedTestNote}` : ''}`, res.ok);
                }}
                className="rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer"
              >
                {t.testConnection}
              </button>
            </div>
            ) : (
            <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">Plex Media Server</h3>
                  <p className="text-xs text-slate-400">{integrations?.plex.lastMessage || t.adminNotTested}</p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={plexEnabled}
                    onChange={(e) => setPlexEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  {t.enabledLabel}
                </label>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t.adminServerUrl}</label>
                  <input
                    type="url"
                    value={plexUrl}
                    onChange={(e) => setPlexUrl(e.target.value)}
                    placeholder="http://plex:32400"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    X-Plex-Token {integrations?.plex.hasSecret ? `(${integrations.plex.maskedSecret})` : ''}
                  </label>
                  <input
                    type="password"
                    value={plexKey}
                    onChange={(e) => setPlexKey(e.target.value)}
                    placeholder={integrations?.plex.hasSecret ? t.keepKeyPlaceholder : t.adminPastePlexToken}
                    className={inputClass}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">{t.serverNameLabel}</label>
                    <input
                      type="text"
                      value={plexServerName}
                      onChange={(e) => setPlexServerName(e.target.value)}
                      placeholder="Plex"
                      className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Machine ID</label>
                    <input
                      type="text"
                      value={plexMachineId}
                      onChange={(e) => setPlexMachineId(e.target.value)}
                      placeholder={t.adminMachineIdPlaceholder}
                      className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-xs text-white font-mono focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t.adminClientIdLabel}</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={plexClientId}
                      onChange={(e) => setPlexClientId(e.target.value)}
                      placeholder={t.adminClientIdPlaceholder}
                      className="h-9 flex-1 rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-xs text-white font-mono focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPlexClientId(
                          typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `guiderr-${Date.now()}`
                        )
                      }
                      className="rounded-lg border border-white/[0.12] px-3 text-xs font-medium text-slate-200 hover:bg-white/[0.05] whitespace-nowrap cursor-pointer"
                    >
                      {t.adminNewId}
                    </button>
                  </div>
                </div>
                {discoveredPlexServers.length > 0 && (
                  <div className="rounded-lg border border-white/[0.08] bg-[#0B0F17] p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-white">
                      {fill(t.adminDiscoveredServers, { count: discoveredPlexServers.length })}
                    </p>
                    <div className="space-y-2.5">
                      {discoveredPlexServers.map((srv) => {
                        const defaultConn =
                          srv.connections.find((c) => !c.relay && c.local) ||
                          srv.connections.find((c) => !c.relay && c.uri.startsWith('https://')) ||
                          srv.connections.find((c) => !c.relay) ||
                          srv.connections[0];
                        const chosenUri = selectedConnByServer[srv.machineIdentifier] || defaultConn?.uri || '';
                        const isSelected = plexMachineId === srv.machineIdentifier;
                        return (
                          <div
                            key={srv.machineIdentifier}
                            className={`rounded-lg border p-2.5 space-y-2 ${
                              isSelected ? 'border-[var(--brand-primary)] bg-white/[0.03]' : 'border-white/[0.08]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-white truncate">
                                {srv.name} · {srv.owned ? t.adminServerOwned : t.adminServerShared}
                              </p>
                              <button
                                type="button"
                                disabled={selectingServerId === srv.machineIdentifier || !chosenUri}
                                onClick={async () => {
                                  if (!chosenUri) return;
                                  setSelectingServerId(srv.machineIdentifier);
                                  try {
                                    await onSelectPlexServer(srv.machineIdentifier, chosenUri);
                                    notify(fill(t.adminServerSelectedToast, { name: srv.name, uri: chosenUri }));
                                  } finally {
                                    setSelectingServerId(null);
                                  }
                                }}
                                className="rounded-md px-2.5 py-1 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                                style={{
                                  backgroundColor: isSelected ? 'rgba(255,255,255,0.1)' : 'var(--brand-primary)',
                                  color: isSelected ? '#FFFFFF' : 'var(--brand-contrast)',
                                }}
                              >
                                {isSelected ? t.adminSelected : t.adminSelectThis}
                              </button>
                            </div>
                            {srv.connections.length > 0 && (
                              <select
                                value={chosenUri}
                                onChange={(e) =>
                                  setSelectedConnByServer((prev) => ({
                                    ...prev,
                                    [srv.machineIdentifier]: e.target.value,
                                  }))
                                }
                                className="h-8 w-full rounded border border-white/[0.1] bg-[#131924] px-2 font-mono text-[11px] text-slate-200 focus:outline-none"
                              >
                                {srv.connections.map((c) => (
                                  <option key={c.uri} value={c.uri}>
                                    {c.local ? t.adminConnLocal : c.relay ? t.adminConnRelay : t.adminConnRemote}{' '}
                                    {c.uri}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onTestService('plex', { url: plexUrl, apiKey: plexKey });
                    notify(`Plex: ${res.message}${res.unsaved ? ` ${t.unsavedTestNote}` : ''}`, res.ok);
                  }}
                  className="rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer"
                >
                  {t.testConnection}
                </button>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer"
                >
                  {t.adminFetchMyServers}
                </button>
              </div>
            </div>
            )}

            {/* TMDB */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">TMDB (The Movie Database)</h3>
                  <p className="text-xs text-slate-400">{integrations?.tmdb.lastMessage || t.adminNotTested}</p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tmdbEnabled}
                    onChange={(e) => setTmdbEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  {t.enabledLabel}
                </label>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{t.tmdbHelp}</p>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  API Key / Read Access Token {integrations?.tmdb.hasSecret ? `(${integrations.tmdb.maskedSecret})` : ''}
                </label>
                <input
                  type="password"
                  value={tmdbKey}
                  onChange={(e) => setTmdbKey(e.target.value)}
                  placeholder={integrations?.tmdb.hasSecret ? t.keepKeyPlaceholder : t.adminPasteTmdbKey}
                  className={inputClass}
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await onTestService('tmdb', { apiKey: tmdbKey });
                  notify(`TMDB: ${res.message}${res.unsaved ? ` ${t.unsavedTestNote}` : ''}`, res.ok);
                }}
                className="rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer"
              >
                {t.testConnection}
              </button>
            </div>

            {/* Trakt */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">Trakt</h3>
                  <p className="text-xs text-slate-400">{integrations?.trakt?.lastMessage || t.adminNotTested}</p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={traktEnabled}
                    onChange={(e) => setTraktEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  {t.enabledLabel}
                </label>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{t.traktHelp}</p>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Client ID {integrations?.trakt?.hasSecret ? `(${integrations.trakt.maskedSecret})` : ''}
                </label>
                <input
                  type="password"
                  value={traktKey}
                  onChange={(e) => setTraktKey(e.target.value)}
                  placeholder={integrations?.trakt?.hasSecret ? t.keepKeyPlaceholder : t.adminPasteTraktKey}
                  className={inputClass}
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await onTestService('trakt', { apiKey: traktKey });
                  notify(`Trakt: ${res.message}${res.unsaved ? ` ${t.unsavedTestNote}` : ''}`, res.ok);
                }}
                className="rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer"
              >
                {t.testConnection}
              </button>
            </div>

            {/* OMDb */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">OMDb</h3>
                  <p className="text-xs text-slate-400">{integrations?.omdb?.lastMessage || t.adminNotTested}</p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={omdbEnabled}
                    onChange={(e) => setOmdbEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  {t.enabledLabel}
                </label>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{t.omdbHelp}</p>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  API Key {integrations?.omdb?.hasSecret ? `(${integrations.omdb.maskedSecret})` : ''}
                </label>
                <input
                  type="password"
                  value={omdbKey}
                  onChange={(e) => setOmdbKey(e.target.value)}
                  placeholder={integrations?.omdb?.hasSecret ? t.keepKeyPlaceholder : t.adminPasteOmdbKey}
                  className={inputClass}
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  const res = await onTestService('omdb', { apiKey: omdbKey });
                  notify(`OMDb: ${res.message}${res.unsaved ? ` ${t.unsavedTestNote}` : ''}`, res.ok);
                }}
                className="rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer"
              >
                {t.testConnection}
              </button>
            </div>

            {ARR_CARDS.map((card) => (
              <ArrCard
                key={card.service}
                {...card}
                title={arrTitle(card.service, t)}
                view={integrations?.[card.service]}
                form={arrForms[card.service]}
                t={t}
                requestHeaders={requestHeaders}
                onChange={(patch) => updateArr(card.service, patch)}
                onTest={async () => {
                  const res = await onTestService(card.service, { url: arrForms[card.service].url, apiKey: arrForms[card.service].apiKey });
                  notify(`${arrTitle(card.service, t)}: ${res.message}${res.unsaved ? ` ${t.unsavedTestNote}` : ''}`, res.ok);
                }}
              />
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#131924] p-5">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white">
                {t.adminDockerInstall} ·{' '}
                <span className={ownerClaimed ? 'text-emerald-400' : 'text-amber-300'}>
                  {ownerClaimed ? t.adminOwnerLinked : t.adminNotLocked}
                </span>
              </p>
              <p className="text-xs text-slate-400">{t.adminDockerInfo}</p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-200 hover:bg-red-500/20 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.adminTestFreshStart}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      setConfirmReset(false);
                      await onResetFreshSetup();
                    }}
                    className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                  >
                    {t.adminConfirmReset}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
                  >
                    {t.cancelButton}
                  </button>
                </div>
              )}
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg px-6 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
              >
                {t.saveConfig}
              </button>
            </div>
          </div>
        </form>
        {(integrations?.sonarr.url || integrations?.sonarr4k.url) && (
          <SeasonRepairPanel t={t} requestHeaders={requestHeaders} notify={notify} />
        )}
        </div>
      )}

      {/* Tab: System settings */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-6 space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">{t.settingsLanguageLabel}</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <label
                    key={lang.code}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer transition-colors ${
                      settingsForm.defaultLanguage === lang.code
                        ? 'border-[var(--brand-primary)] bg-white/[0.05] text-white'
                        : 'border-white/[0.08] bg-[#0B0F17] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <input
                      type="radio"
                      name="defaultLanguage"
                      checked={settingsForm.defaultLanguage === lang.code}
                      onChange={() => setSettingsForm((s) => ({ ...s, defaultLanguage: lang.code as LanguageCode }))}
                      className="accent-[var(--brand-primary)]"
                    />
                    <span>{lang.label}</span>
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">{t.settingsLanguageHelp}</p>
            </div>

            <div>
              <label htmlFor="guideDays" className="block text-xs font-medium text-slate-300 mb-2">
                {t.settingsGuideDaysLabel}
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="guideDays"
                  type="number"
                  min={1}
                  max={90}
                  value={settingsForm.guideDaysAhead}
                  onChange={(e) => setSettingsForm((s) => ({ ...s, guideDaysAhead: Number(e.target.value) }))}
                  className="h-10 w-24 rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-sm text-white font-mono tabular-nums focus:border-[var(--brand-primary)] focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[7, 14, 30, 60].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSettingsForm((s) => ({ ...s, guideDaysAhead: d }))}
                      className={`rounded-md border px-2.5 py-1 text-xs font-mono cursor-pointer ${
                        settingsForm.guideDaysAhead === d
                          ? 'border-[var(--brand-primary)] text-white'
                          : 'border-white/[0.1] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-400">{t.settingsGuideDaysHelp}</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">{t.settingsTimeFormatLabel}</label>
              <div className="grid grid-cols-2 gap-2">
                {(['24h', '12h'] as const).map((format) => (
                  <label
                    key={format}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer transition-colors ${
                      (settingsForm.timeFormat || '24h') === format
                        ? 'border-[var(--brand-primary)] bg-white/[0.05] text-white'
                        : 'border-white/[0.08] bg-[#0B0F17] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <input
                      type="radio"
                      name="timeFormat"
                      checked={(settingsForm.timeFormat || '24h') === format}
                      onChange={() => setSettingsForm((s) => ({ ...s, timeFormat: format }))}
                      className="accent-[var(--brand-primary)]"
                    />
                    <span>{format === '24h' ? t.timeFormat24 : t.timeFormat12}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-6 space-y-5">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">{t.settingsQuotaMovies}</label>
                <QuotaEditor
                  value={settingsForm.defaultMovieQuota}
                  t={t}
                  onChange={(q) => setSettingsForm((s) => ({ ...s, defaultMovieQuota: q }))}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">{t.settingsQuotaSeries}</label>
                <QuotaEditor
                  value={settingsForm.defaultTvQuota}
                  t={t}
                  onChange={(q) => setSettingsForm((s) => ({ ...s, defaultTvQuota: q }))}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">{t.adminDefaultAccess}</label>
                <PermissionEditor
                  t={t}
                  value={settingsForm.defaultPermissions}
                  onChange={(p) => setSettingsForm((s) => ({ ...s, defaultPermissions: p }))}
                />
              </div>
            </div>
            <p className="text-xs text-slate-400">
              {t.settingsQuotaHelp} {t.adminQuotaPeriodHelp}
            </p>
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-lg px-6 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
            >
              {t.saveConfig}
            </button>
          </div>
        </form>
      )}


      {/* Tab: E-mail */}
      {activeTab === 'email' && (
        <EmailSettingsPanel
          email={email}
          serverName={branding.serverName || MEDIA_SERVER_NAMES[mediaServer]}
          appName={branding.appName}
          logoDataUrl={branding.emailLogoDataUrl || (branding.logoDataUrl?.startsWith('data:image/svg') ? null : branding.logoDataUrl)}
          t={t}
          language={language}
          systemLanguage={settings.defaultLanguage}
          timeFormat={settings.timeFormat || '24h'}
          onSave={onSaveEmail}
          onTest={onTestEmail}
          notify={notify}
        />
      )}

      {/* Tab 2: Logo & Automatic Color Palette Extraction */}
      {activeTab === 'branding' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-6 space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">{t.appNameLabel}</label>
              <div className="flex gap-3">
                <input
                  type="text"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="h-10 flex-1 rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3.5 text-sm text-white focus:border-[var(--brand-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveBranding({ appName, serverName, logoDataUrl: previewLogo, palette: previewPalette });
                    notify(fill(t.adminBrandingSaved, { heading: formatServerText(t.guideHeading, serverName) }));
                  }}
                  className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
                >
                  {t.saveConfig}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">{t.serverNameLabel}</label>
              <div className="flex gap-3">
                <input
                  type="text"
                  value={serverName}
                  onChange={(e) => setServerName(e.target.value)}
                  placeholder={MEDIA_SERVER_NAMES[mediaServer]}
                  className="h-10 flex-1 rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3.5 text-sm text-white focus:border-[var(--brand-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveBranding({ appName, serverName, logoDataUrl: previewLogo, palette: previewPalette });
                    notify(fill(t.adminServerNameSaved, { heading: formatServerText(t.guideHeading, serverName) }));
                  }}
                  className="rounded-lg border border-white/[0.12] px-4 py-2 text-xs font-medium text-white hover:bg-white/[0.05] cursor-pointer"
                >
                  {t.saveConfig}
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                {t.adminFrontPageText}{' '}
                <span className="font-semibold" style={{ color: 'var(--brand-primary)' }}>
                  {formatServerText(t.guideHeading, serverName)}
                </span>
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">{t.uploadLogo}</label>
              <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#0B0F17] p-8 text-center hover:border-[var(--brand-primary)] transition-colors cursor-pointer">
                {previewLogo ? (
                  <img
                    src={previewLogo}
                    alt={appName}
                    className="h-20 w-20 object-contain rounded-lg mb-3"
                  />
                ) : (
                  // No own logo yet: show the built-in Guiderr logo that is in use.
                  <img src={DEFAULT_LOGO} alt="Guiderr" className="h-20 max-w-full object-contain mb-3" />
                )}
                <span className="text-xs font-medium text-slate-200">{t.uploadLogo}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleResetBranding}
              className="rounded-lg border border-white/[0.12] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.05] cursor-pointer"
            >
              {t.resetLogo}
            </button>
          </div>

          {/* Extracted Palette Preview */}
          <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-6 space-y-5">
            <h3 className="font-display text-base font-semibold text-white">{t.extractedPaletteHeading}</h3>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: t.adminSwatchPrimary, hex: previewPalette.primary },
                { label: t.adminSwatchPrimaryHover, hex: previewPalette.primaryHover },
                { label: t.adminSwatchAccent, hex: previewPalette.accent },
                { label: t.adminSwatchContrast, hex: previewPalette.contrast },
              ].map((swatch) => (
                <div key={swatch.label} className="rounded-lg border border-white/[0.08] bg-[#0B0F17] p-3 flex items-center gap-3">
                  <span
                    className="h-9 w-9 rounded-md border border-white/15 shrink-0"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <div>
                    <p className="text-xs text-slate-400">{swatch.label}</p>
                    <p className="font-mono text-xs font-semibold text-white">{swatch.hex}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#0B0F17] p-4 space-y-3">
              <p className="text-xs text-slate-400">{t.adminLivePreview}</p>
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className="rounded-lg px-4 py-2 text-xs font-semibold"
                  style={{ backgroundColor: previewPalette.primary, color: previewPalette.contrast }}
                >
                  {t.requestAction}
                </span>
                <span
                  className="rounded-lg border px-4 py-2 text-xs font-medium"
                  style={{ borderColor: previewPalette.accent, color: previewPalette.accent }}
                >
                  {t.viewDetails}
                </span>
              </div>
            </div>
          </div>

          <WatermarkCard branding={branding} t={t} onSave={onSaveBranding} notify={notify} />

          <ImageUploadCard
            title="Favicon"
            description={t.adminFaviconDesc}
            t={t}
            accept=".ico,image/x-icon,image/vnd.microsoft.icon,image/png,image/svg+xml"
            maxBytes={512 * 1024}
            value={branding.faviconDataUrl || null}
            previewClass="h-12 w-12"
            onUpload={async (dataUrl) => {
              await onSaveBranding({ faviconDataUrl: dataUrl });
              notify(t.adminFaviconSaved);
            }}
            onRemove={async () => {
              await onSaveBranding({ faviconDataUrl: null });
              notify(t.adminFaviconRemoved);
            }}
            notify={notify}
          />

          <ImageUploadCard
            title={t.adminEmailLogoTitle}
            description={t.adminEmailLogoDesc}
            t={t}
            accept="image/png,image/jpeg,image/gif"
            maxBytes={1024 * 1024}
            value={branding.emailLogoDataUrl || null}
            previewClass="h-16 max-w-[240px]"
            lightBackground
            onUpload={async (dataUrl) => {
              await onSaveBranding({ emailLogoDataUrl: dataUrl });
              notify(t.adminEmailLogoSaved);
            }}
            onRemove={async () => {
              await onSaveBranding({ emailLogoDataUrl: null });
              notify(t.adminEmailLogoRemoved);
            }}
            notify={notify}
          />
        </div>
      )}

      {/* Tab 3: Webhooks & Push Notifications */}
      {activeTab === 'webhooks' && (
        <form onSubmit={handleSaveAllIntegrations} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-white">{t.adminWebhookEndpoints}</h3>
            <p className="text-xs text-slate-400">
              <RichText
                text={t.adminWebhookHelp}
                values={{
                  header: <code className="text-slate-200">x-webhook-secret</code>,
                  query: <code className="text-slate-200">?secret=&lt;{t.adminWebhookSecretWord}&gt;</code>,
                }}
              />
            </p>
            <div className="space-y-2.5">
              {(['sonarr', 'radarr', mediaServer] as const).map((src) => {
                const url = `${originUrl}/api/webhooks/${src}`;
                return (
                  <div
                    key={src}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0B0F17] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase text-slate-400">{src}</p>
                      <p className="truncate font-mono text-xs text-slate-200">{url}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(src, url)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/5 shrink-0 cursor-pointer"
                    >
                      {copiedKey === src ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedKey === src ? t.copied : t.copyToClipboard}</span>
                    </button>
                  </div>
                );
              })}
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Webhook Secret {integrations?.notifications.hasWebhookSecret ? `(${integrations.notifications.maskedWebhookSecret})` : ''}
              </label>
              <input
                type="password"
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder={t.adminWebhookSecretPlaceholder}
                className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-sm text-white font-mono focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-white">Android Push (ntfy / UnifiedPush &amp; FCM)</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">ntfy Server URL</label>
                <input
                  type="url"
                  value={ntfyUrl}
                  onChange={(e) => setNtfyUrl(e.target.value)}
                  className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-sm text-white font-mono focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">ntfy Topic</label>
                <input
                  type="text"
                  value={ntfyTopic}
                  onChange={(e) => setNtfyTopic(e.target.value)}
                  className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-sm text-white font-mono focus:outline-none"
                />
              </div>
              <div className="space-y-2 pt-2">
                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyApproved}
                    onChange={(e) => setNotifyApproved(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  {t.adminPushOnApproved}
                </label>
                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyAvailable}
                    onChange={(e) => setNotifyAvailable(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  {t.adminPushOnAvailable}
                </label>
                <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fcmEnabled}
                    onChange={(e) => setFcmEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  {t.adminEnableFcm}
                </label>
              </div>
              {fcmEnabled && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">FCM Server Key</label>
                  <input
                    type="password"
                    value={fcmKey}
                    onChange={(e) => setFcmKey(e.target.value)}
                    placeholder={t.adminPasteFcmKey}
                    className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-sm text-white font-mono focus:outline-none"
                  />
                </div>
              )}
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
              >
                {t.saveConfig}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await onTestService('ntfy');
                  notify(res.message, res.ok);
                }}
                className="rounded-lg border border-white/[0.12] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer"
              >
                {t.adminTestPush}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tab 4: Plex Users & Quotas */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-400">
            {fill(t.adminUsersHelp, { tab: t.tabSettings })}
          </p>
          <p className="text-xs text-slate-400">{t.adminGuiderrAdminHelp}</p>
          <SeerrImportPanel t={t} requestHeaders={requestHeaders} notify={notify} onImported={onReload} />
          {users.length === 0 && (
            <div className="rounded-xl border border-white/[0.08] bg-[#131924] px-5 py-8 text-center text-sm text-slate-400">
              {t.adminNoUsers}
            </div>
          )}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {users.map((u) => (
              <div key={u.id} className="rounded-xl border border-white/[0.08] bg-[#131924] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-white truncate">{u.username}</p>
                    {mediaServer === 'plex' && <p className="text-xs text-slate-400 truncate">{u.email || t.adminNoEmail}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                    <label
                      title={u.isOwner ? t.adminOwnerAlwaysAdmin : undefined}
                      className={`inline-flex items-center gap-1.5 text-slate-300 ${u.isOwner ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                    >
                      <input
                        type="checkbox"
                        checked={u.role === 'admin' && !(confirmSelf === 'role' && u.id === currentUserId)}
                        disabled={u.isOwner}
                        onChange={(e) => {
                          // One click would shut them out of this panel at once: ask first. Ticking it again cancels.
                          if (u.id === currentUserId) {
                            setConfirmSelf(e.target.checked ? null : 'role');
                            return;
                          }
                          void updateUser(u.id, { role: e.target.checked ? 'admin' : 'user' });
                        }}
                        className="h-4 w-4 accent-[var(--brand-primary)]"
                      />
                      <Shield className="h-3 w-3" style={{ color: u.role === 'admin' ? 'var(--brand-primary)' : undefined }} />
                      {t.adminGuiderrAdmin}
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={u.hasServerAccess && !(confirmSelf === 'access' && u.id === currentUserId)}
                        onChange={(e) => {
                          // They would be signed out at once and could not come back; the owner is never shut out.
                          if (u.id === currentUserId && !u.isOwner) {
                            setConfirmSelf(e.target.checked ? null : 'access');
                            return;
                          }
                          void updateUser(u.id, { hasServerAccess: e.target.checked });
                        }}
                        className="h-4 w-4 accent-[var(--brand-primary)]"
                      />
                      {t.adminServerAccess}
                    </label>
                  </div>
                </div>

                {confirmSelf && u.id === currentUserId && (
                  <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 space-y-3">
                    <p className="text-xs text-red-200">
                      {confirmSelf === 'role' ? t.adminSelfDemoteWarning : t.adminSelfAccessWarning}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setConfirmSelf(null);
                          await updateUser(u.id, confirmSelf === 'role' ? { role: 'user' } : { hasServerAccess: false });
                        }}
                        className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                      >
                        {confirmSelf === 'role' ? t.adminSelfDemoteConfirm : t.adminSelfAccessConfirm}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmSelf(null)}
                        className="rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
                      >
                        {t.cancelButton}
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(['movie', 'series'] as const).map((type) => {
                    const quota = type === 'movie' ? u.movieQuota : u.tvQuota;
                    const used = type === 'movie' ? u.movieQuotaUsed : u.tvQuotaUsed;
                    return (
                      <div key={type}>
                        <div className="mb-1.5 flex items-baseline justify-between text-xs">
                          <span className="font-medium text-slate-300">{type === 'movie' ? t.adminMovieQuota : t.adminSeriesQuota}</span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            {fill(t.adminQuotaUsed, { used })}
                            {quota.unlimited ? '' : ` / ${quota.limit}`}
                          </span>
                        </div>
                        <QuotaEditor
                          value={quota}
                          t={t}
                          onChange={(q) => updateUser(u.id, type === 'movie' ? { movieQuota: q } : { tvQuota: q })}
                        />
                      </div>
                    );
                  })}
                </div>

                <UserTextField
                  key={`name-${u.id}-${u.customName ? u.username : ''}`}
                  id={`user-name-${u.id}`}
                  label={t.adminUserName}
                  saved={u.customName ? u.username : ''}
                  placeholder={u.serverUsername || u.username}
                  help={t.adminUserNameHelp}
                  maxLength={60}
                  onSave={async (name) => {
                    const shown = name || u.serverUsername || u.username;
                    const ok = await updateUser(u.id, { username: name });
                    if (ok) notify(fill(t.adminUserNameSaved, { user: shown }));
                    return ok;
                  }}
                />

                {mediaServer !== 'plex' && (
                  <UserTextField
                    key={`email-${u.id}-${u.email}`}
                    id={`user-email-${u.id}`}
                    type="email"
                    label={t.adminUserEmail}
                    saved={u.email || ''}
                    placeholder={t.adminNoEmail}
                    help={u.email ? undefined : t.adminUserEmailHelp}
                    onSave={async (email) => {
                      const ok = await updateUser(u.id, { email });
                      if (ok) notify(fill(t.adminUserEmailSaved, { user: u.username }));
                      return ok;
                    }}
                  />
                )}

                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-300">{t.adminCanRequest}</p>
                  <PermissionEditor t={t} value={u.permissions} onChange={(p) => updateUser(u.id, { permissions: p })} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Operational System Logs */}
      {activeTab === 'logs' && (
        <div className="rounded-xl border border-white/[0.08] bg-[#131924] overflow-hidden">
          <div className="divide-y divide-white/[0.06] max-h-[480px] overflow-y-auto font-mono text-xs">
            {logs.map((l) => (
              <div key={l.id} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-2.5">
                <span className="text-slate-500 tabular-nums shrink-0">
                  {new Date(l.createdAt).toLocaleString(undefined, clockOptions())}
                </span>
                <span
                  className={`uppercase font-semibold shrink-0 w-20 ${
                    l.level === 'error'
                      ? 'text-red-400'
                      : l.level === 'warn'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  [{l.source}]
                </span>
                <span className="text-slate-200">{l.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <UpdatePanel t={t} language={language} requestHeaders={requestHeaders} />
      <AppVersionFooter info={appInfo} t={t} />
    </div>
  );
};

/** Settings card for one Sonarr/Radarr instance (regular or 4K). */
const ArrCard: React.FC<{
  service: ArrServiceKey;
  title: string;
  placeholder: string;
  is4k: boolean;
  view?: ServiceEndpointView;
  form: ArrFormState;
  t: TranslationDict;
  requestHeaders: () => Record<string, string>;
  onChange: (patch: Partial<ArrFormState>) => void;
  onTest: () => Promise<void>;
}> = ({ service, title, placeholder, is4k, view, form, t, requestHeaders, onChange, onTest }) => {
  const [options, setOptions] = useState<ArrOptions | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const loadOptions = async () => {
    setLoadingOptions(true);
    setOptionsError(null);
    try {
      // Uses what is typed in the form, so profiles can be loaded before saving.
      const res = await fetch(`/api/admin/arr/${service}/options`, {
        method: 'POST',
        headers: { ...requestHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: form.url, apiKey: form.apiKey }),
      });
      const body = (await res.json()) as ArrOptions & { error?: string };
      if (!res.ok) throw new Error(body.error || t.errorGeneric);
      setOptions(body);
    } catch (err) {
      setOptionsError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoadingOptions(false);
    }
  };

  // Load profiles automatically once the service has been saved with URL and key.
  useEffect(() => {
    if (view?.url && view.hasSecret) void loadOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.url, view?.hasSecret]);

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-base font-semibold text-white flex items-center gap-2">
            {title}
            {is4k && (
              <span className="rounded border border-violet-400/40 bg-violet-500/10 px-1.5 text-[10px] font-bold text-violet-300">4K</span>
            )}
          </h3>
          <p className="text-xs text-slate-400">{view?.lastMessage || t.adminNotTested}</p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => onChange({ enabled: e.target.checked })}
            className="h-4 w-4 accent-[var(--brand-primary)]"
          />
          {t.enabledLabel}
        </label>
      </div>
      {is4k && <p className="text-xs text-slate-400">{t.arr4kHelp}</p>}
      <div className="space-y-3">
        <div>
          <label className="block text-xs text-slate-400 mb-1">URL</label>
          <input type="url" value={form.url} onChange={(e) => onChange({ url: e.target.value })} placeholder={placeholder} className={inputClass} />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">API Key {view?.hasSecret ? `(${view.maskedSecret})` : ''}</label>
          <input
            type="password"
            value={form.apiKey}
            onChange={(e) => onChange({ apiKey: e.target.value })}
            placeholder={view?.hasSecret ? t.keepKeyPlaceholder : 'Settings → General → API Key'}
            className={inputClass}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">{t.arrQualityProfile}</label>
            <select
              value={form.qualityProfileId ?? ''}
              onChange={(e) => onChange({ qualityProfileId: e.target.value ? Number(e.target.value) : null })}
              disabled={!options}
              className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-2 text-xs text-white focus:outline-none disabled:opacity-50"
            >
              <option value="">{t.arrAutomatic}</option>
              {options?.qualityProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
              {!options && form.qualityProfileId && <option value={form.qualityProfileId}>#{form.qualityProfileId}</option>}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">{t.arrRootFolder}</label>
            <select
              value={form.rootFolder}
              onChange={(e) => onChange({ rootFolder: e.target.value })}
              disabled={!options}
              className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-2 text-xs text-white font-mono focus:outline-none disabled:opacity-50"
            >
              <option value="">{t.arrAutomatic}</option>
              {options?.rootFolders.map((f) => (
                <option key={f.path} value={f.path}>
                  {f.path}
                </option>
              ))}
              {!options && form.rootFolder && <option value={form.rootFolder}>{form.rootFolder}</option>}
            </select>
          </div>
        </div>
        {optionsError && <p className="text-xs text-red-300">{optionsError}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void onTest()}
          className="rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer"
        >
          {t.testConnection}
        </button>
        <button
          type="button"
          disabled={loadingOptions || !form.url || (!form.apiKey && !view?.hasSecret)}
          onClick={() => void loadOptions()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer disabled:opacity-40"
        >
          {loadingOptions && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {t.arrLoadOptions}
        </button>
      </div>
    </div>
  );
};

/** Number per period, or unlimited. The number is committed when the field loses focus. */
const QuotaEditor: React.FC<{ value: QuotaSetting; t: TranslationDict; onChange: (q: QuotaSetting) => void }> = ({
  value,
  t,
  onChange,
}) => {
  const [limitText, setLimitText] = useState(String(value.limit));
  useEffect(() => setLimitText(String(value.limit)), [value.limit]);

  const commitLimit = () => {
    const n = Math.max(0, Math.min(1000, Math.round(Number(limitText) || 0)));
    setLimitText(String(n));
    if (n !== value.limit) onChange({ ...value, limit: n });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="number"
        min={0}
        max={1000}
        value={limitText}
        disabled={value.unlimited}
        onChange={(e) => setLimitText(e.target.value)}
        onBlur={commitLimit}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), commitLimit())}
        className="h-9 w-20 rounded-lg border border-white/[0.1] bg-[#0B0F17] px-2.5 text-sm text-white font-mono tabular-nums focus:border-[var(--brand-primary)] focus:outline-none disabled:opacity-40"
      />
      <select
        value={value.period}
        disabled={value.unlimited}
        onChange={(e) => onChange({ ...value, period: e.target.value as QuotaPeriod })}
        className="h-9 rounded-lg border border-white/[0.1] bg-[#0B0F17] px-2 text-xs text-white focus:outline-none disabled:opacity-40"
      >
        {(['day', 'week', 'month', 'year'] as const).map((p) => (
          <option key={p} value={p}>
            {periodLabel(p, t)}
          </option>
        ))}
      </select>
      <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
        <input
          type="checkbox"
          checked={value.unlimited}
          onChange={(e) => onChange({ ...value, unlimited: e.target.checked })}
          className="h-4 w-4 accent-[var(--brand-primary)]"
        />
        {t.quotaUnlimited}
      </label>
    </div>
  );
};

/** A text about a user that the admin can change, saved when the field is left or Enter is pressed. */
const UserTextField: React.FC<{
  id: string;
  label: string;
  saved: string;
  placeholder: string;
  help?: string;
  type?: 'text' | 'email';
  maxLength?: number;
  /** Answers whether it was saved, so a refused value can be tried again. */
  onSave: (value: string) => Promise<boolean>;
}> = ({ id, label, saved, placeholder, help, type = 'text', maxLength, onSave }) => {
  const [value, setValue] = useState(saved);
  // What was sent last, so leaving the field after pressing Enter does not save it once more.
  const sent = useRef(saved);
  const save = async () => {
    const next = value.trim();
    if (next === sent.current) return;
    sent.current = next;
    if (!(await onSave(next))) sent.current = saved;
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-slate-300">
        {label}
      </label>
      <input
        id={id}
        type={type}
        autoComplete="off"
        maxLength={maxLength}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => void save()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void save();
          }
        }}
        placeholder={placeholder}
        className="h-9 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-xs text-white focus:border-[var(--brand-primary)] focus:outline-none"
      />
      {help && <p className="mt-1 text-[11px] text-slate-500">{help}</p>}
    </div>
  );
};

const PermissionEditor: React.FC<{ value: RequestPermissions; t: TranslationDict; onChange: (p: RequestPermissions) => void }> = ({
  value,
  t,
  onChange,
}) => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
    {(
      [
        { key: 'series', label: t.adminPermSeries },
        { key: 'series4k', label: t.adminPermSeries4k },
        { key: 'movie', label: t.adminPermMovies },
        { key: 'movie4k', label: t.adminPermMovies4k },
      ] as Array<{ key: keyof RequestPermissions; label: string }>
    ).map(({ key, label }) => (
      <label
        key={key}
        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
          value[key] ? 'border-[var(--brand-primary)] bg-white/[0.04] text-white' : 'border-white/[0.08] bg-[#0B0F17] text-slate-400'
        }`}
      >
        <input
          type="checkbox"
          checked={value[key]}
          onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
          className="h-4 w-4 accent-[var(--brand-primary)]"
        />
        {label}
      </label>
    ))}
  </div>
);

/** Reads a file as a data URL. Some browsers report .ico files without a type; give them the icon type. */
function readImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      let dataUrl = String(reader.result || '');
      if (/\.ico$/i.test(file.name)) dataUrl = dataUrl.replace(/^data:[^;]*;/, 'data:image/x-icon;');
      resolve(dataUrl);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Upload box with preview and a remove button, used for the favicon and the e-mail logo. */
const ImageUploadCard: React.FC<{
  title: string;
  description: string;
  accept: string;
  maxBytes: number;
  value: string | null;
  previewClass: string;
  lightBackground?: boolean;
  t: TranslationDict;
  onUpload: (dataUrl: string) => Promise<void>;
  onRemove: () => Promise<void>;
  notify: (text: string, ok?: boolean) => void;
}> = ({ title, description, accept, maxBytes, value, previewClass, lightBackground, t, onUpload, onRemove, notify }) => {
  const [busy, setBusy] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > maxBytes) {
      notify(fill(t.adminFileTooLarge, { kb: Math.round(maxBytes / 1024) }), false);
      return;
    }
    setBusy(true);
    try {
      await onUpload(await readImageFile(file));
    } catch (err) {
      notify(err instanceof Error ? err.message : t.adminUploadFailed, false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-6 space-y-4">
      <div>
        <h3 className="font-display text-base font-semibold text-white">{title}</h3>
        <p className="mt-1 text-xs text-slate-400 leading-relaxed">{description}</p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <div
          className={`flex h-24 min-w-24 items-center justify-center rounded-xl border border-white/[0.1] px-4 ${
            lightBackground ? 'bg-white' : 'bg-[#0B0F17]'
          }`}
        >
          {value ? (
            <img src={value} alt={title} className={`${previewClass} object-contain`} />
          ) : (
            <span className="text-xs text-slate-500">{t.adminNone}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <label
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${busy ? 'opacity-50' : ''}`}
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {value ? t.adminReplaceImage : t.adminUpload}
            <input type="file" accept={accept} onChange={handleFile} disabled={busy} className="hidden" />
          </label>
          {value && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onRemove()}
              className="rounded-lg border border-white/[0.12] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.05] cursor-pointer disabled:opacity-50"
            >
              {t.adminRemove}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/** On/off and strength for the logo watermark. The slider saves shortly after you stop moving it. */
const WatermarkCard: React.FC<{
  branding: BrandingConfig;
  t: TranslationDict;
  onSave: (patch: Partial<BrandingConfig>) => Promise<void>;
  notify: (text: string, ok?: boolean) => void;
}> = ({ branding, t, onSave, notify }) => {
  const saved = branding.watermark ?? DEFAULT_WATERMARK;
  const [enabled, setEnabled] = useState(saved.enabled);
  const [opacity, setOpacity] = useState(saved.opacity);
  useEffect(() => {
    setEnabled(saved.enabled);
    setOpacity(saved.opacity);
  }, [saved.enabled, saved.opacity]);

  const save = async (next: { enabled: boolean; opacity: number }) => {
    try {
      await onSave({ watermark: next });
    } catch (err) {
      notify(err instanceof Error ? err.message : t.adminSaveFailed, false);
    }
  };

  // Save the slider value once it has been still for a moment.
  useEffect(() => {
    if (opacity === saved.opacity) return;
    const timer = setTimeout(() => void save({ enabled, opacity }), 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opacity]);

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#131924] p-6 space-y-4 lg:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-white">{t.adminWatermarkTitle}</h3>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">{t.adminWatermarkDesc}</p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              setEnabled(e.target.checked);
              void save({ enabled: e.target.checked, opacity });
            }}
            className="h-4 w-4 accent-[var(--brand-primary)]"
          />
          {t.adminShowWatermark}
        </label>
      </div>
      <div className="flex items-center gap-4">
        <span className="text-xs text-slate-400 shrink-0">{t.adminStrength}</span>
        <input
          type="range"
          min={1}
          max={30}
          value={opacity}
          disabled={!enabled}
          onChange={(e) => setOpacity(Number(e.target.value))}
          className="flex-1 accent-[var(--brand-primary)] disabled:opacity-40"
        />
        <span className="w-10 text-right font-mono text-xs text-white tabular-nums">{opacity} %</span>
      </div>
    </div>
  );
};

/** Which version the server is running: version, git commit and build date. */
const AppVersionFooter: React.FC<{ info: BootstrapPayload['appInfo']; t: TranslationDict }> = ({ info, t }) => {
  const built = info.buildDate
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', ...clockOptions() }).format(new Date(info.buildDate))
    : null;
  return (
    <p className="border-t border-white/[0.08] pt-4 text-center text-xs text-slate-500">
      Guiderr <span className="font-mono text-slate-300">v{info.version}</span>
      {info.commit && (
        <>
          {' · commit '}
          <a
            href={`https://github.com/Emigrante/guiderr/commit/${info.commit}`}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-slate-400 hover:text-slate-200 hover:underline"
          >
            {info.commit}
          </a>
        </>
      )}
      {built && <> · {fill(t.adminBuilt, { date: built })}</>}
      {!info.buildDate && ` · ${t.adminRunningFromSource}`}
    </p>
  );
};
