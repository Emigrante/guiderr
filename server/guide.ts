import type { EpisodeMarker, GuideItem, GuideResponse, LanguageCode } from '../src/types.ts';
import { trSystem } from './i18n.ts';
import {
  arrKind,
  getCalendar,
  readyArrServices,
  titleQuality,
  type RadarrCalendarMovie,
  type SonarrCalendarEpisode,
} from './arr.ts';
import { cached, mapLimit } from './http.ts';
import type { StoredDatabase } from './store.ts';
import { findTvByTvdb, getDetails, getSeasonEpisodes, isTmdbReady } from './tmdb.ts';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
/** Days before today that the guide also shows. */
export const PAST_DAYS = 2;

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function poster(images?: Array<{ coverType: string; remoteUrl?: string }>): string | undefined {
  return images?.find((i) => i.coverType === 'poster')?.remoteUrl;
}

function sonarrMarkers(ep: SonarrCalendarEpisode): EpisodeMarker[] {
  const markers: EpisodeMarker[] = [];
  if (ep.seasonNumber > 0 && ep.episodeNumber === 1) {
    markers.push(ep.seasonNumber === 1 ? 'series_premiere' : 'season_premiere');
  }
  if (ep.finaleType === 'series') markers.push('series_finale');
  else if (ep.finaleType === 'season') markers.push('season_finale');
  else if (ep.finaleType === 'midseason') markers.push('midseason_finale');
  return markers;
}

/** Marks an item as on the server; with several servers (HD + 4K) the earliest import time wins. */
function markAvailable(item: GuideItem, dateAdded?: string) {
  item.downloaded = true;
  if (dateAdded && (!item.availableAt || dateAdded < item.availableAt)) item.availableAt = dateAdded;
}

function addQuality(item: GuideItem, q: GuideItem['qualities'][number]) {
  if (!item.qualities.includes(q)) item.qualities.push(q);
  item.qualities.sort();
}

async function collectItems(
  db: StoredDatabase,
  start: Date,
  end: Date,
  warnings: string[]
): Promise<{ items: GuideItem[]; finaleKnown: Set<string> }> {
  const byKey = new Map<string, GuideItem>();
  // Episodes where Sonarr told us the finale type (v4); for the rest we ask TMDB.
  const finaleKnown = new Set<string>();

  await Promise.all(
    readyArrServices(db).map(async (service) => {
      try {
        const quality = await titleQuality(db, service);
        if (arrKind(service) === 'sonarr') {
          const episodes = await getCalendar<SonarrCalendarEpisode>(db, service, start, end);
          for (const ep of episodes) {
            if (!ep.airDateUtc || !ep.series) continue;
            const key = `ep-${ep.series.tvdbId || ep.seriesId}-${ep.seasonNumber}-${ep.episodeNumber}`;
            let item = byKey.get(key);
            if (!item) {
              item = {
                id: key,
                type: 'series',
                date: ep.airDateUtc,
                title: ep.series.title,
                tmdbId: ep.series.tmdbId || undefined,
                tvdbId: ep.series.tvdbId,
                year: ep.series.year,
                posterUrl: poster(ep.series.images),
                overview: ep.series.overview,
                network: ep.series.network,
                seasonNumber: ep.seasonNumber,
                episodeNumber: ep.episodeNumber,
                episodeTitle: ep.title,
                markers: sonarrMarkers(ep),
                qualities: [],
                downloaded: false,
              };
              byKey.set(key, item);
            }
            if ('finaleType' in ep) finaleKnown.add(key);
            if (ep.hasFile) markAvailable(item, ep.episodeFile?.dateAdded);
            addQuality(item, quality(ep.series.qualityProfileId));
          }
        } else {
          const movies = await getCalendar<RadarrCalendarMovie>(db, service, start, end);
          for (const movie of movies) {
            // Only digital releases matter: the server downloads web releases, not cinema or disc.
            const releases: Array<['digital' | 'physical', string | undefined]> = [
              ['digital', movie.digitalRelease],
            ];
            for (const [kind, date] of releases) {
              if (!date) continue;
              const t = new Date(date).getTime();
              if (t < start.getTime() || t >= end.getTime()) continue;
              const key = `mv-${movie.tmdbId}-${kind}`;
              let item = byKey.get(key);
              if (!item) {
                item = {
                  id: key,
                  type: 'movie',
                  date,
                  title: movie.title,
                  tmdbId: movie.tmdbId,
                  year: movie.year,
                  posterUrl: poster(movie.images),
                  overview: movie.overview,
                  network: movie.studio,
                  releaseKind: kind,
                  markers: [],
                  qualities: [],
                  downloaded: false,
                };
                byKey.set(key, item);
              }
              if (movie.hasFile) markAvailable(item, movie.movieFile?.dateAdded);
              addQuality(item, quality(movie.qualityProfileId));
            }
          }
        }
      } catch (err) {
        warnings.push(`${service}: ${err instanceof Error ? err.message : trSystem('calendarFailed')}`);
      }
    })
  );

  return { items: [...byKey.values()], finaleKnown };
}

