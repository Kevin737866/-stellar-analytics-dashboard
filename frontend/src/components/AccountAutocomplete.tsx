/**
 * AccountAutocomplete
 *
 * Accessible combobox for Stellar account IDs. Suggestions combine locally
 * known accounts (with optional aliases) and account-ID prefix matches from
 * the GraphQL API, so a user can pick an account without typing all 56
 * characters.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useQuery } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import { ACCOUNT_SUGGESTIONS_QUERY } from '../graphql/queries';
import {
  accountAlias,
  matchesKnownAccount,
  useKnownAccounts,
  type KnownAccount,
} from '../hooks/useKnownAccounts';

interface AccountSuggestion {
  accountId: string;
  label: string;
  detail?: string;
  source: 'known' | 'api' | 'direct';
}

interface AccountsQueryResult {
  accounts: {
    edges: Array<{
      node: {
        accountId: string;
        balance: string;
        assetType: string;
      };
    }>;
    totalCount: number;
  };
}

export interface AccountAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelect: (accountId: string) => void;
  label: string;
  placeholder?: string;
  id?: string;
  inputStyle?: CSSProperties;
  maxSuggestions?: number;
}

const FULL_ACCOUNT_ID = /^G[A-Z2-7]{55}$/;
const PREFIX_QUERY = /^G[A-Z2-7]{1,55}$/;
const DEBOUNCE_MS = 250;

function dedupeSuggestions(suggestions: AccountSuggestion[]): AccountSuggestion[] {
  const seen = new Set<string>();
  return suggestions.filter((suggestion) => {
    if (seen.has(suggestion.accountId)) return false;
    seen.add(suggestion.accountId);
    return true;
  });
}

export function AccountAutocomplete({
  value,
  onChange,
  onSelect,
  label,
  placeholder,
  id,
  inputStyle,
  maxSuggestions = 8,
}: AccountAutocompleteProps) {
  const { t } = useTranslation();
  const { knownAccounts, rememberAccount } = useKnownAccounts();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const generatedInputId = useId();
  const inputId = id ?? generatedInputId;

  const trimmed = value.trim();
  const canQueryApi = open && PREFIX_QUERY.test(trimmed);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setDebouncedQuery(trimmed), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmed, open]);

  const { data, loading } = useQuery<AccountsQueryResult>(ACCOUNT_SUGGESTIONS_QUERY, {
    variables: { filter: { accountIdPrefix: debouncedQuery } },
    skip: !canQueryApi || debouncedQuery.length < 2,
    fetchPolicy: 'network-only',
    errorPolicy: 'ignore',
  });

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const suggestions = useMemo(() => {
    const knownMatches: AccountSuggestion[] = knownAccounts
      .filter((entry: KnownAccount) => matchesKnownAccount(entry, trimmed))
      .slice(0, maxSuggestions)
      .map((entry) => ({
        accountId: entry.accountId,
        label: entry.alias || accountAlias(entry.accountId),
        detail: entry.alias ? accountAlias(entry.accountId) : undefined,
        source: 'known' as const,
      }));

    const apiMatches: AccountSuggestion[] =
      data?.accounts?.edges
        ?.map((edge) => edge.node)
        .map((node) => ({
          accountId: node.accountId,
          label: accountAlias(node.accountId),
          detail: `${parseFloat(node.balance).toLocaleString()} XLM`,
          source: 'api' as const,
        })) ?? [];

    const direct: AccountSuggestion[] =
      FULL_ACCOUNT_ID.test(trimmed)
        ? [
            {
              accountId: trimmed,
              label: accountAlias(trimmed),
              detail: t('accountSearch.useFullId'),
              source: 'direct' as const,
            },
          ]
        : [];

    return dedupeSuggestions([...knownMatches, ...apiMatches, ...direct]).slice(
      0,
      maxSuggestions
    );
  }, [knownAccounts, data, trimmed, maxSuggestions, t]);

  const showList = open && suggestions.length > 0;
  const showEmpty = open && trimmed.length >= 2 && !loading && suggestions.length === 0;
  const showLoading = open && loading && suggestions.length === 0;

  const selectSuggestion = (suggestion: AccountSuggestion) => {
    rememberAccount(suggestion.accountId);
    onChange(suggestion.accountId);
    onSelect(suggestion.accountId);
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => (suggestions.length ? (index + 1) % suggestions.length : -1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) =>
        suggestions.length ? (index <= 0 ? suggestions.length - 1 : index - 1) : -1
      );
    } else if (event.key === 'Enter') {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        event.preventDefault();
        selectSuggestion(suggestions[activeIndex]);
      }
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
      <label htmlFor={inputId} className="sr-only" style={visuallyHidden}>
        {label}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={showList}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={
          activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
        }
        value={value}
        placeholder={placeholder ?? t('accountSearch.placeholder')}
        autoComplete="off"
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        style={{
          width: '100%',
          padding: '8px 12px',
          borderRadius: '8px',
          border: '1px solid var(--color-border)',
          background: 'var(--color-input-bg, var(--color-card-background))',
          color: 'var(--color-text-primary)',
          fontSize: '13px',
          fontFamily: 'monospace',
          ...inputStyle,
        }}
      />

      {showList && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={t('accountSearch.suggestions')}
          style={{
            position: 'absolute',
            zIndex: 30,
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            margin: 0,
            padding: '4px',
            listStyle: 'none',
            background: 'var(--color-card-background)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
            maxHeight: '260px',
            overflowY: 'auto',
          }}
        >
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.accountId}
              id={`${listboxId}-option-${index}`}
              role="option"
              aria-selected={activeIndex === index}
              onMouseDown={(event) => {
                event.preventDefault();
                selectSuggestion(suggestion);
              }}
              onMouseEnter={() => setActiveIndex(index)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '8px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                background:
                  activeIndex === index ? 'var(--color-input-disabled)' : 'transparent',
                color: 'var(--color-text-primary)',
              }}
            >
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 600, fontSize: '13px' }}>
                  {suggestion.label}
                </span>
                <span
                  style={{
                    display: 'block',
                    fontSize: '11px',
                    color: 'var(--color-text-secondary)',
                    fontFamily: 'monospace',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {suggestion.source === 'known' && suggestion.detail
                    ? suggestion.detail
                    : suggestion.accountId}
                </span>
              </span>
              {suggestion.detail && (
                <span
                  style={{
                    flexShrink: 0,
                    fontSize: '11px',
                    color: 'var(--color-text-secondary)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {suggestion.source === 'known' ? '' : suggestion.detail}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {showEmpty && (
        <p
          role="status"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            margin: 0,
            padding: '8px 12px',
            fontSize: '12px',
            color: 'var(--color-text-secondary)',
            background: 'var(--color-card-background)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
          }}
        >
          {t('accountSearch.noMatches')}
        </p>
      )}

      {showLoading && (
        <p
          role="status"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            margin: 0,
            padding: '8px 12px',
            fontSize: '12px',
            color: 'var(--color-text-secondary)',
            background: 'var(--color-card-background)',
            border: '1px solid var(--color-border)',
            borderRadius: '8px',
          }}
        >
          {t('accountSearch.searching')}
        </p>
      )}
    </div>
  );
}

const visuallyHidden: CSSProperties = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: 0,
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};
