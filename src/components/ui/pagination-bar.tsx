'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
  compact?: boolean;
  label?: string;
}

export function PaginationBar({
  page,
  pageSize,
  totalItems,
  onPageChange,
  compact = false,
  label = 'items',
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems === 0 || totalPages <= 1) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <nav
      aria-label={`Pagination for ${label}`}
      className={`flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-rule)] text-xs text-[var(--color-muted)] ${
        compact ? 'px-3 py-2' : 'mt-4 pt-4'
      }`}
    >
      <span className="font-mono-fig">
        {start} to {end} of {totalItems} {label}
      </span>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Previous page"
          className="btn btn--quiet"
        >
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          Prev
        </button>

        <span className="font-mono-fig px-2 text-[var(--color-ink-2)]">
          {safePage} / {totalPages}
        </span>

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Next page"
          className="btn btn--quiet"
        >
          Next
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}
