/**
 * Tests for the health payload helpers (Issue #319).
 */
import {
  buildHealthPayload,
  computeErrorRate,
  computeProcessingLag,
  deriveIngestionStatus,
  type HealthInputs,
} from "../src/health.js";

function inputs(overrides: Partial<HealthInputs> = {}): HealthInputs {
  return {
    network: "testnet",
    startedAt: new Date("2026-01-01T00:00:00.000Z"),
    lastProcessedLedger: 100,
    lastProcessedAt: new Date("2026-01-01T00:01:00.000Z"),
    latestHorizonLedger: 105,
    cycleCount: 10,
    errorCount: 0,
    lastError: null,
    lastErrorAt: null,
    lastBatch: null,
    lastGapReport: null,
    database: { ok: true, latencyMs: 2 },
    horizon: { ok: true, latestLedger: 105, latencyMs: 3 },
    now: new Date("2026-01-01T00:01:05.000Z"),
    ...overrides,
  };
}

describe("health helpers", () => {
  it("reports a healthy syncing indexer with ledger sequence and DB health", () => {
    const payload = buildHealthPayload(inputs());

    expect(payload.status).toBe("ok");
    expect(payload.metrics.ingestionStatus).toBe("syncing");
    expect(payload.metrics.lastProcessedLedger).toBe(100);
    expect(payload.metrics.lastLedgerSequence).toBe(100);
    expect(payload.metrics.processingLagLedgers).toBe(5);
    expect(payload.checks.database).toEqual({ ok: true, latencyMs: 2, error: undefined });
    expect(payload.checks.horizon).toEqual({
      ok: true,
      latestLedger: 105,
      latencyMs: 3,
      error: undefined,
    });
  });

  it("reports an error when the database is unavailable", () => {
    const payload = buildHealthPayload(
      inputs({ database: { ok: false, error: "connection refused" } })
    );

    expect(payload.status).toBe("error");
    expect(payload.metrics.ingestionStatus).toBe("error");
  });

  it("reports degraded when ingestion lags beyond the threshold", () => {
    const payload = buildHealthPayload(
      inputs({ lastProcessedLedger: 50, latestHorizonLedger: 100 })
    );

    expect(payload.metrics.processingLagLedgers).toBe(50);
    expect(payload.status).toBe("degraded");
  });

  it("reports stalled when no ledger has been processed recently", () => {
    const payload = buildHealthPayload(
      inputs({
        lastProcessedAt: new Date("2026-01-01T00:00:00.000Z"),
        staleAfterMs: 30_000,
      })
    );

    expect(payload.metrics.ingestionStatus).toBe("stalled");
    expect(payload.status).toBe("degraded");
  });

  it("reports idle before the first ledger is processed", () => {
    const payload = buildHealthPayload(
      inputs({ lastProcessedLedger: null, lastProcessedAt: null })
    );

    expect(payload.metrics.ingestionStatus).toBe("idle");
    expect(payload.status).toBe("ok");
  });

  it("includes the latest gap snapshot in the payload", () => {
    const payload = buildHealthPayload(
      inputs({
        lastGapReport: {
          gapCount: 2,
          missingLedgers: 5,
          scannedAt: "2026-01-01T00:01:00.000Z",
        },
      })
    );

    expect(payload.metrics.gaps).toEqual({
      gapCount: 2,
      missingLedgers: 5,
      scannedAt: "2026-01-01T00:01:00.000Z",
    });
  });

  it("computes lag and error rate defensively", () => {
    expect(computeProcessingLag(null, 100)).toBeNull();
    expect(computeProcessingLag(90, 100)).toBe(10);
    expect(computeProcessingLag(110, 100)).toBe(0);
    expect(computeErrorRate(0, 0)).toBe(0);
    expect(computeErrorRate(1, 4)).toBe(25);
  });

  it("treats a failing Horizon check as an error status", () => {
    expect(
      deriveIngestionStatus(
        inputs({ horizon: { ok: false, error: "timeout" } })
      )
    ).toBe("error");
  });
});
