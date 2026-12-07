import type { JellyfinLikeType, MediaServerType } from '../types';

/** The media servers Guiderr works with, in the order the setup offers them. */
export const MEDIA_SERVERS: MediaServerType[] = ['plex', 'jellyfin', 'emby'];

/** Product names, as they are written in texts ("Sign in with Jellyfin"). */
export const MEDIA_SERVER_NAMES: Record<MediaServerType, string> = {
  plex: 'Plex',
  jellyfin: 'Jellyfin',
  emby: 'Emby',
};

/** Where the server usually listens, as an example in the setup. */
export const MEDIA_SERVER_EXAMPLE_URLS: Record<MediaServerType, string> = {
  plex: 'http://192.168.1.10:32400',
  jellyfin: 'http://192.168.1.10:8096',
  emby: 'http://192.168.1.10:8096',
};

export function isMediaServerType(value: unknown): value is MediaServerType {
  return value === 'plex' || value === 'jellyfin' || value === 'emby';
}

export function isJellyfinLike(value: unknown): value is JellyfinLikeType {
  return value === 'jellyfin' || value === 'emby';
}

/** The name used for {media} in texts. Before a server is chosen, texts are written so they do not need it. */
export function mediaServerName(type: MediaServerType | null | undefined): string {
  return MEDIA_SERVER_NAMES[type || 'plex'];
}

/**
 * The id Guiderr keeps for an account on the media server: plex-123, jellyfin-<id>, emby-<id>.
 * Jellyfin ids are GUIDs that are written with and without dashes, so they are compared without.
 */
export function serverUserIdFor(type: MediaServerType, id: string | number): string {
  return `${type}-${String(id).replace(/-/g, '').toLowerCase()}`;
}
