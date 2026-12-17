import React, { useEffect, useState } from 'react';
import { Loader2, ShieldCheck, Trash2, Undo2 } from 'lucide-react';
import type { MediaRequest, RegretPlan } from '../types';
import { fill, type TranslationDict } from '../i18n/translations';
import { ReasonDialog } from './ReasonDialog';

const subtitleOf = (request: MediaRequest) => `${request.mediaTitle}${request.year ? ` (${request.year})` : ''}`;
const serviceName = (service: string) => `${service.startsWith('sonarr') ? 'Sonarr' : 'Radarr'}${service.endsWith('4k') ? ' 4K' : ''}`;

/** The user asks for a wish they got to be deleted, with an optional reason. */
export const RegretDialog: React.FC<{
  request: MediaRequest;
  t: TranslationDict;
  onCancel: () => void;
  onSend: (reason: string) => Promise<void>;
}> = ({ request, t, onCancel, onSend }) => (
  <ReasonDialog
    title={t.regretTitle}
    subtitle={subtitleOf(request)}
    label={t.regretReasonLabel}
    placeholder={t.regretReasonPlaceholder}
    help={t.regretReasonHelp}
    cancelLabel={t.cancelButton}
    closeLabel={t.closeModal}
    onCancel={onCancel}
    actions={[{ label: t.regretSend, tone: 'primary', icon: <Undo2 className="h-3.5 w-3.5" />, onClick: onSend }]}
  />
);

/** What deleting will do, in words. */
function planLines(plan: RegretPlan, request: MediaRequest, t: TranslationDict): string[] {
  const service = serviceName(plan.service);
  const users = plan.otherUsers.join(', ');
  if (!plan.inArr) return [fill(t.regretPlanMissing, { service })];
  if (plan.wasOnServer) return [t.regretPlanWasThere];
  if (plan.action === 'keep') return [fill(t.regretPlanOthers, { users, user: request.username })];
  const lines =
    plan.action === 'deleteSeasons'
      ? [fill(t.regretPlanSeasons, { seasons: plan.seasons.join(', '), service })]
      : [fill(request.mediaType === 'movie' ? t.regretPlanMovie : t.regretPlanSeries, { service })];
  // Seasons of the regretted wish that others also wished for are kept.
  const kept = (request.requestedSeasons || []).filter((n) => !plan.seasons.includes(n));
  if (plan.action === 'deleteSeasons' && kept.length && users) {
    lines.push(fill(t.regretPlanKeptSeasons, { seasons: kept.join(', '), users }));
  }
  lines.push(t.regretPlanScan);
  return lines;
}

/**
 * The admin decides on a regretted wish: shows what deleting would do (worked out by the server),
 * the user's reason and an optional answer, with Delete and Keep. Keep is the default (Ctrl+Enter).
 */
export const RegretDecisionDialog: React.FC<{
  request: MediaRequest;
  t: TranslationDict;
  requestHeaders: () => Record<string, string>;
  onCancel: () => void;
  onDecide: (decision: 'approve' | 'decline', answer: string) => Promise<void>;
}> = ({ request, t, requestHeaders, onCancel, onDecide }) => {
  const [plan, setPlan] = useState<RegretPlan | null>(null);
  const [planError, setPlanError] = useState('');

  useEffect(() => {
    let alive = true;
    fetch(`/api/admin/requests/${request.id}/regret-plan`, { headers: requestHeaders() })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as RegretPlan & { error?: string };
        if (!alive) return;
        if (res.ok) setPlan(data);
        else setPlanError(data.error || t.errorGeneric);
      })
      .catch((err: unknown) => alive && setPlanError(err instanceof Error ? err.message : t.errorGeneric));
    return () => {
      alive = false;
    };
  }, [request.id, requestHeaders, t.errorGeneric]);

  return (
    <ReasonDialog
      title={t.regretDecideTitle}
      subtitle={`${subtitleOf(request)} · ${request.username}`}
      label={fill(t.regretAnswerLabel, { user: request.username })}
      placeholder={t.regretAnswerPlaceholder}
      help={t.regretAnswerHelp}
      cancelLabel={t.cancelButton}
      closeLabel={t.closeModal}
      onCancel={onCancel}
      actions={[
        {
          label: t.regretDelete,
          tone: 'danger',
          icon: <Trash2 className="h-3.5 w-3.5" />,
          disabled: !plan && !planError,
          onClick: (answer) => onDecide('approve', answer),
        },
        { label: t.regretKeep, tone: 'primary', icon: <ShieldCheck className="h-3.5 w-3.5" />, onClick: (answer) => onDecide('decline', answer) },
      ]}
    >
      {request.regret?.reason && (
        <p className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-100 break-words">
          {fill(t.regretUserReason, { user: request.username, reason: request.regret.reason })}
        </p>
      )}
      <div className="space-y-1.5 rounded-lg border border-white/[0.08] bg-[#0B0F17] px-3 py-2.5 text-xs text-slate-300">
        {!plan && !planError && (
          <p className="flex items-center gap-2 text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {t.regretPlanLoading}
          </p>
        )}
        {planError && <p className="text-red-300">{planError}</p>}
        {plan && planLines(plan, request, t).map((line) => <p key={line}>{line}</p>)}
        <p className="text-slate-400">{fill(t.regretPlanKeep, { user: request.username })}</p>
      </div>
    </ReasonDialog>
  );
};
