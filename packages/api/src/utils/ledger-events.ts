export interface LedgerAddedEventPayload {
  sequence: number;
  transactionCount: number;
  closeTime: string;
  [key: string]: unknown;
}

function toFiniteNumber(...values: unknown[]): number | null {
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Normalise ledger payloads from both the PostgreSQL LISTEN/NOTIFY publisher
 * and the polling RealtimePublisher into the LedgerAddedEvent shape while
 * preserving any additional ledger metadata attached by the publisher.
 */
export function normalizeLedgerAddedEvent(payload: unknown): LedgerAddedEventPayload | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const sequence = toFiniteNumber(
    record.sequence,
    record.ledgerSequence,
    record.ledger_sequence
  );
  const closeTimeRaw =
    record.closeTime ?? record.close_time ?? record.closedAt ?? record.closed_at;

  if (sequence === null || closeTimeRaw === null || closeTimeRaw === undefined || closeTimeRaw === '') {
    return null;
  }

  const successful = toFiniteNumber(
    record.successfulTransactionCount,
    record.successful_transaction_count
  ) ?? 0;
  const failed = toFiniteNumber(
    record.failedTransactionCount,
    record.failed_transaction_count
  ) ?? 0;
  const explicitCount = toFiniteNumber(
    record.transactionCount,
    record.transaction_count,
    record.tx_count
  );
  const closeTime =
    closeTimeRaw instanceof Date ? closeTimeRaw.toISOString() : String(closeTimeRaw);

  return {
    ...record,
    sequence,
    transactionCount: explicitCount ?? successful + failed,
    closeTime,
  };
}