/** Replaces titles, posters and episode names with TMDB data in the chosen language. */
async function localize(db: StoredDatabase, items: GuideItem[], finaleKnown: Set<string>, lang: LanguageCode) {
  // Resolve TMDB ids for series that only have a TVDB id (Sonarr v3).
  const missing = [...new Set(items.filter((i) => i.type === 'series' && !i.tmdbId && i.tvdbId).map((i) => i.tvdbId!))];
  const tvdbToTmdb = new Map<number, number | null>();
  await mapLimit(missing, 6, async (tvdbId) => {
    tvdbToTmdb.set(tvdbId, await findTvByTvdb(db, tvdbId).catch(() => null));
  });
  for (const item of items) {
    if (!item.tmdbId && item.tvdbId) item.tmdbId = tvdbToTmdb.get(item.tvdbId) || undefined;
  }

  const titles = [...new Map(items.filter((i) => i.tmdbId).map((i) => [`${i.type}:${i.tmdbId}`, i])).values()];
  const details = new Map<string, Awaited<ReturnType<typeof getDetails>>>();
  await mapLimit(titles, 6, async (i) => {
    try {
      details.set(`${i.type}:${i.tmdbId}`, await getDetails(db, i.type, i.tmdbId!, lang));
    } catch {
      // keep Sonarr/Radarr data
    }
  });

  const seasonKeys = [
    ...new Set(items.filter((i) => i.type === 'series' && i.tmdbId).map((i) => `${i.tmdbId}:${i.seasonNumber}`)),
  ];
  const seasons = new Map<string, Awaited<ReturnType<typeof getSeasonEpisodes>>>();
  await mapLimit(seasonKeys, 6, async (key) => {
    const [tvId, season] = key.split(':').map(Number);
    try {
      seasons.set(key, await getSeasonEpisodes(db, tvId, season, lang));
    } catch {
      // keep Sonarr episode titles
    }
  });

  for (const item of items) {
    const d = details.get(`${item.type}:${item.tmdbId}`);
    if (d) {
      item.title = d.title;
      if (d.overview) item.overview = d.overview;
      if (d.posterUrl) item.posterUrl = d.posterUrl;
    }
    if (item.type !== 'series') continue;
    const ep = seasons.get(`${item.tmdbId}:${item.seasonNumber}`)?.find((e) => e.episodeNumber === item.episodeNumber);
    if (ep?.name && !/^(episode|episodi|avsnitt|afsnit|jakso)\s*\d+$/i.test(ep.name)) item.episodeTitle = ep.name;

    // Finale marking when Sonarr does not provide it.
    if (!finaleKnown.has(item.id) && ep?.episodeType) {
      if (ep.episodeType === 'mid_season') {
        item.markers.push('midseason_finale');
      } else if (ep.episodeType === 'finale') {
        const ended = d?.status === 'Ended' || d?.status === 'Canceled';
        const lastSeason = d?.numberOfSeasons !== undefined && item.seasonNumber === d.numberOfSeasons;
        item.markers.push(ended && lastSeason ? 'series_finale' : 'season_finale');
      }
    }
  }
}

