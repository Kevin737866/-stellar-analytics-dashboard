/**
 * TransactionsList component with pagination support
 *
 * Displays a paginated list of transactions using cursor-based pagination
 * from the GraphQL API.
 * Includes data freshness indicator (issue #242).
 */
import { useQuery } from '@apollo/client';
import { TRANSACTIONS_QUERY } from '../graphql/queries';
import { useDataFreshness } from '../hooks/useDataFreshness';
import { DataFreshnessIndicator } from './DataFreshnessIndicator';
import { Pagination, PageInfo } from './Pagination';
import {
  TransactionFilters,
  TransactionFilterState,
  TransactionTimeRangeState,
} from './TransactionFilters';
import { useMemo, useState } from 'react';
import { TableRowSkeleton } from './Skeleton';
import { EmptyState } from './EmptyState';
import { useTranslation } from 'react-i18next';
import { TransientErrorNotice } from './TransientErrorNotice';
import { TransactionDetailModal } from './TransactionDetailModal';
import { ExportCsvButton } from './ExportCsvButton';

interface TransactionEdge {
  cursor: string;
  node: {
    id: string;
    hash: string;
    successful: boolean;
    ledger: number;
    createdAt: string;
    sourceAccount: string;
    feeCharged: number;
    operationCount: number;
  };
}

interface TransactionsData {
  transactions: {
    edges: TransactionEdge[];
    pageInfo: PageInfo;
    totalCount: number;
  };
}

const EMPTY_PAGE_INFO: PageInfo = {
  hasNextPage: false,
  hasPreviousPage: false,
  startCursor: null,
  endCursor: null,
};

export interface TransactionsListProps {
  /** Issue #230: pre-filter to a time window (e.g. from a chart drill-down). */
  initialTimeRange?: { startTime: string; endTime: string } | null;
  /** Called when the user clears the active drill-down time range. */
  onClearTimeRange?: () => void;
  /** Called when the user follows an account link from the detail modal. */
  onAccountClick?: (account: string) => void;
}

