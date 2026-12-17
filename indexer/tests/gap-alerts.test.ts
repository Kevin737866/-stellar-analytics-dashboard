/**
 * Tests for ledger gap detection alerts (Issue #321).
 */
jest.mock("../src/logger.js", () => ({
  createChildLogger: () => ({
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  }),
}));

import {
  buildGapAlertSummary,
  computeIngestionDelay,
  parseGapAlertConfig,
  sendGapAlert,
  shouldEmitGapAlert,
  type FetchLike,
} from "../src/gap-alerts.js";

describe("parseGapAlertConfig", () => {
  it("uses sensible defaults", () => {
    const config = parseGapAlertConfig({});

    expect(config.enabled).toBe(true);
    expect(config.webhookUrl).toBeNull();
    expect(config.cooldownMs).toBe(300_000);
    expect(config.delayThresholdLedgers).toBe(10);
    expect(config.scanIntervalMs).toBe(60_000);
  });

  it("reads overrides from the environment", () => {
    const config = parseGapAlertConfig({
      GAP_ALERTS_ENABLED: "false",
      GAP_ALERT_WEBHOOK_URL: "https://example.test/hook",
      GAP_ALERT_COOLDOWN_MS: "1000",
      INGESTION_DELAY_THRESHOLD_LEDGERS: "25",
      GAP_SCAN_INTERVAL_MS: "500",
    });

    expect(config.enabled).toBe(false);
    expect(config.webhookUrl).toBe("https://example.test/hook");
    expect(config.cooldownMs).toBe(1000);
    expect(config.delayThresholdLedgers).toBe(25);
    // The scan interval is clamped to at least one second.
    expect(config.scanIntervalMs).toBe(1000);
  });
});

describe("gap alert summaries", () => {
  const config = parseGapAlertConfig({});

  it("computes ingestion delay defensively", () => {
    expect(computeIngestionDelay(null, 100)).toBeNull();
    expect(computeIngestionDelay(90, 100)).toBe(10);
    expect(computeIngestionDelay(120, 100)).toBe(0);
  });

  it("builds a critical summary when ledgers are missing", () => {
    const summary = buildGapAlertSummary(
      {
        gapCount: 2,
        missingLedgers: 12,
        lastProcessedLedger: 100,
        latestHorizonLedger: 130,
        gaps: [
          { startSequence: 101, endSequence: 105, gapSize: 5 },
          { startSequence: 110, endSequence: 116, gapSize: 7 },
        ],
      },
      config,
      new Date("2026-01-01T00:00:00.000Z")
    );

    expect(summary.title).toBe("Ledger gap detected");
    expect(summary.severity).toBe("critical");
    expect(summary.processingLagLedgers).toBe(30);
    expect(summary.gaps).toHaveLength(2);
    expect(summary.message).toContain("2 gap(s)");
    expect(summary.message).toContain("12 missing ledger(s)");
    expect(shouldEmitGapAlert(summary, config)).toBe(true);
  });

  it("builds a warning summary for ingestion delay without gaps", () => {
    const summary = buildGapAlertSummary(
      {
        gapCount: 0,
        missingLedgers: 0,
        lastProcessedLedger: 100,
        latestHorizonLedger: 120,
      },
      config
    );

    expect(summary.title).toBe("Ingestion delay detected");
    expect(summary.severity).toBe("warning");
    expect(summary.processingLagLedgers).toBe(20);
    expect(shouldEmitGapAlert(summary, config)).toBe(true);
  });

  it("does not alert when the indexer is within the delay threshold", () => {
    const summary = buildGapAlertSummary(
      {
        gapCount: 0,
        missingLedgers: 0,
        lastProcessedLedger: 100,
        latestHorizonLedger: 102,
      },
      config
    );

    expect(shouldEmitGapAlert(summary, config)).toBe(false);
  });

  it("does not alert when alerting is disabled", () => {
    const disabled = { ...config, enabled: false };
    const summary = buildGapAlertSummary(
      {
        gapCount: 1,
        missingLedgers: 1,
        lastProcessedLedger: 100,
        latestHorizonLedger: 110,
      },
      disabled
    );

    expect(shouldEmitGapAlert(summary, disabled)).toBe(false);
  });
});

describe("sendGapAlert", () => {
  const config = {
    ...parseGapAlertConfig({}),
    webhookUrl: "https://example.test/hook",
  };
  const summary = buildGapAlertSummary(
    {
      gapCount: 1,
      missingLedgers: 3,
      lastProcessedLedger: 100,
      latestHorizonLedger: 110,
    },
    config
  );

  it("POSTs the summary to the configured webhook", async () => {
    const calls: Array<{ url: string; body: string }> = [];
    const fakeFetch: FetchLike = async (url, init) => {
      calls.push({ url, body: init?.body ?? "" });
      return { ok: true, status: 200 };
    };

    const delivered = await sendGapAlert(summary, config, fakeFetch);

    expect(delivered).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://example.test/hook");
    const body = JSON.parse(calls[0]?.body ?? "{}");
    expect(body.text).toContain("Ledger gap detected");
    expect(body.gapCount).toBe(1);
  });

  it("returns false without a webhook", async () => {
    const delivered = await sendGapAlert(
      summary,
      { ...config, webhookUrl: null },
      async () => ({ ok: true, status: 200 })
    );

    expect(delivered).toBe(false);
  });

  it("returns false when the webhook rejects the payload", async () => {
    const delivered = await sendGapAlert(
      summary,
      config,
      async () => ({ ok: false, status: 500 })
    );

    expect(delivered).toBe(false);
  });

  it("returns false when the webhook request throws", async () => {
    const delivered = await sendGapAlert(summary, config, async () => {
      throw new Error("network down");
    });

    expect(delivered).toBe(false);
  });
});
