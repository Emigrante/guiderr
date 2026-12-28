import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * A row of tabs that can be wider than the screen. An arrow on each side shows that there is more, and the
 * selected tab (the one with data-active) is scrolled into view.
 */
export const ScrollRow: React.FC<{
  className?: string;
  rowClassName: string;
  /** The selected tab. */
  activeId: string;
  children: React.ReactNode;
}> = ({ className = '', rowClassName, activeId, children }) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    const left = row.scrollLeft > 4;
    const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 4;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  }, []);

  // After every render: the tabs change with the role, the language and the badges.
  useEffect(measure);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [measure]);

  useEffect(() => {
    const row = rowRef.current;
    const tab = row?.querySelector<HTMLElement>('[data-active="true"]');
    if (!row || !tab) return;
    const offset = tab.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollTo({ left: row.scrollLeft + offset - (row.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  }, [activeId]);

  // Only a help for the eye and the finger: with a keyboard or screen reader every tab is reached directly.
  const arrow = (side: 'left' | 'right') => (
    <button
      type="button"
      aria-hidden="true"
      tabIndex={-1}
      onClick={() => {
        const row = rowRef.current;
        row?.scrollBy({ left: (side === 'left' ? -0.7 : 0.7) * row.clientWidth, behavior: 'smooth' });
      }}
      className={`absolute inset-y-0 flex w-12 items-center text-slate-200 cursor-pointer from-[#0B0F17] from-50% to-transparent ${
        side === 'left' ? 'left-0 justify-start bg-gradient-to-r pl-1' : 'right-0 justify-end bg-gradient-to-l pr-1'
      }`}
    >
      {side === 'left' ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
    </button>
  );

  return (
    <div className={`relative ${className}`}>
      <div ref={rowRef} onScroll={measure} className={`flex overflow-x-auto ${rowClassName}`}>
        {children}
      </div>
      {more.left && arrow('left')}
      {more.right && arrow('right')}
    </div>
  );
};
