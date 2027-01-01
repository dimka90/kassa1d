'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
  triggerLabel?: string;
  sublabel?: string;
  badge?: string;
  rightTag?: string;
  searchText?: string;
}

interface CustomSelectProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (nextValue: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  searchable?: boolean;
  minHeight?: number;
  align?: 'left' | 'right';
  menuWidthClass?: string;
}

export function CustomSelect({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  searchable,
  minHeight = 48,
  align = 'left',
  menuWidthClass,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) || options[0] || null,
    [options, value]
  );

  const showSearch = searchable ?? options.length >= 6;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) =>
      `${o.label} ${o.sublabel || ''} ${o.badge || ''} ${o.rightTag || ''} ${o.searchText || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const idx = filtered.findIndex((o) => o.value === value);
    setActiveIdx(idx >= 0 ? idx : 0);
  }, [open, filtered, value]);

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const openUpward = spaceBelow < 240 && spaceAbove > spaceBelow;
    const width = Math.max(rect.width, 200);
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const left =
      align === 'right'
        ? Math.max(8, Math.min(maxLeft, rect.right - width))
        : Math.max(8, Math.min(maxLeft, rect.left));

    setMenuStyle({
      position: 'fixed',
      left,
      width: menuWidthClass ? undefined : rect.width,
      minWidth: menuWidthClass ? width : undefined,
      zIndex: 600,
      ...(openUpward
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
    });
  }, [align, menuWidthClass]);

  useEffect(() => {
    if (!open) {
      setMenuStyle(null);
      return;
    }
    updateMenuPosition();
    const raf = window.requestAnimationFrame(() => {
      updateMenuPosition();
      if (showSearch) searchRef.current?.focus();
    });
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onViewportChange = () => updateMenuPosition();
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, showSearch, updateMenuPosition]);

  function choose(nextVal: string) {
    onChange(nextVal);
    setOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (!filtered.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIdx];
      if (target) choose(target.value);
    }
  }

  return (
    <div ref={rootRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        className="flex w-full items-center justify-between gap-3 border border-[var(--color-muted)] bg-[var(--color-paper)] px-4 py-2 text-left text-[var(--color-ink)] cursor-pointer hover:border-[var(--color-ink)]"
        style={{ minHeight }}
      >
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-[var(--color-ink)]">
            {selected ? (selected.triggerLabel ?? selected.label) : placeholder}
          </div>
          {selected?.sublabel ? (
            <div className="truncate text-xs text-[var(--color-muted)]">{selected.sublabel}</div>
          ) : null}
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[var(--color-muted)] ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && menuStyle && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              role="listbox"
              aria-label={ariaLabel || placeholder}
              onKeyDown={handleKeyDown}
              className={`border border-[var(--color-ink)] bg-[var(--color-paper)] ${menuWidthClass || ''}`}
              style={menuStyle}
            >
              {showSearch ? (
                <div className="flex items-center gap-2 border-b border-[var(--color-rule)] px-3 py-2">
                  <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                  <input
                    ref={searchRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter options…"
                    className="w-full min-w-0 bg-transparent text-sm text-[var(--color-ink)] outline-none"
                  />
                  {query ? (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear filter"
                      className="cursor-pointer text-[var(--color-muted)]"
                    >
                      <X aria-hidden="true" className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div className="max-h-64 overflow-y-auto">
                {filtered.length === 0 ? (
                  <div className="px-4 py-4 text-center text-xs text-[var(--color-muted)]">
                    No matching option
                  </div>
                ) : (
                  filtered.map((opt, idx) => {
                    const isSelected = opt.value === value;
                    const isHighlighted = idx === activeIdx;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => choose(opt.value)}
                        className={`flex w-full items-center justify-between gap-3 border-b border-[var(--color-rule)] px-4 py-3 text-left cursor-pointer last:border-b-0 ${
                          isSelected || isHighlighted ? 'bg-[var(--color-paper-2)]' : 'bg-transparent'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm text-[var(--color-ink)]">
                            {opt.label}
                          </div>
                          {opt.sublabel ? (
                            <div className="truncate text-xs text-[var(--color-muted)]">
                              {opt.sublabel}
                            </div>
                          ) : null}
                        </div>
                        {isSelected ? (
                          <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--color-ink)]" />
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
