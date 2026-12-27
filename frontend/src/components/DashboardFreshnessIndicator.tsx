/**
 * DashboardFreshnessIndicator (issue #309)
 *
 * Compact header indicator showing how recently the indexer ingested both
 * ledgers and transactions. Individual timestamps are sourced from the API's
 * `dataFreshness` query and polled by `useDataFreshness`.
 */
import { useTranslation } from 'react-i18next';
import { DataFreshnessIndicator } from './DataFreshnessIndicator';

export interface DashboardFreshnessIndicatorProps {
  ledgersLastUpdated: string | null;
  transactionsLastUpdated: string | null;
}

export function DashboardFreshnessIndicator({
  ledgersLastUpdated,
  transactionsLastUpdated,
}: DashboardFreshnessIndicatorProps) {
  const { t } = useTranslation();
  const noDataLabel = t('freshness.noData');

  return (
    <div
      className="dashboard-freshness"
      data-testid="dashboard-freshness"
      role="group"
      aria-label={t('freshness.indexerFreshness')}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        flexWrap: 'wrap',
        padding: '6px 10px',
        border: '1px solid var(--color-card-border)',
        borderRadius: '8px',
        background: 'var(--color-card-background)',
      }}
    >
      <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-text-secondary)' }}>
        {t('freshness.indexerFreshness')}
      </span>
      {ledgersLastUpdated ? (
        <DataFreshnessIndicator
          lastUpdated={ledgersLastUpdated}
          label={t('freshness.ledgers')}
        />
      ) : (
        <span style={{ fontSize: '12px', color: 'var(--color-text-tertiary)' }}>
          {t('freshness.ledgers')}: {noDataLabel}
        </span>
      )}
      {transactionsLastUpdated ? (
        <DataFreshnessIndicator
          lastUpdated={transactionsLastUpdated}
          label={t('freshness.transactions')}
        />
      ) : (
        <span style={{ fontSize: '12px', color: 'var(--color-text-tertiary)' }}>
          {t('freshness.transactions')}: {noDataLabel}
        </span>
      )}
    </div>
  );
}
