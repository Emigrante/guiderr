import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarDays, CheckCircle2, Clock, Disc3, MonitorPlay, RefreshCw, Tv, XCircle } from 'lucide-react';
import type { EpisodeMarker, GuideItem, GuideResponse, LanguageCode, MediaType } from '../types';
import { clockOptions, fill, formatServerText, localeFor, type TranslationDict } from '../i18n/translations';
import { POSTER_PLACEHOLDER, resolvePosterSrc } from '../utils/mediaArtwork';
import { MediaLink, useMediaLinks } from './MediaLink';

type GuideFilter = 'all' | 'movie' | 'series' | 'series_premiere' | 'season_premiere' | 'finale';

interface GuideViewProps {
  language: LanguageCode;
  serverName?: string;
  t: TranslationDict;
  requestHeaders: () => Record<string, string>;
  onSelectTitle: (type: MediaType, tmdbId: number) => void;
}

const FINALES: EpisodeMarker[] = ['season_finale', 'series_finale', 'midseason_finale'];

function markerLabel(marker: EpisodeMarker, t: TranslationDict): string {
  switch (marker) {
    case 'series_premiere':
      return t.markerSeriesPremiere;
    case 'season_premiere':
      return t.markerSeasonPremiere;
    case 'season_finale':
      return t.markerSeasonFinale;
    case 'series_finale':
      return t.markerSeriesFinale;
    default:
      return t.markerMidseasonFinale;
  }
}

/** Solid colours for marker chips placed on top of a poster. */
function markerSolidClass(marker: EpisodeMarker): string {
  if (marker === 'series_premiere' || marker === 'season_premiere') return 'bg-[var(--brand-primary)] text-[var(--brand-contrast)]';
  if (marker === 'series_finale') return 'bg-rose-600 text-white';
  if (marker === 'season_finale') return 'bg-sky-600 text-white';
  return 'bg-slate-600 text-white';
}

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function episodeCode(item: GuideItem): string {
  return `S${String(item.seasonNumber ?? 0).padStart(2, '0')}E${String(item.episodeNumber ?? 0).padStart(2, '0')}`;
}

