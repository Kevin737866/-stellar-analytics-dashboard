/**
 * Pagination component with cursor-based pagination support
 *
 * Features:
 * - Page size selection
 * - Page navigation (prev/next, page numbers)
 * - Infinite scroll option
 * - Reusable for any cursor-based paginated data
 */
import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

export interface PageInfo {
  hasNextPage: boolean;
  hasPreviousPage?: boolean;
  startCursor?: string | null;
  endCursor: string | null;
}

export interface PaginationProps {
  /** Total number of items */
  totalCount: number;
  /** Current page info from GraphQL */
  pageInfo: PageInfo;
  /** Current page size */
  pageSize: number;
  /** Callback when page size changes */
  onPageSizeChange: (size: number) => void;
  /** Callback to load next page */
  onLoadNext: (cursor: string | null) => void;
  /** Callback to load previous page */
  onLoadPrevious: () => void;
  /** Enable infinite scroll mode */
  enableInfiniteScroll?: boolean;
  /** Current cursor for navigation */
  currentCursor: string | null;
  /** Previous cursors for backward navigation */
  previousCursors: string[];
  /** Optional callback to jump back to a previously visited page (1-based). */
  onGoToPage?: (page: number) => void;
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export function Pagination({
  totalCount,
  pageInfo,
  pageSize,
  onPageSizeChange,
  onLoadNext,
  onLoadPrevious,
  enableInfiniteScroll = false,
  previousCursors,
  onGoToPage,
}: PaginationProps) {
  const { t } = useTranslation();
  const [isInfiniteScroll, setIsInfiniteScroll] = useState(enableInfiniteScroll);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Cursor-based pagination: page numbers are derived from the cursor history
  // the caller has traversed so far, and navigation availability comes from the
  // server's PageInfo rather than assuming a contiguous offset.
  const currentPage = previousCursors.length + 1;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const hasPreviousPage =
    pageInfo.hasPreviousPage ?? previousCursors.length > 0;
  const canLoadNext = pageInfo.hasNextPage && Boolean(pageInfo.endCursor);
  const shownCount = Math.min(currentPage * pageSize, totalCount);

  const pageWindowSize = Math.min(5, totalPages);
  const windowStart = Math.max(
    1,
    Math.min(
      currentPage - Math.floor(pageWindowSize / 2),
      totalPages - pageWindowSize + 1
    )
  );
  const pageNumbers = Array.from(
    { length: pageWindowSize },
    (_, index) => windowStart + index
  );

  // Infinite scroll observer
  useEffect(() => {
    if (!isInfiniteScroll) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && canLoadNext) {
          onLoadNext(pageInfo.endCursor);
        }
      },
      { threshold: 0.1 }
    );

    if (loadMoreRef.current) {
      observer.observe(loadMoreRef.current);
    }

