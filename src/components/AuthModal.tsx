import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, KeyRound, Shield, User as UserIcon, X } from 'lucide-react';
import type { BrandingConfig, JellyfinLikeType, LanguageCode, MediaServerType, UserAccount } from '../types';
import { fill, type TranslationDict } from '../i18n/translations';
import { MEDIA_SERVERS, MEDIA_SERVER_EXAMPLE_URLS, MEDIA_SERVER_NAMES } from '../utils/mediaServer';
import { BrandMark, usesDefaultLogo } from './BrandMark';

interface AuthModalProps {
  /** Texts for the given media server ({media} filled in). */
  textsFor: (media: MediaServerType) => TranslationDict;
  /** Language in use; on a fresh install it becomes the system language when the first admin signs in. */
  language: LanguageCode;
  branding: BrandingConfig;
  currentUser: UserAccount | null;
  ownerClaimed: boolean;
  /** The installation's media server; null on a fresh install, where the first admin chooses it. */
  mediaServer: MediaServerType | null;
  hasDemoUsers: boolean;
  onClose: () => void;
  onDemoLogin: (role: 'admin' | 'user') => Promise<void>;
  onAuthSuccess: (sessionId: string, media: MediaServerType) => void;
}

interface SignInAnswer {
  authenticated?: boolean;
  sessionId?: string;
  user?: UserAccount;
  error?: string;
  code?: string;
}

const fieldClass =
  'h-10 w-full rounded-lg border border-white/[0.12] bg-[#0B0F17] px-3 text-sm text-white focus:border-[var(--brand-primary)] focus:outline-none';

