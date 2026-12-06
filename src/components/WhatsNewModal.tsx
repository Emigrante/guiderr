import React, { useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import type { LanguageCode } from '../types';
import type { ChangelogSection } from '../changelog';
import { localeFor, type TranslationDict } from '../i18n/translations';
import { textLanguage } from '../i18n/languages';
import { RichText } from '../i18n/RichText';

interface WhatsNewModalProps {
  entries: ChangelogSection[];
  language: LanguageCode;
  t: TranslationDict;
  onClose: () => void;
}

/** "What's new" for the admin: shown once after an update, newest version first. */
export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({ entries, language, t, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const formatDate = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString(localeFor(language), { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-title"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-xl rounded-2xl border border-white/[0.1] bg-[#131924] shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-start gap-3 border-b border-white/[0.08] p-6 pb-4">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
          >
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <h2 id="whats-new-title" className="font-display text-xl font-bold text-white">
              {t.whatsNewTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">{t.whatsNewSubtitle}</p>
          </div>
        </div>

        <div className="space-y-6 overflow-y-auto p-6">
          {entries.map((entry) => (
            <section key={entry.version} className="space-y-3">
              <p className="text-xs font-semibold text-slate-300">
                <span className="font-mono">v{entry.version}</span>
                <span className="text-slate-500"> · {formatDate(entry.date)}</span>
              </p>
              <ul className="space-y-2.5">
                {(entry.items[textLanguage(language)] || entry.items.en).map((item, i) => (
                  <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-slate-300">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                      aria-hidden="true"
                    />
                    <span>
                      <RichText text={item} boldClassName="font-semibold text-white" />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex justify-end border-t border-white/[0.08] p-4">
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
          >
            {t.whatsNewClose}
          </button>
        </div>
      </div>
    </div>
  );
};
