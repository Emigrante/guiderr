import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpCircle, Check, CheckCircle2, Copy, Download, ExternalLink, Loader2, RefreshCw, X, XCircle } from 'lucide-react';
import type { LanguageCode, UpdateInfo, UpdateJob } from '../types';
import { fill, formatLocalizedDateTime, type TranslationDict } from '../i18n/translations';
import { RichText } from '../i18n/RichText';

const INSTALL_SCRIPT = 'curl -fsSL https://raw.githubusercontent.com/Emigrante/guiderr/main/install.sh | sudo bash -s -- --update';
const DOCKER_COMMANDS = 'docker compose pull\ndocker compose up -d';
const MANUAL_COMMANDS = 'git pull\nnpm ci\nnpm run build';

/** Reads what the server knows about new versions; check=true asks GitHub first. */
export async function fetchUpdateInfo(headers: Record<string, string>, check = false): Promise<UpdateInfo | null> {
  try {
    const res = await fetch(`/api/admin/update${check ? '?check=1' : ''}`, { headers });
    return res.ok ? ((await res.json()) as UpdateInfo) : null;
  } catch {
    return null;
  }
}

const CommandBlock: React.FC<{ text: string; t: TranslationDict }> = ({ text, t }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0B0F17] px-3 py-2.5 pr-20 font-mono text-xs text-slate-200">{text}</pre>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          });
        }}
        className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-white/[0.12] bg-[#131924] px-2 py-1 text-[11px] text-slate-300 hover:border-white/25 cursor-pointer"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? t.updateCopied : t.updateCopy}
      </button>
    </div>
  );
};

const STEPS: UpdateJob['step'][] = ['fetch', 'install', 'build', 'restart'];

/**
 * New versions and how to get them: an update button for git installs, the commands for Docker and
 * for installs that cannot update themselves. Shows the update while it runs and reloads when it is done.
 */
