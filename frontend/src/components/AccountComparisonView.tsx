/**
 * AccountComparisonView (issue #331)
 *
 * Side-by-side comparison mode for multiple Stellar accounts,
 * comparing native/USD balances, transaction volumes across time windows,
 * activity status, trustlines, and signers.
 */
import { useState, useEffect } from 'react';
import { useApolloClient } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import { ACCOUNT_METRICS_QUERY } from '../graphql/queries';
import { AccountAutocomplete } from './AccountAutocomplete';

export type ComparisonWindow = '24h' | '7d' | '30d';

export interface AccountMetricsNode {
  accountId: string;
  balanceNative: string;
  totalBalanceUsd: string;
  transactionCount24h: number;
  transactionCount7d: number;
  transactionCount30d: number;
  firstTransaction: string | null;
  lastTransaction: string;
  isActive: boolean;
  trustlines: number;
  signers: number;
}

interface AccountEntryState {
  accountId: string;
  loading: boolean;
  error: string | null;
  metrics: AccountMetricsNode | null;
}

function truncateAccount(id: string): string {
  if (id.length <= 14) return id;
  return `${id.slice(0, 6)}…${id.slice(-6)}`;
}

function getTxVolumeForWindow(m: AccountMetricsNode, window: ComparisonWindow): number {
  switch (window) {
    case '24h':
      return m.transactionCount24h;
    case '7d':
      return m.transactionCount7d;
    case '30d':
      return m.transactionCount30d;
  }
}

export interface AccountComparisonViewProps {
  /** Issue #314: open the full account drill-down for a compared account. */
  onViewAccount?: (accountId: string) => void;
}

