import type { DiscoverItem, LanguageCode, MediaType, SeasonalTheme, TitleDetails } from '../src/types.ts';
import { decryptSecret } from './crypto.ts';
import { HttpError, cached, fetchWithTimeout, mapLimit } from './http.ts';
import { isEndpointReady, type StoredDatabase } from './store.ts';
import { trSystem } from './i18n.ts';
import {
  CRUNCHYROLL,
  findGenre,
  findList,
  genreKinds,
  localLanguages,
  type DiscoverGenre,
  type DiscoverList,
  type StreamingProvider,
  type TmdbKind,
} from '../src/utils/discoverFilters.ts';
import { isTraktReady, traktFindByImdb, traktListIds, traktSearch, type TitleRef } from './trakt.ts';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p';
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/** TMDB request language per UI language. */
const TMDB_LANGUAGE: Record<LanguageCode, string> = {
  no: 'no-NO',
  sv: 'sv-SE',
  da: 'da-DK',
  fi: 'fi-FI',
  // TMDB has few British texts, so both kinds of English ask for American ones.
  en: 'en-US',
  'en-US': 'en-US',
  de: 'de-DE',
  fr: 'fr-FR',
  es: 'es-ES',
  it: 'it-IT',
  pt: 'pt-BR',
  nl: 'nl-NL',
  pl: 'pl-PL',
};

/** Country for cinema listings and streaming services, per UI language. */
const TMDB_REGION: Record<LanguageCode, string> = {
  no: 'NO',
  sv: 'SE',
  da: 'DK',
  fi: 'FI',
  en: 'GB',
  'en-US': 'US',
  de: 'DE',
  fr: 'FR',
  es: 'ES',
  it: 'IT',
  pt: 'BR',
  nl: 'NL',
  pl: 'PL',
};

/** ISO 639-1 codes to look for in TMDB translations, best match first. Norwegian exists as both "no" and "nb". */
const TRANSLATION_CODES: Record<LanguageCode, string[]> = {
  no: ['no', 'nb'],
  sv: ['sv'],
  da: ['da'],
  fi: ['fi'],
  en: ['en'],
  'en-US': ['en'],
  de: ['de'],
  fr: ['fr'],
  es: ['es'],
  it: ['it'],
  pt: ['pt'],
  nl: ['nl'],
  pl: ['pl'],
};

const THEME_KEYWORDS: Record<SeasonalTheme, string> = {
  christmas: 'christmas',
  easter: 'easter',
  halloween: 'halloween',
  valentine: "valentine's day",
  summer: 'summer',
};

export function isTmdbReady(db: StoredDatabase): boolean {
  return isEndpointReady(db.integrations.tmdb, false);
}

export function posterUrl(path?: string | null, size = 'w342'): string | undefined {
  return path ? `${IMAGE_BASE}/${size}${path}` : undefined;
}

