import type { LanguageCode, UpcomingMovie, UpcomingResponse } from '../src/types.ts';
import { listMovies, readyArrServices, titleQuality, type RadarrMovie } from './arr.ts';
import { cached, mapLimit } from './http.ts';
import type { StoredDatabase } from './store.ts';
import { getDetails, isTmdbReady } from './tmdb.ts';
import { tr } from './i18n.ts';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Movies Radarr is waiting for: monitored and not downloaded. Grouped by whether the digital
 * release date is unknown, later than the guide window, or already passed (waiting for download).
 * Cinema and disc dates do not decide anything, since only digital releases are downloaded.
 */
export function buildUpcoming(db: StoredDatabase, lang: LanguageCode): Promise<UpcomingResponse> {
  const services = readyArrServices(db, 'radarr');
  const guideDays = Math.min(90, Math.max(1, Math.round(db.settings.guideDaysAhead || 14)));
  if (services.length === 0) {
    return Promise.resolve({ unknownDigital: [], laterDigital: [], waiting: [], configured: false, guideDays, warnings: [] });
  }
  const tmdb = isTmdbReady(db);
  return cached(`upcoming:${services.join(',')}:${tmdb}:${lang}:${guideDays}`, 5 * 60 * 1000, async () => {
    const warnings: string[] = [];
    const byTmdb = new Map<number, UpcomingMovie>();
    await Promise.all(
      services.map(async (service) => {
        let movies: RadarrMovie[];
        let quality: Awaited<ReturnType<typeof titleQuality>>;
        try {
          [movies, quality] = await Promise.all([listMovies(db, service), titleQuality(db, service)]);
        } catch (err) {
          warnings.push(`${service}: ${err instanceof Error ? err.message : tr(lang, 'moviesFailed')}`);
          return;
        }
        for (const m of movies) {
          if (!m.monitored || m.hasFile) continue;
          let item = byTmdb.get(m.tmdbId);
          if (!item) {
            item = {
              tmdbId: m.tmdbId,
              title: m.title,
              year: m.year,
              posterUrl: m.images?.find((i) => i.coverType === 'poster')?.remoteUrl,
              overview: m.overview,
              inCinemas: m.inCinemas,
              digitalRelease: m.digitalRelease,
              qualities: [],
            };
            byTmdb.set(m.tmdbId, item);
          }
          const q = quality(m.qualityProfileId);
          if (!item.qualities.includes(q)) item.qualities.push(q);
          item.qualities.sort();
          item.inCinemas ||= m.inCinemas;
          item.digitalRelease ||= m.digitalRelease;
        }
      })
    );

    const items = [...byTmdb.values()];
    if (tmdb) {
      await mapLimit(items, 6, async (item) => {
        try {
          const d = await getDetails(db, 'movie', item.tmdbId, lang);
          item.title = d.title || item.title;
          item.posterUrl = d.posterUrl || item.posterUrl;
          item.overview = d.overview || item.overview;
        } catch {
          // keep Radarr's data
        }
      });
    }

    const now = Date.now();
    const guideEnd = new Date(new Date().setHours(0, 0, 0, 0) + guideDays * DAY).toISOString();
    const nowIso = new Date(now).toISOString();
    const byCinema = (a: UpcomingMovie, b: UpcomingMovie) =>
      (a.inCinemas || '9999').localeCompare(b.inCinemas || '9999') || a.title.localeCompare(b.title);
    return {
      unknownDigital: items.filter((i) => !i.digitalRelease).sort(byCinema),
      laterDigital: items
        .filter((i) => i.digitalRelease && i.digitalRelease >= guideEnd)
        .sort((a, b) => a.digitalRelease!.localeCompare(b.digitalRelease!)),
      waiting: items
        .filter((i) => i.digitalRelease && i.digitalRelease <= nowIso)
        .sort((a, b) => b.digitalRelease!.localeCompare(a.digitalRelease!)),
      configured: true,
      guideDays,
      warnings,
    };
  });
}
