import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { DiscoverItem, LanguageCode } from '../types';

/** Titles asked for at a time, so the first ratings show up while the rest are looked up. */
const BATCH = 12;
const keyOf = (item: Pick<DiscoverItem, 'type' | 'tmdbId'>) => `${item.type}:${item.tmdbId}`;

/** IMDb ratings for a list of titles. They are fetched after the titles are shown, so the page never waits for them. */
export function useImdbRatings(
  items: DiscoverItem[],
  enabled: boolean,
  language: LanguageCode,
  requestHeaders: () => Record<string, string>
): (item: DiscoverItem) => number | undefined {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  /** Titles already asked for, so "Load more" and going back to a list only ask for new ones. */
  const asked = useRef(new Set<string>());

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      while (!cancelled) {
        const batch = items.filter((i) => !asked.current.has(keyOf(i))).slice(0, BATCH);
        if (batch.length === 0) return;
        batch.forEach((i) => asked.current.add(keyOf(i)));
        try {
          const res = await fetch(`/api/imdb/ratings?lang=${language}`, {
            method: 'POST',
            headers: { ...requestHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ titles: batch.map(({ type, tmdbId }) => ({ type, tmdbId })) }),
          });
          if (!res.ok) return;
          const body = (await res.json()) as { ratings?: Record<string, number> };
          setRatings((prev) => ({ ...prev, ...body.ratings }));
        } catch {
          return; // The posters are shown without IMDb ratings.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [items, enabled, language, requestHeaders]);

  return (item) => ratings[keyOf(item)];
}

/** Link to a title on IMDb, with its IMDb rating when the server has one (from OMDb). */
export const ImdbLink: React.FC<{ imdbId: string; rating?: number }> = ({ imdbId, rating }) => (
  <a
    href={`https://www.imdb.com/title/${encodeURIComponent(imdbId)}/`}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex items-center gap-1 underline-offset-2 hover:text-white hover:underline"
  >
    IMDb
    {rating ? <span className="font-mono tabular-nums">{rating.toFixed(1)}</span> : null}
    <ExternalLink className="h-3 w-3" />
  </a>
);
