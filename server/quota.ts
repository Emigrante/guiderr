import type { MediaType, QuotaPeriod, QuotaSetting, RequestPermissions, UserAccount } from '../src/types.ts';
import type { StoredDatabase } from './store.ts';
import { emailWords, quotaPhrase } from '../src/utils/emailTemplate.ts';

/** Start of the current calendar period (server local time; set TZ in Docker). */
export function periodStart(period: QuotaPeriod, now = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week') {
    const weekday = (d.getDay() + 6) % 7; // Monday = 0
    d.setDate(d.getDate() - weekday);
  } else if (period === 'month') {
    d.setDate(1);
  } else if (period === 'year') {
    d.setMonth(0, 1);
  }
  return d;
}

export function quotaFor(user: UserAccount, type: MediaType): QuotaSetting {
  return type === 'movie' ? user.movieQuota : user.tvQuota;
}

/** Wishes of this type sent in the current period. Declined/failed wishes and wishes imported from Seerr do not count. */
export function quotaUsed(db: StoredDatabase, user: UserAccount, type: MediaType): number {
  const since = periodStart(quotaFor(user, type).period).toISOString();
  return db.requests.filter(
    (r) =>
      r.userId === user.id &&
      r.mediaType === type &&
      !r.seerrId &&
      r.status !== 'declined' &&
      r.status !== 'failed' &&
      r.createdAt >= since
  ).length;
}

/** Remaining wishes in the period, or Infinity when unlimited. */
export function quotaRemaining(db: StoredDatabase, user: UserAccount, type: MediaType): number {
  const q = quotaFor(user, type);
  if (q.unlimited) return Infinity;
  return Math.max(0, q.limit - quotaUsed(db, user, type));
}

export function canRequest(user: UserAccount, type: MediaType, is4k: boolean): boolean {
  const key: keyof RequestPermissions = type === 'movie' ? (is4k ? 'movie4k' : 'movie') : is4k ? 'series4k' : 'series';
  return Boolean(user.permissions?.[key]);
}

/** The user as sent to the browser, with usage for the current period filled in. */
export function publicUser(db: StoredDatabase, user: UserAccount): UserAccount {
  return {
    ...user,
    movieQuotaUsed: quotaUsed(db, user, 'movie'),
    tvQuotaUsed: quotaUsed(db, user, 'series'),
    isOwner: Boolean(db.ownerUserId) && user.serverUserId === db.ownerUserId,
  };
}

/** Text used in e-mails in the system language, e.g. "2 of 3 per month" or "unlimited". */
export function quotaText(db: StoredDatabase, user: UserAccount, type: MediaType): string {
  const lang = db.settings.defaultLanguage;
  const q = quotaFor(user, type);
  if (q.unlimited) return emailWords(lang).unlimited;
  return quotaPhrase(lang, quotaRemaining(db, user, type), q.limit, q.period);
}

const PERIODS: QuotaPeriod[] = ['day', 'week', 'month', 'year'];

/** Validates a (partial) quota from the admin panel and merges it into `base`. */
export function mergeQuota(base: QuotaSetting, patch: unknown): QuotaSetting {
  const p = (patch || {}) as Partial<QuotaSetting>;
  return {
    limit: p.limit !== undefined ? Math.max(0, Math.min(1000, Math.round(Number(p.limit) || 0))) : base.limit,
    period: p.period && PERIODS.includes(p.period) ? p.period : base.period,
    unlimited: typeof p.unlimited === 'boolean' ? p.unlimited : base.unlimited,
  };
}

export function mergePermissions(base: RequestPermissions, patch: unknown): RequestPermissions {
  const p = (patch || {}) as Partial<RequestPermissions>;
  const pick = (k: keyof RequestPermissions) => (typeof p[k] === 'boolean' ? p[k]! : base[k]);
  return { movie: pick('movie'), movie4k: pick('movie4k'), series: pick('series'), series4k: pick('series4k') };
}
