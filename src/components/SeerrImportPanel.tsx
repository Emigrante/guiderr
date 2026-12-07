import React, { useState } from 'react';
import { ChevronDown, Download, Loader2, UserPlus } from 'lucide-react';
import type { SeerrImportResult, SeerrUserPreview } from '../types';
import { fill, type TranslationDict } from '../i18n/translations';
import { RichText } from '../i18n/RichText';

/** Host and port of an address, also when it is typed without http://. */
const hostOf = (address: string): string => {
  const text = address.trim();
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `http://${text}`).host.toLowerCase();
  } catch {
    return text.toLowerCase();
  }
};

const inputClass =
  'h-10 w-full rounded-lg border border-white/[0.1] bg-[#0B0F17] px-3 text-sm text-white font-mono focus:border-[var(--brand-primary)] focus:outline-none';

/**
 * Admin panel card that imports users and their earlier requests from Seerr (Overseerr / Jellyseerr).
 * The Seerr address and API key only live in this form; the server does not save them.
 */
export const SeerrImportPanel: React.FC<{
  t: TranslationDict;
  requestHeaders: () => Record<string, string>;
  notify: (text: string, ok?: boolean) => void;
  /** Reloads users and wishes after an import. */
  onImported: () => Promise<void>;
}> = ({ t, requestHeaders, notify, onImported }) => {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [users, setUsers] = useState<SeerrUserPreview[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Where Guiderr found Seerr, when that is not the typed address. */
  const [foundAt, setFoundAt] = useState<string | null>(null);

  const post = async <T,>(path: string, body: Record<string, unknown>): Promise<T> => {
    const res = await fetch(path, {
      method: 'POST',
      headers: { ...requestHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, apiKey, ...body }),
    });
    let data: T & { error?: string };
    try {
      data = (await res.json()) as T & { error?: string };
    } catch {
      // Not JSON: a proxy page or an older Guiderr without this function.
      throw new Error(fill(t.errorNotGuiderr, { status: res.status }));
    }
    if (!res.ok) throw new Error(data.error || t.errorGeneric);
    return data;
  };

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await post<{ users: SeerrUserPreview[]; address?: string | null }>('/api/admin/import/seerr/users', {});
      setUsers(data.users);
      setFoundAt(data.address && hostOf(data.address) !== hostOf(url) ? data.address : null);
      // Plex users that still have something to import are chosen from the start.
      setSelected(new Set(data.users.filter((u) => u.serverUser && u.importedCount < u.requestCount).map((u) => u.seerrId)));
    } catch (err) {
      setUsers(null);
      setFoundAt(null);
      setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  const runImport = async () => {
    setImporting(true);
    setError(null);
    try {
      const result = await post<SeerrImportResult>('/api/admin/import/seerr', { userIds: [...selected] });
      notify(
        fill(t.seerrDone, {
          created: result.usersCreated,
          linked: result.usersLinked,
          requests: result.requestsImported,
          skipped: result.requestsSkipped,
        })
      );
      await onImported();
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorGeneric);
    } finally {
      setImporting(false);
    }
  };

  const selectable = (users || []).filter((u) => u.serverUser);
  const allSelected = selectable.length > 0 && selectable.every((u) => selected.has(u.seerrId));
  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#131924]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-white">
          <Download className="h-4 w-4" style={{ color: 'var(--brand-primary)' }} />
          {t.seerrTitle}
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-white/[0.06] px-5 pb-5 pt-4">
          <p className="text-xs text-slate-400">
            <RichText text={t.seerrDesc} />
          </p>

          <form
            className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void loadUsers();
            }}
          >
            <label className="block text-xs font-medium text-slate-300">
              {t.seerrUrl}
              <input
                className={`${inputClass} mt-1.5`}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="http://overseerr:5055"
                autoComplete="off"
              />
            </label>
            <label className="block text-xs font-medium text-slate-300">
              {t.seerrApiKey}
              <input
                className={`${inputClass} mt-1.5`}
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={t.seerrApiKeyPlaceholder}
                autoComplete="off"
              />
            </label>
            <button
              type="submit"
              disabled={loading || importing || !url.trim() || !apiKey.trim()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-[#0B0F17] px-4 text-xs font-semibold text-white hover:border-white/25 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t.seerrFetchUsers}
            </button>
          </form>

          {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}

          {foundAt && (
            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {fill(t.seerrFoundAt, { address: foundAt })}
            </p>
          )}

          {users && users.length === 0 && <p className="text-sm text-slate-400">{t.seerrNoUsers}</p>}

          {users && users.length > 0 && (
            <div className="space-y-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(selectable.map((u) => u.seerrId)))}
                  className="h-4 w-4 accent-[var(--brand-primary)]"
                />
                {t.seerrSelectAll}
              </label>

              <div className="max-h-[420px] overflow-y-auto rounded-lg border border-white/[0.06] divide-y divide-white/[0.06]">
                {users.map((u) => (
                  <label
                    key={u.seerrId}
                    className={`flex items-center gap-3 px-3 py-2.5 ${u.serverUser ? 'cursor-pointer hover:bg-white/[0.03]' : 'opacity-50'}`}
                  >
                    <input
                      type="checkbox"
                      disabled={!u.serverUser}
                      checked={selected.has(u.seerrId)}
                      onChange={() => toggle(u.seerrId)}
                      className="h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-white">{u.username}</p>
                      <p className="truncate text-xs text-slate-400">{u.email || t.adminNoEmail}</p>
                    </div>
                    <div className="hidden sm:flex flex-col items-end gap-0.5 text-right text-xs shrink-0">
                      <span className="font-mono tabular-nums text-slate-300">
                        {fill(t.seerrRequests, { count: u.requestCount })}
                        {u.importedCount > 0 && (
                          <span className="text-slate-500"> · {fill(t.seerrAlreadyImported, { count: u.importedCount })}</span>
                        )}
                      </span>
                      <span className="text-slate-500">
                        {!u.serverUser
                          ? t.seerrNotServerUser
                          : u.existingUsername
                          ? fill(t.seerrExisting, { name: u.existingUsername })
                          : t.seerrNew}
                      </span>
                    </div>
                  </label>
                ))}
              </div>

              <p className="text-xs text-slate-500">{fill(t.seerrNote, { tab: t.tabSettings })}</p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={importing || selected.size === 0}
                  onClick={() => void runImport()}
                  className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
                >
                  {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  {fill(t.seerrImportSelected, { count: selected.size })}
                </button>
                {importing && <span className="text-xs text-slate-400">{t.seerrImporting}</span>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
