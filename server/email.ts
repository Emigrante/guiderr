import nodemailer from 'nodemailer';
import type { EmailEvent, EmailSettingsView, MediaRequest, UserAccount } from '../src/types.ts';
import {
  COVER_TOKEN,
  EMAIL_EVENT_IDS,
  LOGO_TOKEN,
  emailEventLabel,
  emailWords,
  episodeCount,
  formatEmailDate,
  formatEmailDateTime,
  quoted,
  renderTemplate,
  textToHtml,
  textWithoutImages,
  usesMacro,
} from '../src/utils/emailTemplate.ts';
import { arrEpisodes, serviceFor } from './arr.ts';
import { decryptSecret, encryptSecret, maskSecret } from './crypto.ts';
import { systemLang, tr } from './i18n.ts';
import { awaitMediaLink, mediaLinkFor } from './mediaLinks.ts';
import { quotaText } from './quota.ts';
import { appendLog, isEndpointReady, saveStore, type StoredDatabase, type StoredEmailSettings } from './store.ts';
import { getDetails, isTmdbReady } from './tmdb.ts';

export function toPublicEmail(db: StoredDatabase): EmailSettingsView {
  const e = db.email;
  return {
    enabled: e.enabled,
    provider: e.provider,
    host: e.host,
    port: e.port,
    security: e.security,
    username: e.username,
    hasPassword: Boolean(decryptSecret(e.passwordEncrypted)),
    maskedPassword: maskSecret(e.passwordEncrypted, true),
    fromName: e.fromName,
    fromAddress: e.fromAddress,
    adminRecipients: e.adminRecipients,
    publicUrl: e.publicUrl,
    templates: e.templates,
  };
}

type EmailPatch = Partial<Omit<EmailSettingsView, 'hasPassword' | 'maskedPassword'>> & { password?: string };

/** Returns the settings with the patch from the admin form applied (does not save). */
export function applyEmailPatch(current: StoredEmailSettings, body: unknown): StoredEmailSettings {
  const p = (body || {}) as EmailPatch;
  const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v.trim() : fallback);
  const next: StoredEmailSettings = {
    ...current,
    templates: { ...current.templates },
    enabled: typeof p.enabled === 'boolean' ? p.enabled : current.enabled,
    provider: p.provider === 'smtp' || p.provider === 'gmail' ? p.provider : current.provider,
    host: str(p.host, current.host),
    port: p.port !== undefined && Number.isFinite(Number(p.port)) ? Math.round(Number(p.port)) : current.port,
    security: p.security === 'ssl' || p.security === 'starttls' || p.security === 'none' ? p.security : current.security,
    username: str(p.username, current.username),
    fromName: str(p.fromName, current.fromName),
    fromAddress: str(p.fromAddress, current.fromAddress),
    adminRecipients: str(p.adminRecipients, current.adminRecipients),
    publicUrl: str(p.publicUrl, current.publicUrl).replace(/\/+$/, ''),
  };
  if (typeof p.password === 'string' && p.password.trim() !== '') {
    // Gmail shows app passwords in groups of four ("abcd efgh ..."); spaces are not part of it.
    const pw = next.provider === 'gmail' ? p.password.replace(/\s+/g, '') : p.password;
    next.passwordEncrypted = encryptSecret(pw);
  }
  if (p.templates && typeof p.templates === 'object') {
    for (const ev of EMAIL_EVENT_IDS) {
      const t = p.templates[ev];
      if (!t) continue;
      next.templates[ev] = {
        enabled: typeof t.enabled === 'boolean' ? t.enabled : current.templates[ev].enabled,
        subject: typeof t.subject === 'string' ? t.subject : current.templates[ev].subject,
        body: typeof t.body === 'string' ? t.body : current.templates[ev].body,
      };
    }
  }
  return next;
}

function createTransport(e: StoredEmailSettings) {
  const auth = e.username ? { user: e.username, pass: decryptSecret(e.passwordEncrypted) } : undefined;
  if (e.provider === 'gmail') {
    return nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth });
  }
  return nodemailer.createTransport({
    host: e.host,
    port: e.port,
    secure: e.security === 'ssl',
    requireTLS: e.security === 'starttls',
    ignoreTLS: e.security === 'none',
    auth,
  });
}

