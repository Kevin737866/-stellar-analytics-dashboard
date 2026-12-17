/**
 * Ledger gap and ingestion-delay alerting.
 *
 * A scan produces a gap report; this module turns it into an alert summary,
 * decides whether the summary crosses the configured thresholds, logs it, and
 * optionally POSTs it to a webhook.
 *
 * Issue #321 – Add ledger gap detection alerts
 */
import { createChildLogger } from "./logger.js";

let gapAlertLoggerInstance: ReturnType<typeof createChildLogger> | null = null;

/**
 * Lazily create the child logger so importing this module stays side-effect
 * free (config validation tests mock the logger module).
 */
export function getGapAlertLogger(): ReturnType<typeof createChildLogger> {
  if (!gapAlertLoggerInstance) {
    gapAlertLoggerInstance = createChildLogger({ module: "gap-alerts" });
  }
  return gapAlertLoggerInstance;
}

export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  }
) => Promise<{ ok: boolean; status: number }>;

export interface GapAlertConfig {
  enabled: boolean;
  webhookUrl: string | null;
  cooldownMs: number;
  delayThresholdLedgers: number;
  scanIntervalMs: number;
}

export interface GapRange {
  startSequence: number;
  endSequence: number;
  gapSize: number;
}

export interface GapSummaryInput {
  gapCount: number;
  missingLedgers: number;
  lastProcessedLedger: number | null;
  latestHorizonLedger: number | null;
  gaps?: GapRange[];
}

export interface GapAlertSummary {
  severity: "warning" | "critical";
  title: string;
  message: string;
  gapCount: number;
  missingLedgers: number;
  processingLagLedgers: number | null;
  lastProcessedLedger: number | null;
  latestHorizonLedger: number | null;
  gaps: GapRange[];
  timestamp: string;
}

const DEFAULT_COOLDOWN_MS = 5 * 60 * 1000;
const DEFAULT_DELAY_THRESHOLD = 10;
const DEFAULT_SCAN_INTERVAL_MS = 60 * 1000;

function readInt(
  value: string | undefined,
  fallback: number,
  minimum = 0
): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(minimum, parsed);
}

export function parseGapAlertConfig(
  env: Record<string, string | undefined> = process.env
): GapAlertConfig {
  return {
    enabled: env.GAP_ALERTS_ENABLED !== "false",
    webhookUrl: env.GAP_ALERT_WEBHOOK_URL?.trim() || null,
    cooldownMs: readInt(env.GAP_ALERT_COOLDOWN_MS, DEFAULT_COOLDOWN_MS),
    delayThresholdLedgers: readInt(
      env.INGESTION_DELAY_THRESHOLD_LEDGERS,
      DEFAULT_DELAY_THRESHOLD
    ),
    scanIntervalMs: readInt(
      env.GAP_SCAN_INTERVAL_MS,
      DEFAULT_SCAN_INTERVAL_MS,
      1000
    ),
  };
}

export function computeIngestionDelay(
  lastProcessedLedger: number | null,
  latestHorizonLedger: number | null
): number | null {
  if (lastProcessedLedger === null || latestHorizonLedger === null) {
    return null;
  }
  return Math.max(0, latestHorizonLedger - lastProcessedLedger);
}

export function buildGapAlertSummary(
  input: GapSummaryInput,
  config: GapAlertConfig,
  now: Date = new Date()
): GapAlertSummary {
  const lag = computeIngestionDelay(
    input.lastProcessedLedger,
    input.latestHorizonLedger
  );
  const hasGaps = input.gapCount > 0;
  const delayed =
    lag !== null && lag >= config.delayThresholdLedgers;

  let message: string;
  if (hasGaps && delayed) {
    message =
      `Detected ${input.gapCount} gap(s) totalling ${input.missingLedgers} ` +
      `missing ledger(s); ingestion is ${lag} ledger(s) behind Horizon.`;
  } else if (hasGaps) {
    message =
      `Detected ${input.gapCount} gap(s) totalling ` +
      `${input.missingLedgers} missing ledger(s).`;
  } else {
    message =
      `Ingestion is ${lag ?? "unknown"} ledger(s) behind Horizon ` +
      `(threshold ${config.delayThresholdLedgers}).`;
  }

  return {
    severity: hasGaps && input.missingLedgers >= 10 ? "critical" : "warning",
    title: hasGaps ? "Ledger gap detected" : "Ingestion delay detected",
    message,
    gapCount: input.gapCount,
    missingLedgers: input.missingLedgers,
    processingLagLedgers: lag,
    lastProcessedLedger: input.lastProcessedLedger,
    latestHorizonLedger: input.latestHorizonLedger,
    gaps: input.gaps ?? [],
    timestamp: now.toISOString(),
  };
}

export function shouldEmitGapAlert(
  summary: GapAlertSummary,
  config: GapAlertConfig
): boolean {
  if (!config.enabled) return false;
  if (summary.gapCount > 0) return true;
  return (
    summary.processingLagLedgers !== null &&
    summary.processingLagLedgers >= config.delayThresholdLedgers
  );
}

/**
 * Log the alert summary and, when a webhook is configured, POST it.
 * Returns true when the webhook accepted the payload.
 */
export async function sendGapAlert(
  summary: GapAlertSummary,
  config: GapAlertConfig,
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike
): Promise<boolean> {
  getGapAlertLogger().warn({ ...summary }, summary.message);

  if (!config.webhookUrl) return false;

  try {
    const response = await fetchImpl(config.webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: `[${summary.severity.toUpperCase()}] ${summary.title}: ${summary.message}`,
        ...summary,
      }),
    });

    if (!response.ok) {
      getGapAlertLogger().warn(
        { status: response.status },
        "Gap alert webhook returned a non-2xx response"
      );
      return false;
    }
    return true;
  } catch (error) {
    getGapAlertLogger().warn(
      { error: error instanceof Error ? error.message : String(error) },
      "Failed to deliver gap alert webhook"
    );
    return false;
  }
}
