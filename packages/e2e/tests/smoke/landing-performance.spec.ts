import { test, expect } from '@playwright/test';

/**
 * Landing page performance smoke tests (#329)
 *
 * Verifies that the dashboard landing page loads within target performance
 * thresholds and renders key dashboard widgets without runtime errors.
 */

const LANDING_LOAD_THRESHOLD_MS = 5000;
const DOM_CONTENT_LOADED_THRESHOLD_MS = 3000;
const WIDGET_RENDER_TIMEOUT_MS = 10000;

test.describe('Landing Page Performance Smoke Tests', () => {
  test('loads the dashboard landing page under the target threshold', async ({ page }) => {
    const startTime = Date.now();

    await page.goto('/', { waitUntil: 'domcontentloaded', timeout: WIDGET_RENDER_TIMEOUT_MS });
    await page.waitForLoadState('networkidle', { timeout: WIDGET_RENDER_TIMEOUT_MS });

    const elapsedMs = Date.now() - startTime;
    expect(elapsedMs).toBeLessThan(LANDING_LOAD_THRESHOLD_MS);

    const navTiming = await page.evaluate(() => {
      const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      if (!entry) return null;
      return {
        domContentLoadedMs: entry.domContentLoadedEventEnd - entry.startTime,
        loadEventMs: entry.loadEventEnd - entry.startTime,
      };
    });

    if (navTiming) {
      expect(navTiming.domContentLoadedMs).toBeLessThan(DOM_CONTENT_LOADED_THRESHOLD_MS);
      expect(navTiming.loadEventMs).toBeLessThan(LANDING_LOAD_THRESHOLD_MS);
    }
  });

  test('renders key landing page widgets within the load budget', async ({ page }) => {
    const startTime = Date.now();

    await page.goto('/', { timeout: WIDGET_RENDER_TIMEOUT_MS });

    // Primary layout shell
    await expect(page.locator('header.dashboard-header, header').first()).toBeVisible({
      timeout: WIDGET_RENDER_TIMEOUT_MS,
    });
    await expect(page.locator('main.app, main').first()).toBeVisible({
      timeout: WIDGET_RENDER_TIMEOUT_MS,
    });

    // Metric KPI cards grid
    const metricCards = page.locator('.grid article.card, [role="article"]');
    await expect(metricCards.first()).toBeVisible({ timeout: WIDGET_RENDER_TIMEOUT_MS });
    expect(await metricCards.count()).toBeGreaterThan(0);

    // Core dashboard charts
    const charts = page.locator('svg, canvas');
    await expect(charts.first()).toBeVisible({ timeout: WIDGET_RENDER_TIMEOUT_MS });

    const widgetRenderTimeMs = Date.now() - startTime;
    expect(widgetRenderTimeMs).toBeLessThan(LANDING_LOAD_THRESHOLD_MS);
  });

  test('renders landing page without uncaught page errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/', { timeout: WIDGET_RENDER_TIMEOUT_MS });
    await page.waitForLoadState('networkidle', { timeout: WIDGET_RENDER_TIMEOUT_MS });

    await expect(page.locator('main.app, main').first()).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
