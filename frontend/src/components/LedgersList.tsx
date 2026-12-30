/**
 * LedgersList component with pagination support
 *
 * Displays a paginated list of ledgers using cursor-based pagination
 * from the GraphQL API.
 * Includes data freshness indicator (issue #242).
 */
import { useQuery } from '@apollo/client';
import { LEDGERS_QUERY } from '../graphql/queries';
import { useDataFreshness } from '../hooks/useDataFreshness';
import { DataFreshnessIndicator } from './DataFreshnessIndicator';
import { Pagination, PageInfo } from './Pagination';
import { TableRowSkeleton } from './Skeleton';
import { EmptyState } from './EmptyState';
import { useLedgerAddedSubscription } from '../hooks/useLedgerAddedSubscription';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TransientErrorNotice } from './TransientErrorNotice';
import { ExportCsvButton } from './ExportCsvButton';

interface LedgerEdge {
  cursor: string;
  node: {
    id: string;
    sequence: number;
    successfulTransactionCount: number;
    failedTransactionCount: number;
    operationCount: number;
    closedAt: string;
  };
}

interface LedgersData {
  ledgers: {
    edges: LedgerEdge[];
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

export function LedgersList() {
  const { t, i18n } = useTranslation();
  const { data: freshnessData } = useDataFreshness();
  const [pageSize, setPageSize] = useState(25);
  const [cursorHistory, setCursorHistory] = useState<Array<string | null>>([null]);
  const after = cursorHistory[cursorHistory.length - 1] ?? null;
  const previousCursors = cursorHistory.slice(0, -1).map((cursor) => cursor ?? '');

  const { data, loading, error, refetch } = useQuery<LedgersData>(LEDGERS_QUERY, {
    variables: {
      first: pageSize,
      after,
    },
    notifyOnNetworkStatusChange: true,
  });

  // Issue #210: live-refresh the first page as new ledgers are indexed.
  // Only refetch while on page 1, so paging forward isn't disrupted by a
  // background refresh of a different page's data.
  useLedgerAddedSubscription(() => {
    if (after === null) void refetch();
  });

  const ledgers = data?.ledgers.edges.map((edge) => edge.node) || [];
  const pageInfo = data?.ledgers.pageInfo || EMPTY_PAGE_INFO;
  const totalCount = data?.ledgers.totalCount || 0;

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

  const exportRows = ledgers.map((ledger) => ({
    sequence: ledger.sequence,
    successfulTransactionCount: ledger.successfulTransactionCount,
    failedTransactionCount: ledger.failedTransactionCount,
    operationCount: ledger.operationCount,
    closedAt: ledger.closedAt,
  }));

  if (loading && !data) {
    return (
      <section className="card" aria-busy="true">
        <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 700 }}>
          {t('ledgers.title')}
        </h3>
        <TableRowSkeleton count={5} columns={5} />
      </section>
    );
  }

  if (error && !data) {
    return (
      <section className="card">
        <h3 style={{ margin: '0 0 8px', fontSize: '16px', fontWeight: 700 }}>
          {t('ledgers.title')}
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
          {t('ledgers.title')}
        </h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <DataFreshnessIndicator
            lastUpdated={freshnessData?.ledgersLastUpdated || null}
          />
          <ExportCsvButton
            data={exportRows}
            filename="ledgers"
            disabled={loading || ledgers.length === 0}
            title={t('ledgers.title')}
          />
        </div>
      </div>

      {ledgers.length === 0 ? (
        <EmptyState message={t('ledgers.noData')} />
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
                    {t('ledgers.sequence')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('ledgers.successfulTx')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('ledgers.failedTx')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('ledgers.operations')}
                  </th>
                  <th
                    style={{
                      padding: '8px',
                      fontWeight: 600,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    {t('ledgers.closedAt')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {ledgers.map((ledger) => (
                  <tr
                    key={ledger.id}
                    style={{
                      borderBottom: '1px solid var(--color-border-light)',
                    }}
                  >
                    <td style={{ padding: '8px', fontVariantNumeric: 'tabular-nums' }}>
                      #{ledger.sequence}
                    </td>
                    <td style={{ padding: '8px', fontVariantNumeric: 'tabular-nums' }}>
                      {ledger.successfulTransactionCount.toLocaleString()}
                    </td>
                    <td style={{ padding: '8px', fontVariantNumeric: 'tabular-nums' }}>
                      {ledger.failedTransactionCount.toLocaleString()}
                    </td>
                    <td style={{ padding: '8px', fontVariantNumeric: 'tabular-nums' }}>
                      {ledger.operationCount.toLocaleString()}
                    </td>
                    <td style={{ padding: '8px', color: 'var(--color-text-secondary)' }}>
                      {formatDate(ledger.closedAt)}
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
    </section>
  );
}
