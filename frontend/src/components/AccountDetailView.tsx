/**
 * AccountDetailView
 *
 * Drill-down view for a single Stellar account: native balance, trustline
 * summary, operation activity counts, and recent transactions. It is
 * rendered by the dashboard's account explorer and by the "View details"
 * action on account cards.
 */
import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { useQuery } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import {
  ACCOUNT_OPERATION_STATS_QUERY,
  ACCOUNT_QUERY,
  ACCOUNT_TRUSTLINES_QUERY,
  TRANSACTIONS_QUERY,
} from '../graphql/queries';
import { useKnownAccounts } from '../hooks/useKnownAccounts';
import { EmptyState } from './EmptyState';

interface AccountData {
  account: {
    accountId: string;
    balance: string;
    buyingLiabilities: string;
    sellingLiabilities: string;
    numSubentries: number;
    signers: string;
    lastModifiedLedger: number;
    createdAt: string;
    updatedAt: string;
  } | null;
}

interface AccountTrustline {
  assetType: string;
  assetCode: string | null;
  assetIssuer: string | null;
  balance: string;
  limit: string;
  buyingLiabilities: string;
  sellingLiabilities: string;
  isAuthorized: boolean;
  lastModifiedLedger: number;
  sponsor: string | null;
}

interface TrustlinesData {
  accountTrustlines: AccountTrustline[];
}

interface OperationStatsData {
  accountOperationStats: {
    accountId: string;
    total: number;
    last24h: number;
    last7d: number;
    last30d: number;
  };
}

interface RecentTransactionsData {
  transactions: {
    edges: Array<{
      node: {
        id: string;
        hash: string;
        successful: boolean;
        ledger: number;
        createdAt: string;
        feeCharged: number;
        operationCount: number;
      };
    }>;
  };
}

export interface AccountDetailViewProps {
  accountId: string;
  onBack: () => void;
}

function formatAmount(value: string | number | null | undefined, maximumFractionDigits = 7): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  return numeric.toLocaleString(undefined, { maximumFractionDigits });
}

