import React, { useState } from 'react';
import { AlertTriangle, Bell, Check, CheckCircle2, Clock, Download, Loader2, Trash2, Undo2, XCircle } from 'lucide-react';
import type { AppNotification, LanguageCode, MediaRequest, RequestStatus, UserAccount } from '../types';
import { fill, formatLocalizedDateTime, type TranslationDict } from '../i18n/translations';
import { resolvePosterSrc } from '../utils/mediaArtwork';
import { quotaDisplay } from '../utils/quota';
import { DeclineDialog } from './DeclineDialog';
import { MediaLink, useMediaLinks } from './MediaLink';
import { RegretDecisionDialog, RegretDialog } from './RegretDialogs';
import { RequestDialog, type ApproveChoice } from './RequestDialog';
import { SupportCard } from './SupportCard';

/** Wishes the admin can approve or decline: not handled yet, or failed in Sonarr/Radarr. */
const isUndecided = (r: MediaRequest) => r.status === 'pending' || r.status === 'failed';

/** Wishes that wait for the admin: undecided, or regretted by the user. */
export const isWaitingForAdmin = (r: MediaRequest) => isUndecided(r) || r.regret?.status === 'pending';

/** Wishes the user can regret: approved or on the server, and not regretted before. */
const canRegret = (r: MediaRequest) =>
  (r.status === 'approved' || r.status === 'downloading' || r.status === 'available') && !r.regret;

export type RegretAction = 'send' | 'withdraw' | 'approve' | 'decline';

