/**
 * Alert delivery for the indexer.
 *
 * Alerts are always written to the structured logger so that an alert summary
 * is available in logs even when no external channel is configured. Slack
 * webhooks are delivered with the runtime's built-in `fetch`, which keeps the
 * runtime free of extra HTTP dependencies.
 *
 * Issue #143 – Add alerting for indexer errors
 */
import { createChildLogger } from "../logger.js";
import {
  AlertChannel,
  type Alert,
  type AlertServiceConfig,
} from "./types.js";

const alertLogger = createChildLogger({ module: "alerting" });

type FetchLike = (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string }
) => Promise<{ ok: boolean; status: number }>;

const SEVERITY_COLORS: Record<string, string> = {
  info: "#36a64f",
  warning: "#f59e0b",
  critical: "#ef4444",
};

export class AlertService {
  private readonly config: AlertServiceConfig;
  private readonly fetchImpl: FetchLike;

  constructor(
    config: AlertServiceConfig,
    fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike
  ) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  isEnabled(): boolean {
    return this.config.enabled;
  }

  getEnabledProviders(): AlertChannel[] {
    const providers: AlertChannel[] = [];
    const slack = this.config.channels.slack;
    if (this.config.enabled && slack?.enabled && slack.webhookUrl) {
      providers.push(AlertChannel.SLACK);
    }
    const email = this.config.channels.email;
    if (
      this.config.enabled &&
      email?.enabled &&
      email.smtpHost &&
      (email.toAddresses?.length ?? 0) > 0
    ) {
      providers.push(AlertChannel.EMAIL);
    }
    return providers;
  }

  async alert(alert: Alert): Promise<void> {
    if (!this.config.enabled) return;

    const payload: Alert = {
      ...alert,
      timestamp: alert.timestamp ?? new Date().toISOString(),
    };

    const log = alert.severity === "critical" ? alertLogger.error : alertLogger.warn;
    log.call(alertLogger, { ...payload }, `[alert] ${alert.title}`);

    const providers = this.getEnabledProviders();
    const tasks: Array<Promise<void>> = [];

    if (providers.includes(AlertChannel.SLACK)) {
      tasks.push(this.sendSlack(payload));
    }
    if (providers.includes(AlertChannel.EMAIL)) {
      // SMTP delivery requires an optional mail transport. Log the alert so it
      // is still actionable rather than silently dropping it.
      alertLogger.warn(
        { title: alert.title },
        "Email alert channel is configured but SMTP delivery is not available in this runtime"
      );
    }

    await Promise.allSettled(tasks);
  }

  async alertCircuitBreakerOpen(service: string, reason: string): Promise<void> {
    await this.alert({
      severity: "critical",
      title: `Circuit breaker opened: ${service}`,
      message: `Requests to ${service} are being short-circuited.`,
      details: { service, reason },
    });
  }

  async alertDatabaseError(error: Error, context?: string): Promise<void> {
    await this.alert({
      severity: "critical",
      title: "Database error",
      message: error.message,
      details: { context, error: error.message },
    });
  }

  async alertHighErrorRate(
    errorRatePercent: number,
    cycleCount: number,
    errorCount: number
  ): Promise<void> {
    await this.alert({
      severity: "warning",
      title: "High indexer error rate",
      message: `Error rate is ${errorRatePercent}% across ${cycleCount} cycles.`,
      details: { errorRatePercent, cycleCount, errorCount },
    });
  }

  async alertDeadLetterQueueThreshold(size: number): Promise<void> {
    await this.alert({
      severity: "warning",
      title: "Dead letter queue threshold exceeded",
      message: `The dead letter queue contains ${size} item(s).`,
      details: { size },
    });
  }

  async alertLedgerProcessingError(
    ledgerSequence: number,
    error: Error
  ): Promise<void> {
    await this.alert({
      severity: "critical",
      title: `Failed to process ledger ${ledgerSequence}`,
      message: error.message,
      details: { ledgerSequence, error: error.message },
    });
  }

  async alertBackfillFailure(
    startSequence: number,
    endSequence: number,
    failedCount: number,
    error: Error
  ): Promise<void> {
    await this.alert({
      severity: "warning",
      title: "Backfill failure",
      message: error.message,
      details: { startSequence, endSequence, failedCount, error: error.message },
    });
  }

  async alertGracefulShutdown(signal: string): Promise<void> {
    await this.alert({
      severity: "info",
      title: "Indexer shutting down",
      message: `Received ${signal}; shutting down gracefully.`,
      details: { signal },
    });
  }

  private async sendSlack(alert: Alert): Promise<void> {
    const webhookUrl = this.config.channels.slack?.webhookUrl;
    if (!webhookUrl) return;

    try {
      const response = await this.fetchImpl(webhookUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          attachments: [
            {
              color: SEVERITY_COLORS[alert.severity] ?? SEVERITY_COLORS.info,
              title: alert.title,
              text: alert.message,
              fields: Object.entries(alert.details ?? {}).map(([key, value]) => ({
                title: key,
                value: String(value),
                short: true,
              })),
              ts: Math.floor(new Date(alert.timestamp ?? Date.now()).getTime() / 1000),
            },
          ],
        }),
      });

      if (!response.ok) {
        alertLogger.warn(
          { status: response.status },
          "Slack alert webhook returned a non-2xx response"
        );
      }
    } catch (error) {
      alertLogger.warn(
        { error: error instanceof Error ? error.message : String(error) },
        "Failed to deliver Slack alert"
      );
    }
  }
}