function truncateMiddle(value: string, start = 8, end = 6): string {
  if (value.length <= start + end + 1) return value;
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

const cardStyle: CSSProperties = {
  background: 'var(--color-card-background)',
  border: '1px solid var(--color-card-border)',
  borderRadius: '12px',
  padding: '16px',
};

const sectionTitleStyle: CSSProperties = {
  margin: '0 0 12px',
  fontSize: '14px',
  fontWeight: 600,
  color: 'var(--color-text-primary)',
};

const mutedStyle: CSSProperties = {
  color: 'var(--color-text-secondary)',
  fontSize: '12px',
};

export function AccountDetailView({ accountId, onBack }: AccountDetailViewProps) {
  const { t } = useTranslation();
  const { knownAccounts, setAlias } = useKnownAccounts();
  const knownAccount = knownAccounts.find((entry) => entry.accountId === accountId);

  const [aliasDraft, setAliasDraft] = useState(knownAccount?.alias ?? '');
  const [copied, setCopied] = useState(false);
  const [aliasSaved, setAliasSaved] = useState(false);

  useEffect(() => {
    setAliasDraft(knownAccount?.alias ?? '');
    setCopied(false);
  }, [accountId]);

  const accountQuery = useQuery<AccountData>(ACCOUNT_QUERY, {
    variables: { accountId },
    errorPolicy: 'all',
  });
  const trustlinesQuery = useQuery<TrustlinesData>(ACCOUNT_TRUSTLINES_QUERY, {
    variables: { accountId },
    errorPolicy: 'all',
  });
  const operationStatsQuery = useQuery<OperationStatsData>(ACCOUNT_OPERATION_STATS_QUERY, {
    variables: { accountId },
    errorPolicy: 'all',
  });
  const transactionsQuery = useQuery<RecentTransactionsData>(TRANSACTIONS_QUERY, {
    variables: { first: 10, filter: { addresses: [accountId] } },
    errorPolicy: 'all',
  });

  const trustlines = trustlinesQuery.data?.accountTrustlines ?? [];
  const authorizedTrustlines = useMemo(
    () => trustlines.filter((trustline) => trustline.isAuthorized).length,
    [trustlines]
  );
  const operationStats = operationStatsQuery.data?.accountOperationStats;
  const recentTransactions = transactionsQuery.data?.transactions.edges ?? [];
  const account = accountQuery.data?.account;

  const copyAccountId = async () => {
    try {
      await navigator.clipboard?.writeText(accountId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const saveAlias = (event: FormEvent) => {
    event.preventDefault();
    setAlias(accountId, aliasDraft);
    setAliasSaved(true);
    setTimeout(() => setAliasSaved(false), 2000);
  };

  return (
    <section aria-labelledby="account-detail-heading" style={{ display: 'grid', gap: '16px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
        <button
          type="button"
          onClick={onBack}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            borderRadius: '8px',
            border: '1px solid var(--color-border)',
            background: 'var(--color-card-background)',
            color: 'var(--color-text-primary)',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          ← {t('accountDetails.back')}
        </button>
        <h2
          id="account-detail-heading"
          style={{ margin: 0, fontSize: '18px', color: 'var(--color-text-primary)' }}
        >
          {knownAccount?.alias || t('accountDetails.title')}
        </h2>
      </div>

      <div
        style={{
          ...cardStyle,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <p style={{ ...mutedStyle, margin: '0 0 4px' }}>{t('accountDetails.accountId')}</p>
          <p
            style={{
              margin: 0,
              fontFamily: 'monospace',
              fontSize: '13px',
              color: 'var(--color-text-primary)',
              wordBreak: 'break-all',
            }}
          >
            {accountId}
          </p>
        </div>
        <button
          type="button"
          onClick={copyAccountId}
          aria-label={t('accountDetails.copyAccountId')}
          style={{
            padding: '6px 12px',
            borderRadius: '8px',
            border: '1px solid var(--color-border)',
            background: 'var(--color-card-background)',
            color: 'var(--color-text-primary)',
            cursor: 'pointer',
            fontSize: '12px',
          }}
        >
          {copied ? t('accountDetails.copied') : t('accountDetails.copy')}
        </button>
      </div>

      {accountQuery.error && (
        <p role="alert" style={{ color: 'var(--color-error)', fontSize: '13px' }}>
          {t('accountDetails.loadError')}
        </p>
      )}

      <div
        style={{
          display: 'grid',
          gap: '12px',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
        }}
      >
        <StatCard
          label={t('accountDetails.nativeBalance')}
          value={account ? `${formatAmount(account.balance)} XLM` : '—'}
          loading={accountQuery.loading}
        />
        <StatCard
          label={t('accountDetails.trustlines')}
          value={String(trustlines.length)}
          hint={t('accountDetails.authorizedCount', { count: authorizedTrustlines })}
          loading={trustlinesQuery.loading}
        />
        <StatCard
          label={t('accountDetails.liabilities')}
          value={
            account
              ? `${formatAmount(account.buyingLiabilities)} / ${formatAmount(account.sellingLiabilities)}`
              : '—'
          }
          hint={t('accountDetails.buyingSellingHint')}
          loading={accountQuery.loading}
        />
        <StatCard
          label={t('accountDetails.lastModifiedLedger')}
          value={account ? String(account.lastModifiedLedger) : '—'}
          loading={accountQuery.loading}
        />
      </div>

      <div style={cardStyle}>
        <h3 style={sectionTitleStyle}>{t('accountDetails.operationCounts')}</h3>
        {operationStatsQuery.error ? (
          <p style={{ ...mutedStyle, margin: 0 }}>{t('accountDetails.sectionError')}</p>
        ) : (
          <div
            style={{
              display: 'grid',
              gap: '12px',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            }}
          >
            <StatCard
              label={t('accountDetails.total')}
              value={operationStats ? formatAmount(operationStats.total, 0) : '—'}
              loading={operationStatsQuery.loading}
              compact
            />
            <StatCard
              label={t('accountDetails.last24h')}
              value={operationStats ? formatAmount(operationStats.last24h, 0) : '—'}
              loading={operationStatsQuery.loading}
              compact
            />
            <StatCard
              label={t('accountDetails.last7d')}
              value={operationStats ? formatAmount(operationStats.last7d, 0) : '—'}
              loading={operationStatsQuery.loading}
              compact
            />
            <StatCard
              label={t('accountDetails.last30d')}
              value={operationStats ? formatAmount(operationStats.last30d, 0) : '—'}
              loading={operationStatsQuery.loading}
              compact
            />
          </div>
        )}
      </div>

      <div style={cardStyle}>
        <h3 style={sectionTitleStyle}>{t('accountDetails.trustlineSummary')}</h3>
        {trustlinesQuery.error ? (
          <p style={{ ...mutedStyle, margin: 0 }}>{t('accountDetails.sectionError')}</p>
        ) : trustlines.length === 0 ? (
          <EmptyState message={t('accountDetails.noTrustlines')} />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--color-text-secondary)' }}>
                  <th style={thStyle}>{t('accountDetails.asset')}</th>
                  <th style={thStyle}>{t('accountDetails.balance')}</th>
                  <th style={thStyle}>{t('accountDetails.limit')}</th>
                  <th style={thStyle}>{t('accountDetails.status')}</th>
                </tr>
              </thead>
              <tbody>
                {trustlines.map((trustline) => (
                  <tr
                    key={`${trustline.assetCode ?? trustline.assetType}:${trustline.assetIssuer ?? 'native'}`}
                    style={{ borderTop: '1px solid var(--color-border)' }}
                  >
                    <td style={tdStyle}>
                      <span style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                        {trustline.assetCode ?? trustline.assetType}
                      </span>
                      {trustline.assetIssuer && (
                        <span
                          style={{
                            display: 'block',
                            fontFamily: 'monospace',
                            fontSize: '11px',
                            color: 'var(--color-text-secondary)',
                          }}
                        >
                          {truncateMiddle(trustline.assetIssuer)}
                        </span>
                      )}
                    </td>
                    <td style={tdStyle}>{formatAmount(trustline.balance)}</td>
                    <td style={tdStyle}>{formatAmount(trustline.limit)}</td>
                    <td style={tdStyle}>
                      <span
                        style={{
                          color: trustline.isAuthorized
                            ? 'var(--color-success)'
                            : 'var(--color-warning)',
                          fontWeight: 600,
                        }}
                      >
                        {trustline.isAuthorized
                          ? t('accountDetails.authorized')
                          : t('accountDetails.unauthorized')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div style={cardStyle}>
        <h3 style={sectionTitleStyle}>{t('accountDetails.recentTransactions')}</h3>
        {transactionsQuery.error ? (
          <p style={{ ...mutedStyle, margin: 0 }}>{t('accountDetails.sectionError')}</p>
        ) : recentTransactions.length === 0 ? (
          <EmptyState message={t('accountDetails.noTransactions')} />
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '8px' }}>
            {recentTransactions.map(({ node }) => (
              <li
                key={node.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '8px 0',
                  borderTop: '1px solid var(--color-border)',
                  fontSize: '12px',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <span
                    aria-label={node.successful ? t('accountDetails.successful') : t('accountDetails.failed')}
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      flexShrink: 0,
                      background: node.successful ? 'var(--color-success)' : 'var(--color-error)',
                    }}
                  />
                  <code style={{ color: 'var(--color-text-primary)' }}>
                    {truncateMiddle(node.hash, 10, 8)}
                  </code>
                </span>
                <span style={{ ...mutedStyle, display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  <span>
                    {t('accountDetails.ledger')} {node.ledger}
                  </span>
                  <span>
                    {t('accountDetails.operations')}: {node.operationCount}
                  </span>
                  <time dateTime={node.createdAt}>
                    {new Date(node.createdAt).toLocaleString()}
                  </time>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={saveAlias} style={{ ...cardStyle, display: 'grid', gap: '8px' }}>
        <label htmlFor="account-alias" style={{ fontSize: '13px', fontWeight: 600 }}>
          {t('accountDetails.aliasLabel')}
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <input
            id="account-alias"
            type="text"
            value={aliasDraft}
            maxLength={60}
            placeholder={t('accountDetails.aliasPlaceholder')}
            onChange={(event) => setAliasDraft(event.target.value)}
            style={{
              flex: 1,
              minWidth: '180px',
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid var(--color-border)',
              background: 'var(--color-input-bg, var(--color-card-background))',
              color: 'var(--color-text-primary)',
              fontSize: '13px',
            }}
          />
          <button
            type="submit"
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              background: 'var(--color-primary)',
              color: 'var(--color-on-primary)',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            {t('accountDetails.saveAlias')}
          </button>
        </div>
        <p role="status" style={{ ...mutedStyle, margin: 0, minHeight: '16px' }}>
          {aliasSaved ? t('accountDetails.aliasSaved') : t('accountDetails.aliasHint')}
        </p>
      </form>
    </section>
  );
}

interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  loading?: boolean;
  compact?: boolean;
}

function StatCard({ label, value, hint, loading, compact }: StatCardProps) {
  return (
    <div
      style={{
        background: compact ? 'transparent' : 'var(--color-card-background)',
        border: compact ? 'none' : '1px solid var(--color-card-border)',
        borderRadius: compact ? 0 : '12px',
        padding: compact ? 0 : '14px',
      }}
    >
      <p style={{ ...mutedStyle, margin: '0 0 4px' }}>{label}</p>
      <p
        style={{
          margin: 0,
          fontSize: compact ? '18px' : '20px',
          fontWeight: 700,
          color: 'var(--color-text-primary)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {loading ? '…' : value}
      </p>
      {hint && <p style={{ ...mutedStyle, margin: '4px 0 0' }}>{hint}</p>}
    </div>
  );
}

const thStyle: CSSProperties = {
  padding: '8px',
  fontWeight: 600,
  whiteSpace: 'nowrap',
};

const tdStyle: CSSProperties = {
  padding: '8px',
  color: 'var(--color-text-primary)',
  fontVariantNumeric: 'tabular-nums',
};
