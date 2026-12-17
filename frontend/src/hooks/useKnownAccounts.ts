/**
 * Known accounts store
 *
 * Remembers accounts the user has looked up and lets them attach a local
 * alias (for example "Treasury" or "name*example.com"). Account search
 * autocomplete matches both the account ID and the alias.
 */
import { useCallback, useSyncExternalStore } from 'react';

export interface KnownAccount {
  accountId: string;
  alias?: string;
  lastUsed: number;
}

const STORAGE_KEY = 'stellar-analytics-known-accounts';
const MAX_KNOWN_ACCOUNTS = 25;

let cachedAccounts: KnownAccount[] | null = null;
const listeners = new Set<() => void>();

function readAccounts(): KnownAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is KnownAccount =>
        entry && typeof entry.accountId === 'string' && entry.accountId.length > 0
    );
  } catch {
    return [];
  }
}

function writeAccounts(accounts: KnownAccount[]) {
  cachedAccounts = accounts;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore quota / privacy-mode failures — the in-memory list still works.
  }
  listeners.forEach((listener) => listener());
}

function getSnapshot(): KnownAccount[] {
  if (cachedAccounts === null) {
    cachedAccounts = readAccounts();
  }
  return cachedAccounts;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function rememberKnownAccount(accountId: string, alias?: string) {
  const existing = getSnapshot().find((entry) => entry.accountId === accountId);
  const next: KnownAccount = {
    accountId,
    alias: alias?.trim() || existing?.alias,
    lastUsed: Date.now(),
  };
  const remaining = getSnapshot().filter((entry) => entry.accountId !== accountId);
  writeAccounts([next, ...remaining].slice(0, MAX_KNOWN_ACCOUNTS));
}

export function setKnownAccountAlias(accountId: string, alias: string) {
  const trimmed = alias.trim();
  const existing = getSnapshot().find((entry) => entry.accountId === accountId);
  if (!existing && !trimmed) return;

  const next: KnownAccount = {
    accountId,
    alias: trimmed || undefined,
    lastUsed: existing?.lastUsed ?? Date.now(),
  };
  const remaining = getSnapshot().filter((entry) => entry.accountId !== accountId);
  writeAccounts([next, ...remaining].slice(0, MAX_KNOWN_ACCOUNTS));
}

export function removeKnownAccount(accountId: string) {
  writeAccounts(getSnapshot().filter((entry) => entry.accountId !== accountId));
}

export function clearKnownAccounts() {
  writeAccounts([]);
}

/** Short human-readable form used when no alias has been set. */
export function accountAlias(accountId: string): string {
  if (accountId.length <= 12) return accountId;
  return `${accountId.slice(0, 6)}…${accountId.slice(-4)}`;
}

export function matchesKnownAccount(entry: KnownAccount, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    entry.accountId.toLowerCase().includes(q) ||
    (entry.alias?.toLowerCase().includes(q) ?? false)
  );
}

export function useKnownAccounts() {
  const knownAccounts = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const rememberAccount = useCallback((accountId: string, alias?: string) => {
    rememberKnownAccount(accountId, alias);
  }, []);

  const setAlias = useCallback((accountId: string, alias: string) => {
    setKnownAccountAlias(accountId, alias);
  }, []);

  const removeAccount = useCallback((accountId: string) => {
    removeKnownAccount(accountId);
  }, []);

  return { knownAccounts, rememberAccount, setAlias, removeAccount };
}