export function TransactionsList({
  initialTimeRange,
  onClearTimeRange,
  onAccountClick,
}: TransactionsListProps = {}) {
  const { t, i18n } = useTranslation();
  const { data: freshnessData } = useDataFreshness();
  const [pageSize, setPageSize] = useState(25);
  const [cursorHistory, setCursorHistory] = useState<Array<string | null>>([null]);
  const after = cursorHistory[cursorHistory.length - 1] ?? null;
  const previousCursors = cursorHistory.slice(0, -1).map((cursor) => cursor ?? '');
  const [filter, setFilter] = useState<TransactionFilterState>({});
  const [timeRange, setTimeRange] = useState<TransactionTimeRangeState>({});
  const [search, setSearch] = useState('');
  const [selectedHash, setSelectedHash] = useState<string | null>(null);

  const { data, loading, error, refetch } = useQuery<TransactionsData>(TRANSACTIONS_QUERY, {
    variables: {
      first: pageSize,
      after,
      filter: Object.keys(filter).length > 0 ? filter : undefined,
      timeRange: Object.keys(timeRange).length > 0 ? timeRange : undefined,
    },
    notifyOnNetworkStatusChange: true,
  });

  const handleFiltersChange = (
    nextFilter: TransactionFilterState,
    nextTimeRange: TransactionTimeRangeState,
    nextSearch: string
  ) => {
    setFilter(nextFilter);
    setTimeRange(nextTimeRange);
    setSearch(nextSearch);
    setCursorHistory([null]);
  };

  const allTransactions = data?.transactions.edges.map((edge) => edge.node) || [];

  // Free-text search over the currently loaded page (hash / source account) —
  // the server-side filters above (status, fee range, memo) narrow the
  // dataset itself; search narrows what's already on screen.
  const transactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allTransactions;
    return allTransactions.filter(
      (tx) => tx.hash.toLowerCase().includes(q) || tx.sourceAccount.toLowerCase().includes(q)
    );
  }, [allTransactions, search]);
  const pageInfo = data?.transactions.pageInfo || EMPTY_PAGE_INFO;
  const totalCount = data?.transactions.totalCount || 0;

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCursorHistory([null]);
  };

  const handleLoadNext = (cursor: string | null) => {
    if (cursor && pageInfo.hasNextPage) {
      setCursorHistory((history) => [...history, cursor]);
    }
  };

  const handleLoadPrevious = () => {
    setCursorHistory((history) => (history.length > 1 ? history.slice(0, -1) : history));
  };

  const handleGoToPage = (page: number) => {
    setCursorHistory((history) => {
      const targetLength = Math.min(Math.max(page, 1), history.length);
      return history.slice(0, targetLength);
    });
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleString(i18n.language);
  };

  const formatHash = (hash: string) => {
    return `${hash.slice(0, 8)}...${hash.slice(-8)}`;
  };

  const formatAccount = (account: string) => {
    return `${account.slice(0, 8)}...${account.slice(-8)}`;
  };

  const exportRows = transactions.map((transaction) => ({
    id: transaction.id,
    hash: transaction.hash,
    successful: transaction.successful,
    ledger: transaction.ledger,
    createdAt: transaction.createdAt,
    sourceAccount: transaction.sourceAccount,
    feeCharged: transaction.feeCharged,
    operationCount: transaction.operationCount,
  }));

  if (loading && !data) {
    return (
      <section className="card" aria-busy="true">
        <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 700 }}>
          {t('transactions.title')}
        </h3>
        <TableRowSkeleton count={5} columns={8} />
      </section>
    );
  }

  if (error && !data) {
    return (
      <section className="card">
        <h3 style={{ margin: '0 0 8px', fontSize: '16px', fontWeight: 700 }}>
          {t('transactions.title')}
        </h3>
        {/* Issue #317: transient failures get a retry button and guidance. */}
        <TransientErrorNotice
          error={error}
          onRetry={() => void refetch()}
          retrying={loading}
          variant="inline"
        />
      </section>
    );
  }

  const formatRangeBound = (iso: string) => new Date(iso).toLocaleString(i18n.language);

  return (
    <section className="card">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '16px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
          {t('transactions.title')}
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <DataFreshnessIndicator
            lastUpdated={freshnessData?.transactionsLastUpdated || null}
          />
          <ExportCsvButton
            data={exportRows}
            filename="transactions"
            disabled={loading || transactions.length === 0}
            title={t('transactions.title')}
          />
        </div>
      </div>

      {initialTimeRange && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            background: 'var(--color-warning-bg)',
            border: '1px solid var(--color-warning-border)',
            borderRadius: '8px',
            padding: '8px 12px',
            marginBottom: '16px',
            fontSize: '13px',
          }}
        >
          <span style={{ color: 'var(--color-warning-text)' }}>
            {t('transactions.filteredByDrillDown', {
              from: formatRangeBound(initialTimeRange.startTime),
              to: formatRangeBound(initialTimeRange.endTime),
            })}
          </span>
          {onClearTimeRange && (
            <button
              onClick={onClearTimeRange}
              style={{
                background: 'transparent',
                border: '1px solid var(--color-warning-border)',
                borderRadius: '6px',
                padding: '4px 10px',
                cursor: 'pointer',
                color: 'var(--color-warning-text)',
                fontSize: '12px',
              }}
            >
              {t('transactions.clearFilter')}
            </button>
          )}
        </div>
      )}

      <TransactionFilters
        filter={filter}
        timeRange={timeRange}
        search={search}
        onChange={handleFiltersChange}
      />

      {transactions.length === 0 ? (
        <p style={{ margin: '16px 0 0', fontSize: '13px', color: 'var(--color-text-muted)' }}>
          {allTransactions.length === 0 ? t('transactions.noData') : t('filters.noResults')}
        </p>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table
              className="data-table"
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '13px',
              }}
            >
              <thead>
                <tr
                  style={{
                    borderBottom: '2px solid var(--color-border-light)',
                    textAlign: 'left',
                  }}
                >
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('transactions.hash')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('transactions.status')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('transactions.ledger')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('transactions.sourceAccount')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('transactions.fee')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('transactions.operations')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('transactions.createdAt')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr
                    key={tx.id}
                    className="table-row-interactive"
                    role="button"
                    tabIndex={0}
                    aria-label={t('transactions.detail.openRow', { hash: tx.hash })}
                    title={t('transactions.detail.viewDetails')}
                    onClick={() => setSelectedHash(tx.hash)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
                        event.preventDefault();
                        setSelectedHash(tx.hash);
                      }
                    }}
                    style={{
                      borderBottom: '1px solid var(--color-border-light)',
                      cursor: 'pointer',
                    }}
                  >
                    <td style={{ padding: '8px', fontFamily: 'monospace' }}>
                      {formatHash(tx.hash)}
                    </td>
                    <td style={{ padding: '8px' }}>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: 600,
                          background: tx.successful
                            ? 'var(--color-success-bg)'
                            : 'var(--color-error-bg)',
                          color: tx.successful ? 'var(--color-success)' : 'var(--color-error)',
                        }}
                      >
                        {tx.successful ? t('transactions.success') : t('transactions.failed')}
                      </span>
                    </td>
                    <td style={{ padding: '8px', fontVariantNumeric: 'tabular-nums' }}>
                      #{tx.ledger}
                    </td>
                    <td style={{ padding: '8px', fontFamily: 'monospace' }}>
                      {formatAccount(tx.sourceAccount)}
                    </td>
                    <td style={{ padding: '8px', fontVariantNumeric: 'tabular-nums' }}>
                      {tx.feeCharged.toLocaleString(i18n.language)} str
                    </td>
                    <td style={{ padding: '8px', fontVariantNumeric: 'tabular-nums' }}>
                      {tx.operationCount}
                    </td>
                    <td style={{ padding: '8px', color: 'var(--color-text-secondary)' }}>
                      {formatDate(tx.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            totalCount={totalCount}
            pageInfo={pageInfo}
            pageSize={pageSize}
            onPageSizeChange={handlePageSizeChange}
            onLoadNext={handleLoadNext}
            onLoadPrevious={handleLoadPrevious}
            currentCursor={after}
            previousCursors={previousCursors}
            onGoToPage={handleGoToPage}
          />
        </>
      )}

      <TransactionDetailModal
        hash={selectedHash}
        onClose={() => setSelectedHash(null)}
        onAccountClick={
          onAccountClick
            ? (account) => {
                setSelectedHash(null);
                onAccountClick(account);
              }
            : undefined
        }
      />
    </section>
  );
}
