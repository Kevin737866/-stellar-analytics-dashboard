/**
 * Alerting entry point used by the indexer runtime.
 *
 * Issue #143 – Add alerting for indexer errors
 */
import { AlertService } from "./AlertService.js";
import type { AlertServiceConfig } from "./types.js";

export { AlertService } from "./AlertService.js";
export * from "./types.js";

/**
 * Singleton alert service. `null` until {@link initializeAlertService} runs,
 * so callers must guard with `if (alertService)`.
 */
export let alertService: AlertService | null = null;

export function initializeAlertService(
  config: AlertServiceConfig
): AlertService {
  alertService = new AlertService(config);
  return alertService;
}