interface RequestsViewProps {
  /** own: the signed-in user's wishes. others: admin only, the wishes of everyone else. */
  mode: 'own' | 'others';
  requests: MediaRequest[];
  notifications: AppNotification[];
  currentUser: UserAccount | null;
  language: LanguageCode;
  t: TranslationDict;
  onUpdateRequestStatus: (
    requestId: string,
    status: Extract<RequestStatus, 'approved' | 'available' | 'declined'>,
    choice?: ApproveChoice | { reason?: string }
  ) => Promise<void>;
  onRegret: (requestId: string, action: RegretAction, text?: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  requestHeaders: () => Record<string, string>;
  /** The regular Sonarr and Radarr are set up: a 4K wish can then be approved in standard quality instead. */
  standardServers?: { movie: boolean; series: boolean };
}

export const RequestsView: React.FC<RequestsViewProps> = ({
  mode,
  requests,
  notifications,
  currentUser,
  language,
  t,
  onUpdateRequestStatus,
  onRegret,
  onMarkAllRead,
  requestHeaders,
  standardServers,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  // The wish shown in the dialog (title info, seasons and, for the admin, the approve form).
  const [opened, setOpened] = useState<MediaRequest | null>(null);
  // The wish the admin is declining (asks for an optional reason).
  const [declining, setDeclining] = useState<MediaRequest | null>(null);
  // The wish the user regrets, and the regretted wish the admin decides on.
  const [regretting, setRegretting] = useState<MediaRequest | null>(null);
  const [deciding, setDeciding] = useState<MediaRequest | null>(null);
  const isAdmin = currentUser?.role === 'admin';
  const isOthers = mode === 'others';
  const waitingCount = requests.filter(isWaitingForAdmin).length;
  // Users' wishes open on those waiting for the admin, when there are any.
  const [filter, setFilter] = useState<'waiting' | 'all'>(() => (isOthers && waitingCount > 0 ? 'waiting' : 'all'));
  const shown = isOthers && filter === 'waiting' ? requests.filter(isWaitingForAdmin) : requests;

  const mediaLink = useMediaLinks(
    shown.filter((r) => r.status === 'available').map((r) => ({ type: r.mediaType, tmdbId: r.tmdbId, tvdbId: r.tvdbId })),
    requestHeaders
  );

  const getStatusLabel = (status: RequestStatus) => {
    switch (status) {
      case 'available':
        return { label: t.statusAvailable, color: 'text-emerald-400', Icon: CheckCircle2 };
      case 'approved':
        return { label: t.statusApproved, color: 'text-sky-400', Icon: Check };
      case 'downloading':
        return { label: t.statusDownloading, color: 'text-amber-400', Icon: Download };
      case 'declined':
        return { label: t.statusDeclined, color: 'text-red-400', Icon: XCircle };
      case 'failed':
        return { label: t.statusFailed, color: 'text-red-400', Icon: AlertTriangle };
      case 'removed':
        return { label: t.statusRemoved, color: 'text-slate-400', Icon: Trash2 };
      default:
        return { label: t.statusPending, color: 'text-slate-300', Icon: Clock };
    }
  };

  const act = async (id: string, status: 'approved' | 'available' | 'declined', choice?: ApproveChoice | { reason?: string }) => {
    setBusyId(id);
    try {
      await onUpdateRequestStatus(id, status, choice);
    } finally {
      setBusyId(null);
    }
  };

  const regret = async (req: MediaRequest, action: RegretAction, text?: string) => {
    setBusyId(req.id);
    try {
      await onRegret(req.id, action, text);
    } finally {
      setBusyId(null);
    }
  };

  const actionButton = (req: MediaRequest, status: 'approved' | 'available' | 'declined', label: string, tone: string) => (
    <button
      type="button"
      disabled={busyId === req.id}
      onClick={() => (status === 'approved' ? setOpened(req) : status === 'declined' ? setDeclining(req) : void act(req.id, status))}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap disabled:opacity-50 ${tone}`}
    >
      {busyId === req.id && status === 'approved' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {label}
    </button>
  );

  return (
    <div className="space-y-8">
      {opened && (
        <RequestDialog
          request={opened}
          language={language}
          t={t}
          canDecide={isAdmin && isUndecided(opened)}
          showUser={isOthers || opened.userId !== currentUser?.id}
          standardAvailable={Boolean(opened.mediaType === 'movie' ? standardServers?.movie : standardServers?.series)}
          requestHeaders={requestHeaders}
          onClose={() => setOpened(null)}
          onApprove={async (choice) => {
            const req = opened;
            setOpened(null);
            await act(req.id, 'approved', choice);
          }}
          onDecline={async () => {
            const req = opened;
            setOpened(null);
            setDeclining(req);
          }}
        />
      )}
      {declining && (
        <DeclineDialog
          request={declining}
          t={t}
          onCancel={() => setDeclining(null)}
          onDecline={async (reason) => {
            const req = declining;
            setDeclining(null);
            await act(req.id, 'declined', { reason });
          }}
        />
      )}
      {regretting && (
        <RegretDialog
          request={regretting}
          t={t}
          onCancel={() => setRegretting(null)}
          onSend={async (reason) => {
            const req = regretting;
            setRegretting(null);
            await regret(req, 'send', reason);
          }}
        />
      )}
      {deciding && (
        <RegretDecisionDialog
          request={deciding}
          t={t}
          requestHeaders={requestHeaders}
          onCancel={() => setDeciding(null)}
          onDecide={async (decision, answer) => {
            const req = deciding;
            setDeciding(null);
            await regret(req, decision, answer);
          }}
        />
      )}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {isOthers ? t.userRequestsPageTitle : t.requestsPageTitle}
          </h1>
          <p className="mt-1.5 text-sm text-slate-400 max-w-2xl">
            {isOthers ? t.userRequestsPageSubtitle : t.requestsPageSubtitle}
          </p>
        </div>

        {isOthers && (
          <div className="flex gap-1 rounded-xl border border-white/[0.08] bg-[#131924] p-1 shrink-0" role="tablist">
            {(
              [
                ['waiting', t.userRequestsFilterWaiting, waitingCount],
                ['all', t.userRequestsFilterAll, requests.length],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={filter === id}
                onClick={() => setFilter(id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  filter === id ? 'bg-white/[0.08] text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {label} <span className="ml-1 font-mono tabular-nums text-slate-400">{count}</span>
              </button>
            ))}
          </div>
        )}

        {currentUser && !isOthers && (
          <div className="grid grid-cols-2 gap-4 rounded-xl border border-white/[0.08] bg-[#131924] px-5 py-3.5 shrink-0">
            {(['movie', 'series'] as const).map((type) => {
              const q = quotaDisplay(currentUser, type, t);
              return (
                <div key={type} className={type === 'series' ? 'border-l border-white/[0.08] pl-4' : ''}>
                  <p className="text-xs text-slate-400">{type === 'movie' ? t.quotaMoviesRemaining : t.quotaSeriesRemaining}</p>
                  <p className="mt-0.5 font-mono text-lg font-semibold text-white tabular-nums">
                    {q.main} {q.tail && <span className="text-xs font-normal text-slate-400">{q.tail}</span>}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 rounded-xl border border-white/[0.08] bg-[#131924] overflow-hidden">
          {shown.length === 0 ? (
            <div className="py-14 text-center text-sm text-slate-400">
              {!isOthers ? t.noRequests : filter === 'waiting' ? t.noUserRequestsWaiting : t.noUserRequests}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {shown.map((req) => {
                const { label, color, Icon } = getStatusLabel(req.status);
                return (
                  <div
                    key={req.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="group relative flex items-center gap-4 min-w-0">
                      <img
                        src={resolvePosterSrc(req.posterKey, req.posterUrl)}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-16 w-11 shrink-0 rounded-md object-cover border border-white/10"
                      />
                      <div className="min-w-0">
                        <h3 className="font-display text-sm font-semibold text-white truncate">
                          {/* Covers the whole row, except the link on the status. */}
                          <button
                            type="button"
                            onClick={() => setOpened(req)}
                            title={t.wishOpenDetails}
                            className="block max-w-full truncate text-left cursor-pointer group-hover:underline after:absolute after:inset-0"
                          >
                            {req.mediaTitle}
                          </button>
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                          <span>{req.mediaType === 'movie' ? t.movieLabel : t.seriesLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{req.year}</span>
                          {req.is4k && (
                            <span className="rounded border border-violet-400/40 bg-violet-500/10 px-1 text-[10px] font-bold text-violet-300">
                              4K
                            </span>
                          )}
                          {req.mediaType === 'series' && req.requestedSeasons && req.requestedSeasons.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {t.seasonLabel} {req.requestedSeasons.join(', ')}
                              </span>
                            </>
                          )}
                          {isOthers && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-300">{req.username}</span>
                            </>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <MediaLink
                            href={req.status === 'available' ? mediaLink({ type: req.mediaType, tmdbId: req.tmdbId }) : undefined}
                            label={t.openInMedia}
                            className={`relative z-10 inline-flex items-center gap-1.5 text-xs font-medium ${color}`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {label}
                          </MediaLink>
                          <span className="text-xs text-slate-500 font-mono tabular-nums">
                            {formatLocalizedDateTime(req.availableAt || req.updatedAt, language)}
                          </span>
                        </div>
                        {req.status === 'failed' && req.statusMessage && (
                          <p className="mt-1 text-xs text-red-300/90">{req.statusMessage}</p>
                        )}
                        {req.status === 'declined' && req.declineReason && (
                          <p className="mt-1 text-xs text-red-300/90 break-words">{fill(t.declineReasonShown, { reason: req.declineReason })}</p>
                        )}
                        {req.declined4k && (
                          <p className="mt-1 text-xs text-amber-200/90 break-words">
                            {t.declined4kShown}
                            {req.declined4k.reason ? ` · ${fill(t.declined4kReasonShown, { reason: req.declined4k.reason })}` : ''}
                          </p>
                        )}
                        {req.regret?.status === 'pending' && (
                          <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-amber-300 break-words">
                            <Undo2 className="h-3.5 w-3.5 shrink-0" />
                            {isOthers ? fill(t.regretPendingAdminShown, { user: req.username }) : t.regretPendingShown}
                          </p>
                        )}
                        {req.regret?.status === 'pending' && req.regret.reason && (
                          <p className="mt-0.5 text-xs text-amber-200/80 break-words">{fill(t.declineReasonShown, { reason: req.regret.reason })}</p>
                        )}
                        {req.regret?.status === 'declined' && <p className="mt-1 text-xs text-slate-400">{t.regretDeclinedShown}</p>}
                        {req.regret && req.regret.status !== 'pending' && req.regret.answer && (
                          <p className="mt-0.5 text-xs text-slate-400 break-words">{fill(t.regretAnswerShown, { answer: req.regret.answer })}</p>
                        )}
                      </div>
                    </div>

                    {!isOthers && !isAdmin && (canRegret(req) || req.regret?.status === 'pending') && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => (req.regret ? void regret(req, 'withdraw') : setRegretting(req))}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/25 cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          {busyId === req.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
                          {req.regret ? t.regretWithdraw : t.regretAction}
                        </button>
                      </div>
                    )}
                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {req.regret?.status === 'pending' && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => setDeciding(req)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {busyId === req.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
                            {t.regretDecideAction}
                          </button>
                        )}
                        {(req.status === 'pending' || req.status === 'failed') && (
                          <>
                            {actionButton(
                              req,
                              'approved',
                              req.status === 'failed' ? t.retryAction : t.approveAction,
                              'border-sky-500/30 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
                            )}
                            {actionButton(req, 'declined', t.declineAction, 'border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20')}
                          </>
                        )}
                        {(req.status === 'approved' || req.status === 'downloading') &&
                          actionButton(
                            req,
                            'available',
                            t.markAvailableAction,
                            'border-emerald-500/30 bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30'
                          )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-white/[0.08] bg-[#131924] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
                <h2 className="font-display text-sm font-semibold text-white">{t.notificationsTitle}</h2>
              </div>
              {notifications.some((n) => !n.read) && (
                <button
                  type="button"
                  onClick={() => void onMarkAllRead()}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--brand-primary)' }}
                >
                  {t.markAllRead}
                </button>
              )}
            </div>
            <div className="divide-y divide-white/[0.06] max-h-[480px] overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="py-10 px-4 text-center text-xs text-slate-400">{t.noNotifications}</p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className={`p-4 space-y-1.5 ${n.read ? 'opacity-65' : 'bg-white/[0.02]'}`}>
                    <p className="text-xs font-medium text-slate-100 leading-relaxed">{n.message}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-mono tabular-nums">{formatLocalizedDateTime(n.createdAt, language)}</span>
                      <span className="font-mono">{n.channels.join(' · ')}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <SupportCard t={t} />
        </div>
      </div>
    </div>
  );
};
