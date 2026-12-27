/**
 * AccountExplorer
 *
 * Entry point for the account drill-down: search an account by ID or local
 * alias, then open the detail view. Recently viewed accounts are offered as
 * quick picks.
 */
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AccountAutocomplete } from './AccountAutocomplete';
import { useKnownAccounts } from '../hooks/useKnownAccounts';

export interface AccountExplorerProps {
  onSelect: (accountId: string) => void;
}

const FULL_ACCOUNT_ID = /^G[A-Z2-7]{55}$/;

export function AccountExplorer({ onSelect }: AccountExplorerProps) {
  const { t } = useTranslation();
  const { knownAccounts } = useKnownAccounts();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!FULL_ACCOUNT_ID.test(trimmed)) {
      setError(t('accountSearch.invalidAccountId'));
      return;
    }
    setError(null);
    onSelect(trimmed);
  };

  return (
    <section
      className="card"
      data-tour="account-search"
      aria-labelledby="account-explorer-heading"
      style={{ display: 'grid', gap: '12px' }}
    >
      <div>
        <h2 id="account-explorer-heading" style={{ margin: '0 0 4px', fontSize: '18px' }}>
          {t('accountSearch.title')}
        </h2>
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-text-secondary)' }}>
          {t('accountSearch.subtitle')}
        </p>
      </div>

      <form onSubmit={submit} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        <AccountAutocomplete
          value={value}
          onChange={(next) => {
            setValue(next);
            setError(null);
          }}
          onSelect={(accountId) => {
            setValue(accountId);
            setError(null);
            onSelect(accountId);
          }}
          label={t('accountSearch.label')}
          placeholder={t('accountSearch.placeholder')}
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
            whiteSpace: 'nowrap',
          }}
        >
          {t('accountSearch.viewAccount')}
        </button>
      </form>

      {error && (
        <p role="alert" style={{ margin: 0, fontSize: '12px', color: 'var(--color-error)' }}>
          {error}
        </p>
      )}

      {knownAccounts.length > 0 && (
        <div>
          <p style={{ margin: '0 0 6px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
            {t('accountSearch.recent')}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {knownAccounts.slice(0, 6).map((entry) => (
              <button
                key={entry.accountId}
                type="button"
                onClick={() => onSelect(entry.accountId)}
                title={entry.accountId}
                style={{
                  padding: '5px 10px',
                  borderRadius: '999px',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card-background)',
                  color: 'var(--color-text-primary)',
                  cursor: 'pointer',
                  fontSize: '12px',
                }}
              >
                {entry.alias || `${entry.accountId.slice(0, 6)}…${entry.accountId.slice(-4)}`}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
