import React, { useEffect, useRef, useState } from 'react';
import { Egg, Gift, Ghost, Heart, Loader2, Search, Star, Sun, X } from 'lucide-react';
import type { DiscoverItem, DiscoverResponse, LanguageCode, MediaType, SeasonalTheme } from '../types';
import { fill, type TranslationDict } from '../i18n/translations';
import { POSTER_PLACEHOLDER, resolvePosterSrc } from '../utils/mediaArtwork';
import { useImdbRatings } from './ImdbLink';
import { SupportCard } from './SupportCard';
import { DISCOVER_TEXTS } from '../i18n/discover';
import { LOCALES, textLanguage } from '../i18n/languages';
import {
  DISCOVER_GENRES,
  DISCOVER_LISTS,
  findGenre,
  findList,
  CRUNCHYROLL,
  genreKinds,
  type DiscoverGenre,
  type DiscoverList,
  type StreamingProvider,
  type TmdbKind,
} from '../utils/discoverFilters';

interface DiscoverViewProps {
  language: LanguageCode;
  t: TranslationDict;
  requestHeaders: () => Record<string, string>;
  onSelectTitle: (type: MediaType, tmdbId: number) => void;
  /** Bumped by the parent after a wish is sent so "Ønsket" badges refresh. */
  refreshToken: number;
  /** Trakt is set up: show its "Most watched" and "Most downloaded" lists. */
  traktEnabled: boolean;
  /** OMDb is set up: show IMDb ratings on the posters. */
  imdbEnabled: boolean;
}

type TypeFilter = MediaType | 'all';

/** Whether Asian titles are included in the lists. Must be chosen once; remembered in the browser. */
type AsianChoice = 'include' | 'exclude';
const ASIAN_STORAGE_KEY = 'guiderr_asian_titles';
const savedAsianChoice = (): AsianChoice | null => {
  const saved = localStorage.getItem(ASIAN_STORAGE_KEY);
  return saved === 'include' || saved === 'exclude' ? saved : null;
};

const kindsFor = (type: TypeFilter): TmdbKind[] => (type === 'all' ? ['movie', 'tv'] : type === 'movie' ? ['movie'] : ['tv']);
const listFits = (id: DiscoverList, type: TypeFilter, provider: number | null, traktEnabled: boolean) => {
  const list = findList(id);
  if (!list || !list.kinds.some((k) => kindsFor(type).includes(k))) return false;
  if (list.trakt && !traktEnabled) return false;
  // Cinema and Trakt lists cannot be narrowed to a streaming service.
  return !(provider && (list.cinema || list.trakt));
};
const genreFits = (id: DiscoverGenre, type: TypeFilter) => {
  const genre = findGenre(id);
  return Boolean(genre && genreKinds(genre).some((k) => kindsFor(type).includes(k)));
};

const RATING_BADGE =
  'inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[11px] text-white tabular-nums';

const THEMES: Array<{ id: SeasonalTheme; Icon: React.FC<{ className?: string }> }> = [
  { id: 'christmas', Icon: Gift },
  { id: 'easter', Icon: Egg },
  { id: 'halloween', Icon: Ghost },
  { id: 'valentine', Icon: Heart },
  { id: 'summer', Icon: Sun },
];