    return () => observer.disconnect();
  }, [isInfiniteScroll, canLoadNext, pageInfo.endCursor, onLoadNext]);

  const handlePrevious = () => {
    if (!hasPreviousPage) return;
    onLoadPrevious();
  };

  const handleNext = () => {
    if (!canLoadNext) return;
    onLoadNext(pageInfo.endCursor);
  };

  const canNavigateToPage = (pageNum: number): boolean => {
    if (pageNum === currentPage) return false;
    if (pageNum === currentPage + 1) return canLoadNext;
    if (pageNum < currentPage) return Boolean(onGoToPage);
    return false;
  };

  const handlePageClick = (pageNum: number) => {
    if (pageNum === currentPage) return;
    if (pageNum === currentPage + 1) {
      handleNext();
      return;
    }
    if (pageNum < currentPage) {
      onGoToPage?.(pageNum);
    }
  };

  // Don't render pagination controls in infinite scroll mode
  if (isInfiniteScroll) {
    return (
      <>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <label style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>
              {t('pagination.itemsPerPage')}:
              <select
                value={pageSize}
                onChange={(e) => onPageSizeChange(Number(e.target.value))}
                style={{
                  marginLeft: '8px',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--color-border)',
                  fontSize: '13px',
                }}
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            onClick={() => setIsInfiniteScroll(false)}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid var(--color-border)',
              background: 'var(--color-card-background)',
              cursor: 'pointer',
              fontSize: '13px',
            }}
          >
            {t('pagination.switchToPageNav')}
          </button>
        </div>
        <div ref={loadMoreRef} style={{ height: '20px' }} />
      </>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px' }}>
      {/* Page size and mode toggle */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <label style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>
            {t('pagination.itemsPerPage')}:
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              style={{
                marginLeft: '8px',
                padding: '4px 8px',
                borderRadius: '6px',
                border: '1px solid var(--color-border)',
                fontSize: '13px',
              }}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <span style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>
            {t('pagination.showing', {
              current: shownCount.toLocaleString(),
              total: totalCount.toLocaleString(),
            })}
          </span>
          <span style={{ fontSize: '13px', color: 'var(--color-text-tertiary)' }}>
            {t('pagination.pageOf', { current: currentPage, total: totalPages })}
          </span>
        </div>
        <button
          onClick={() => setIsInfiniteScroll(true)}
          style={{
            padding: '6px 12px',
            borderRadius: '6px',
            border: '1px solid var(--color-border)',
            background: 'var(--color-card-background)',
            cursor: 'pointer',
            fontSize: '13px',
          }}
        >
          {t('pagination.enableInfiniteScroll')}
        </button>
      </div>

      {/* Navigation controls */}
      <div
        role="navigation"
        aria-label={t('pagination.navigation')}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
      >
        <button
          onClick={handlePrevious}
          disabled={!hasPreviousPage}
          style={{
            padding: '6px 12px',
            borderRadius: '6px',
            border:
              !hasPreviousPage
                ? '1px solid var(--color-border-light)'
                : '1px solid var(--color-border)',
            background: !hasPreviousPage ? 'var(--color-hover)' : 'var(--color-card-background)',
            cursor: !hasPreviousPage ? 'not-allowed' : 'pointer',
            fontSize: '13px',
            color: !hasPreviousPage ? 'var(--color-text-muted)' : 'var(--color-text-primary)',
          }}
        >
          {t('pagination.previous')}
        </button>

        {/* Page numbers */}
        <div style={{ display: 'flex', gap: '4px' }}>
          {pageNumbers.map((pageNum) => {
            const navigable = canNavigateToPage(pageNum);
            const isCurrent = pageNum === currentPage;
            return (
              <button
                key={pageNum}
                onClick={() => handlePageClick(pageNum)}
                disabled={!navigable}
                aria-current={isCurrent ? 'page' : undefined}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border:
                    isCurrent
                      ? '1px solid var(--color-primary)'
                      : '1px solid var(--color-border)',
                  background:
                    isCurrent
                      ? 'var(--color-primary)'
                      : 'var(--color-card-background)',
                  cursor: navigable ? 'pointer' : 'not-allowed',
                  fontSize: '13px',
                  color:
                    pageNum === currentPage
                      ? 'var(--color-on-primary)'
                      : 'var(--color-text-primary)',
                  opacity: !isCurrent && !navigable ? 0.5 : 1,
                  minWidth: '32px',
                }}
              >
                {pageNum}
              </button>
            );
          })}
        </div>

        <button
          onClick={handleNext}
          disabled={!canLoadNext}
          style={{
            padding: '6px 12px',
            borderRadius: '6px',
            border: !canLoadNext
              ? '1px solid var(--color-border-light)'
              : '1px solid var(--color-border)',
            background: !canLoadNext
              ? 'var(--color-hover)'
              : 'var(--color-card-background)',
            cursor: !canLoadNext ? 'not-allowed' : 'pointer',
            fontSize: '13px',
            color: !canLoadNext ? 'var(--color-text-muted)' : 'var(--color-text-primary)',
          }}
        >
          {t('pagination.next')}
        </button>
      </div>
    </div>
  );
}
