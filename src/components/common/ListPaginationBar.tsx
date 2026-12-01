import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Pagination } from '@/components/ui/pagination';

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 200] as const;

export function slicePageItems<T>(
  items: T[],
  requestedPage: number,
  requestedPageSize: number,
  fallbackPageSize = 25
) {
  const pageSize = PAGE_SIZE_OPTIONS.includes(requestedPageSize as any)
    ? requestedPageSize
    : fallbackPageSize;
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safeInput = Number.isFinite(requestedPage) ? Math.floor(requestedPage) : 1;
  const page = Math.min(Math.max(1, safeInput), pageCount);
  const start = (page - 1) * pageSize;
  return {
    page,
    pageSize,
    pageCount,
    total,
    paginatedItems: items.slice(start, start + pageSize),
  };
}

export interface UsePaginationResult<T> {
  page: number;
  setPage: (nextPage: number) => void;
  pageSize: number;
  setPageSize: (nextSize: number) => void;
  pageCount: number;
  total: number;
  paginatedItems: T[];
}

/**
 * Reusable client pagination hook with per-module localStorage pageSize persistence.
 */
export function usePagination<T>(
  items: T[],
  storageKey: string,
  defaultPageSize = 25
): UsePaginationResult<T> {
  const [page, setPageState] = useState<number>(1);
  const [pageSize, setPageSizeState] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(`page_size_${storageKey}`);
      const parsed = raw ? parseInt(raw, 10) : NaN;
      if (Number.isFinite(parsed) && PAGE_SIZE_OPTIONS.includes(parsed as any)) {
        return parsed;
      }
    } catch {
      // ignore storage access issues
    }
    return defaultPageSize;
  });

  const computed = useMemo(
    () => slicePageItems(items, page, pageSize, defaultPageSize),
    [items, page, pageSize, defaultPageSize]
  );

  useEffect(() => {
    if (page !== computed.page) {
      setPageState(computed.page);
    }
  }, [page, computed.page]);

  const setPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.min(Math.max(1, Math.floor(nextPage)), computed.pageCount);
      setPageState(clamped);
    },
    [computed.pageCount]
  );

  const setPageSize = useCallback(
    (nextSize: number) => {
      const sanitized = PAGE_SIZE_OPTIONS.includes(nextSize as any) ? nextSize : defaultPageSize;
      setPageSizeState(sanitized);
      setPageState(1);
      try {
        localStorage.setItem(`page_size_${storageKey}`, String(sanitized));
      } catch {
        // ignore storage access issues
      }
    },
    [storageKey, defaultPageSize]
  );

  return {
    page: computed.page,
    setPage,
    pageSize: computed.pageSize,
    setPageSize,
    pageCount: computed.pageCount,
    total: computed.total,
    paginatedItems: computed.paginatedItems,
  };
}

export interface ListPaginationBarProps {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  entityLabel?: string;
}

/**
 * Consistent bottom pagination bar showing:
 * - "Showing X–Y of Z • Page P of N"
 * - "Rows per page" selector (10, 25, 50, 100, 200)
 * - Previous / page numbers / Next navigation
 */
export function ListPaginationBar({
  page,
  pageCount,
  total,
  pageSize,
  onPageChange,
  onPageSizeChange,
  entityLabel = 'records',
}: ListPaginationBarProps) {
  if (total === 0) return null;

  const from = Math.min((page - 1) * pageSize + 1, total);
  const to = Math.min(page * pageSize, total);

  return (
    <div
      data-testid="list-pagination-bar"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border rounded-xl px-4 py-2.5 shadow-2xs"
    >
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="tabular-nums">
          Showing <span className="font-semibold text-foreground">{from}–{to}</span> of{' '}
          <span className="font-semibold text-foreground">{total.toLocaleString()}</span> {entityLabel}
        </span>

        <span className="hidden sm:inline text-border">|</span>

        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted/60 text-foreground font-semibold tabular-nums">
          Page {page} of {pageCount}
        </span>

        <label className="inline-flex items-center gap-1.5 ml-auto sm:ml-0">
          <span className="text-muted-foreground whitespace-nowrap">Records per page:</span>
          <select
            aria-label="Records per page"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-7 rounded-lg border border-border bg-background px-2 text-xs font-semibold text-foreground focus:outline-hidden focus:ring-1 focus:ring-primary cursor-pointer"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Pagination
        page={page}
        pageCount={pageCount}
        onPageChange={onPageChange}
        label={`${entityLabel} pagination`}
      />
    </div>
  );
}
