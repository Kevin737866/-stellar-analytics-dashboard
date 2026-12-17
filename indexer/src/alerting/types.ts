/**
 * Shared types for the indexer alerting subsystem.
 *
 * Issue #143 – Add alerting for indexer errors
 */

export type AlertSeverity = "info" | "warning" | "critical";

export enum AlertChannel {
  SLACK = "slack",
  EMAIL = "email",
}

export interface SlackChannelConfig {
  enabled: boolean;
  webhookUrl?: string;
  cooldownMs?: number;
}

export interface EmailChannelConfig {
  enabled: boolean;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPassword?: string;
  fromAddress?: string;
  toAddresses?: string[];
  cooldownMs?: number;
}

export interface AlertThresholds {
  errorRatePercent?: number;
  deadLetterQueueSize?: number;
  circuitBreakerOpen?: boolean;
}

export interface AlertServiceConfig {
  enabled: boolean;
  channels: {
    slack?: SlackChannelConfig;
    email?: EmailChannelConfig;
  };
  thresholds?: AlertThresholds;
}

export interface Alert {
  severity: AlertSeverity;
  title: string;
  message: string;
  details?: Record<string, unknown>;
  timestamp?: string;
}
