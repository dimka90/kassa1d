'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
  triggerLabel?: string;
  sublabel?: string;
  emblem?: string;
  emblemBg?: string;
  emblemFg?: string;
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
  searchPlaceholder?: string;
  searchable?: boolean;
  pill?: boolean;
  align?: 'left' | 'right';
  minMenuWidth?: number;
}

export function CustomSelect({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search…',
  searchable,
  pill = false,
  align = 'left',
  minMenuWidth = 220,
}: CustomSelectProps) {
  const instanceId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onOtherOpen = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail !== instanceId) setOpen(false);
    };
    window.addEventListener('kassa:select-open', onOtherOpen);
    return () => window.removeEventListener('kassa:select-open', onOtherOpen);
  }, [instanceId]);

  useEffect(() => {
    if (open) {
      window.dispatchEvent(new CustomEvent('kassa:select-open', { detail: instanceId }));
    }
  }, [open, instanceId]);

  const selected = useMemo(
    () => options.find((o) => o.value === value) || options[0] || null,
    [options, value]
  );

  const showSearch = searchable ?? options.length >= 6;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) =>
      `${o.label} ${o.sublabel || ''} ${o.rightTag || ''} ${o.searchText || ''}`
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
    const openUpward = spaceBelow < 248 && spaceAbove > spaceBelow;
    const width = Math.min(window.innerWidth - 24, Math.max(rect.width, minMenuWidth));
    const maxLeft = Math.max(12, window.innerWidth - width - 12);
    const left =
      align === 'right'
        ? Math.max(12, Math.min(maxLeft, rect.right - width))
        : Math.max(12, Math.min(maxLeft, rect.left));

    setMenuStyle({
      position: 'fixed',
      left,
      width,
      zIndex: 600,
      ...(openUpward
        ? { bottom: window.innerHeight - rect.top + 6 }
        : { top: rect.bottom + 6 }),
    });
  }, [align, minMenuWidth]);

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
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const onViewportChange = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updateMenuPosition();
    };

    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown, true);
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
        className={`kassa-select-trigger ${pill ? 'kassa-select-trigger--pill' : ''}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {selected?.emblem ? (
            <span
              className="kassa-select-emblem"
              style={
                selected.emblemBg
                  ? {
                      background: selected.emblemBg,
                      color: selected.emblemFg || 'var(--color-light)',
                      borderColor: 'transparent',
                    }
                  : undefined
              }
              aria-hidden="true"
            >
              {selected.emblem}
            </span>
          ) : null}

          <span
            className={`truncate font-semibold ${pill ? 'text-xs' : 'text-sm'}`}
            style={{ color: selected ? 'var(--color-ink)' : 'var(--color-muted)' }}
          >
            {selected ? (selected.triggerLabel ?? selected.label) : placeholder}
          </span>
        </div>

        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[var(--color-muted)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && menuStyle && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              role="listbox"
              aria-label={ariaLabel || placeholder}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={handleKeyDown}
              className="kassa-select-menu"
              style={menuStyle}
            >
              {showSearch ? (
                <div className="kassa-select-search">
                  <Search
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]"
                  />
                  <input
                    ref={searchRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="w-full min-w-0 bg-transparent text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none"
                  />
                  {query ? (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="text-[var(--color-muted)] cursor-pointer hover:text-[var(--color-ink)]"
                    >
                      <X aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div className="kassa-select-list space-y-0.5">
                {filtered.length === 0 ? (
                  <div className="px-3 py-5 text-center text-xs text-[var(--color-muted)]">
                    No matching option
                  </div>
                ) : (
                  filtered.map((opt, idx) => {
                    const isSelected = opt.value === value;
                    const isActive = idx === activeIdx;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-active={isActive ? 'true' : undefined}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => choose(opt.value)}
                        className="kassa-select-option"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          {opt.emblem ? (
                            <span
                              className="kassa-select-emblem"
                              style={
                                opt.emblemBg
                                  ? {
                                      background: opt.emblemBg,
                                      color: opt.emblemFg || 'var(--color-light)',
                                      borderColor: 'transparent',
                                    }
                                  : undefined
                              }
                              aria-hidden="true"
                            >
                              {opt.emblem}
                            </span>
                          ) : null}

                          <div className="min-w-0 flex-1">
                            <p
                              className={`truncate text-sm ${
                                isSelected ? 'font-semibold text-[var(--color-ink)]' : 'font-medium'
                              }`}
                            >
                              {opt.label}
                            </p>
                            {opt.sublabel ? (
                              <p className="truncate text-xs text-[var(--color-muted)]">
                                {opt.sublabel}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {opt.rightTag ? (
                            <span className="font-mono text-xs text-[var(--color-muted)]">
                              {opt.rightTag}
                            </span>
                          ) : null}
                          {isSelected ? (
                            <Check
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink)]"
                            />
                          ) : null}
                        </div>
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