function fromHeader(e: StoredEmailSettings): string {
  const address = e.fromAddress || e.username;
  return e.fromName ? `"${e.fromName.replace(/"/g, '')}" <${address}>` : address;
}

function checkConfigured(db: StoredDatabase, e: StoredEmailSettings): string | null {
  const lang = systemLang(db);
  if (e.provider === 'gmail') {
    if (!e.username) return tr(lang, 'gmailAddressMissing');
    if (!decryptSecret(e.passwordEncrypted)) return tr(lang, 'appPasswordMissing');
  } else {
    if (!e.host) return tr(lang, 'smtpServerMissing');
    if (!e.fromAddress && !e.username) return tr(lang, 'senderMissing');
  }
  return null;
}

/**
 * The text of an error. When a server has several addresses (IPv4 and IPv6) and none of them answers, Node gives
 * one error with an empty message and the real ones in `errors`.
 */
function errorText(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  if (err.message) return err.message;
  const causes = err instanceof AggregateError ? err.errors.map(errorText) : [];
  return [...new Set(causes)].join('; ') || (err as { code?: string }).code || err.name;
}

/** Turns nodemailer errors into something an admin can act on. */
function explainError(db: StoredDatabase, err: unknown, e: StoredEmailSettings): string {
  const lang = systemLang(db);
  const message = errorText(err);
  // Checked first: the message may hold an IP address, which could contain the 535 looked for below.
  if (/ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|Connection timeout/i.test(message)) {
    return tr(lang, 'smtpUnreachable', { message });
  }
  if (/Invalid login|Username and Password not accepted|535/i.test(message)) {
    return e.provider === 'gmail' ? tr(lang, 'gmailRejected') : tr(lang, 'smtpLoginRejected', { message });
  }
  if (/wrong version number|SSL routines/i.test(message)) return tr(lang, 'smtpWrongSecurity');
  return message;
}

const LOGO_CID = 'logo@guiderr';
const COVER_CID = 'cover@guiderr';

/** Logo for the <logo> macro: the e-mail logo, else the main logo unless it is SVG (not shown by mail clients). */
export function emailLogo(db: StoredDatabase): string | null {
  if (db.branding.emailLogoDataUrl) return db.branding.emailLogoDataUrl;
  const main = db.branding.logoDataUrl;
  return main && !main.startsWith('data:image/svg') ? main : null;
}

/**
 * Downloads the poster for <cover> so it can be attached to the e-mail. Mail clients often block images
 * from other sites, but show attached ones. Returns null when there is no poster or it cannot be fetched,
 * so the e-mail is still sent, just without the cover.
 */
async function fetchCover(url: string | null | undefined): Promise<{ content: Buffer; contentType: string } | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.startsWith('image/')) return null;
    const content = Buffer.from(await res.arrayBuffer());
    return content.length > 0 && content.length < 5_000_000 ? { content, contentType } : null;
  } catch {
    return null;
  }
}

/**
 * Sends an e-mail. `text` may contain the image tokens from <logo> and <cover>; they become attached images
 * in the HTML part and are left out of the plain-text part. The logo comes from the branding settings,
 * the cover from `images.cover` (a poster URL).
 */
export async function sendEmail(
  db: StoredDatabase,
  settings: StoredEmailSettings,
  to: string[],
  subject: string,
  text: string,
  images: { cover?: string | null } = {}
): Promise<void> {
  const problem = checkConfigured(db, settings);
  if (problem) throw new Error(problem);
  if (to.length === 0) throw new Error(tr(systemLang(db), 'noRecipient'));
  // Images are attached and referenced by Content-ID; webmail blocks data: URLs in <img>.
  const logo = text.includes(LOGO_TOKEN) ? emailLogo(db) : null;
  const cover = text.includes(COVER_TOKEN) ? await fetchCover(images.cover) : null;
  const attachments: Array<{ filename: string; cid: string; path?: string; content?: Buffer; contentType?: string }> = [];
  if (logo) attachments.push({ filename: 'logo', path: logo, cid: LOGO_CID });
  if (cover) attachments.push({ filename: 'cover', content: cover.content, contentType: cover.contentType, cid: COVER_CID });
  try {
    await createTransport(settings).sendMail({
      from: fromHeader(settings),
      to: to.join(', '),
      subject: textWithoutImages(subject),
      text: textWithoutImages(text),
      html: textToHtml(text, { logo: logo ? `cid:${LOGO_CID}` : undefined, cover: cover ? `cid:${COVER_CID}` : undefined }),
      attachments,
    });
  } catch (err) {
    throw new Error(explainError(db, err, settings));
  }
}

