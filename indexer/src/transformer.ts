import type { IngestedData } from "./ingester.js";
import { duplicate_records_skipped_total } from "./metrics.js";

const PAYMENT_TYPES = [
  "payment",
  "path_payment_strict_receive",
  "path_payment_strict_send",
];

/**
 * Drop repeated records while keeping the first occurrence, so a replayed or
 * redelivered ledger event cannot produce the same row twice.
 *
 * Records without a usable key are kept: they cannot be compared, and the
 * database still enforces its own uniqueness constraints.
 */
export function dedupeByKey<T>(
  items: T[],
  keyOf: (item: T) => string | null | undefined
): T[] {
  const seen = new Set<string>();
  const unique: T[] = [];

  for (const item of items) {
    const key = keyOf(item);
    if (key === null || key === undefined || key === "") {
      unique.push(item);
      continue;
    }
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(item);
  }

  return unique;
}

function dedupeAndCount<T>(
  items: T[],
  keyOf: (item: T) => string | null | undefined,
  kind: string
): T[] {
  const unique = dedupeByKey(items, keyOf);
  const skipped = items.length - unique.length;
  if (skipped > 0) {
    duplicate_records_skipped_total.inc({ kind }, skipped);
  }
  return unique;
}

function requireField<T>(value: T | null | undefined, name: string): T {
  if (value === null || value === undefined || (value as unknown) === "") {
    throw new TypeError(`Malformed ledger row: missing required field "${name}"`);
  }
  return value;
}

export function normalizeLedger(data: IngestedData) {
  const { ledger } = data;
  if (!ledger) {
    throw new TypeError("Malformed ledger row: no ledger payload");
  }

  return {
    sequence: requireField(ledger.sequence, "sequence"),
    hash: requireField(ledger.hash, "hash"),
    close_time: requireField(ledger.closed_at, "closed_at"),
    tx_count: ledger.successful_transaction_count ?? 0,
  };
}

export function normalizeTransactions(data: IngestedData) {
  const transactions = (data.transactions ?? []).map((tx) => ({
    hash: tx.hash,
    ledger_seq: tx.ledger,
    source_account: tx.source_account,
    fee_charged: tx.fee_charged,
  }));

  return dedupeAndCount(transactions, (tx) => tx.hash, "transaction");
}

export function normalizeOperations(data: IngestedData) {
  const operations = (data.operations ?? []).map((op) => ({
    id: op.id,
    tx_hash: op.transaction_hash,
    type: op.type,
    source_account: op.source_account,
    created_at: op.created_at,
  }));

  return dedupeAndCount(operations, (op) => op.id, "operation");
}

export function normalizePayments(data: IngestedData) {
  const payments = (data.operations ?? [])
    .filter((op) => PAYMENT_TYPES.includes(op.type))
    .map((op: any) => ({
      id: op.id,
      from: op.from || op.source_account,
      to: op.to || op.source_account,
      amount: op.amount || "0",
      asset: op.asset_type === "native" ? "XLM" : op.asset_code,
    }));

  return dedupeAndCount(payments, (payment) => payment.id, "payment");
}
