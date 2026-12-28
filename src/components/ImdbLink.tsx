import React from 'react';
import { ExternalLink } from 'lucide-react';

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