export const GuideView: React.FC<GuideViewProps> = ({ language, serverName, t, requestHeaders, onSelectTitle }) => {
  const [data, setData] = useState<GuideResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<GuideFilter>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/guide?lang=${language}`, { headers: requestHeaders() });
      const body = (await res.json()) as GuideResponse & { error?: string };
      if (!res.ok) throw new Error(body.error || t.errorGeneric);
      setData(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [language, requestHeaders, t.errorGeneric]);

  useEffect(() => {
    void load();
  }, [load]);

  const mediaLink = useMediaLinks((data?.items || []).filter((item) => item.downloaded), requestHeaders);

  const filtered = useMemo(() => {
    const items = data?.items || [];
    return items.filter((item) => {
      switch (filter) {
        case 'movie':
          return item.type === 'movie';
        case 'series':
          return item.type === 'series';
        case 'series_premiere':
          return item.markers.includes('series_premiere');
        case 'season_premiere':
          return item.markers.includes('season_premiere');
        case 'finale':
          return item.markers.some((m) => FINALES.includes(m));
        default:
          return true;
      }
    });
  }, [data, filter]);

  const groups = useMemo(() => {
    const map = new Map<string, GuideItem[]>();
    for (const item of filtered) {
      const key = dayKey(item.date);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return [...map.entries()];
  }, [filtered]);

  const locale = localeFor(language);
  const todayKey = dayKey(new Date().toISOString());
  const tomorrowKey = dayKey(new Date(Date.now() + 24 * 3600 * 1000).toISOString());
  const yesterdayKey = dayKey(new Date(Date.now() - 24 * 3600 * 1000).toISOString());

  // Open on today: the last two days are above it and reachable by scrolling up.
  const scrolledToToday = useRef(false);
  useEffect(() => {
    if (scrolledToToday.current || groups.length === 0) return;
    const target = groups.find(([key]) => key >= todayKey)?.[0];
    if (!target) return;
    scrolledToToday.current = true;
    const el = document.getElementById(`guide-day-${target}`);
    // Only scroll when there is something above today; otherwise the page header stays in view.
    if (el && groups[0][0] < target) el.scrollIntoView({ block: 'start' });
  }, [groups, todayKey]);

  const dayHeading = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const formatted = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
    if (key === todayKey) return { primary: t.guideToday, secondary: formatted };
    if (key === tomorrowKey) return { primary: t.guideTomorrow, secondary: formatted };
    if (key === yesterdayKey) return { primary: t.guideYesterday, secondary: formatted };
    return { primary: formatted.charAt(0).toUpperCase() + formatted.slice(1), secondary: '' };
  };

  const filters: Array<{ id: GuideFilter; label: string }> = [
    { id: 'all', label: t.filterAll },
    { id: 'movie', label: t.filterMovies },
    { id: 'series', label: t.filterSeries },
    { id: 'series_premiere', label: t.filterSeriesPremieres },
    { id: 'season_premiere', label: t.filterSeasonPremieres },
    { id: 'finale', label: t.filterFinales },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{formatServerText(t.guideHeading, serverName)}</h1>
          <p className="mt-1.5 text-sm text-slate-400">{fill(t.guideSubtitle, { days: data?.days ?? '…' })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-[#131924] p-1">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === f.id ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {data?.demo && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-100">{t.guideDemoNotice}</div>
      )}
      {data && !data.configured && !data.demo && (
        <div className="rounded-xl border border-white/[0.08] bg-[#131924] px-5 py-8 text-center text-sm text-slate-300">{t.guideNotConfigured}</div>
      )}
      {data && data.warnings.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-100">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{data.warnings.join(' · ')}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="aspect-[2/3] rounded-xl border border-white/[0.06] bg-[#131924] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-6 text-center text-sm text-red-200 space-y-3">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white hover:bg-white/5 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.retry}
          </button>
        </div>
      ) : data && (data.configured || data.demo) && groups.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#131924] px-5 py-10 text-center text-sm text-slate-400">{t.guideEmpty}</div>
      ) : (
        <div className="space-y-8">
          {groups.map(([key, items]) => {
            const heading = dayHeading(key);
            return (
              <section key={key} id={`guide-day-${key}`} className={`space-y-3 scroll-mt-24 ${key < todayKey ? 'opacity-80' : ''}`}>
                <h2 className="flex items-baseline gap-2 border-b border-white/[0.08] pb-2">
                  <CalendarDays className="h-4 w-4 self-center" style={{ color: 'var(--brand-primary)' }} />
                  <span className="font-display text-base font-semibold text-white">{heading.primary}</span>
                  {heading.secondary && <span className="text-xs text-slate-400">{heading.secondary}</span>}
                  <span className="ml-auto font-mono text-xs text-slate-500 tabular-nums">{items.length}</span>
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                  {items.map((item) => (
                    <GuideCard
                      key={item.id}
                      item={item}
                      t={t}
                      locale={locale}
                      mediaUrl={item.downloaded ? mediaLink(item) : undefined}
                      onSelect={onSelectTitle}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

/** "29.11.2026 kl. 13:44" in the user's language and clock. */
function dateAndTime(iso: string, locale: string, t: TranslationDict): string {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', ...clockOptions() }).format(d);
  return `${date} ${t.atClock} ${time}`;
}

const GuideCard: React.FC<{
  item: GuideItem;
  t: TranslationDict;
  locale: string;
  /** The title on the media server. */
  mediaUrl?: string;
  onSelect: (type: MediaType, tmdbId: number) => void;
}> = ({ item, t, locale, mediaUrl, onSelect }) => {
  const clickable = Boolean(item.tmdbId);
  const isSeries = item.type === 'series';
  const time = isSeries
    ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', ...clockOptions() }).format(new Date(item.date))
    : null;

  return (
    <div
      className={`group relative isolate flex w-full flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#131924] transition-all focus-within:border-white/25 hover:border-white/25 hover:shadow-xl hover:shadow-black/40 ${
        clickable ? 'hover:-translate-y-0.5' : ''
      }`}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#0B0F17]">
        <img
          src={resolvePosterSrc(item.posterKey || '', item.posterUrl)}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(e) => {
            if (e.currentTarget.src !== POSTER_PLACEHOLDER) e.currentTarget.src = POSTER_PLACEHOLDER;
          }}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {(item.markers.length > 0 || item.qualities.includes('4k')) && (
          <div className="absolute left-2 right-2 top-2 flex flex-wrap gap-1">
            {item.markers.map((m) => (
              <span
                key={m}
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-md shadow-black/40 ${markerSolidClass(m)}`}
              >
                {markerLabel(m, t)}
              </span>
            ))}
            {item.qualities.includes('4k') && (
              <span className="rounded-md border border-violet-400/50 bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-violet-200 backdrop-blur-sm">
                {t.quality4k}
              </span>
            )}
          </div>
        )}
        <AvailabilityBanner item={item} t={t} locale={locale} mediaUrl={mediaUrl} />
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ${
              isSeries ? 'bg-sky-600' : 'bg-emerald-600'
            }`}
          >
            {isSeries ? t.seriesLabel : t.movieLabel}
          </span>
          {isSeries ? (
            <span className="rounded-md border border-sky-400/40 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sky-200">
              {episodeCode(item)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.04] px-1.5 py-0.5 text-[11px] font-medium text-slate-200">
              {item.releaseKind === 'physical' ? <Disc3 className="h-3 w-3" /> : <MonitorPlay className="h-3 w-3" />}
              {item.releaseKind === 'physical' ? t.releasePhysical : t.releaseDigital}
            </span>
          )}
        </div>

        <div className="min-w-0">
          <p className="font-display text-sm font-bold text-white truncate" title={item.title}>
            {/* Covers the whole card, except the link on the banner. */}
            {clickable ? (
              <button
                type="button"
                onClick={() => item.tmdbId && onSelect(item.type, item.tmdbId)}
                className="block max-w-full truncate text-left cursor-pointer after:absolute after:inset-0"
              >
                {item.title}
              </button>
            ) : (
              item.title
            )}
          </p>
          <p className="mt-0.5 text-xs text-sky-300/90 truncate" title={item.episodeTitle || undefined}>
            {isSeries ? item.episodeTitle || ' ' : item.year || ' '}
          </p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1 shrink-0 font-mono tabular-nums">
            {time ? <Clock className="h-3 w-3" /> : <CalendarDays className="h-3 w-3" />}
            {time ?? new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(item.date))}
          </span>
          {item.network && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <Tv className="h-3 w-3 shrink-0" />
              <span className="truncate">{item.network}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Banner across the bottom of the poster: green with the arrival time when the file is on the server,
 * red when it is missing or has not aired yet (with the air time). "Available" opens the title on the media server.
 */
const AvailabilityBanner: React.FC<{ item: GuideItem; t: TranslationDict; locale: string; mediaUrl?: string }> = ({
  item,
  t,
  locale,
  mediaUrl,
}) => {
  const released = new Date(item.date).getTime() <= Date.now();
  const ok = item.downloaded;
  const Icon = ok ? CheckCircle2 : XCircle;
  const label = ok ? t.statusAvailable : released ? t.missingLabel : t.notYetAvailable;
  const when = ok ? (item.availableAt ? dateAndTime(item.availableAt, locale, t) : '') : dateAndTime(item.date, locale, t);

  return (
    <div
      className={`absolute inset-x-0 bottom-0 border-b-2 px-2 pb-2 pt-8 text-center ${
        ok
          ? 'border-emerald-400 bg-gradient-to-t from-emerald-950 via-emerald-900/85 to-transparent'
          : 'border-red-500 bg-gradient-to-t from-red-950 via-red-900/85 to-transparent'
      }`}
    >
      <MediaLink
        href={mediaUrl}
        label={t.openInMedia}
        className={`${mediaUrl ? 'relative z-10' : ''} flex items-center justify-center gap-1 text-xs font-extrabold uppercase tracking-wider drop-shadow ${
          ok ? 'text-emerald-300' : 'text-red-300'
        }`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="leading-tight">{label}</span>
      </MediaLink>
      {when && <p className="mt-0.5 text-xs font-bold text-white tabular-nums drop-shadow">{when}</p>}
    </div>
  );
};
