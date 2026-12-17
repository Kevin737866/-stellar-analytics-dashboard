/**
 * Prometheus metrics for the indexer.
 *
 * Exposed over `GET /metrics` by the health server. Counters cover ingestion
 * throughput; gauges describe gaps, ingestion delay and the last processed
 * ledger; histograms capture queue latency and database operation timings.
 */
import { Counter, Gauge, Histogram, Registry } from "prom-client";

export const registry = new Registry();

// ── Ingestion counters ────────────────────────────────────────────────────────

export const ledgers_processed_total = new Counter({
  name: "ledgers_processed_total",
  help: "Total number of ledgers processed",
  registers: [registry],
});

export const transactions_processed_total = new Counter({
  name: "transactions_processed_total",
  help: "Total number of transactions processed",
  registers: [registry],
});

export const operations_processed_total = new Counter({
  name: "operations_processed_total",
  help: "Total number of operations processed",
  registers: [registry],
});

export const ingestion_duration_seconds = new Histogram({
  name: "ingestion_duration_seconds",
  help: "Duration of the ingestion process in seconds",
  registers: [registry],
});

// ── Ingestion rate / gap gauges ───────────────────────────────────────────────

export const ledger_ingestion_rate = new Gauge({
  name: "indexer_ledger_ingestion_rate_per_second",
  help: "Ledgers ingested per second over the most recent sampling window",
  registers: [registry],
});

export const ledger_gap_count = new Gauge({
  name: "indexer_ledger_gap_count",
  help: "Number of contiguous ledger gaps detected in the most recent scan",
  registers: [registry],
});

export const missing_ledgers = new Gauge({
  name: "indexer_missing_ledgers",
  help: "Total number of missing ledgers across all detected gaps",
  registers: [registry],
});

export const ingestion_delay_ledgers = new Gauge({
  name: "indexer_ingestion_delay_ledgers",
  help: "Latest Horizon ledger sequence minus the last processed ledger sequence",
  registers: [registry],
});

export const last_processed_ledger = new Gauge({
  name: "indexer_last_processed_ledger_sequence",
  help: "Sequence number of the last successfully processed ledger",
  registers: [registry],
});

// ── Latency histograms ────────────────────────────────────────────────────────

export const queue_latency_seconds = new Histogram({
  name: "indexer_queue_latency_seconds",
  help: "Seconds between a ledger closing on Horizon and being processed by the indexer",
  buckets: [1, 5, 10, 30, 60, 120, 300, 600],
  registers: [registry],
});

export const duplicate_records_skipped_total = new Counter({
  name: 'duplicate_records_skipped_total',
  help: 'Total number of duplicate records skipped during ingestion',
  labelNames: ['kind'],
  registers: [registry],
});
export const db_operation_duration_seconds = new Histogram({
  name: "indexer_db_operation_duration_seconds",
  help: "Duration of database operations in seconds",
  labelNames: ["operation"] as const,
  buckets: [0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  registers: [registry],
});

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Observe how long a ledger waited between closing and being ingested. */
export function observeQueueLatency(
  closedAt: string | Date,
  nowMs: number = Date.now()
): void {
  const closedMs =
    closedAt instanceof Date ? closedAt.getTime() : Date.parse(closedAt);
  if (!Number.isFinite(closedMs)) return;
  queue_latency_seconds.observe(Math.max(0, (nowMs - closedMs) / 1000));
}

/** Time a database operation and record it in the labelled histogram. */
export async function timeDbOperation<T>(
  operation: string,
  fn: () => Promise<T>
): Promise<T> {
  const end = db_operation_duration_seconds.startTimer({ operation });
  try {
    return await fn();
  } finally {
    end();
  }
}

/** Record the observed ledger ingestion rate for a sampling window. */
export function recordIngestionRate(
  ledgerCount: number,
  elapsedMs: number
): void {
  if (elapsedMs <= 0) return;
  ledger_ingestion_rate.set(ledgerCount / (elapsedMs / 1000));
}

/** Render the full Prometheus text exposition. */
export async function getMetricsText(): Promise<string> {
  return registry.metrics();
}

/** Content type to use when serving {@link getMetricsText}. */
export function metricsContentType(): string {
  return registry.contentType;
}
