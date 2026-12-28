import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Film, Loader2, Star, Tv, X, XCircle } from 'lucide-react';
import type { ArrOptions, LanguageCode, MediaRequest, TitleDetails } from '../types';
import { fill, formatLocalizedDateTime, localeFor, type TranslationDict } from '../i18n/translations';
import { resolvePosterSrc } from '../utils/mediaArtwork';
import { ImdbLink } from './ImdbLink';
import { MediaLink, useMediaLinks } from './MediaLink';

export interface ApproveChoice {
  rootFolder?: string;
  qualityProfileId?: number;
  tags?: number[];
  /** Series: the seasons to add (may differ from what the user wished for). */
  seasons?: number[];
  /** A 4K wish declined in 4K and approved in standard quality instead, with why (optional). */
  standardInstead?: boolean;
  reason?: string;
}

/** Longest reason the server keeps. */
const MAX_REASON = 500;

/** "1,2 TB" / "850 GB" in the user's language. */
function formatBytes(bytes: number, lang: LanguageCode): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = value < 10 && unit >= 3 ? 1 : 0;
  return `${new Intl.NumberFormat(localeFor(lang), { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

/** Below this the folder is marked as low on space. */
const LOW_SPACE_BYTES = 50 * 1024 ** 3;

type SeasonState = 'onServer' | 'otherWish' | 'wished' | 'notWished';

/**
 * A wish opened from the wish list: what the title is about, who wished for it and, for series, which seasons
 * were wished for and which were not. Admins approve it here, choosing folder, quality profile, tags and seasons.
 */
export const RequestDialog: React.FC<{
  request: MediaRequest;
  language: LanguageCode;
  t: TranslationDict;
  /** Shows the approve form and the approve/decline buttons. */
  canDecide: boolean;
  /** Shows who sent the wish. */
  showUser: boolean;
  /** The regular Sonarr/Radarr is set up, so a 4K wish can be approved in standard quality instead. */
  standardAvailable?: boolean;
  requestHeaders: () => Record<string, string>;
  onClose: () => void;
  onApprove: (choice: ApproveChoice) => Promise<void>;
  onDecline: () => Promise<void>;
}> = ({ request, language, t, canDecide, showUser, standardAvailable = false, requestHeaders, onClose, onApprove, onDecline }) => {
  const isSeries = request.mediaType === 'series';
  // A 4K wish is approved in 4K, or declined in 4K and approved in standard quality instead.
  const canChooseStandard = canDecide && request.is4k && standardAvailable;
  const [target, setTarget] = useState<'4k' | 'standard'>('4k');
  const [reason4k, setReason4k] = useState('');
  const toStandard = canChooseStandard && target === 'standard';
  const targetIs4k = request.is4k && !toStandard;
  /** The quality the wish was made in, and the one it is approved in. */
  const wishQuality = request.is4k ? '4k' : 'hd';
  const quality = targetIs4k ? '4k' : 'hd';
  const service = `${isSeries ? 'sonarr' : 'radarr'}${targetIs4k ? '4k' : ''}`;
  const appName = `${isSeries ? 'Sonarr' : 'Radarr'}${targetIs4k ? ' 4K' : ''}`;

  const [details, setDetails] = useState<TitleDetails | null>(null);
  const [detailsFailed, setDetailsFailed] = useState(false);
  const [options, setOptions] = useState<ArrOptions | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [rootFolder, setRootFolder] = useState('');
  const [qualityProfileId, setQualityProfileId] = useState<number | ''>('');
  const [tags, setTags] = useState<number[]>([]);
  const [seasons, setSeasons] = useState<number[]>(() => [...(request.requestedSeasons || [])].sort((a, b) => a - b));
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);
  const toggleTag = (id: number) => setTags((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  // Title information (TMDB) with the seasons that are on the server or wished for already.
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/titles/${request.mediaType}/${request.tmdbId}?lang=${language}`, { headers: requestHeaders() })
      .then(async (res) => {
        const body = (await res.json()) as TitleDetails & { error?: string };
        if (!res.ok) throw new Error(body.error);
        if (cancelled) return;
        setDetails(body);
        // A wish without a season list means every season that is not on the server.
        if (isSeries && !request.requestedSeasons?.length) {
          const onServer = body.serverSeasons?.[wishQuality] || [];
          setSeasons((body.seasons || []).map((s) => s.seasonNumber).filter((n) => !onServer.includes(n)));
        }
      })
      .catch(() => !cancelled && setDetailsFailed(true));
    return () => {
      cancelled = true;
    };
  }, [request, language, requestHeaders, isSeries, wishQuality]);

  // Folders, quality profiles and tags in Sonarr/Radarr, only when the wish can be approved. Fetched again for the
  // regular Sonarr/Radarr when a 4K wish is to be approved in standard quality: its folders, profiles and tags differ.
  useEffect(() => {
    if (!canDecide) return;
    let cancelled = false;
    setOptions(null);
    setOptionsError(null);
    setTags([]);
    fetch(`/api/admin/arr/${service}/options`, {
      method: 'POST',
      headers: { ...requestHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: request.mediaType, tmdbId: request.tmdbId, tvdbId: request.tvdbId }),
    })
      .then(async (res) => {
        const body = (await res.json()) as ArrOptions & { error?: string };
        if (!res.ok) throw new Error(body.error || t.errorGeneric);
        if (cancelled) return;
        setOptions(body);
        // Start on the default from the admin panel, else the folder with the most free space.
        const preferred =
          body.rootFolders.find((f) => f.path === body.defaults?.rootFolder) ||
          [...body.rootFolders].sort((a, b) => (b.freeSpace || 0) - (a.freeSpace || 0))[0];
        setRootFolder(preferred?.path || '');
        // A title that is already there starts on the profile it has now, unless it is to go from HD to 4K.
        // A new one starts on the profile chosen the last time.
        setQualityProfileId(
          body.existing?.upgradeProfileId ||
            body.existing?.qualityProfileId ||
            body.lastProfileId ||
            body.defaults?.qualityProfileId ||
            body.qualityProfiles[0]?.id ||
            ''
        );
      })
      .catch((err) => !cancelled && setOptionsError(err instanceof Error ? err.message : t.errorGeneric));
    return () => {
      cancelled = true;
    };
  }, [canDecide, service, requestHeaders, t.errorGeneric, request.mediaType, request.tmdbId, request.tvdbId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // --- Seasons ---
  const wishedHere = request.requestedSeasons || [];
  const allSeasons: Array<{ seasonNumber: number; episodeCount?: number; airDate?: string; name?: string }> =
    details?.seasons?.length ? details.seasons : wishedHere.map((n) => ({ seasonNumber: n }));
  const seasonState = (n: number): SeasonState => {
    if (details?.serverSeasons?.[quality]?.includes(n) && !wishedHere.includes(n)) return 'onServer';
    if (wishedHere.includes(n) || (!wishedHere.length && seasons.includes(n))) return 'wished';
    if (details?.requestedSeasons?.[quality]?.includes(n)) return 'otherWish';
    return 'notWished';
  };
  const wishedCount = allSeasons.filter((s) => seasonState(s.seasonNumber) === 'wished').length;
  const toggleSeason = (n: number) =>
    setSeasons((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n].sort((a, b) => a - b)));

  // --- Folder ---
  const folderText = (f: ArrOptions['rootFolders'][number]) => {
    const isDefault = f.path === options?.defaults?.rootFolder ? ` (${t.approveDefault})` : '';
    if (f.freeSpace === undefined) return `${f.path}${isDefault}`;
    const free = formatBytes(f.freeSpace, language);
    const space = f.totalSpace
      ? fill(t.approveFree, { free, total: formatBytes(f.totalSpace, language) })
      : fill(t.approveFreeOnly, { free });
    return `${f.path} — ${space}${isDefault}`;
  };
  const chosen = options?.rootFolders.find((f) => f.path === rootFolder);
  const low = chosen?.freeSpace !== undefined && chosen.freeSpace < LOW_SPACE_BYTES;
  const select =
    'h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-sm text-white focus:border-[var(--brand-primary)] focus:outline-none';

  const run = async (kind: 'approve' | 'decline') => {
    setBusy(kind);
    try {
      if (kind === 'approve') {
        await onApprove({
          rootFolder,
          qualityProfileId: qualityProfileId || undefined,
          tags,
          seasons: isSeries ? seasons : undefined,
          ...(toStandard ? { standardInstead: true, reason: reason4k.trim() } : {}),
        });
      } else {
        await onDecline();
      }
    } finally {
      setBusy(null);
    }
  };

  const onMediaServer =
    request.status === 'available' ? [{ type: request.mediaType, tmdbId: request.tmdbId, tvdbId: request.tvdbId }] : [];
  const mediaUrl = useMediaLinks(onMediaServer, requestHeaders)({ type: request.mediaType, tmdbId: request.tmdbId });
  const title = details?.title || request.mediaTitle;
  const poster = details?.posterUrl || resolvePosterSrc(request.posterKey, request.posterUrl);
  const noSeasonChosen = isSeries && seasons.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${t.wishDetailsTitle}: ${title}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-white/[0.1] bg-[#131924] shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="relative h-36 sm:h-48 w-full overflow-hidden bg-[#0B0F17]">
          {details?.backdropUrl && (
            <img src={details.backdropUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover opacity-55" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#131924] via-[#131924]/50 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeModal}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-black/60 text-white hover:bg-black/80 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative -mt-16 px-6 pb-6 sm:px-8 sm:pb-8 space-y-6">
          {/* Title */}
          <div className="flex flex-col sm:flex-row gap-6">
            <img
              src={poster}
              alt=""
              referrerPolicy="no-referrer"
              className="h-44 w-[120px] sm:h-52 sm:w-[140px] shrink-0 rounded-xl border border-white/15 object-cover shadow-xl"
            />
            <div className="flex-1 pt-2 sm:pt-14 space-y-2.5 min-w-0">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t.wishDetailsTitle}</p>
                <h2 className="font-display text-2xl font-bold text-white [text-wrap:balance]">{title}</h2>
                {details?.originalTitle && <p className="text-xs text-slate-400 mt-0.5">{details.originalTitle}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1">
                  {isSeries ? <Tv className="h-3.5 w-3.5" /> : <Film className="h-3.5 w-3.5" />}
                  {isSeries ? t.seriesLabel : t.movieLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{details?.year || request.year}</span>
                {request.is4k && (
                  <span className="rounded border border-violet-400/40 bg-violet-500/10 px-1 text-[10px] font-bold text-violet-300">4K</span>
                )}
                {details && details.genres.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{details.genres.slice(0, 3).join(', ')}</span>
                  </>
                )}
                {details?.runtimeMinutes && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{details.runtimeMinutes} min</span>
                  </>
                )}
                {details?.rating ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span title="TMDB" className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Star className="h-3 w-3 text-amber-300" />
                      {details.rating.toFixed(1)}
                    </span>
                  </>
                ) : null}
                {details?.imdbId && (
                  <>
                    <span aria-hidden="true">·</span>
                    <ImdbLink imdbId={details.imdbId} rating={details.imdbRating} />
                  </>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {showUser
                  ? fill(t.wishedBy, { user: request.username, date: formatLocalizedDateTime(request.createdAt, language) })
                  : formatLocalizedDateTime(request.createdAt, language)}
              </p>
              {request.status === 'available' && (
                <p className="text-xs font-medium text-emerald-400">
                  <MediaLink href={mediaUrl} label={t.openInMedia} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t.statusAvailable}
                  </MediaLink>
                </p>
              )}
              {request.status === 'failed' && request.statusMessage && (
                <p className="text-xs text-red-300/90">{request.statusMessage}</p>
              )}
              {request.status === 'declined' && request.declineReason && (
                <p className="text-xs text-red-300/90 break-words">{fill(t.declineReasonShown, { reason: request.declineReason })}</p>
              )}
              {request.declined4k && (
                <div className="text-xs text-amber-200/90 break-words">
                  <p className="font-medium">{t.declined4kShown}</p>
                  {request.declined4k.reason && <p>{fill(t.declined4kReasonShown, { reason: request.declined4k.reason })}</p>}
                </div>
              )}
            </div>
          </div>

          {/* Overview */}
          {!details && !detailsFailed ? (
            <div className="flex justify-center py-2">
              <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
            </div>
          ) : details?.overview ? (
            <div className="space-y-2">
              <h3 className="font-display text-sm font-semibold text-slate-200">{t.synopsisHeading}</h3>
              <p className="text-sm text-slate-300 leading-relaxed">{details.overview}</p>
            </div>
          ) : null}

          {/* Seasons: wished, not wished, on the server */}
          {isSeries && allSeasons.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-200">{t.wishSeasonsHeading}</h3>
                <span className="text-xs text-slate-400 tabular-nums">
                  {fill(t.wishSeasonsSummary, { wished: wishedCount, total: allSeasons.length })}
                </span>
              </div>
              {canDecide && <p className="text-xs text-slate-400">{t.wishSeasonsHelp}</p>}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {allSeasons.map((s) => {
                  const state = seasonState(s.seasonNumber);
                  const locked = state === 'onServer' || state === 'otherWish';
                  const editable = canDecide && !locked;
                  const checked = canDecide ? seasons.includes(s.seasonNumber) : state === 'wished';
                  const stateText =
                    state === 'onServer'
                      ? t.seasonOnServer
                      : state === 'otherWish'
                        ? t.seasonOtherWish
                        : state === 'wished'
                          ? t.seasonRequested
                          : t.seasonNotWished;
                  const stateColor =
                    state === 'wished'
                      ? 'text-[var(--brand-primary)]'
                      : state === 'onServer'
                        ? 'text-emerald-400'
                        : state === 'otherWish'
                          ? 'text-sky-300'
                          : 'text-slate-500';
                  return (
                    <label
                      key={s.seasonNumber}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                        locked
                          ? 'border-white/[0.06] bg-[#0B0F17] opacity-60'
                          : checked
                            ? 'border-[var(--brand-primary)] bg-white/[0.04]'
                            : 'border-white/[0.08] bg-[#0B0F17]'
                      } ${editable ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      {canDecide && (
                        <input
                          type="checkbox"
                          disabled={!editable}
                          checked={locked ? state === 'onServer' : checked}
                          onChange={() => toggleSeason(s.seasonNumber)}
                          className="h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                        />
                      )}
                      <span className="min-w-0">
                        <span className="block font-medium text-white">
                          {t.seasonLabel} {s.seasonNumber}
                        </span>
                        <span className="block text-[10px]">
                          <span className={`font-semibold ${stateColor}`}>{stateText}</span>
                          {s.episodeCount ? (
                            <span className="text-slate-400">
                              {' · '}
                              {s.episodeCount} {t.episodesLabel}
                              {s.airDate ? ` · ${s.airDate.slice(0, 4)}` : ''}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Approve form */}
          {canDecide && (
            <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0B0F17]/60 p-4">
              {canChooseStandard && (
                <div className="space-y-3">
                  <div role="radiogroup" aria-label={t.qualityLabel} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(['4k', 'standard'] as const).map((value) => (
                      <label
                        key={value}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                          target === value
                            ? 'border-[var(--brand-primary)] bg-white/[0.04] text-white'
                            : 'border-white/[0.08] bg-[#0B0F17] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <input
                          type="radio"
                          name="approve-target"
                          value={value}
                          checked={target === value}
                          disabled={busy !== null}
                          onChange={() => setTarget(value)}
                          className="h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                        />
                        {value === '4k' ? t.approveAs4k : t.approveAsStandard}
                      </label>
                    ))}
                  </div>
                  {toStandard && (
                    <div className="space-y-2">
                      <p className="text-xs text-slate-400 leading-relaxed">{t.approveAsStandardHelp}</p>
                      <label htmlFor="approve-reason-4k" className="block text-xs text-slate-400">
                        {t.declined4kReasonLabel}
                      </label>
                      <textarea
                        id="approve-reason-4k"
                        value={reason4k}
                        onChange={(e) => setReason4k(e.target.value)}
                        maxLength={MAX_REASON}
                        rows={2}
                        placeholder={t.declined4kReasonPlaceholder}
                        className="w-full resize-y rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 py-2 text-sm text-white focus:border-[var(--brand-primary)] focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}
              <h3 className="font-display text-sm font-semibold text-slate-200">{fill(t.approveSection, { app: appName })}</h3>
              {optionsError ? (
                <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">{optionsError}</p>
              ) : !options ? (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="approve-quality" className="mb-1 block text-xs text-slate-400">
                        {t.approveQuality}
                      </label>
                      <select
                        id="approve-quality"
                        value={qualityProfileId}
                        onChange={(e) => setQualityProfileId(Number(e.target.value))}
                        className={select}
                      >
                        {options.qualityProfiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.id === options.existing?.qualityProfileId
                              ? ` (${t.approveCurrent})`
                              : p.id === options.defaults?.qualityProfileId
                                ? ` (${t.approveDefault})`
                                : p.id === options.lastProfileId
                                  ? ` (${t.approveLastUsed})`
                                  : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="approve-folder" className="mb-1 block text-xs text-slate-400">
                        {t.approveFolder}
                      </label>
                      {options.existing ? (
                        <p className="flex h-10 items-center rounded-lg border border-white/[0.06] bg-[#0B0F17] px-3 font-mono text-sm text-slate-300 truncate">
                          {options.existing.path || '—'}
                        </p>
                      ) : (
                        <select
                          id="approve-folder"
                          value={rootFolder}
                          onChange={(e) => setRootFolder(e.target.value)}
                          className={`${select} font-mono`}
                        >
                          {options.rootFolders.map((f) => (
                            <option key={f.path} value={f.path}>
                              {folderText(f)}
                            </option>
                          ))}
                        </select>
                      )}
                      {!options.existing && chosen?.freeSpace !== undefined && (
                        <div className="mt-2 space-y-1">
                          {chosen.totalSpace ? (
                            <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]" title={folderText(chosen)}>
                              <div
                                className={`h-full ${low ? 'bg-red-500' : 'bg-emerald-500'}`}
                                style={{ width: `${Math.max(2, Math.min(100, (1 - chosen.freeSpace / chosen.totalSpace) * 100))}%` }}
                              />
                            </div>
                          ) : null}
                          {low && (
                            <p className="flex items-center gap-1.5 text-xs text-red-300">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {t.approveLowSpace}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 block text-xs text-slate-400">{t.approveTags}</p>
                    {options.tags.length === 0 ? (
                      <p className="text-xs text-slate-500">{fill(t.approveNoTags, { app: appName })}</p>
                    ) : (
                      <div className="flex flex-wrap gap-2" role="group" aria-label={t.approveTags}>
                        {options.tags.map((tag) => {
                          const on = tags.includes(tag.id);
                          return (
                            <button
                              key={tag.id}
                              type="button"
                              aria-pressed={on}
                              onClick={() => toggleTag(tag.id)}
                              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                                on
                                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)]/15 text-white'
                                  : 'border-white/[0.12] bg-[#0B0F17] text-slate-300 hover:border-white/25'
                              }`}
                            >
                              {on && <Check className="h-3 w-3" />}
                              {tag.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {options.existing && (
                    <p className="text-xs text-slate-400 leading-relaxed">{fill(t.approveAlreadyThere, { app: appName })}</p>
                  )}
                </>
              )}
            </div>
          )}

          {canDecide && (
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.08] pt-4">
              {noSeasonChosen && <span className="mr-auto text-xs text-amber-300">{t.approveChooseSeason}</span>}
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void run('decline')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20 cursor-pointer disabled:opacity-45"
              >
                {busy === 'decline' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
                {t.declineAction}
              </button>
              <button
                type="button"
                disabled={busy !== null || !options || !rootFolder || noSeasonChosen}
                onClick={() => void run('approve')}
                className="inline-flex items-center gap-2 rounded-lg px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-45"
                style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
              >
                {busy === 'approve' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                {toStandard ? t.approveStandardAction : request.status === 'failed' ? t.retryAction : t.approveAction}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
