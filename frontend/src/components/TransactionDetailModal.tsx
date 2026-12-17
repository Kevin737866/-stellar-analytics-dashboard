/**
 * TransactionDetailModal
 *
 * Opened when a transaction row is clicked. Fetches the transaction by hash and
 * shows the memo, every operation, derived asset changes, and links to the
 * accounts involved.
 *
 * Issue #318 – Add detailed transaction event modal
 */
import { useEffect, useRef } from 'react';
import { useQuery } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import { TRANSACTION_DETAIL_QUERY } from '../graphql/queries';

export interface TransactionOperation {
  id: string;
  type: string;
  sourceAccount: string;
  operationIndex: number;
  createdAt: string;
  details: unknown;
}

export interface TransactionDetail {
  id: string;
  hash: string;
  successful: boolean;
  ledger: number;
  createdAt: string;
  sourceAccount: string;
  feeAccount?: string | null;
  feeCharged: number;
  maxFee: number;
  operationCount: number;
  memoType?: string | null;
  memo?: string | null;
  operations: TransactionOperation[];
}

interface TransactionDetailData {
  transaction: TransactionDetail | null;
}

export interface AssetChange {
  account: string | null;
  asset: string;
  amount: string;
  direction: 'in' | 'out' | 'unknown';
}

export interface TransactionDetailModalProps {
  /** Transaction hash to display; `null` closes the modal. */
  hash: string | null;
  onClose: () => void;
  /** Called when the user clicks an account address. */
  onAccountClick?: (account: string) => void;
}

const ACCOUNT_PATTERN = /^G[A-Z2-7]{55}$/;

function asString(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number') return String(value);
  return null;
}

export function toDetails(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Malformed details JSON should not prevent the operation from rendering.
    }
  }
  return {};
}

function assetLabel(
  details: Record<string, unknown>,
  prefix = ''
): string | null {
  const type = asString(details[`${prefix}asset_type`]);
  const code = asString(details[`${prefix}asset_code`]);
  const issuer = asString(details[`${prefix}asset_issuer`]);
  if (type === 'native') return 'XLM';
  if (!code) return null;
  return issuer ? `${code} (${issuer.slice(0, 4)}…${issuer.slice(-4)})` : code;
}

/**
 * Derive human-readable asset movements from operation details. Stellar
 * Horizon exposes different field names per operation type, so each supported
 * type is mapped explicitly and unknown shapes are ignored.
 */
export function extractAssetChanges(
  operations: TransactionOperation[]
): AssetChange[] {
  const changes: AssetChange[] = [];

  for (const op of operations) {
    const details = toDetails(op.details);

    if (op.type === 'payment') {
      const asset = assetLabel(details);
      const amount = asString(details.amount);
      if (asset && amount) {
        const from = asString(details.from) ?? op.sourceAccount;
        const to = asString(details.to) ?? asString(details.destination);
        changes.push({ account: from, asset, amount, direction: 'out' });
        changes.push({ account: to, asset, amount, direction: 'in' });
      }
    } else if (
      op.type === 'path_payment_strict_receive' ||
      op.type === 'path_payment_strict_send'
    ) {
      const sourceAsset = assetLabel(details, 'source_');
      const destinationAsset = assetLabel(details, 'destination_');
      const sourceAmount = asString(details.source_amount);
      const destinationAmount =
        asString(details.amount) ?? asString(details.destination_amount);

      if (sourceAsset && sourceAmount) {
        changes.push({
          account: op.sourceAccount,
          asset: sourceAsset,
          amount: sourceAmount,
          direction: 'out',
        });
      }
      if (destinationAsset && destinationAmount) {
        changes.push({
          account: asString(details.to),
          asset: destinationAsset,
          amount: destinationAmount,
          direction: 'in',
        });
      }
    } else if (op.type === 'create_account') {
      const amount = asString(details.starting_balance);
      if (amount) {
        changes.push({
          account: asString(details.funder) ?? op.sourceAccount,
          asset: 'XLM',
          amount,
          direction: 'out',
        });
        changes.push({
          account:
            asString(details.account) ?? asString(details.destination),
          asset: 'XLM',
          amount,
          direction: 'in',
        });
      }
    } else if (
      op.type === 'manage_sell_offer' ||
      op.type === 'manage_buy_offer'
    ) {
      const sellingAsset = assetLabel(details, 'selling_');
      const buyingAsset = assetLabel(details, 'buying_');
      const amount = asString(details.amount);

      if (sellingAsset && amount) {
        changes.push({
          account: op.sourceAccount,
          asset: sellingAsset,
          amount,
          direction: 'out',
        });
      }
      if (buyingAsset) {
        changes.push({
          account: op.sourceAccount,
          asset: buyingAsset,
          amount: '—',
          direction: 'in',
        });
      }
    } else if (op.type === 'change_trust') {
      const asset = assetLabel(details);
      if (asset) {
        changes.push({
          account: op.sourceAccount,
          asset,
          amount: asString(details.limit) ?? '—',
          direction: 'unknown',
        });
      }
    }
  }

  return changes;
}

