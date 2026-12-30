/**
 * Top lists and genres for "Add a wish". Shared by the page (which choices to show) and the server
 * (how to ask TMDB). Kept free of other imports so the server can load it on its own.
 */

/** TMDB kinds: movies and TV series. */
export type TmdbKind = 'movie' | 'tv';

export type DiscoverList =
  | 'trending'
  | 'popular'
  | 'top_rated'
  | 'trakt_watched'
  | 'trakt_collected'
  | 'now_playing'
  | 'box_office'
  | 'on_the_air';

/**
 * Order shown on the page, and which kinds each list has. Cinema lists cannot be combined with a streaming
 * service; Trakt lists (shown only when Trakt is set up) support genre and Nordic, but not services or themes.
 */
export const DISCOVER_LISTS: Array<{ id: DiscoverList; kinds: TmdbKind[]; cinema?: boolean; trakt?: boolean }> = [
  { id: 'trending', kinds: ['movie', 'tv'] },
  { id: 'popular', kinds: ['movie', 'tv'] },
  { id: 'top_rated', kinds: ['movie', 'tv'] },
  { id: 'trakt_watched', kinds: ['movie', 'tv'], trakt: true },
  { id: 'trakt_collected', kinds: ['movie', 'tv'], trakt: true },
  { id: 'now_playing', kinds: ['movie'], cinema: true },
  { id: 'box_office', kinds: ['movie'], cinema: true },
  { id: 'on_the_air', kinds: ['tv'] },
];

export type DiscoverGenre =
  | 'action'
  | 'adventure'
  | 'comedy'
  | 'drama'
  | 'crime'
  | 'thriller'
  | 'horror'
  | 'scifi'
  | 'fantasy'
  | 'mystery'
  | 'romance'
  | 'family'
  | 'animation'
  | 'anime'
  | 'documentary'
  | 'reality'
  | 'history'
  | 'war'
  | 'western'
  | 'music'
  | 'talk'
  | 'soap';

/**
 * TMDB genre ids per kind ("|" means either). TMDB has different genres for movies and series, so a genre
 * that only exists for one kind (horror for movies, reality for series) shows only that kind.
 * `trakt` is the matching Trakt genre slug (comma means either).
 */
export const DISCOVER_GENRES: Array<{
  id: DiscoverGenre;
  movie?: string;
  tv?: string;
  originalLanguage?: string;
  trakt: string;
}> = [
  { id: 'action', movie: '28', tv: '10759', trakt: 'action' },
  { id: 'adventure', movie: '12', tv: '10759', trakt: 'adventure' },
  { id: 'comedy', movie: '35', tv: '35', trakt: 'comedy' },
  { id: 'drama', movie: '18', tv: '18', trakt: 'drama' },
  { id: 'crime', movie: '80', tv: '80', trakt: 'crime' },
  { id: 'thriller', movie: '53', trakt: 'thriller' },
  { id: 'horror', movie: '27', trakt: 'horror' },
  { id: 'scifi', movie: '878', tv: '10765', trakt: 'science-fiction' },
  { id: 'fantasy', movie: '14', tv: '10765', trakt: 'fantasy' },
  { id: 'mystery', movie: '9648', tv: '9648', trakt: 'mystery' },
  { id: 'romance', movie: '10749', trakt: 'romance' },
  { id: 'family', movie: '10751', tv: '10751|10762', trakt: 'family,children' },
  { id: 'animation', movie: '16', tv: '16', trakt: 'animation' },
  { id: 'anime', movie: '16', tv: '16', originalLanguage: 'ja', trakt: 'anime' },
  { id: 'documentary', movie: '99', tv: '99', trakt: 'documentary' },
  { id: 'reality', tv: '10764', trakt: 'reality' },
  { id: 'history', movie: '36', trakt: 'history' },
  { id: 'war', movie: '10752', tv: '10768', trakt: 'war' },
  { id: 'western', movie: '37', tv: '37', trakt: 'western' },
  { id: 'music', movie: '10402', trakt: 'music' },
  { id: 'talk', tv: '10767', trakt: 'talk-show' },
  { id: 'soap', tv: '10766', trakt: 'soap' },
];

export function findList(id: string | null | undefined) {
  return DISCOVER_LISTS.find((l) => l.id === id);
}

export function findGenre(id: string | null | undefined) {
  return DISCOVER_GENRES.find((g) => g.id === id);
}

/** Kinds a genre covers. */
export function genreKinds(genre: (typeof DISCOVER_GENRES)[number]): TmdbKind[] {
  return [...(genre.movie ? (['movie'] as const) : []), ...(genre.tv ? (['tv'] as const) : [])];
}

/**
 * Original languages (ISO 639-1) for the "Nordic" theme, based on the user's language (a UI language code).
 * Norwegian, Swedish and Danish users get Scandinavian titles; Finnish users get Finnish and Swedish titles
 * (Swedish is Finland's second official language); every other language gets all four.
 */
export function localLanguages(lang: string): string[] {
  switch (lang) {
    case 'no':
    case 'sv':
    case 'da':
      return ['no', 'sv', 'da'];
    case 'fi':
      return ['fi', 'sv'];
    default:
      return ['no', 'sv', 'da', 'fi'];
  }
}

/** Crunchyroll's TMDB id. Its titles are nearly all Asian, so the choice to exclude those does not apply to it. */
export const CRUNCHYROLL = 283;

/** A streaming service in the user's country, as offered by TMDB (data from JustWatch). */
export interface StreamingProvider {
  id: number;
  name: string;
  logoUrl?: string;
}
