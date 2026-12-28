import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { MediaType } from '../types';

export interface MediaTitle {
  type: MediaType;
  tmdbId?: number;
  tvdbId?: number;
}

/**
 * Links to the titles' pages on the media server. They are fetched after the page is shown, so it never waits for the
 * server, and titles the server does not have get none.
 */
export function useMediaLinks(
  titles: MediaTitle[],
  requestHeaders: () => Record<string, string>
): (title: MediaTitle) => string | undefined {
  const [links, setLinks] = useState<Record<string, string>>({});
  // The lists are made anew on every render; only a change in the titles themselves should fetch again.
  const wanted = JSON.stringify(
    [...new Map(titles.filter((x) => x.tmdbId).map((x) => [`${x.type}:${x.tmdbId}`, x])).values()].map(({ type, tmdbId, tvdbId }) => ({
      type,
      tmdbId,
      tvdbId,
    }))
  );

  useEffect(() => {
    if (wanted === '[]') return;
    let cancelled = false;
    fetch('/api/media/links', {
      method: 'POST',
      headers: { ...requestHeaders(), 'Content-Type': 'application/json' },
      body: `{"titles":${wanted}}`,
    })
      .then(async (res) => {
        const body = (await res.json()) as { links?: Record<string, string> };
        if (!cancelled && res.ok) setLinks(body.links || {});
      })
      .catch(() => undefined); // The status is shown without a link.
    return () => {
      cancelled = true;
    };
  }, [wanted, requestHeaders]);

  return (title) => links[`${title.type}:${title.tmdbId}`];
}

/** A status such as "Available": a link to the title on the media server when there is one, otherwise only the text. */
export const MediaLink: React.FC<{ href?: string; label: string; className: string; children: React.ReactNode }> = ({
  href,
  label,
  className,
  children,
}) =>
  href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" title={label} className={`${className} underline-offset-2 hover:underline`}>
      {children}
      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
    </a>
  ) : (
    <span className={className}>{children}</span>
  );