function demoGuide(days: number): GuideItem[] {
  const base = startOfToday().getTime();
  const at = (day: number, hour: number) => new Date(base + day * DAY + hour * 60 * MINUTE).toISOString();
  const samples: Array<Omit<GuideItem, 'id' | 'date'> & { day: number; hour: number }> = [
    { day: -2, hour: 21, type: 'series', title: 'Midnattshavnen', posterKey: 'poster_midnight_harbor', seasonNumber: 1, episodeNumber: 9, episodeTitle: 'Tollboden', markers: [], qualities: ['hd'], downloaded: true, availableAt: at(-2, 22.5), network: 'TV 2' },
    { day: -1, hour: 0, type: 'movie', title: 'Ekko fra vest', posterKey: 'poster_fjord_shadow', releaseKind: 'digital', markers: [], qualities: ['hd'], downloaded: false, year: 2024 },
    { day: 0, hour: 21, type: 'series', title: 'Skygger ved fjorden', posterKey: 'poster_fjord_shadow', seasonNumber: 3, episodeNumber: 1, episodeTitle: 'Tåken letter', markers: ['season_premiere'], qualities: ['hd'], downloaded: false, network: 'NRK1' },
    { day: 0, hour: 1, type: 'series', title: 'Midnattshavnen', posterKey: 'poster_midnight_harbor', seasonNumber: 1, episodeNumber: 10, episodeTitle: 'Siste anløp', markers: ['season_finale'], qualities: ['hd', '4k'], downloaded: true, availableAt: at(0, 2.25), network: 'TV 2' },
    { day: 1, hour: 20, type: 'movie', title: 'Solaris Orbit', posterKey: 'poster_solaris_orbit', releaseKind: 'digital', markers: [], qualities: ['hd', '4k'], downloaded: false, year: 2026 },
    { day: 2, hour: 21, type: 'series', title: 'Arktisk Signal', posterKey: 'poster_arctic_signal', seasonNumber: 1, episodeNumber: 1, episodeTitle: 'Pilot', markers: ['series_premiere'], qualities: ['hd'], downloaded: false, network: 'HBO Max' },
    { day: 3, hour: 9, type: 'movie', title: 'Obsidiankronen', posterKey: 'poster_obsidian_crown', releaseKind: 'digital', markers: [], qualities: ['hd'], downloaded: false, year: 2025 },
    { day: 4, hour: 21, type: 'series', title: 'Kystvakt: Nord', posterKey: 'poster_midnight_harbor', seasonNumber: 4, episodeNumber: 8, episodeTitle: 'Storm', markers: ['series_finale'], qualities: ['hd'], downloaded: false, network: 'TV 2' },
    { day: 6, hour: 20, type: 'movie', title: 'Nordlys: Ekspedisjonen', posterKey: 'poster_nordlys', releaseKind: 'digital', markers: [], qualities: ['4k'], downloaded: false, year: 2026 },
    { day: 8, hour: 21, type: 'series', title: 'Skygger ved fjorden', posterKey: 'poster_fjord_shadow', seasonNumber: 3, episodeNumber: 2, episodeTitle: 'Vraket', markers: [], qualities: ['hd'], downloaded: false, network: 'NRK1' },
    { day: 10, hour: 22, type: 'series', title: 'Arktisk Signal', posterKey: 'poster_arctic_signal', seasonNumber: 1, episodeNumber: 4, episodeTitle: 'Dobbeltspill', markers: ['midseason_finale'], qualities: ['hd'], downloaded: false, network: 'HBO Max' },
    { day: 12, hour: 20, type: 'movie', title: 'Komet 9: Retur', posterKey: 'poster_solaris_orbit', releaseKind: 'digital', markers: [], qualities: ['hd', '4k'], downloaded: false, year: 2026 },
  ];
  return samples
    .filter((s) => s.day < days)
    .map(({ day, hour, ...rest }, i) => ({ ...rest, id: `demo-${i}`, date: at(day, hour) }));
}

export function buildGuide(db: StoredDatabase, lang: LanguageCode, allowDemo: boolean): Promise<GuideResponse> {
  const days = Math.min(90, Math.max(1, Math.round(db.settings.guideDaysAhead || 14)));
  const today = startOfToday();
  // Include the last days too, so users can scroll back and see what just arrived.
  const start = new Date(today.getTime() - PAST_DAYS * DAY);
  const end = new Date(today.getTime() + days * DAY);
  const services = readyArrServices(db);

  if (services.length === 0) {
    return Promise.resolve({
      from: start.toISOString(),
      to: end.toISOString(),
      days,
      items: allowDemo ? demoGuide(days) : [],
      configured: false,
      demo: allowDemo,
      warnings: [],
    });
  }

  const tmdb = isTmdbReady(db);
  return cached(`guide:${services.join(',')}:${tmdb}:${lang}:${start.toISOString()}:${days}`, 5 * MINUTE, async () => {
    const warnings: string[] = [];
    const { items, finaleKnown } = await collectItems(db, start, end, warnings);
    if (tmdb) await localize(db, items, finaleKnown, lang);
    items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
    return { from: start.toISOString(), to: end.toISOString(), days, items, configured: true, demo: false, warnings };
  });
}