/** Collect every valid Stellar account referenced by a transaction. */
export function collectRelatedAccounts(tx: TransactionDetail): string[] {
  const accounts = new Set<string>();

  const add = (value: string | null) => {
    if (value && ACCOUNT_PATTERN.test(value)) accounts.add(value);
  };

  add(tx.sourceAccount);
  add(tx.feeAccount ?? null);

  for (const op of tx.operations) {
    add(op.sourceAccount);
    const details = toDetails(op.details);
    for (const key of [
      'from',
      'to',
      'account',
      'destination',
      'funder',
      'sponsor',
    ]) {
      add(asString(details[key]));
    }
  }

  return Array.from(accounts);
}

function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function shorten(value: string): string {
  if (value.length <= 16) return value;
  return `${value.slice(0, 8)}…${value.slice(-8)}`;
}

const labelStyle = {
  display: 'block',
  marginBottom: '2px',
  fontSize: '11px',
  fontWeight: 600,
  letterSpacing: '0.04em',
  textTransform: 'uppercase' as const,
  color: 'var(--color-text-secondary)',
};

const valueStyle = {
  fontSize: '13px',
  wordBreak: 'break-word' as const,
};

export function TransactionDetailModal({
  hash,
  onClose,
  onAccountClick,
}: TransactionDetailModalProps) {
  const { t, i18n } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);

  const { data, loading, error } = useQuery<
    TransactionDetailData,
    { hash: string }
  >(TRANSACTION_DETAIL_QUERY, {
    variables: { hash: hash ?? '' },
    skip: !hash,
    fetchPolicy: 'cache-first',
  });

  useEffect(() => {
    if (!hash) return;

    dialogRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [hash, onClose]);

  if (!hash) return null;

  const tx = data?.transaction ?? null;
  const assetChanges = tx ? extractAssetChanges(tx.operations) : [];
  const relatedAccounts = tx ? collectRelatedAccounts(tx) : [];

  const formatDate = (iso: string) => new Date(iso).toLocaleString(i18n.language);

  const renderAccount = (account: string) =>
    onAccountClick ? (
      <button
        type="button"
        onClick={() => onAccountClick(account)}
        title={account}
        style={{
          background: 'transparent',
          border: 'none',
          padding: 0,
          color: 'var(--color-primary)',
          cursor: 'pointer',
          fontFamily: 'monospace',
          fontSize: '13px',
          textDecoration: 'underline',
        }}
      >
        {shorten(account)}
      </button>
    ) : (
      <span style={{ fontFamily: 'monospace' }} title={account}>
        {shorten(account)}
      </span>
    );

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        background: 'rgba(0, 0, 0, 0.55)',
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="transaction-detail-title"
        tabIndex={-1}
        style={{
          width: 'min(760px, 100%)',
          maxHeight: '85vh',
          overflowY: 'auto',
          padding: '20px',
          borderRadius: '12px',
          border: '1px solid var(--color-card-border)',
          background: 'var(--color-card-background)',
          color: 'var(--color-text-primary)',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '16px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h2
              id="transaction-detail-title"
              style={{ margin: '0 0 4px', fontSize: '18px' }}
            >
              {t('transactions.detail.title')}
            </h2>
            <p
              style={{
                margin: 0,
                fontFamily: 'monospace',
                fontSize: '12px',
                color: 'var(--color-text-secondary)',
                wordBreak: 'break-all',
              }}
            >
              {tx?.hash ?? hash}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('transactions.detail.close')}
            style={{
              flexShrink: 0,
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              border: '1px solid var(--color-border)',
              background: 'var(--color-card-background)',
              color: 'var(--color-text-primary)',
              cursor: 'pointer',
              fontSize: '18px',
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        {loading && !tx && (
          <p role="status" style={{ margin: 0, fontSize: '13px' }}>
            {t('transactions.detail.loading')}
          </p>
        )}

        {error && (
          <p
            role="alert"
            style={{ margin: 0, fontSize: '13px', color: 'var(--color-error)' }}
          >
            {t('transactions.detail.error')}
          </p>
        )}

        {!loading && !error && !tx && (
          <p role="alert" style={{ margin: 0, fontSize: '13px' }}>
            {t('transactions.detail.notFound')}
          </p>
        )}

        {tx && (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: '12px',
                marginBottom: '20px',
              }}
            >
              <div>
                <span style={labelStyle}>{t('transactions.detail.status')}</span>
                <span
                  style={{
                    ...valueStyle,
                    display: 'inline-block',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontSize: '11px',
                    fontWeight: 600,
                    background: tx.successful
                      ? 'var(--color-success-bg)'
                      : 'var(--color-error-bg)',
                    color: tx.successful
                      ? 'var(--color-success)'
                      : 'var(--color-error)',
                  }}
                >
                  {tx.successful
                    ? t('transactions.success')
                    : t('transactions.failed')}
                </span>
              </div>

              <div>
                <span style={labelStyle}>{t('transactions.detail.ledger')}</span>
                <span style={{ ...valueStyle, fontVariantNumeric: 'tabular-nums' }}>
                  #{tx.ledger}
                </span>
              </div>

              <div>
                <span style={labelStyle}>
                  {t('transactions.detail.timestamp')}
                </span>
                <span style={valueStyle}>{formatDate(tx.createdAt)}</span>
              </div>

              <div>
                <span style={labelStyle}>
                  {t('transactions.detail.sourceAccount')}
                </span>
                <span style={valueStyle}>{renderAccount(tx.sourceAccount)}</span>
              </div>

              {tx.feeAccount && tx.feeAccount !== tx.sourceAccount && (
                <div>
                  <span style={labelStyle}>
                    {t('transactions.detail.feeAccount')}
                  </span>
                  <span style={valueStyle}>{renderAccount(tx.feeAccount)}</span>
                </div>
              )}

              <div>
                <span style={labelStyle}>{t('transactions.detail.fee')}</span>
                <span style={{ ...valueStyle, fontVariantNumeric: 'tabular-nums' }}>
                  {tx.feeCharged.toLocaleString(i18n.language)} str
                </span>
              </div>

              <div>
                <span style={labelStyle}>{t('transactions.detail.maxFee')}</span>
                <span style={{ ...valueStyle, fontVariantNumeric: 'tabular-nums' }}>
                  {tx.maxFee.toLocaleString(i18n.language)} str
                </span>
              </div>

              <div>
                <span style={labelStyle}>
                  {t('transactions.detail.operationCount')}
                </span>
                <span style={{ ...valueStyle, fontVariantNumeric: 'tabular-nums' }}>
                  {tx.operationCount}
                </span>
              </div>

              <div style={{ gridColumn: '1 / -1' }}>
                <span style={labelStyle}>{t('transactions.detail.memo')}</span>
                <span style={valueStyle}>
                  {tx.memoType && tx.memoType !== 'none' && tx.memo
                    ? `${tx.memo} (${tx.memoType})`
                    : t('transactions.detail.memoNone')}
                </span>
              </div>
            </div>

            <section aria-labelledby="transaction-operations-heading" style={{ marginBottom: '20px' }}>
              <h3
                id="transaction-operations-heading"
                style={{ margin: '0 0 8px', fontSize: '14px' }}
              >
                {t('transactions.detail.operations')}
              </h3>
              {tx.operations.length === 0 ? (
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                  {t('transactions.detail.noOperations')}
                </p>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '10px' }}>
                  {tx.operations.map((op) => {
                    const details = Object.entries(toDetails(op.details));
                    return (
                      <li
                        key={op.id}
                        style={{
                          border: '1px solid var(--color-card-border)',
                          borderRadius: '8px',
                          padding: '10px 12px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            gap: '6px',
                            marginBottom: '6px',
                          }}
                        >
                          <strong style={{ fontSize: '13px' }}>
                            #{op.operationIndex} {op.type}
                          </strong>
                          <span style={{ fontSize: '12px' }}>
                            {t('transactions.detail.account')}:{' '}
                            {renderAccount(op.sourceAccount)}
                          </span>
                        </div>
                        {details.length === 0 ? (
                          <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                            {t('transactions.detail.noDetails')}
                          </span>
                        ) : (
                          <dl
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                              gap: '6px 12px',
                              margin: 0,
                            }}
                          >
                            {details.map(([key, value]) => (
                              <div key={key}>
                                <dt style={{ ...labelStyle, marginBottom: 0 }}>{key}</dt>
                                <dd style={{ margin: 0, fontSize: '12px', wordBreak: 'break-word' }}>
                                  {formatDetailValue(value)}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section aria-labelledby="transaction-assets-heading" style={{ marginBottom: '20px' }}>
              <h3
                id="transaction-assets-heading"
                style={{ margin: '0 0 8px', fontSize: '14px' }}
              >
                {t('transactions.detail.assetChanges')}
              </h3>
              {assetChanges.length === 0 ? (
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                  {t('transactions.detail.noAssetChanges')}
                </p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--color-border-light)' }}>
                        <th style={{ padding: '6px' }}>{t('transactions.detail.asset')}</th>
                        <th style={{ padding: '6px' }}>{t('transactions.detail.amount')}</th>
                        <th style={{ padding: '6px' }}>{t('transactions.detail.direction')}</th>
                        <th style={{ padding: '6px' }}>{t('transactions.detail.account')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assetChanges.map((change, index) => (
                        <tr key={`${change.asset}-${change.amount}-${index}`}>
                          <td style={{ padding: '6px' }}>{change.asset}</td>
                          <td style={{ padding: '6px', fontVariantNumeric: 'tabular-nums' }}>
                            {change.amount}
                          </td>
                          <td style={{ padding: '6px' }}>
                            {change.direction === 'in'
                              ? t('transactions.detail.incoming')
                              : change.direction === 'out'
                                ? t('transactions.detail.outgoing')
                                : t('transactions.detail.unknown')}
                          </td>
                          <td style={{ padding: '6px' }}>
                            {change.account ? renderAccount(change.account) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section aria-labelledby="transaction-accounts-heading">
              <h3
                id="transaction-accounts-heading"
                style={{ margin: '0 0 8px', fontSize: '14px' }}
              >
                {t('transactions.detail.relatedAccounts')}
              </h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {relatedAccounts.map((account) => (
                  <span
                    key={account}
                    style={{
                      border: '1px solid var(--color-card-border)',
                      borderRadius: '999px',
                      padding: '4px 10px',
                      fontSize: '12px',
                    }}
                  >
                    {renderAccount(account)}
                  </span>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