function themeLabel(theme: SeasonalTheme, t: TranslationDict): string {
  return {
    christmas: t.themeChristmas,
    easter: t.themeEaster,
    halloween: t.themeHalloween,
    valentine: t.themeValentine,
    summer: t.themeSummer,
  }[theme];
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  language,
  t,
  requestHeaders,
  onSelectTitle,
  refreshToken,
  traktEnabled,
  imdbEnabled,
}) => {
  // Defaults: movies and series together, and no theme until the user picks one.
  const [type, setType] = useState<TypeFilter>('all');
  const [theme, setTheme] = useState<SeasonalTheme | null>(null);
  // Only Norwegian, Swedish and Danish titles; can be combined with a theme.
  const [nordic, setNordic] = useState(false);
  // Top list, genre and streaming service; all can be combined (except cinema lists with a streaming service).
  const [list, setList] = useState<DiscoverList>('trending');
  const [genre, setGenre] = useState<DiscoverGenre | null>(null);
  const [provider, setProvider] = useState<number | null>(null);
  const [asian, setAsian] = useState<AsianChoice | null>(savedAsianChoice);
  const [providers, setProviders] = useState<StreamingProvider[]>([]);
  const dt = DISCOVER_TEXTS[textLanguage(language)];
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<DiscoverItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imdbRating = useImdbRatings(items, imdbEnabled, language, requestHeaders);
  const requestSeq = useRef(0);
  const themeParam = theme || 'general';
  // The lists wait for the choice; a search shows everything and does not.
  const mustChoose = asian === null && query === '';

  // Debounce the search box.
  useEffect(() => {
    const id = setTimeout(() => setQuery(queryInput.trim()), 400);
    return () => clearTimeout(id);
  }, [queryInput]);

  const fetchPage = async (pageToLoad: number, append: boolean) => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        lang: language,
        page: String(pageToLoad),
        type,
        theme: themeParam,
        list,
        ...(genre ? { genre } : {}),
        ...(provider ? { provider: String(provider) } : {}),
        ...(nordic ? { nordic: '1' } : {}),
        ...(asian === 'include' ? { asian: '1' } : {}),
        ...(query ? { q: query } : {}),
      });
      const res = await fetch(`/api/discover?${params.toString()}`, { headers: requestHeaders() });
      const body = (await res.json()) as DiscoverResponse & { error?: string };
      if (!res.ok) throw new Error(body.error || t.errorGeneric);
      if (seq !== requestSeq.current) return; // a newer request replaced this one
      setConfigured(body.configured);
      setItems((prev) => {
        if (!append) return body.items;
        const seen = new Set(prev.map((i) => `${i.type}-${i.tmdbId}`));
        return [...prev, ...body.items.filter((i) => !seen.has(`${i.type}-${i.tmdbId}`))];
      });
      setPage(body.page);
      setTotalPages(body.totalPages);
    } catch (err) {
      if (seq === requestSeq.current) setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (mustChoose) {
      requestSeq.current++; // drop an answer still on its way
      setItems([]);
      setLoading(false);
      setError(null);
      return;
    }
    void fetchPage(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, type, themeParam, nordic, list, genre, provider, asian, query, refreshToken]);

  // Streaming services in the user's country (depends on the language, which decides the country).
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/discover/providers?lang=${language}`, { headers: requestHeaders() })
      .then((res) => (res.ok ? res.json() : { providers: [] }))
      .then((body: { providers?: StreamingProvider[] }) => {
        if (cancelled) return;
        setProviders(body.providers || []);
        // The chosen service may not exist in the new country.
        setProvider((current) => (current && !(body.providers || []).some((p) => p.id === current) ? null : current));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [language, requestHeaders]);

  /** Switching between movies and series drops a list or genre that does not exist for the new choice. */
  const selectType = (next: TypeFilter) => {
    setType(next);
    if (!listFits(list, next, provider, traktEnabled)) setList('trending');
    if (genre && !genreFits(genre, next)) setGenre(null);
  };

  const selectList = (next: DiscoverList) => {
    setList(next);
    const chosen = findList(next);
    if (chosen?.cinema || chosen?.trakt) setProvider(null); // not about streaming
    if (chosen?.trakt) setTheme(null); // Trakt has no seasonal themes
  };

  /** Clicking a service turns it on; clicking it again turns it off. */
  const selectProvider = (next: number) => {
    const turnOn = provider !== next;
    setProvider(turnOn ? next : null);
    if (turnOn && (findList(list)?.cinema || findList(list)?.trakt)) setList('trending');
  };

  const selectAsian = (next: AsianChoice) => {
    localStorage.setItem(ASIAN_STORAGE_KEY, next);
    setAsian(next);
  };

  const traktList = Boolean(findList(list)?.trakt);

  /** Clicking a theme turns it on; clicking it again turns it off (back to popular titles). */
  const selectTheme = (next: SeasonalTheme) => {
    setTheme((current) => (current === next ? null : next));
  };

  const activeTheme = theme;
  const searching = query !== '';

  /** A round filter button; active ones get the brand colour border. */
  const chip = (key: string, active: boolean, onClick: () => void, content: React.ReactNode, removable = false) => (
    <button
      key={key}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
        active ? 'border-[var(--brand-primary)] bg-white/[0.06] text-white' : 'border-white/[0.1] text-slate-400 hover:text-slate-200'
      }`}
    >
      {content}
      {active && removable && <X className="h-3 w-3 text-slate-400" />}
    </button>
  );

  /** One labelled line of filters. */
  const filterRow = (label: string, children: React.ReactNode) => (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
      <span className="shrink-0 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 sm:w-36">{label}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );

  const providerName = providers.find((p) => p.id === provider)?.name;
  // These show every title whatever the choice (see isRelevant on the server).
  const showsAllAsian = list === 'now_playing' || Boolean(findGenre(genre)?.originalLanguage) || provider === CRUNCHYROLL;
  // Chosen by language or already about the country (see isRelevant and localShare on the server).
  const adapted = !nordic && list !== 'now_playing' && !findGenre(genre)?.originalLanguage && provider !== CRUNCHYROLL;
  const country = new Intl.DisplayNames([LOCALES[language]], { type: 'region' }).of(LOCALES[language].split('-')[1]) || '';
  const filterHint = [dt.lists[list].hint, adapted ? fill(dt.countryHint, { country }) : '', providerName ? fill(dt.providerHint, { provider: providerName }) : '', asian === 'exclude' && !showsAllAsian ? dt.asian.excludeHint : '']
    .filter(Boolean)
    .join(' ');

  const nordicChip = (
    <button
      type="button"
      aria-pressed={nordic}
      onClick={() => setNordic((v) => !v)}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
        nordic ? 'border-[var(--brand-primary)] bg-white/[0.06] text-white' : 'border-white/[0.1] text-slate-400 hover:text-slate-200'
      }`}
    >
      <NordicFlag />
      {t.themeNordic}
      {nordic && <X className="h-3 w-3 text-slate-400" />}
    </button>
  );

  const typeToggle = (
    <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#131924] p-1 self-start">
      {(['all', 'movie', 'series'] as const).map((tp) => (
        <button
          key={tp}
          type="button"
          onClick={() => selectType(tp)}
          className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
            type === tp ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {tp === 'all' ? t.filterAll : tp === 'movie' ? t.filterMovies : t.filterSeries}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <SupportCard t={t} variant="banner" />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{t.discoverTitle}</h1>
          <p className="mt-1.5 text-sm text-slate-400">{t.discoverSubtitle}</p>
        </div>
        <div
          role="group"
          aria-label={dt.asian.label}
          className={`flex shrink-0 flex-col self-start rounded-lg border bg-[#131924] p-1 sm:flex-row lg:self-auto ${
            asian ? 'border-white/[0.08]' : 'border-[var(--brand-primary)]'
          }`}
        >
          {(['include', 'exclude'] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={asian === choice}
              onClick={() => selectAsian(choice)}
              className={`rounded-md px-3.5 py-1.5 text-left text-xs font-medium cursor-pointer ${
                asian === choice ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {dt.asian[choice]}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder={t.discoverSearchPlaceholder}
            className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#131924] pl-10 pr-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[var(--brand-primary)] focus:outline-none"
          />
          {queryInput && (
            <button
              type="button"
              aria-label={t.closeModal}
              onClick={() => setQueryInput('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {!configured ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#131924] px-5 py-10 text-center text-sm text-slate-300">
          {t.discoverNotConfigured}
        </div>
      ) : (
        <>
          {searching ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <p className="min-w-0 text-sm text-slate-300 [overflow-wrap:anywhere]">{fill(t.searchResultsFor, { q: query })}</p>
                {nordicChip}
              </div>
              {typeToggle}
            </div>
          ) : (
            <div className="space-y-3">
              {typeToggle}
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#131924]/70 p-4">
                {filterRow(
                  dt.listsLabel,
                  DISCOVER_LISTS.filter((l) => listFits(l.id, type, provider, traktEnabled)).map((l) =>
                    chip(l.id, list === l.id, () => selectList(l.id), dt.lists[l.id].label)
                  )
                )}
                {providers.length > 0 &&
                  !traktList &&
                  filterRow(
                    dt.providersLabel,
                    providers.map((p) =>
                      chip(
                        String(p.id),
                        provider === p.id,
                        () => selectProvider(p.id),
                        <>
                          {p.logoUrl && (
                            <img src={p.logoUrl} alt="" referrerPolicy="no-referrer" className="h-4 w-4 rounded-[4px]" />
                          )}
                          {p.name}
                        </>,
                        true
                      )
                    )
                  )}
                {filterRow(
                  dt.genresLabel,
                  DISCOVER_GENRES.filter((g) => genreFits(g.id, type)).map((g) =>
                    chip(g.id, genre === g.id, () => setGenre((current) => (current === g.id ? null : g.id)), dt.genres[g.id], true)
                  )
                )}
                {filterRow(dt.themesLabel, [
                  <React.Fragment key="nordic">{nordicChip}</React.Fragment>,
                  ...(traktList ? [] : THEMES).map(({ id, Icon }) =>
                    chip(
                      id,
                      activeTheme === id,
                      () => selectTheme(id),
                      <>
                        <Icon className="h-3.5 w-3.5" />
                        {themeLabel(id, t)}
                      </>,
                      true
                    )
                  ),
                ])}
              </div>
              <p className="text-xs text-slate-400">{filterHint}</p>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">{error}</div>
          )}

          {mustChoose ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#131924] px-5 py-10 text-center text-sm text-slate-300">
              {dt.asian.choose}
            </div>
          ) : items.length === 0 && loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="aspect-[2/3] rounded-xl border border-white/[0.06] bg-[#131924] animate-pulse" />
              ))}
            </div>
          ) : items.length === 0 && !error ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#131924] px-5 py-10 text-center text-sm text-slate-400">
              {t.discoverEmpty}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {items.map((item) => (
                <button
                  key={`${item.type}-${item.tmdbId}`}
                  type="button"
                  onClick={() => onSelectTitle(item.type, item.tmdbId)}
                  className="group text-left space-y-2 cursor-pointer"
                >
                  <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/[0.08] bg-[#131924] transition-colors group-hover:border-white/25">
                    <img
                      src={resolvePosterSrc(undefined, item.posterUrl)}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        if (e.currentTarget.src !== POSTER_PLACEHOLDER) e.currentTarget.src = POSTER_PLACEHOLDER;
                      }}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {item.requested && (
                      <span
                        className="absolute left-2 top-2 rounded-md px-2 py-0.5 text-[11px] font-bold"
                        style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
                      >
                        {t.requestedBadge}
                      </span>
                    )}
                    <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
                      {item.rating ? (
                        <span title="TMDB" className={RATING_BADGE}>
                          {imdbEnabled ? (
                            <span className="font-sans font-semibold text-sky-300">TMDB</span>
                          ) : (
                            <Star className="h-3 w-3 text-amber-300" />
                          )}
                          {item.rating.toFixed(1)}
                        </span>
                      ) : null}
                      {imdbRating(item) ? (
                        <span title="IMDb" className={RATING_BADGE}>
                          <span className="font-sans font-semibold text-amber-300">IMDb</span>
                          {imdbRating(item)?.toFixed(1)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="px-0.5">
                    <p className="text-sm font-semibold text-white leading-snug line-clamp-2">{item.title}</p>
                    <p className="text-xs text-slate-400">
                      {item.year ?? ''}
                      {(searching || type === 'all') && ` · ${item.type === 'movie' ? t.movieLabel : t.seriesLabel}`}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {page < totalPages && items.length > 0 && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void fetchPage(page + 1, true)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-[#131924] px-5 py-2.5 text-xs font-semibold text-white hover:border-white/25 cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {t.loadMore}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

/** Small Nordic cross, so the chip is recognisable without picking one country's flag colours. */
const NordicFlag: React.FC = () => (
  <svg viewBox="0 0 16 12" className="h-3 w-4 rounded-[2px]" aria-hidden="true">
    <rect width="16" height="12" fill="currentColor" opacity="0.35" />
    <rect x="4" width="2.5" height="12" fill="currentColor" />
    <rect y="4.75" width="16" height="2.5" fill="currentColor" />
  </svg>
);