export const UpdatePanel: React.FC<{
  t: TranslationDict;
  language: LanguageCode;
  requestHeaders: () => Record<string, string>;
  /** Called with fresh info, so the banner can follow. */
  onInfo?: (info: UpdateInfo) => void;
  /** Leaves out the frame and heading (inside the dialog). */
  bare?: boolean;
}> = ({ t, language, requestHeaders, onInfo, bare }) => {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  // While Guiderr restarts it does not answer; then we wait for the new version.
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  const apply = useCallback(
    (next: UpdateInfo | null) => {
      if (!next) return;
      setInfo(next);
      onInfo?.(next);
    },
    [onInfo]
  );

  useEffect(() => {
    void fetchUpdateInfo(requestHeaders()).then(apply);
  }, [requestHeaders, apply]);

  const job = info?.job ?? null;
  const running = job?.state === 'running' || job?.state === 'restarting' || waitingFor !== null;

  // Follow a running update, then wait for the restarted Guiderr and load it.
  useEffect(() => {
    if (!running) return;
    const tick = async () => {
      if (waitingFor !== null) {
        try {
          const res = await fetch('/api/health', { cache: 'no-store' });
          const health = (await res.json()) as { version?: string };
          if (res.ok && health.version && health.version !== waitingFor) {
            window.location.reload();
            return;
          }
        } catch {
          // Still restarting.
        }
      } else {
        const next = await fetchUpdateInfo(requestHeaders());
        if (!next) {
          // No answer: the server is restarting.
          if (job) setWaitingFor(job.from);
        } else {
          apply(next);
          if (next.job?.state === 'restarting') setWaitingFor(next.job.from);
        }
      }
      timer.current = window.setTimeout(() => void tick(), 2000);
    };
    timer.current = window.setTimeout(() => void tick(), 1500);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [running, waitingFor, job, requestHeaders, apply]);

  const check = async () => {
    setChecking(true);
    apply(await fetchUpdateInfo(requestHeaders(), true));
    setChecking(false);
  };

  const start = async () => {
    setStarting(true);
    setStartError('');
    try {
      const res = await fetch('/api/admin/update', { method: 'POST', headers: { ...requestHeaders(), 'Content-Type': 'application/json' }, body: '{}' });
      const data = (await res.json().catch(() => ({}))) as { job?: UpdateJob; error?: string };
      if (!res.ok || !data.job) {
        setStartError(data.error || t.errorGeneric);
        return;
      }
      setInfo((prev) => (prev ? { ...prev, job: data.job! } : prev));
    } catch (err) {
      setStartError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setStarting(false);
    }
  };

  if (!info) return null;

  const blockerText: Record<NonNullable<UpdateInfo['blocker']>, string> = {
    docker: '',
    windows: '',
    disabled: t.updateBlockedDisabled,
    noGit: t.updateBlockedNoGit,
    development: t.updateBlockedDevelopment,
    readOnly: t.updateBlockedReadOnly,
    branch: t.updateBlockedBranch,
    localChanges: t.updateBlockedLocalChanges,
  };
  const stepText: Record<UpdateJob['step'], string> = {
    fetch: t.updateStepFetch,
    install: t.updateStepInstall,
    build: t.updateStepBuild,
    restart: t.updateStepRestart,
    rollback: t.updateStepRollback,
    done: t.updateStepRestart,
  };

  const status = !info.checkEnabled ? (
    <p className="text-slate-400">{t.updateCheckOff}</p>
  ) : info.checkError && !info.latest ? (
    <p className="text-amber-300">{fill(t.updateCheckFailed, { error: info.checkError })}</p>
  ) : info.available ? (
    <p className="text-slate-200">
      <RichText text={fill(t.updateAvailable, { latest: info.latest || '', current: info.current })} boldClassName="font-semibold text-white" />
    </p>
  ) : info.latest ? (
    <p className="inline-flex items-center gap-1.5 text-emerald-300">
      <CheckCircle2 className="h-3.5 w-3.5" />
      {fill(t.updateNewest, { current: info.current })}
    </p>
  ) : (
    <p className="text-slate-400">{fill(t.updateCurrent, { current: info.current })}</p>
  );

  const body = (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          {status}
          {info.checkedAt && info.checkEnabled && (
            <p className="text-slate-500">{fill(t.updateCheckedAt, { time: formatLocalizedDateTime(info.checkedAt, language) })}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {info.available && info.releaseUrl && (
            <a
              href={info.releaseUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 py-1.5 font-medium text-slate-200 hover:border-white/25"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t.updateWhatsNew}
            </a>
          )}
          {info.checkEnabled && !running && (
            <button
              type="button"
              onClick={() => void check()}
              disabled={checking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 py-1.5 font-medium text-slate-200 hover:border-white/25 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              {t.updateCheckNow}
            </button>
          )}
        </div>
      </div>

      {running && job && (
        <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0B0F17] p-3">
          {job.step === 'rollback' && (
            <p className="inline-flex items-center gap-2 text-amber-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {stepText.rollback}
            </p>
          )}
          <ol className={`space-y-1 ${job.step === 'rollback' ? 'hidden' : ''}`}>
            {STEPS.map((s) => {
              const at = STEPS.indexOf(waitingFor !== null ? 'restart' : job.step);
              const i = STEPS.indexOf(s);
              return (
                <li key={s} className={`flex items-center gap-2 ${i < at ? 'text-emerald-300' : i === at ? 'text-white' : 'text-slate-500'}`}>
                  {i < at ? <Check className="h-3.5 w-3.5" /> : i === at ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span className="h-3.5 w-3.5" />}
                  {stepText[s]}
                </li>
              );
            })}
          </ol>
          {waitingFor !== null && <p className="text-slate-400">{t.updateWaitingRestart}</p>}
          {job.log.length > 0 && waitingFor === null && (
            <pre className="max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-slate-500">{job.log.slice(-6).join('\n')}</pre>
          )}
        </div>
      )}

      {job?.state === 'failed' && (
        <div className="space-y-1.5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-200">
          <p className="inline-flex items-center gap-1.5 font-medium">
            <XCircle className="h-3.5 w-3.5" />
            {t.updateFailed}
          </p>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-red-200/80">{job.log.slice(-8).join('\n')}</pre>
        </div>
      )}

      {info.available && !running && info.install === 'docker' && (
        <div className="space-y-2">
          <p className="text-slate-300">{t.updateDockerIntro}</p>
          <CommandBlock text={DOCKER_COMMANDS} t={t} />
          <p className="text-slate-400">{t.updateDockerScript}</p>
          <CommandBlock text={INSTALL_SCRIPT} t={t} />
          <p className="text-slate-400">{t.updateDockerGui}</p>
        </div>
      )}

      {info.available && !running && info.install === 'windows' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
          <p className="max-w-xl text-slate-300">{t.updateWindowsIntro}</p>
          <a
            href={info.installerUrl || info.releaseUrl || undefined}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
          >
            <Download className="h-3.5 w-3.5" />
            {fill(t.updateWindowsDownload, { version: info.latest || '' })}
          </a>
        </div>
      )}

      {info.available && !running && info.canUpdate && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
          <p className="max-w-xl text-slate-300">{t.updateNowIntro}</p>
          <button
            type="button"
            onClick={() => void start()}
            disabled={starting}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
          >
            {starting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUpCircle className="h-3.5 w-3.5" />}
            {fill(t.updateNow, { version: info.latest || '' })}
          </button>
        </div>
      )}
      {startError && <p className="text-red-300">{startError}</p>}

      {info.available && !running && info.install !== 'docker' && info.install !== 'windows' && !info.canUpdate && (
        <div className="space-y-2">
          {info.blocker && <p className="text-amber-200">{blockerText[info.blocker]}</p>}
          <p className="text-slate-300">{t.updateManualIntro}</p>
          <CommandBlock text={MANUAL_COMMANDS} t={t} />
          <p className="text-slate-400">{t.updateRestartHint}</p>
        </div>
      )}
    </div>
  );

  if (bare) return body;
  return (
    <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#131924] p-5">
      <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-white">
        <ArrowUpCircle className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
        {t.updateTitle}
      </h2>
      {body}
    </section>
  );
};

/** A line at the top for the admin when a new version is out, until they hide it for that version. */
export const UpdateBanner: React.FC<{
  info: UpdateInfo;
  t: TranslationDict;
  onOpen: () => void;
  onDismiss: () => void;
}> = ({ info, t, onOpen, onDismiss }) => (
  <div className="mb-6 flex flex-col gap-3 rounded-xl border border-sky-400/30 bg-sky-500/10 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
    <p className="inline-flex items-center gap-2 text-sm text-sky-100">
      <ArrowUpCircle className="h-4 w-4 shrink-0 text-sky-300" />
      <RichText text={fill(t.updateBannerText, { latest: info.latest || '', current: info.current })} boldClassName="font-semibold text-white" />
    </p>
    <div className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={onOpen}
        className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
        style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
      >
        {info.install === 'docker' || info.install === 'windows' ? t.updateBannerDockerAction : t.updateBannerAction}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t.updateBannerDismiss}
        title={t.updateBannerDismiss}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-sky-200 hover:bg-white/10 cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  </div>
);

/** The update panel in a window, opened from the banner. */
export const UpdateDialog: React.FC<{
  t: TranslationDict;
  language: LanguageCode;
  requestHeaders: () => Record<string, string>;
  onInfo: (info: UpdateInfo) => void;
  onClose: () => void;
}> = ({ t, language, requestHeaders, onInfo, onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    role="dialog"
    aria-modal="true"
    aria-label={t.updateTitle}
    onMouseDown={(e) => e.target === e.currentTarget && onClose()}
  >
    <div className="relative w-full max-w-xl space-y-4 rounded-2xl border border-white/[0.1] bg-[#131924] p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
      <button
        type="button"
        onClick={onClose}
        aria-label={t.closeModal}
        className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/40 text-white hover:bg-black/70 cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
      <h2 className="inline-flex items-center gap-2 pr-10 font-display text-lg font-semibold text-white">
        <ArrowUpCircle className="h-5 w-5" style={{ color: 'var(--brand-primary)' }} />
        {t.updateTitle}
      </h2>
      <UpdatePanel t={t} language={language} requestHeaders={requestHeaders} onInfo={onInfo} bare />
    </div>
  </div>
);