function adminRecipients(db: StoredDatabase): string[] {
  const configured = db.email.adminRecipients
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.includes('@'));
  if (configured.length) return configured;
  return db.users.filter((u) => u.role === 'admin' && u.email).map((u) => u.email);
}

// --- Macro values -----------------------------------------------------------

const code = (s: number, e: number) => `S${String(s).padStart(2, '0')}E${String(e).padStart(2, '0')}`;
/** Calendar day in the server's time zone (TZ), not UTC, so a release just after midnight counts as that day. */
const dayOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/**
 * Episode information for a series wish: what is on the server, and the next episode that has not
 * aired yet. The next episode is left out when everything has aired, or when the rest of the season
 * comes out on the same day as what is already there (a whole season released at once).
 */
async function seriesEpisodeInfo(db: StoredDatabase, req: MediaRequest) {
  const service = serviceFor('sonarr', req.is4k);
  if (!req.arrId || !isEndpointReady(db.integrations[service])) return {};
  const lang = systemLang(db);
  const all = await arrEpisodes(db, service, req.arrId);
  const seasons = req.requestedSeasons?.length ? req.requestedSeasons : [...new Set(all.map((e) => e.seasonNumber))].filter((n) => n > 0);
  const episodes = all.filter((e) => seasons.includes(e.seasonNumber)).sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);

  const withFile = episodes.filter((e) => e.hasFile);
  const bySeason = new Map<number, number[]>();
  for (const e of withFile) bySeason.set(e.seasonNumber, [...(bySeason.get(e.seasonNumber) || []), e.episodeNumber]);
  const available = [...bySeason.entries()]
    .map(([s, eps]) => {
      const first = Math.min(...eps);
      const last = Math.max(...eps);
      const range = first === last ? code(s, first) : `${code(s, first)}–${code(s, last)}`;
      return `${range} (${episodeCount(lang, eps.length)})`;
    })
    .join(', ');

  const now = new Date().toISOString();
  const aired = episodes.filter((e) => e.airDateUtc && e.airDateUtc <= now);
  const next = episodes.find((e) => e.airDateUtc && e.airDateUtc > now);
  const lastAiredDay = aired.length ? dayOf(aired[aired.length - 1].airDateUtc!) : null;
  const showNext = next && dayOf(next.airDateUtc!) !== lastAiredDay;

  return {
    available_episodes: available,
    next_episode: showNext ? `${code(next.seasonNumber, next.episodeNumber)}${next.title ? ` ${quoted(lang, next.title)}` : ''}` : '',
    next_episode_title: showNext ? next.title || '' : '',
    next_episode_time: showNext ? formatEmailDateTime(lang, next.airDateUtc, db.settings.timeFormat === '12h') : '',
  };
}

/**
 * Values for the macros, keyed by English macro name (Norwegian names are mapped by renderTemplate). The link to the
 * title on the media server is only looked up when the template's text uses it, and for a title that has just arrived
 * it may wait a few minutes for the media server to find the file (see awaitMediaLink).
 */
