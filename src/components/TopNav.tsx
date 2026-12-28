import React, { useState, useRef, useEffect } from 'react';
import { Bell, Globe, LogIn, LogOut, Shield, User as UserIcon } from 'lucide-react';
import type { AppNotification, BrandingConfig, LanguageCode, UserAccount } from '../types';
import { SUPPORTED_LANGUAGES, clockOptions, type TranslationDict } from '../i18n/translations';
import { quotaDisplay } from '../utils/quota';
import { BrandMark } from './BrandMark';
import { ScrollRow } from './ScrollRow';

export type ActiveView = 'guide' | 'upcoming' | 'discover' | 'requests' | 'userRequests' | 'admin';

interface TopNavProps {
  branding: BrandingConfig;
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  currentUser: UserAccount | null;
  /** Admin only: other users' wishes waiting for the admin (pending or failed), shown as a badge. */
  userRequestsWaiting: number;
  /** Language in effect right now. */
  language: LanguageCode;
  /** The user's own choice, or null when following the system language. */
  personalLanguage: LanguageCode | null;
  systemLanguage: LanguageCode;
  onChangeLanguage: (lang: LanguageCode | null) => void;
  notifications: AppNotification[];
  onMarkNotificationsRead: () => void;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  t: TranslationDict;
}

export const TopNav: React.FC<TopNavProps> = ({
  branding,
  activeView,
  onSelectView,
  currentUser,
  userRequestsWaiting,
  language,
  personalLanguage,
  systemLanguage,
  onChangeLanguage,
  notifications,
  onMarkNotificationsRead,
  onOpenAuthModal,
  onLogout,
  t,
}) => {
  const [langOpen, setLangOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeLang = SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES.find((l) => l.code === 'en')!;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setLangOpen(false);
        setNotifOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const systemLangLabel = SUPPORTED_LANGUAGES.find((l) => l.code === systemLanguage)?.label || systemLanguage;

  const isAdmin = currentUser?.role === 'admin';
  const navItems: Array<{ id: ActiveView; label: string; badge?: number }> = [
    { id: 'guide', label: t.navGuide },
    { id: 'upcoming', label: t.navUpcoming },
    { id: 'discover', label: t.navDiscover },
    { id: 'requests', label: t.navRequests },
    ...(isAdmin
      ? [
          { id: 'userRequests' as ActiveView, label: t.navUserRequests, badge: userRequestsWaiting },
          { id: 'admin' as ActiveView, label: t.navAdmin },
        ]
      : []),
  ];

  /** Count on a menu item, only when there is something waiting. */
  const navBadge = (count?: number) =>
    count ? (
      <span
        className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 align-[1px] font-mono text-[10px] font-bold tabular-nums"
        style={{ backgroundColor: 'var(--brand-primary)', color: 'var(--brand-contrast)' }}
        aria-label={t.userRequestsWaitingLabel.replace('{count}', String(count))}
      >
        {count}
      </span>
    ) : null;

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0B0F17]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark / custom uploaded logo */}
        <button
          type="button"
          onClick={() => onSelectView('guide')}
          className="flex min-w-0 items-center gap-2 sm:gap-3 text-left whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] rounded-lg py-1"
        >
          <BrandMark branding={branding} />
          <span className="font-display text-lg font-bold tracking-tight text-slate-100 truncate">
            {branding.appName}
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden xl:flex items-center gap-6" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {navBadge(item.badge)}
                {isActive && (
                  <span
                    className="absolute inset-x-0 -bottom-[17px] h-[2px]"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language, Notifications & Primary Plex Auth / Profile action */}
        <div ref={dropdownRef} className="relative flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Language selector: system default + personal override.
              On phones its list, and the notifications, line up with the right edge of the page, not the button. */}
          <div className="sm:relative">
            <button
              type="button"
              onClick={() => {
                setLangOpen((v) => !v);
                setNotifOpen(false);
                setMenuOpen(false);
              }}
              aria-label={t.languageLabel}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131924] px-3 text-xs font-medium text-slate-200 hover:border-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <span>{activeLang.shortLabel}</span>
            </button>
            {langOpen && (
              <div className="absolute right-0 mt-2 w-56 max-h-[70vh] overflow-y-auto rounded-xl border border-white/[0.1] bg-[#131924] py-1.5 shadow-2xl z-50">
                <button
                  type="button"
                  onClick={() => {
                    onChangeLanguage(null);
                    setLangOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-sm transition-colors cursor-pointer border-b border-white/[0.06] ${
                    personalLanguage === null
                      ? 'bg-white/[0.06] text-white font-medium'
                      : 'text-slate-300 hover:bg-white/[0.04]'
                  }`}
                >
                  <span>{t.languageSystemDefault}</span>
                  <span className="text-xs text-slate-400">{systemLangLabel}</span>
                </button>
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => {
                      onChangeLanguage(lang.code);
                      setLangOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                      personalLanguage === lang.code
                        ? 'bg-white/[0.06] text-white font-medium'
                        : 'text-slate-300 hover:bg-white/[0.04]'
                    }`}
                  >
                    <span>{lang.label}</span>
                    <span className="font-mono text-xs text-slate-400">{lang.shortLabel}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Notification Bell */}
          {currentUser && (
            <div className="sm:relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setLangOpen(false);
                  setMenuOpen(false);
                }}
                aria-label={t.notificationsTitle}
                className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.08] bg-[#131924] text-slate-300 hover:text-white hover:border-white/20 transition-colors cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span
                    className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold tabular-nums"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--brand-contrast)',
                    }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-white/[0.1] bg-[#131924] shadow-2xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
                    <span className="font-display text-sm font-semibold text-white">{t.notificationsTitle}</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkNotificationsRead}
                        className="text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: 'var(--brand-primary)' }}
                      >
                        {t.markAllRead}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.06]">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-slate-400">{t.noNotifications}</p>
                    ) : (
                      notifications.slice(0, 6).map((n) => (
                        <div key={n.id} className={`px-4 py-3 text-xs ${n.read ? 'opacity-65' : 'bg-white/[0.02]'}`}>
                          <p className="font-medium text-slate-100">{n.message}</p>
                          <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                            {new Date(n.createdAt).toLocaleString(undefined, clockOptions())}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* User / Plex Auth Action */}
          {currentUser ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen((v) => !v);
                  setLangOpen(false);
                  setNotifOpen(false);
                }}
                aria-label={currentUser.username}
                className="flex h-10 min-w-10 items-center justify-center gap-2 rounded-lg border border-white/[0.08] bg-[#131924] px-3 text-xs font-medium text-slate-100 hover:border-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentUser.role === 'admin' ? (
                  <Shield className="h-3.5 w-3.5" style={{ color: 'var(--brand-primary)' }} />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span className="hidden max-w-[110px] truncate sm:block">{currentUser.username}</span>
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-white/[0.1] bg-[#131924] p-3 shadow-2xl z-50">
                  <div className="border-b border-white/[0.08] pb-2.5 mb-2">
                    <p className="text-sm font-semibold text-white">{currentUser.username}</p>
                    <p className="text-xs text-slate-400 truncate">{currentUser.email}</p>
                    <p className="mt-1 text-xs text-slate-300">
                      {currentUser.role === 'admin' ? t.roleAdmin : t.roleUser} · {t.mediaAccessGranted}
                    </p>
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-300 pb-2.5 mb-2 border-b border-white/[0.08] tabular-nums">
                    {(['movie', 'series'] as const).map((type) => {
                      const q = quotaDisplay(currentUser, type, t);
                      return (
                        <div key={type} className="flex justify-between gap-3">
                          <span>{type === 'movie' ? t.quotaMoviesRemaining : t.quotaSeriesRemaining}</span>
                          <span className="text-right">
                            <span className="font-mono font-semibold text-white">{q.main}</span>
                            {q.tail && <span className="block text-[10px] text-slate-400">{q.tail}</span>}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAuthModal();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-200 hover:bg-white/[0.06] cursor-pointer"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>{t.mediaAuthTitle}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-red-400 hover:bg-red-500/10 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{t.signOut}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="flex h-10 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-contrast)',
              }}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{t.signInMedia}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab row inside the header on phones and tablets: the links only fit beside the logo on wide screens */}
      <ScrollRow activeId={activeView} className="xl:hidden border-t border-white/[0.06]" rowClassName="gap-5 px-4 sm:px-6 lg:px-8">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-active={isActive}
              onClick={() => onSelectView(item.id)}
              className={`py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive ? 'text-white' : 'border-transparent text-slate-400'
              }`}
              style={isActive ? { borderBottomColor: 'var(--brand-primary)' } : undefined}
            >
              {item.label}
              {navBadge(item.badge)}
            </button>
          );
        })}
      </ScrollRow>
    </header>
  );
};
