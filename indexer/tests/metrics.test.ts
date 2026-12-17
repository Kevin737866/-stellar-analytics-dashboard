/**
 * Tests for the Prometheus metrics exposed by the indexer (Issue #320).
 */
import {
  getMetricsText,
  metricsContentType,
  observeQueueLatency,
  recordIngestionRate,
  timeDbOperation,
  ledger_gap_count,
  missing_ledgers,
  ingestion_delay_ledgers,
  last_processed_ledger,
} from "../src/metrics.js";

describe("indexer Prometheus metrics", () => {
  it("exposes ingestion, gap, latency and DB timing metrics", async () => {
    ledger_gap_count.set(3);
    missing_ledgers.set(7);
    ingestion_delay_ledgers.set(4);
    last_processed_ledger.set(12345);

    observeQueueLatency(new Date(Date.now() - 2000));
    await timeDbOperation("insert_ledgers", async () => undefined);
    recordIngestionRate(10, 5000);

    const text = await getMetricsText();

    expect(text).toContain("indexer_ledger_gap_count 3");
    expect(text).toContain("indexer_missing_ledgers 7");
    expect(text).toContain("indexer_ingestion_delay_ledgers 4");
    expect(text).toContain("indexer_last_processed_ledger_sequence 12345");
    expect(text).toContain("indexer_queue_latency_seconds_count");
    expect(text).toContain(
      'indexer_db_operation_duration_seconds_count{operation="insert_ledgers"}'
    );
    expect(text).toContain("indexer_ledger_ingestion_rate_per_second 2");
    expect(metricsContentType()).toContain("text/plain");
  });

  it("ignores queue latency samples with an invalid timestamp", () => {
    expect(() => observeQueueLatency("not-a-date")).not.toThrow();
  });
});