export async function requestMacroValues(
  db: StoredDatabase,
  req: MediaRequest,
  template = '',
  waitForMediaLink = false
): Promise<Record<string, string>> {
  const lang = systemLang(db);
  const words = emailWords(lang);
  const hour12 = db.settings.timeFormat === '12h';
  const user = db.users.find((u) => u.id === req.userId);
  const values: Record<string, string> = {
    logo: emailLogo(db) ? LOGO_TOKEN : '',
    username: req.username,
    email: user?.email || '',
    title: req.mediaTitle,
    type: req.mediaType === 'movie' ? words.movie : words.series,
    year: String(req.year || ''),
    seasons: req.mediaType === 'series' ? (req.requestedSeasons || []).join(', ') : '',
    // A regret's reason when the user regrets the wish, else the reason the admin declined it (or declined it in 4K).
    reason: req.regret
      ? req.regret.reason || ''
      : req.status === 'declined'
        ? req.declineReason || ''
        : req.declined4k?.reason || '',
    answer: req.regret?.answer || '',
    quality: req.is4k ? '4K' : words.standard,
    status: words.status[req.status],
    requested_date: formatEmailDateTime(lang, req.createdAt, hour12),
    approved_date: formatEmailDateTime(lang, req.approvedAt, hour12),
    available_date: formatEmailDateTime(lang, req.availableAt, hour12),
    quota_left: user ? quotaText(db, user, req.mediaType) : '',
    pending_requests: String(db.requests.filter((r) => r.status === 'pending').length),
    server_name: db.branding.serverName || 'Plex',
    app_name: db.branding.appName,
    link: db.email.publicUrl,
    tmdb_link: `https://www.themoviedb.org/${req.mediaType === 'movie' ? 'movie' : 'tv'}/${req.tmdbId}`,
    poster_url: req.posterUrl || '',
  };

  if (isTmdbReady(db) && req.tmdbId) {
    try {
      const d = await getDetails(db, req.mediaType, req.tmdbId, lang);
      values.title = d.title || values.title;
      values.original_title = d.originalTitle || '';
      values.overview = d.overview || '';
      values.genres = d.genres.join(', ');
      values.poster_url = d.posterUrl || values.poster_url;
      values.release_date = formatEmailDate(lang, d.releaseDate);
    } catch {
      // keep what the request itself knows
    }
  }
  if (req.mediaType === 'series') {
    try {
      Object.assign(values, await seriesEpisodeInfo(db, req));
    } catch {
      // Sonarr unreachable: leave episode info empty
    }
  }
  // <cover> is the poster; empty (and left out) when the title has no poster on the web.
  values.cover = /^https?:\/\//i.test(values.poster_url) ? COVER_TOKEN : '';
  values.media_link = '';
  if (usesMacro(template, 'media_link')) {
    const title = { type: req.mediaType, tmdbId: req.tmdbId, tvdbId: req.tvdbId };
    values.media_link = await (waitForMediaLink ? awaitMediaLink(db, title) : mediaLinkFor(db, title)).catch(() => '');
  }
  return values;
}

/** Sends the e-mail for a wish event, if e-mail and that template are switched on. Never throws. */
export async function sendRequestEmail(db: StoredDatabase, event: EmailEvent, req: MediaRequest): Promise<void> {
  const settings = db.email;
  const template = settings.templates[event];
  const lang = systemLang(db);
  // Say why nothing was sent, so it can be seen under Admin → System log.
  const label = emailEventLabel(event, lang);
  const title = req.mediaTitle;
  if (!settings.enabled || !template?.enabled) {
    appendLog(db, 'info', 'email', tr(lang, settings.enabled ? 'logEmailTemplateOff' : 'logEmailDisabled', { label, title }));
    saveStore(db);
    return;
  }

  let to: string[];
  if (event === 'request_created' || event === 'regret_created') {
    to = adminRecipients(db);
  } else {
    const user: UserAccount | undefined = db.users.find((u) => u.id === req.userId);
    to = user?.email ? [user.email] : [];
  }
  if (to.length === 0) {
    appendLog(db, 'warn', 'email', tr(lang, 'logEmailNoAddress', { label, title }));
    saveStore(db);
    return;
  }

  try {
    const values = await requestMacroValues(db, req, `${template.subject}\n${template.body}`, event === 'request_available');
    const subject = renderTemplate(template.subject, values).replace(/\s+/g, ' ');
    await sendEmail(db, settings, to, subject, renderTemplate(template.body, values), { cover: values.poster_url });
    appendLog(db, 'info', 'email', tr(lang, 'logEmailSent', { label, to: to.join(', '), title }));
  } catch (err) {
    appendLog(db, 'error', 'email', tr(lang, 'logEmailFailed', { label, message: err instanceof Error ? err.message : String(err) }));
  }
  saveStore(db);
}