async function tmdbFetch<T>(db: StoredDatabase, path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const key = decryptSecret(db.integrations.tmdb.secretEncrypted);
  if (!key) throw new HttpError(trSystem('tmdbKeyMissing'), 400);
  const url = new URL(`${TMDB_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  }
  // v4 "API Read Access Token" is a JWT used as bearer token; the short v3 key goes in the query string.
  const isBearer = key.startsWith('eyJ');
  if (!isBearer) url.searchParams.set('api_key', key);
  const res = await fetchWithTimeout(url.toString(), {
    headers: { Accept: 'application/json', ...(isBearer ? { Authorization: `Bearer ${key}` } : {}) },
  });
  if (res.status === 401) throw new HttpError(trSystem('tmdbWrongKey'), 401);
  if (!res.ok) throw new HttpError(trSystem('tmdbHttp', { status: res.status, path }), res.status);
  return (await res.json()) as T;
}

export async function testTmdb(db: StoredDatabase): Promise<{ ok: boolean; message: string }> {
  try {
    await tmdbFetch(db, '/configuration');
    return { ok: true, message: trSystem('connectedTo', { name: 'TMDB' }) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : trSystem('connectionError') };
  }
}

// --- Translations -----------------------------------------------------------

interface TmdbTranslation {
  iso_639_1: string;
  iso_3166_1: string;
  data: { title?: string; name?: string; overview?: string };
}

/** Whether a title was made in the chosen language (then its original title *is* the local title). */
export function isOriginalLanguage(originalLanguage: string | undefined, lang: LanguageCode): boolean {
  return Boolean(originalLanguage) && TRANSLATION_CODES[lang].includes(originalLanguage!);
}

/**
 * Languages a reader of `lang` understands well enough that the original title beats an English one.
 * Norwegian, Swedish and Danish are mutually intelligible, so a Swedish film without a Norwegian title
 * is shown with its Swedish title rather than the English one.
 */
const READABLE_LANGUAGES: Record<LanguageCode, string[]> = {
  no: ['sv', 'da'],
  sv: ['no', 'nb', 'nn', 'da'],
  da: ['no', 'nb', 'nn', 'sv'],
  fi: [],
  en: [],
  'en-US': [],
  de: [],
  fr: [],
  es: [],
  it: [],
  pt: [],
  nl: [],
  pl: [],
};

function isReadableOriginal(originalLanguage: string | undefined, lang: LanguageCode): boolean {
  return isOriginalLanguage(originalLanguage, lang) || READABLE_LANGUAGES[lang].includes(originalLanguage || '');
}

/**
 * Picks the official title and overview for the language.
 * Order: a translation in that language → the original title when the title was made in that language
 * (TMDB has no separate translation then, e.g. «Norges dummeste») → English → whatever TMDB returned.
 */
function pickLocalized(
  lang: LanguageCode,
  translations: TmdbTranslation[] | undefined,
  fallback: { title: string; overview?: string },
  original: { language?: string; title: string; overview?: string }
): { title: string; overview?: string } {
  const list = translations || [];
  const find = (codes: string[], field: 'title' | 'overview') => {
    for (const code of codes) {
      const matches = list.filter((t) => t.iso_639_1 === code);
      // Prefer the country variant that matches the language (e.g. no-NO over no-XX).
      const preferred = matches.find((t) => t.iso_3166_1 === TMDB_LANGUAGE[lang].split('-')[1]) || matches[0];
      const value = field === 'title' ? preferred?.data.title || preferred?.data.name : preferred?.data.overview;
      if (value && value.trim()) return value.trim();
    }
    return undefined;
  };
  const own = TRANSLATION_CODES[lang];
  const english = TRANSLATION_CODES[lang].includes('en') ? [] : ['en'];
  // Made in this language, or in one the reader understands (Scandinavian): the original title wins over English.
  const madeInLanguage = isReadableOriginal(original.language, lang);
  return {
    title:
      find(own, 'title') ||
      (madeInLanguage && original.title ? original.title : undefined) ||
      find(english, 'title') ||
      fallback.title,
    overview:
      find(own, 'overview') ||
      (madeInLanguage && original.overview ? original.overview : undefined) ||
      find(english, 'overview') ||
      fallback.overview,
  };
}

// --- Details ----------------------------------------------------------------

interface TmdbDetails {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  original_language?: string;
  overview?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  genres?: Array<{ id: number; name: string }>;
  runtime?: number;
  episode_run_time?: number[];
  vote_average?: number;
  vote_count?: number;
  status?: string;
  number_of_seasons?: number;
  seasons?: Array<{ season_number: number; episode_count: number; name?: string; air_date?: string }>;
  external_ids?: { tvdb_id?: number | null; imdb_id?: string | null };
  adult?: boolean;
  translations?: { translations: TmdbTranslation[] };
}

export type LocalizedDetails = Omit<TitleDetails, 'onServer' | 'existingRequest' | 'serverSeasons' | 'requestedSeasons' | 'imdbRating'> & {
  numberOfSeasons?: number;
  originalLanguage?: string;
  voteCount?: number;
  adult?: boolean;
};

export function getDetails(db: StoredDatabase, type: MediaType, tmdbId: number, lang: LanguageCode): Promise<LocalizedDetails> {
  const kind = type === 'movie' ? 'movie' : 'tv';
  return cached(`tmdb:details:${kind}:${tmdbId}:${lang}`, DAY, async () => {
    const d = await tmdbFetch<TmdbDetails>(db, `/${kind}/${tmdbId}`, {
      language: TMDB_LANGUAGE[lang],
      append_to_response: 'translations,external_ids',
    });
    const original = d.original_title || d.original_name || '';
    // The overview in the original language is the translation entry for that language, if any.
    const originalEntry = d.translations?.translations.find((t) => t.iso_639_1 === d.original_language);
    const localized = pickLocalized(
      lang,
      d.translations?.translations,
      { title: d.title || d.name || original, overview: d.overview },
      { language: d.original_language, title: original, overview: originalEntry?.data.overview }
    );
    const date = d.release_date || d.first_air_date;
    const runtime = d.runtime || d.episode_run_time?.[0];
    return {
      tmdbId: d.id,
      tvdbId: d.external_ids?.tvdb_id || undefined,
      imdbId: d.external_ids?.imdb_id || undefined,
      type,
      title: localized.title,
      originalTitle: original && original !== localized.title ? original : undefined,
      year: date ? Number(date.slice(0, 4)) : undefined,
      releaseDate: date || undefined,
      overview: localized.overview,
      posterUrl: posterUrl(d.poster_path),
      backdropUrl: posterUrl(d.backdrop_path, 'w1280'),
      genres: (d.genres || []).map((g) => g.name),
      runtimeMinutes: runtime || undefined,
      rating: d.vote_average ? Math.round(d.vote_average * 10) / 10 : undefined,
      status: d.status,
      numberOfSeasons: d.number_of_seasons,
      originalLanguage: d.original_language,
      voteCount: d.vote_count,
      adult: d.adult,
      seasons: d.seasons
        ?.filter((s) => s.season_number > 0)
        .map((s) => ({ seasonNumber: s.season_number, episodeCount: s.episode_count, name: s.name, airDate: s.air_date })),
    };
  });
}

/** TMDB id for a TVDB id (Sonarr v3 series do not carry a TMDB id). */
export function findTvByTvdb(db: StoredDatabase, tvdbId: number): Promise<number | null> {
  return cached(`tmdb:find:tvdb:${tvdbId}`, 7 * DAY, async () => {
    const r = await tmdbFetch<{ tv_results?: Array<{ id: number }> }>(db, `/find/${tvdbId}`, {
      external_source: 'tvdb_id',
    });
    return r.tv_results?.[0]?.id ?? null;
  });
}

export interface SeasonEpisode {
  episodeNumber: number;
  name?: string;
  episodeType?: string;
}

export function getSeasonEpisodes(
  db: StoredDatabase,
  tvId: number,
  seasonNumber: number,
  lang: LanguageCode
): Promise<SeasonEpisode[]> {
  return cached(`tmdb:season:${tvId}:${seasonNumber}:${lang}`, 6 * HOUR, async () => {
    const r = await tmdbFetch<{ episodes?: Array<{ episode_number: number; name?: string; episode_type?: string }> }>(
      db,
      `/tv/${tvId}/season/${seasonNumber}`,
      { language: TMDB_LANGUAGE[lang] }
    );
    return (r.episodes || []).map((e) => ({ episodeNumber: e.episode_number, name: e.name, episodeType: e.episode_type }));
  });
}

// --- Lists ------------------------------------------------------------------

interface TmdbListResult {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  original_language?: string;
  overview?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  adult?: boolean;
}

interface TmdbList {
  page: number;
  total_pages: number;
  results: TmdbListResult[];
}

function toDiscoverItem(r: TmdbListResult, type: MediaType, lang: LanguageCode): DiscoverItem {
  const date = r.release_date || r.first_air_date;
  const original0 = r.original_title || r.original_name;
  // Made in the chosen language: the original title is the local title (TMDB may return English otherwise).
  const title = (isOriginalLanguage(r.original_language, lang) && original0) || r.title || r.name || original0 || '';
  const original = r.original_title || r.original_name;
  return {
    tmdbId: r.id,
    type,
    title,
    originalTitle: original && original !== title ? original : undefined,
    year: date ? Number(date.slice(0, 4)) : undefined,
    overview: r.overview,
    posterUrl: posterUrl(r.poster_path),
    backdropUrl: posterUrl(r.backdrop_path, 'w780'),
    rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : undefined,
  };
}

/**
 * List endpoints only return a title in the requested language, falling back to the original title.
 * For titles without a translation in that exact language code, look at the full translation list
 * (Norwegian Bokmål, then English) so a Korean show does not show up with a Korean title.
 */
async function improveTitles(db: StoredDatabase, items: DiscoverItem[], raw: TmdbListResult[], lang: LanguageCode) {
  const targets = items.filter((item, i) => {
    const r = raw[i];
    const untranslated = !item.originalTitle; // title equals original title
    if (isOriginalLanguage(r.original_language, lang)) return false; // already the local title
    // Lists may fall back to English; for Scandinavian originals look up the proper title.
    return untranslated || READABLE_LANGUAGES[lang].includes(r.original_language || '');
  });
  await mapLimit(targets, 6, async (item) => {
    try {
      const d = await getDetails(db, item.type, item.tmdbId, lang);
      if (d.title && d.title !== item.title) {
        item.title = d.title;
        item.originalTitle = d.originalTitle;
      }
      if (!item.overview && d.overview) item.overview = d.overview;
    } catch {
      // keep the list title
    }
  });
}

function resolveKeywordId(db: StoredDatabase, theme: SeasonalTheme): Promise<number | null> {
  const name = THEME_KEYWORDS[theme];
  return cached(`tmdb:keyword:${theme}`, 7 * DAY, async () => {
    const r = await tmdbFetch<{ results?: Array<{ id: number; name: string }> }>(db, '/search/keyword', { query: name });
    const results = r.results || [];
    return (results.find((k) => k.name.toLowerCase() === name) || results[0])?.id ?? null;
  });
}

/** Original languages for the "Nordic" theme in this UI language. Norwegian also appears as "nb" and "nn". */
function nordicLanguages(lang: LanguageCode): string[] {
  const codes = localLanguages(lang);
  return codes.includes('no') ? [...codes, 'nb', 'nn'] : codes;
}

export interface DiscoverOptions {
  type: MediaType | 'all';
  theme: SeasonalTheme | null;
  page: number;
  lang: LanguageCode;
  nordic?: boolean;
  /** Include Asian titles that are popular mostly in Asia. */
  asian?: boolean;
  list?: DiscoverList;
  genre?: DiscoverGenre | null;
  /** TMDB id of a streaming service: only titles included in its subscription in the user's country. */
  provider?: number | null;
}

/** Original languages (TMDB codes; "cn" is Cantonese) of East, South and Southeast Asia. */
const ASIAN_LANGUAGES = new Set(
  'ja ko zh cn th vi id ms tl km lo my mn hi ta te ml kn bn mr pa gu or as ur ne si'.split(' ')
);

/**
 * Original languages that are at home in the user's country: its own, English, and for the Nordic countries
 * all the Nordic ones. Titles in other languages must be well known to be shown in the lists.
 */
function homeLanguages(lang: LanguageCode): string[] {
  const nordic = ['no', 'sv', 'da', 'fi'].includes(lang) ? ['no', 'nb', 'nn', 'sv', 'da', 'fi', 'is'] : [];
  return [...TRANSLATION_CODES[lang], ...nordic, 'en'];
}

/** Which titles a list is asked for: all, or a part that brings up what is popular in the user's country. */
type Scope = 'all' | 'streaming' | 'own' | 'neighbours';

/** Languages spoken in several countries: there, "own" titles must also be made in the user's country. */
const OWN_COUNTRY: Partial<Record<LanguageCode, string>> = { en: 'GB', es: 'ES', pt: 'BR' };

/** TMDB codes for the original languages of a scope. Undefined when it has none of its own. */
function scopeLanguages(scope: Scope, lang: LanguageCode): string[] | undefined {
  const own = TRANSLATION_CODES[lang][0];
  // American titles fill the lists already.
  if (scope === 'own') return lang === 'en-US' ? undefined : [own];
  // Only the Nordic countries have neighbours whose titles are popular there.
  if (scope === 'neighbours' && ['no', 'sv', 'da', 'fi'].includes(lang)) return localLanguages(lang).filter((l) => l !== own);
  return undefined;
}

/**
 * Votes on TMDB a title from elsewhere needs to be shown in a top list. The home market alone can put a title on top
 * of the lists, but it hardly votes on TMDB, so many votes mean that the title is known in the West too.
 */
function votesNeeded(kind: TmdbKind, o: DiscoverOptions, date: string | undefined): number {
  const movie = kind === 'movie';
  if (o.list === 'top_rated') {
    // This list already asks for many votes from every title (see fetchList), so the bar must be above that.
    return o.genre || o.provider ? (movie ? 2000 : 1000) : movie ? 5000 : 2500;
  }
  // New titles have not had the time to collect votes.
  const ageDays = date ? (Date.now() - Date.parse(date)) / DAY : Infinity;
  if (ageDays < 90) return movie ? 150 : 100;
  if (ageDays < 365) return movie ? 400 : 250;
  return movie ? 1000 : 500;
}

/**
 * False for titles that are popular mostly in other parts of the world than the user's. Asian titles are always
 * shown when the user has chosen to include them.
 */
function isRelevant(
  kind: TmdbKind,
  o: DiscoverOptions,
  title: { language?: string; votes?: number; date?: string }
): boolean {
  const language = title.language || '';
  if (!language || homeLanguages(o.lang).includes(language)) return true;
  if (ASIAN_LANGUAGES.has(language)) {
    if (o.asian) return true;
  } else if (o.nordic || o.theme) {
    // The Nordic theme is a choice of languages, and holiday classics from the rest of Europe have few votes.
    return true;
  }
  // Asked for (anime, Crunchyroll), or shown in cinemas in the user's own country.
  if (findGenre(o.genre)?.originalLanguage || o.list === 'now_playing') return true;
  if (o.provider === CRUNCHYROLL) return true;
  return (title.votes || 0) >= votesNeeded(kind, o, title.date);
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const daysFromNow = (days: number) => isoDate(new Date(Date.now() + days * DAY));

function fetchList(db: StoredDatabase, kind: TmdbKind, o: DiscoverOptions, scope: Scope = 'all'): Promise<TmdbList> {
  const language = TMDB_LANGUAGE[o.lang];
  const region = TMDB_REGION[o.lang];
  const list = o.list || 'trending';
  const genre = findGenre(o.genre);
  const provider = o.provider || null;
  const key = [
    'tmdb:list',
    kind,
    list,
    genre?.id || '-',
    provider || '-',
    o.theme || 'general',
    o.nordic ? 'nordic' : 'all',
    scope,
    o.page,
    o.lang,
  ].join(':');
  return cached(key, 3 * HOUR, async () => {
    const keywordId = o.theme ? await resolveKeywordId(db, o.theme) : null;
    const filtered = Boolean(keywordId || o.nordic || genre || provider || scope !== 'all');
    // The weekly trending list cannot be filtered; with a filter, sort by popularity instead.
    if (list === 'trending' && !filtered) {
      return tmdbFetch<TmdbList>(db, `/trending/${kind}/week`, { page: o.page, language });
    }
    // TMDB treats "|" as OR.
    const fromScope = scopeLanguages(scope, o.lang);
    const originalLanguage = fromScope?.join('|') ?? (o.nordic ? localLanguages(o.lang).join('|') : genre?.originalLanguage);
    // Titles from small countries have far fewer votes; keep the bar low so they are not filtered away.
    const fewVotes = o.nordic || Boolean(fromScope);
    const minVotes = fewVotes ? 2 : 10;
    const params: Record<string, string | number | undefined> = {
      include_adult: 'false',
      page: o.page,
      language,
      with_keywords: keywordId ?? undefined,
      with_genres: genre?.[kind],
      with_original_language: originalLanguage,
      with_origin_country: scope === 'own' ? OWN_COUNTRY[o.lang] : undefined,
      ...(provider
        ? { with_watch_providers: provider, watch_region: region, with_watch_monetization_types: 'flatrate|free|ads' }
        : scope === 'streaming'
          ? { watch_region: region, with_watch_monetization_types: 'flatrate|free|ads' }
          : {}),
      // Daily talk shows, news and soaps crowd out everything else in series lists; only show them when asked for.
      without_genres: kind === 'tv' && !genre?.tv?.match(/10763|10766|10767/) ? '10763,10766,10767' : undefined,
      sort_by: 'popularity.desc',
      'vote_count.gte': minVotes,
    };
    switch (list) {
      case 'top_rated':
        // Enough votes that a handful of fans cannot put a title on top.
        params.sort_by = 'vote_average.desc';
        params['vote_count.gte'] = fewVotes ? 50 : genre || provider ? (kind === 'movie' ? 1000 : 300) : kind === 'movie' ? 3000 : 1000;
        break;
      case 'now_playing':
        // Released in cinemas (theatrical, limited or wide) in the user's country the last six weeks.
        Object.assign(params, {
          region,
          with_release_type: '2|3',
          'release_date.gte': daysFromNow(-42),
          'release_date.lte': daysFromNow(0),
          'vote_count.gte': 0,
        });
        break;
      case 'box_office':
        // Highest box office takings for films released in the last twelve months, and shown in cinemas in the
        // user's country.
        Object.assign(params, {
          region,
          with_release_type: '2|3',
          'release_date.gte': daysFromNow(-365),
          'release_date.lte': daysFromNow(0),
          sort_by: 'revenue.desc',
          'primary_release_date.gte': daysFromNow(-365),
          'primary_release_date.lte': daysFromNow(0),
        });
        break;
      case 'on_the_air':
        // Series with an episode airing in the coming week.
        Object.assign(params, { 'air_date.gte': daysFromNow(0), 'air_date.lte': daysFromNow(7) });
        break;
      case 'trending':
        // What is new: old favourites belong in "Most popular". Series count as new while they get new episodes.
        if (scope !== 'all') {
          Object.assign(
            params,
            kind === 'movie'
              ? { 'primary_release_date.gte': daysFromNow(-2 * 365), 'primary_release_date.lte': daysFromNow(0) }
              : { 'air_date.gte': daysFromNow(-365), 'air_date.lte': daysFromNow(0) }
          );
        }
        break;
      default:
        break;
    }
    return tmdbFetch<TmdbList>(db, `/discover/${kind}`, params);
  });
}

/** Titles for "Add a wish"; `type: 'all'` mixes movies and series (alternating, both in list order). */
export async function discoverTitles(
  db: StoredDatabase,
  opts: DiscoverOptions
): Promise<{ items: DiscoverItem[]; page: number; totalPages: number }> {
  const wanted: TmdbKind[] = opts.type === 'all' ? ['movie', 'tv'] : [opts.type === 'movie' ? 'movie' : 'tv'];
  // Only the kinds the chosen list and genre exist for (cinema lists are movies, reality is series …).
  const listKinds = findList(opts.list)?.kinds || ['movie', 'tv'];
  const genre = findGenre(opts.genre);
  const kinds = wanted.filter((k) => listKinds.includes(k) && (!genre || genreKinds(genre).includes(k)));
  if (kinds.length === 0) return { items: [], page: opts.page, totalPages: 0 };
  const perKind = await Promise.all(
    kinds.map((k) => (findList(opts.list)?.trakt ? traktKind(db, k, opts) : tmdbKind(db, k, opts)))
  );
  // Interleave movie, series, movie, series … so "Alle" shows both from the top.
  const raw: Array<TmdbListResult | null> = [];
  const items: DiscoverItem[] = [];
  const longest = Math.max(...perKind.map((p) => p.items.length));
  for (let i = 0; i < longest; i++) {
    for (const p of perKind) {
      if (p.items[i]) {
        items.push(p.items[i]);
        raw.push(p.raw ? p.raw[i] : null);
      }
    }
  }
  // Trakt titles come from the details lookup and are already in the right language.
  const fromLists = items.filter((_, i) => raw[i]);
  await improveTitles(db, fromLists, raw.filter((r): r is TmdbListResult => Boolean(r)), opts.lang);
  const totalPages = Math.min(500, Math.max(...perKind.map((p) => p.totalPages)));
  return { items, page: opts.page, totalPages };
}

interface KindPage {
  /** The TMDB list rows behind `items`, or null when they came from elsewhere (Trakt). */
  raw: TmdbListResult[] | null;
  items: DiscoverItem[];
  totalPages: number;
}

/** TMDB and Trakt give 20 titles per page. */
const LIST_PAGE = 20;

/**
 * How many titles each page gets, besides those from the world-wide list, that are popular in the user's country.
 * Must divide LIST_PAGE, so that one page of a list lasts a whole number of pages here.
 */
const LOCAL_SHARE: Array<{ scope: Scope; count: number }> = [
  { scope: 'streaming', count: 5 },
  { scope: 'own', count: 5 },
  { scope: 'neighbours', count: 4 },
];

/** The parts to add to a list. None when it is about the user's country already, or the user asked for something else. */
function localShare(o: DiscoverOptions): typeof LOCAL_SHARE {
  const list = o.list || 'trending';
  if (o.nordic || list === 'now_playing' || list === 'box_office') return [];
  if (findGenre(o.genre)?.originalLanguage || o.provider === CRUNCHYROLL) return [];
  return LOCAL_SHARE.filter(({ scope }) =>
    scope === 'streaming'
      ? (list === 'trending' || list === 'popular') && !o.provider
      : Boolean(scopeLanguages(scope, o.lang))
  );
}

/** Calls `load` for each part, and returns its titles for this page. They only add, so a failure is not shown. */
function loadLocalShare<T>(o: DiscoverOptions, load: (scope: Scope, page: number) => Promise<T[]>): Promise<T[][]> {
  return Promise.all(
    localShare(o).map(async ({ scope, count }) => {
      const start = (o.page - 1) * count;
      try {
        const titles = await load(scope, Math.floor(start / LIST_PAGE) + 1);
        return titles.slice(start % LIST_PAGE, (start % LIST_PAGE) + count);
      } catch (err) {
        console.warn(`Add a wish: local titles (${scope}) failed:`, err instanceof Error ? err.message : err);
        return [];
      }
    })
  );
}

/** Spreads the titles of several lists evenly through one, each in its own order and without duplicates. */
function blend<T>(lists: T[][], id: (title: T) => number): T[] {
  const seen = new Set<number>();
  return lists
    .flatMap((list) => list.map((title, i) => ({ title, position: (i + 0.5) / list.length })))
    .sort((a, b) => a.position - b.position)
    .map(({ title }) => title)
    .filter((title) => !seen.has(id(title)) && seen.add(id(title)));
}

async function tmdbKind(db: StoredDatabase, kind: TmdbKind, opts: DiscoverOptions): Promise<KindPage> {
  const [list, local] = await Promise.all([
    fetchList(db, kind, opts),
    loadLocalShare(opts, async (scope, page) => (await fetchList(db, kind, { ...opts, page }, scope)).results),
  ]);
  const type: MediaType = kind === 'movie' ? 'movie' : 'series';
  const shown = (r: TmdbListResult) =>
    !r.adult &&
    isRelevant(kind, opts, {
      language: r.original_language,
      votes: r.vote_count,
      date: r.release_date || r.first_air_date,
    });
  const raw = blend([list.results, ...local].map((l) => l.filter(shown)), (r) => r.id);
  return { raw, items: raw.map((r) => toDiscoverItem(r, type, opts.lang)), totalPages: list.total_pages };
}

/** A weekly Trakt list, with posters, titles and ratings from TMDB. */
async function traktKind(db: StoredDatabase, kind: TmdbKind, opts: DiscoverOptions): Promise<KindPage> {
  const genre = findGenre(opts.genre);
  const fetchIds = (page: number, languages?: string, countries?: string) =>
    traktListIds(db, kind, opts.list === 'trakt_collected' ? 'collected' : 'watched', {
      page,
      genres: genre?.trakt,
      languages,
      countries,
    });
  const [{ ids: worldIds, totalPages }, local] = await Promise.all([
    // Trakt language codes; Norwegian is "no".
    fetchIds(opts.page, opts.nordic ? localLanguages(opts.lang).join(',') : genre?.originalLanguage),
    loadLocalShare(opts, async (scope, page) => {
      const country = scope === 'own' ? OWN_COUNTRY[opts.lang]?.toLowerCase() : undefined;
      return (await fetchIds(page, scopeLanguages(scope, opts.lang)?.join(','), country)).ids;
    }),
  ]);
  const ids = blend([worldIds, ...local], (id) => id);
  const details = await detailsFor(db, ids.map((id) => ({ kind, id })), opts.lang);
  const shown = details.filter((d) =>
    isRelevant(kind, opts, { language: d.originalLanguage, votes: d.voteCount, date: d.releaseDate })
  );
  return { raw: null, items: shown.map(detailsToItem), totalPages };
}

/** Details of titles known by id, in the same order. Those that are no longer on TMDB are left out. */
async function detailsFor(db: StoredDatabase, refs: TitleRef[], lang: LanguageCode): Promise<LocalizedDetails[]> {
  const details = await mapLimit(refs, 6, async ({ kind, id }) => {
    try {
      return await getDetails(db, kind === 'movie' ? 'movie' : 'series', id, lang);
    } catch {
      return null; // removed from TMDB: skip it
    }
  });
  return details.filter((d): d is LocalizedDetails => Boolean(d));
}

function detailsToItem(d: LocalizedDetails): DiscoverItem {
  return {
    tmdbId: d.tmdbId,
    type: d.type,
    title: d.title,
    originalTitle: d.originalTitle,
    year: d.year,
    overview: d.overview,
    posterUrl: d.posterUrl,
    backdropUrl: d.backdropUrl,
    rating: d.rating,
  };
}

interface TmdbProvider {
  provider_id: number;
  provider_name: string;
  logo_path?: string | null;
}

/**
 * The well-known streaming services, in this order, as names normalised to lower-case letters and digits.
 * TMDB's own ranking per country puts niche services and rental stores above big ones, so the app keeps
 * its own list and shows the ones TMDB (JustWatch) lists for the user's country.
 */
const KNOWN_STREAMING = [
  'netflix',
  'hbomax',
  'max',
  'disneyplus',
  'amazonprimevideo',
  'viaplay',
  'appletv',
  'appletvplus',
  'skyshowtime',
  'tv2play',
  'nrktv',
  'svtplay',
  'tv4play',
  'drtv',
  'yleareena',
  'mtvkatsomo',
  'ruutu',
  'hulu',
  'peacockpremium',
  'paramountplus',
  'crunchyroll',
  'hayu',
];
const normaliseName = (name: string) => name.toLowerCase().replaceAll('+', 'plus').replace(/[^a-z0-9]/g, '');

/** Streaming services in the user's country, the biggest first. */
export function streamingProviders(db: StoredDatabase, lang: LanguageCode): Promise<StreamingProvider[]> {
  const region = TMDB_REGION[lang];
  return cached(`tmdb:providers:${region}`, 7 * DAY, async () => {
    const lists = await Promise.all(
      (['movie', 'tv'] as const).map((kind) =>
        tmdbFetch<{ results?: TmdbProvider[] }>(db, `/watch/providers/${kind}`, { watch_region: region })
      )
    );
    const byName = new Map<string, TmdbProvider>();
    for (const p of lists.flatMap((l) => l.results || [])) byName.set(normaliseName(p.provider_name), p);
    const found = KNOWN_STREAMING.map((name) => byName.get(name)).filter((p): p is TmdbProvider => Boolean(p));
    // "Max" and "HBO Max" can both be listed for the same service.
    const unique = found.filter((p, i) => found.findIndex((q) => q.provider_id === p.provider_id) === i);
    return unique
      .slice(0, 12)
      .map((p) => ({ id: p.provider_id, name: p.provider_name, logoUrl: posterUrl(p.logo_path, 'w92') }));
  });
}

/** The IMDb id when the search text is one ("tt0903747") or a link to a title on IMDb. */
export function parseImdbId(query: string): string | null {
  const match = query.match(/^(tt\d{7,10})$/i) || query.match(/\bimdb\.com\/(?:\S*\/)?title\/(tt\d{7,10})\b/i);
  return match ? match[1].toLowerCase() : null;
}

/** The movie or series behind an IMDb id, from TMDB or else Trakt. A link to an episode gives its series. */
async function findByImdb(db: StoredDatabase, imdbId: string): Promise<TitleRef | null> {
  const found = await cached(`tmdb:find:imdb:${imdbId}`, HOUR, async (): Promise<TitleRef | null> => {
    const r = await tmdbFetch<{
      movie_results?: Array<{ id: number }>;
      tv_results?: Array<{ id: number }>;
      tv_episode_results?: Array<{ show_id?: number }>;
    }>(db, `/find/${imdbId}`, { external_source: 'imdb_id' });
    const movie = r.movie_results?.[0]?.id;
    if (movie) return { kind: 'movie', id: movie };
    const tv = r.tv_results?.[0]?.id ?? r.tv_episode_results?.[0]?.show_id;
    return tv ? { kind: 'tv', id: tv } : null;
  });
  if (found || !isTraktReady(db)) return found;
  try {
    return await traktFindByImdb(db, imdbId);
  } catch (err) {
    console.warn(`Trakt: lookup of ${imdbId} failed:`, err instanceof Error ? err.message : err);
    return null;
  }
}

/** With fewer hits than this on TMDB, the search also asks Trakt (when it is set up). */
const FEW_HITS = 5;

/** Trakt's hits for a search, without the ones TMDB already gave. Trakt only adds, so a failure is not shown. */
async function extraHitsFromTrakt(
  db: StoredDatabase,
  query: string,
  lang: LanguageCode,
  nordic: boolean,
  have: DiscoverItem[]
): Promise<DiscoverItem[]> {
  try {
    const known = new Set(have.map((i) => `${i.type}-${i.tmdbId}`));
    const refs = (await traktSearch(db, query)).filter(
      (r) => !known.has(`${r.kind === 'movie' ? 'movie' : 'series'}-${r.id}`)
    );
    const details = await detailsFor(db, refs, lang);
    return details
      .filter((d) => !d.adult && (!nordic || nordicLanguages(lang).includes(d.originalLanguage || '')))
      .map(detailsToItem);
  } catch (err) {
    console.warn('Trakt: search failed:', err instanceof Error ? err.message : err);
    return [];
  }
}

export async function searchTitles(
  db: StoredDatabase,
  query: string,
  page: number,
  lang: LanguageCode,
  nordic = false
): Promise<{ items: DiscoverItem[]; page: number; totalPages: number }> {
  const imdbId = parseImdbId(query);
  if (imdbId) {
    // One exact title, so the Nordic filter does not apply.
    const ref = await findByImdb(db, imdbId);
    const details = ref ? await detailsFor(db, [ref], lang) : [];
    return { items: details.filter((d) => !d.adult).map(detailsToItem), page: 1, totalPages: 1 };
  }
  const list = await tmdbFetch<TmdbList>(db, '/search/multi', {
    query,
    page,
    include_adult: 'false',
    language: TMDB_LANGUAGE[lang],
  });
  const raw = list.results.filter(
    (r) =>
      (r.media_type === 'movie' || r.media_type === 'tv') &&
      !r.adult &&
      (!nordic || nordicLanguages(lang).includes(r.original_language || ''))
  );
  const items = raw.map((r) => toDiscoverItem(r, r.media_type === 'movie' ? 'movie' : 'series', lang));
  await improveTitles(db, items, raw, lang);
  if (page === 1 && list.total_pages <= 1 && items.length < FEW_HITS && isTraktReady(db)) {
    items.push(...(await extraHitsFromTrakt(db, query, lang, nordic, items)));
  }
  return { items, page: list.page, totalPages: Math.min(list.total_pages, 500) };
}

// --- Seasonal themes --------------------------------------------------------

/** Gregorian Easter Sunday (anonymous Gregorian algorithm). */
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/** The holiday/season a date belongs to, or null for "general". */
export function seasonalThemeFor(date: Date): SeasonalTheme | null {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

  if ((m === 11 && d >= 15) || m === 12) return 'christmas';
  const easter = easterSunday(date.getFullYear()).getTime();
  if (today >= easter - 21 * DAY && today <= easter + 1 * DAY) return 'easter';
  if (m === 10) return 'halloween';
  if (m === 2 && d <= 14) return 'valentine';
  if ((m === 6 && d >= 15) || m === 7 || (m === 8 && d <= 15)) return 'summer';
  return null;
}
