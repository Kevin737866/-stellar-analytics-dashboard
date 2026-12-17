/**
 * Health reporting helpers for the indexer.
 *
 * The runtime wraps these helpers in a small HTTP server exposing `/health`
 * and `/ready`. Keeping the payload construction pure makes the contract easy
 * to test without starting the indexer or touching the network.
 *
 * Issue #319 – Add backend health endpoint for indexer status
 */

export type IngestionStatus = "idle" | "syncing" | "stalled" | "error";

export interface CheckHealth {
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

export interface HorizonHealth extends CheckHealth {
  latestLedger?: number;
}

export interface GapSnapshot {
  gapCount: number;
  missingLedgers: number;
  scannedAt: string;
}

export interface HealthBatchSnapshot {
  transactions: number;
  operations: number;
  payments: number;
  durationMs: number;
}

export interface HealthInputs {
  network: string;
  startedAt: Date;
  lastProcessedLedger: number | null;
  lastProcessedAt: Date | null;
  latestHorizonLedger: number | null;
  cycleCount: number;
  errorCount: number;
  lastError: string | null;
  lastErrorAt: Date | null;
  lastBatch: HealthBatchSnapshot | null;
  lastGapReport: GapSnapshot | null;
  database: CheckHealth;
  horizon: HorizonHealth;
  now?: Date;
  /** How long without progress before ingestion is reported as stalled. */
  staleAfterMs?: number;
  /** Lag (in ledgers) above which the service is reported as degraded. */
  lagThresholdLedgers?: number;
}

export interface HealthPayload {
  status: "ok" | "degraded" | "error";
  checks: {
    database: CheckHealth;
    horizon: HorizonHealth;
  };
  metrics: Record<string, unknown>;
}

export function computeProcessingLag(
  lastProcessedLedger: number | null,
  latestHorizonLedger: number | null
): number | null {
  if (lastProcessedLedger === null || latestHorizonLedger === null) {
    return null;
  }
  return Math.max(0, latestHorizonLedger - lastProcessedLedger);
}

export function computeErrorRate(
  errorCount: number,
  cycleCount: number
): number {
  if (cycleCount === 0) return 0;
  return parseFloat(((errorCount / cycleCount) * 100).toFixed(2));
}

export function deriveIngestionStatus(inputs: HealthInputs): IngestionStatus {
  if (!inputs.database.ok || !inputs.horizon.ok) {
    return "error";
  }
  if (inputs.lastProcessedLedger === null) {
    return "idle";
  }

  const now = inputs.now ?? new Date();
  const staleAfterMs = inputs.staleAfterMs ?? 90_000;
  if (
    inputs.lastProcessedAt &&
    now.getTime() - inputs.lastProcessedAt.getTime() > staleAfterMs
  ) {
    return "stalled";
  }
  return "syncing";
}

export function buildHealthPayload(inputs: HealthInputs): HealthPayload {
  const now = inputs.now ?? new Date();
  const lag = computeProcessingLag(
    inputs.lastProcessedLedger,
    inputs.latestHorizonLedger
  );
  const errorRate = computeErrorRate(inputs.errorCount, inputs.cycleCount);
  const ingestionStatus = deriveIngestionStatus({ ...inputs, now });
  const lagThreshold = inputs.lagThresholdLedgers ?? 10;

  let status: HealthPayload["status"] = "ok";
  if (ingestionStatus === "error") {
    status = "error";
  } else if (
    ingestionStatus === "stalled" ||
    (lag !== null && lag > lagThreshold) ||
    errorRate > 10
  ) {
    status = "degraded";
  }

  return {
    status,
    checks: {
      database: {
        ok: inputs.database.ok,
        latencyMs: inputs.database.latencyMs,
        error: inputs.database.error,
      },
      horizon: {
        ok: inputs.horizon.ok,
        latestLedger: inputs.horizon.latestLedger,
        latencyMs: inputs.horizon.latencyMs,
        error: inputs.horizon.error,
      },
    },
    metrics: {
      network: inputs.network,
      ingestionStatus,
      uptime: Math.floor((now.getTime() - inputs.startedAt.getTime()) / 1000),
      lastProcessedLedger: inputs.lastProcessedLedger,
      lastLedgerSequence: inputs.lastProcessedLedger,
      lastProcessedAt: inputs.lastProcessedAt?.toISOString() ?? null,
      latestHorizonLedger: inputs.latestHorizonLedger,
      processingLagLedgers: lag,
      cycleCount: inputs.cycleCount,
      errorCount: inputs.errorCount,
      errorRatePct: errorRate,
      lastError: inputs.lastError,
      lastErrorAt: inputs.lastErrorAt?.toISOString() ?? null,
      lastBatch: inputs.lastBatch,
      gaps: inputs.lastGapReport,
      time: now.toISOString(),
    },
  };
}