export function AccountComparisonView({ onViewAccount }: AccountComparisonViewProps = {}) {
  const { t, i18n } = useTranslation();
  const client = useApolloClient();
  const [inputId, setInputId] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [accountIds, setAccountIds] = useState<string[]>([]);
  const [entries, setEntries] = useState<Record<string, AccountEntryState>>({});
  const [timeWindow, setTimeWindow] = useState<ComparisonWindow>('24h');

  useEffect(() => {
    let cancelled = false;

    async function fetchMissing() {
      const toFetch = accountIds.filter((id) => !entries[id]);
      if (toFetch.length === 0) return;

      setEntries((prev) => {
        const next = { ...prev };
        for (const id of toFetch) {
          next[id] = { accountId: id, loading: true, error: null, metrics: null };
        }
        return next;
      });

      await Promise.all(
        toFetch.map(async (id) => {
          try {
            const { data } = await client.query({
              query: ACCOUNT_METRICS_QUERY,
              variables: { accountId: id },
              fetchPolicy: 'network-only',
            });
            if (cancelled) return;
            const node: AccountMetricsNode | null =
              data?.accountMetrics?.edges?.[0]?.node ?? null;
            setEntries((prev) => ({
              ...prev,
              [id]: {
                accountId: id,
                loading: false,
                error: node ? null : t('accountComparison.notFound'),
                metrics: node,
              },
            }));
          } catch (err) {
            if (cancelled) return;
            setEntries((prev) => ({
              ...prev,
              [id]: {
                accountId: id,
                loading: false,
                error: err instanceof Error ? err.message : String(err),
                metrics: null,
              },
            }));
          }
        })
      );
    }

    fetchMissing();
    return () => {
      cancelled = true;
    };
  }, [accountIds, client, entries, t]);

  const addAccount = (rawAccountId: string) => {
    const trimmed = rawAccountId.trim();
    if (!trimmed) {
      setInputError(t('accountComparison.emptyInput'));
      return;
    }
    if (accountIds.includes(trimmed)) {
      setInputError(t('accountComparison.duplicateAccount'));
      return;
    }
    if (accountIds.length >= 5) {
      setInputError(t('accountComparison.maxAccountsReached'));
      return;
    }
    setInputError(null);
    setAccountIds((prev) => [...prev, trimmed]);
    setInputId('');
  };

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    addAccount(inputId);
  };

  const handleRemoveAccount = (id: string) => {
    setAccountIds((prev) => prev.filter((item) => item !== id));
    setEntries((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleRefreshAll = () => {
    setEntries({});
  };

  const loadedMetrics = accountIds
    .map((id) => entries[id]?.metrics)
    .filter((m): m is AccountMetricsNode => Boolean(m));

  const maxBalance = loadedMetrics.reduce(
    (max, m) => Math.max(max, parseFloat(m.balanceNative) || 0),
    0
  );
  const maxVolume = loadedMetrics.reduce(
    (max, m) => Math.max(max, getTxVolumeForWindow(m, timeWindow)),
    0
  );

  return (
    <section className="card account-comparison" aria-label={t('accountComparison.title')}>
      <div className="account-comparison-header">
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: '18px', fontWeight: 700 }}>
            {t('accountComparison.title')}
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-text-secondary)' }}>
            {t('accountComparison.subtitle')}
          </p>
        </div>

        <div className="account-comparison-controls">
          <div role="group" aria-label={t('accountComparison.timeWindow')} style={{ display: 'flex', gap: '6px' }}>
            {(['24h', '7d', '30d'] as ComparisonWindow[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setTimeWindow(w)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--color-border)',
                  background: timeWindow === w ? 'var(--color-primary)' : 'var(--color-card-background)',
                  color:
                    timeWindow === w
                      ? 'var(--color-on-primary)'
                      : 'var(--color-text-primary)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {w}
              </button>
            ))}
          </div>

          {accountIds.length > 0 && (
            <button
              type="button"
              onClick={handleRefreshAll}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: '1px solid var(--color-border)',
                background: 'var(--color-card-background)',
                color: 'var(--color-text-primary)',
                fontSize: '12px',
                cursor: 'pointer',
              }}
            >
              ↻ {t('accountComparison.refresh')}
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleAddAccount} className="account-comparison-form">
        <AccountAutocomplete
          value={inputId}
          onChange={setInputId}
          onSelect={addAccount}
          label={t('accountComparison.inputPlaceholder')}
          placeholder={t('accountComparison.inputPlaceholder')}
        />
        <button
          type="submit"
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            border: 'none',
            background: 'var(--color-primary)',
            color: 'var(--color-on-primary)',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {t('accountComparison.addAccount')}
        </button>
      </form>

      {inputError && (
        <p role="alert" style={{ margin: '8px 0 0', fontSize: '12px', color: 'var(--color-error)' }}>
          {inputError}
        </p>
      )}

      {accountIds.length === 0 ? (
        <div
          style={{
            marginTop: '20px',
            padding: '28px 16px',
            textAlign: 'center',
            border: '1px dashed var(--color-border)',
            borderRadius: '10px',
            color: 'var(--color-text-secondary)',
            fontSize: '14px',
          }}
        >
          {t('accountComparison.emptyState')}
        </div>
      ) : (
        <>
          <div className="account-comparison-grid">
            {accountIds.map((id) => {
              const entry = entries[id];
              const m = entry?.metrics;
              const balanceVal = m ? parseFloat(m.balanceNative) || 0 : 0;
              const volumeVal = m ? getTxVolumeForWindow(m, timeWindow) : 0;
              const balancePct = maxBalance > 0 ? Math.round((balanceVal / maxBalance) * 100) : 0;
              const volumePct = maxVolume > 0 ? Math.round((volumeVal / maxVolume) * 100) : 0;

              return (
                <article key={id} className="card account-comparison-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                    <span title={id} style={{ fontFamily: 'monospace', fontSize: '13px', fontWeight: 700, wordBreak: 'break-all' }}>
                      {truncateAccount(id)}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      {onViewAccount && (
                        <button
                          type="button"
                          onClick={() => onViewAccount(id)}
                          aria-label={t('accountDetails.viewDetails')}
                          title={t('accountDetails.viewDetails')}
                          style={{
                            border: '1px solid var(--color-border)',
                            background: 'var(--color-card-background)',
                            color: 'var(--color-primary)',
                            cursor: 'pointer',
                            fontSize: '11px',
                            fontWeight: 600,
                            padding: '3px 8px',
                            borderRadius: '6px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {t('accountDetails.viewDetails')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveAccount(id)}
                        aria-label={t('accountComparison.removeAccount')}
                        title={t('accountComparison.removeAccount')}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--color-text-tertiary)',
                          cursor: 'pointer',
                          fontSize: '14px',
                          padding: '2px 6px',
                        }}
                      >
                        ✕
                      </button>
                    </span>
                  </div>

                  {entry?.loading && (
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-text-tertiary)' }}>
                      {t('accountComparison.loading')}
                    </p>
                  )}

                  {entry?.error && !entry.loading && (
                    <p role="alert" style={{ margin: 0, fontSize: '13px', color: 'var(--color-error)' }}>
                      {entry.error}
                    </p>
                  )}

                  {m && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                          <span style={{ color: 'var(--color-text-secondary)' }}>{t('accountComparison.nativeBalance')}</span>
                          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {balanceVal.toLocaleString(i18n.language, { maximumFractionDigits: 2 })} XLM
                          </strong>
                        </div>
                        <div style={{ height: '6px', borderRadius: '999px', background: 'var(--color-border)', overflow: 'hidden' }}>
                          <div style={{ width: `${balancePct}%`, height: '100%', background: 'var(--color-primary)' }} />
                        </div>
                      </div>

                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                          <span style={{ color: 'var(--color-text-secondary)' }}>
                            {t('accountComparison.txVolume')} ({timeWindow})
                          </span>
                          <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {volumeVal.toLocaleString(i18n.language)}
                          </strong>
                        </div>
                        <div style={{ height: '6px', borderRadius: '999px', background: 'var(--color-border)', overflow: 'hidden' }}>
                          <div style={{ width: `${volumePct}%`, height: '100%', background: 'var(--color-success)' }} />
                        </div>
                      </div>

                      <dl style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px 12px', margin: 0, fontSize: '12px' }}>
                        <dt style={{ color: 'var(--color-text-secondary)' }}>{t('accountComparison.usdBalance')}</dt>
                        <dd style={{ margin: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                          ${(parseFloat(m.totalBalanceUsd) || 0).toLocaleString(i18n.language, { maximumFractionDigits: 2 })}
                        </dd>
                        <dt style={{ color: 'var(--color-text-secondary)' }}>{t('accountComparison.status')}</dt>
                        <dd style={{ margin: 0, fontWeight: 600, color: m.isActive ? 'var(--color-success)' : 'var(--color-text-tertiary)' }}>
                          {m.isActive ? t('widgets.active') : t('widgets.inactive')}
                        </dd>
                        <dt style={{ color: 'var(--color-text-secondary)' }}>{t('accountComparison.trustlines')}</dt>
                        <dd style={{ margin: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{m.trustlines}</dd>
                        <dt style={{ color: 'var(--color-text-secondary)' }}>{t('accountComparison.signers')}</dt>
                        <dd style={{ margin: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{m.signers}</dd>
                      </dl>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