export const AuthModal: React.FC<AuthModalProps> = ({
  textsFor,
  language,
  branding,
  currentUser,
  ownerClaimed,
  mediaServer,
  hasDemoUsers,
  onClose,
  onDemoLogin,
  onAuthSuccess,
}) => {
  // On a fresh install the first admin picks the server; after that it is the installation's.
  const [chosen, setChosen] = useState<MediaServerType | null>(ownerClaimed ? mediaServer || 'plex' : null);
  const t = textsFor(chosen || mediaServer || 'plex');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const finish = (data: SignInAnswer, media: MediaServerType): boolean => {
    if (data.authenticated && data.sessionId && data.user) {
      onAuthSuccess(data.sessionId, media);
      onClose();
      return true;
    }
    return false;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#131924] p-6 shadow-2xl space-y-5">
        <button
          type="button"
          onClick={onClose}
          aria-label={t.closeModal}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex flex-col items-center gap-3 pt-2 text-center">
          <BrandMark branding={branding} size="lg" />
          <div>
            {!usesDefaultLogo(branding) && <p className="font-display text-xl font-bold text-white">{branding.appName}</p>}
            <h2 className="mt-0.5 text-sm text-slate-400">{chosen ? t.mediaAuthTitle : t.chooseMediaServer}</h2>
          </div>
        </div>

        {!ownerClaimed && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-3 text-xs text-amber-100 leading-relaxed">
            {t.firstSetupAuthNotice.split('{admin}')[0]}
            <span className="font-semibold text-white">{t.roleAdmin}</span>
            {t.firstSetupAuthNotice.split('{admin}')[1]}
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        {!chosen ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-300 leading-relaxed">{t.chooseMediaServerHint}</p>
            <div className="grid grid-cols-3 gap-2.5">
              {MEDIA_SERVERS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setChosen(m);
                  }}
                  className="rounded-xl border border-white/[0.12] bg-[#0B0F17] px-3 py-4 text-sm font-semibold text-white hover:border-[var(--brand-primary)] cursor-pointer"
                >
                  {MEDIA_SERVER_NAMES[m]}
                </button>
              ))}
            </div>
          </div>
        ) : chosen === 'plex' ? (
          <PlexSignIn t={t} language={language} onError={setErrorMsg} onDone={(data) => finish(data, 'plex')} />
        ) : (
          <JellyfinSignIn
            key={chosen}
            t={t}
            type={chosen}
            language={language}
            firstSetup={!ownerClaimed}
            onError={setErrorMsg}
            onDone={(data) => finish(data, chosen)}
          />
        )}

        {!ownerClaimed && chosen && (
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setChosen(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.changeMediaServer}
          </button>
        )}

        {hasDemoUsers && (
          <div className="border-t border-white/[0.08] pt-4 space-y-2.5">
            <p className="text-xs font-medium text-slate-400">{t.switchRoleDemo}</p>
            <div className="grid grid-cols-2 gap-3">
              {(['admin', 'user'] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={async () => {
                    await onDemoLogin(role);
                    onClose();
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                    currentUser?.role === role
                      ? 'border-[var(--brand-primary)] bg-white/[0.06] text-white'
                      : 'border-white/[0.1] bg-[#0B0F17] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {role === 'admin' ? (
                    <Shield className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
                  ) : (
                    <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>{role === 'admin' ? t.roleAdmin : t.roleUser}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/** Plex: a PIN sign-in in a plex.tv window, polled until it is done. */
const PlexSignIn: React.FC<{
  t: TranslationDict;
  language: LanguageCode;
  onError: (msg: string | null) => void;
  onDone: (data: SignInAnswer) => boolean;
}> = ({ t, language, onError, onDone }) => {
  const [pinId, setPinId] = useState<number | null>(null);
  const [polling, setPolling] = useState(false);

  useEffect(() => {
    if (!pinId || !polling) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/auth/plex/pin/${pinId}?lang=${encodeURIComponent(language)}`);
        const data = (await res.json()) as SignInAnswer;
        if (data.error) {
          onError(data.code === 'no_server_access' ? t.noServerAccess : data.error);
          setPolling(false);
          return;
        }
        if (onDone(data)) setPolling(false);
      } catch {
        // Retry on next interval
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [pinId, polling, language, t, onError, onDone]);

  const start = async () => {
    onError(null);
    try {
      const res = await fetch(`/api/auth/plex/pin?lang=${encodeURIComponent(language)}`, { method: 'POST' });
      const data = (await res.json()) as { pinId?: number; authUrl?: string; error?: string };
      if (!res.ok || !data.pinId || !data.authUrl) throw new Error(data.error || t.errorGeneric);
      setPinId(data.pinId);
      setPolling(true);
      window.open(data.authUrl, 'plex_oauth', 'width=640,height=720');
    } catch (err) {
      onError(err instanceof Error ? err.message : t.errorGeneric);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-300 leading-relaxed">{t.mediaAuthDescription}</p>
      <button
        type="button"
        onClick={start}
        className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 cursor-pointer"
        style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
      >
        <ExternalLink className="h-4 w-4" />
        <span>{polling ? t.waitingForPlex : t.openPlexAuth}</span>
      </button>
    </div>
  );
};

/**
 * Jellyfin and Emby: username and password on the server. On a fresh install also the server's address,
 * and the person must be an administrator there. Jellyfin also offers Quick Connect.
 */
const JellyfinSignIn: React.FC<{
  t: TranslationDict;
  type: JellyfinLikeType;
  language: LanguageCode;
  firstSetup: boolean;
  onError: (msg: string | null) => void;
  onDone: (data: SignInAnswer) => boolean;
}> = ({ t, type, language, firstSetup, onError, onDone }) => {
  const [url, setUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [quick, setQuick] = useState<{ secret: string; code: string } | null>(null);
  const lang = encodeURIComponent(language);

  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${path}?lang=${lang}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-language': language },
      body: JSON.stringify({ ...body, type, lang: language, ...(firstSetup ? { url } : {}) }),
    });
    return (await res.json().catch(() => ({ error: t.errorGeneric }))) as SignInAnswer & { secret?: string; code?: string };
  };

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    setBusy(true);
    try {
      const data = await post('/api/auth/media/login', { username, password });
      if (!onDone(data)) onError(data.error || t.errorGeneric);
    } catch {
      onError(t.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  const startQuickConnect = async () => {
    onError(null);
    setBusy(true);
    try {
      const data = await post('/api/auth/media/quickconnect', {});
      if (data.secret && data.code) setQuick({ secret: data.secret, code: data.code });
      else onError(data.error || t.errorGeneric);
    } catch {
      onError(t.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!quick) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/auth/media/quickconnect/${encodeURIComponent(quick.secret)}?lang=${lang}`, {
          headers: { 'x-language': language },
        });
        const data = (await res.json()) as SignInAnswer;
        if (data.error) {
          onError(data.error);
          setQuick(null);
          return;
        }
        if (onDone(data)) setQuick(null);
      } catch {
        // Retry on next interval
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [quick, lang, language, onError, onDone]);

  if (quick) {
    return (
      <div className="space-y-3 text-center">
        <p className="text-xs text-slate-300 leading-relaxed">{t.quickConnectInstructions}</p>
        <p className="font-mono text-3xl font-bold tracking-[0.3em] text-white" aria-live="polite">
          {quick.code}
        </p>
        <p className="text-xs text-slate-400">{t.quickConnectWaiting}</p>
        <button
          type="button"
          onClick={() => setQuick(null)}
          className="rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer"
        >
          {t.cancelButton}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={signIn} className="space-y-3.5">
      <p className="text-xs text-slate-300 leading-relaxed">{firstSetup ? t.mediaFirstAdminNote : t.mediaAuthDescription}</p>
      {firstSetup && (
        <div className="space-y-1">
          <label htmlFor="media-url" className="block text-xs font-medium text-slate-300">
            {t.mediaServerAddress}
          </label>
          <input
            id="media-url"
            type="text"
            inputMode="url"
            autoComplete="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={MEDIA_SERVER_EXAMPLE_URLS[type]}
            className={`${fieldClass} font-mono`}
          />
          <p className="text-[11px] text-slate-500">{fill(t.mediaServerAddressHint, { example: MEDIA_SERVER_EXAMPLE_URLS[type] })}</p>
        </div>
      )}
      <div className="space-y-1">
        <label htmlFor="media-username" className="block text-xs font-medium text-slate-300">
          {t.usernameLabel}
        </label>
        <input
          id="media-username"
          type="text"
          autoComplete="username"
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className={fieldClass}
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="media-password" className="block text-xs font-medium text-slate-300">
          {t.passwordLabel}
        </label>
        <input
          id="media-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={fieldClass}
        />
      </div>
      <button
        type="submit"
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-50"
        style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
      >
        <KeyRound className="h-4 w-4" />
        <span>{t.signInButton}</span>
      </button>
      {type === 'jellyfin' && (
        <>
          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wide text-slate-500">
            <span className="h-px flex-1 bg-white/[0.08]" />
            {t.orDivider}
            <span className="h-px flex-1 bg-white/[0.08]" />
          </div>
          <button
            type="button"
            disabled={busy || (firstSetup && !url.trim())}
            onClick={startQuickConnect}
            className="w-full rounded-lg border border-white/[0.12] py-2.5 text-sm font-medium text-slate-200 hover:bg-white/[0.05] cursor-pointer disabled:opacity-50"
          >
            {t.quickConnectButton}
          </button>
        </>
      )}
    </form>
  );
};
