# E2E Testing Documentation

## Overview

This project uses **Playwright** for end-to-end (E2E) testing. Playwright is a modern testing framework that provides:

- ✅ **Cross-browser support** (Chrome, Firefox, Safari)
- ✅ **Mobile testing** (iOS, Android emulation)
- ✅ **Responsive design testing**
- ✅ **Network interception**
- ✅ **Video/screenshot recording**
- ✅ **Debugging tools**

## Getting Started

### Installation

The E2E tests are in the `packages/e2e` directory as a separate package.

```bash
# Install dependencies from root
pnpm install

# Verify API contract before downloading browsers (CI also runs this gate)
pnpm --filter @stellar-analytics/e2e check:contract

# Install Playwright browsers (one-time setup)
pnpm --filter @stellar-analytics/e2e exec playwright install --with-deps
```

<!-- e2e-api-contract-gate: before-browsers -->

CI workflows run `check:contract` **before** `playwright install` so a contract mismatch fails without downloading browsers. The check compares `EXPECTED_API_CONTRACT_VERSION` in `packages/e2e/scripts/check-api-contract.mjs` with `API_CONTRACT_VERSION` in `packages/api` (see [`docs/api-versioning.md`](../../docs/api-versioning.md)).

### Running Tests

```bash
# Run all E2E tests (default: headless mode)
pnpm test:e2e

# Run tests with UI mode (watch mode with visual UI)
pnpm test:e2e:ui

# Run tests in headed mode (see browser)
pnpm test:e2e:headed

# Run tests in debug mode (interactive debugging)
pnpm test:e2e:debug

# Run tests on specific browser
pnpm test:e2e:chrome
pnpm test:e2e:firefox
pnpm test:e2e:webkit

# Generate test code (codegen)
pnpm test:e2e:codegen

# Report test duration trends from the last JUnit run
pnpm --filter @stellar-analytics/e2e report:durations
```

## Project Structure

```
packages/e2e/
├── playwright.config.ts           # Playwright configuration
├── tests/
│   ├── fixtures/
│   │   ├── auth.ts               # Authentication fixtures & helpers
│   │   ├── failure-metadata.ts   # Browser context attached to failed tests
│   │   └── network-timeout.ts    # GraphQL timeout simulator
│   ├── auth.spec.ts              # Authentication flow tests
│   ├── dashboard.spec.ts         # Dashboard navigation tests
│   ├── data-visualization.spec.ts # Data visualization tests
│   ├── search.spec.ts            # Search functionality tests
│   ├── details.spec.ts           # Detail page tests
│   ├── responsive.spec.ts        # Responsive design tests
│   ├── performance.spec.ts       # Performance tests
│   ├── visual-regression.spec.ts # Visual regression tests
│   ├── failure-metadata.spec.ts  # Browser failure metadata tests
│   └── api-timeout-recovery.spec.ts # API timeout recovery tests
├── scripts/
│   ├── check-api-contract.mjs     # API contract gate before browsers
│   ├── check-visual-baselines.mjs # Visual baseline inventory check
│   └── report-duration-trends.mjs # Duration trend report from JUnit XML
├── package.json
├── tsconfig.json
└── README.md
```

## Test Coverage

<!-- e2e-test-count: 77 -->
<!-- e2e-suite-count: 10 -->

### Test inventory

| Spec file | Tests |
|-----------|------:|
| `auth.spec.ts` | 7 |
| `dashboard.spec.ts` | 9 |
| `data-visualization.spec.ts` | 9 |
| `search.spec.ts` | 4 |
| `details.spec.ts` | 6 |
| `responsive.spec.ts` | 7 |
| `performance.spec.ts` | 6 |
| `visual-regression.spec.ts` | 23 |
| `failure-metadata.spec.ts` | 3 |
| `api-timeout-recovery.spec.ts` | 3 |
| **Total** | **77** |

The counts above are verified by `indexer/src/__tests__/e2e-test-counts.test.ts`. Update this table whenever you add or remove Playwright tests.

### 1. **Authentication Tests** (`auth.spec.ts`)
- ✅ Login form display
- ✅ Form validation
- ✅ Invalid credentials handling
- ✅ Successful login flow
- ✅ Protected route access
- ✅ Already logged-in redirect
- ✅ Logout functionality

### 2. **Dashboard Navigation** (`dashboard.spec.ts`)
- ✅ Dashboard display
- ✅ Navigation menu
- ✅ Page navigation
- ✅ User menu
- ✅ Search functionality

### 3. **Data Visualization** (`data-visualization.spec.ts`)
- ✅ Chart rendering
- ✅ Metric cards
- ✅ Data tables
- ✅ Transaction data
- ✅ Network data
- ✅ Account data
- ✅ Ledger timelines
- ✅ Asset data
- ✅ GraphQL subscriptions

### 4. **Search Functionality** (`search.spec.ts`)
- ✅ Search page navigation
- ✅ Search input
- ✅ Search results display
- ✅ Clearing search

### 5. **Detail Pages** (`details.spec.ts`)
- ✅ Transaction details
- ✅ Account details
- ✅ Detail page content
- ✅ Back navigation
- ✅ 404 handling

### 6. **Responsive Design** (`responsive.spec.ts`)
- ✅ Mobile layout (Pixel 5)
- ✅ Tablet layout (iPad Pro)
- ✅ Desktop layout
- ✅ Touch interactions
- ✅ Font sizes
- ✅ Multi-column layouts

### 7. **Performance** (`performance.spec.ts`)
- ✅ Page load times
- ✅ Navigation speed
- ✅ Bundle size
- ✅ Memory leaks
- ✅ Rapid navigation
- ✅ Large data set rendering

## Authentication Fixture

The `auth.ts` fixture provides:

```typescript
// Authenticated page fixture - automatically logs in
const { authenticatedPage } = test;

// Manual login helper
await loginViaGraphQL(page, email, password);

// Clear authentication
await clearAuth(page);
```

### Example Usage

```typescript
import { test, expect } from './fixtures/auth';

test('should display dashboard', async ({ authenticatedPage }) => {
  const page = authenticatedPage;
  await page.goto('/');
  
  await expect(page.locator('main')).toBeVisible();
});
```

## Configuration

### `playwright.config.ts`

Key configurations:

```typescript
// Base URL for all tests
baseURL: 'http://localhost:5173'

// Browsers to test
projects: [
  chromium,
  firefox,
  webkit,
  'Mobile Chrome',
  'Mobile Safari'
]

// Screenshots and videos on failure
screenshot: 'only-on-failure'
video: 'retain-on-failure'
trace: 'on-first-retry'

// Automatic dev server startup
webServer: [
  { command: 'pnpm dev:frontend', url: 'http://localhost:5173' },
  { command: 'pnpm dev:api', url: 'http://localhost:4000/graphql' }
]
```

## Running Tests Locally

### Terminal 1: Start Services
```bash
# Start all services
pnpm dev

# Or individually:
pnpm dev:api
pnpm dev:frontend
pnpm dev:indexer
```

### Terminal 2: Run Tests
```bash
# Watch mode with UI
pnpm test:e2e:ui

# Or standard mode
pnpm test:e2e
```

## CI/CD Integration

E2E tests run automatically on:

- **Push to `main` or `develop` branches**
- **Pull requests to `main` or `develop` branches**
- **Nightly schedule** (cross-browser testing)

### Workflows

1. **`e2e-tests.yml`** - Main E2E test suite
   - Runs on every PR and push
   - Chromium only (faster feedback)
   - Generates JUnit report
   - Comments on PRs with results

2. **`e2e-cross-browser.yml`** - Cross-browser testing
   - Runs nightly on main
   - Tests: Chromium, Firefox, Safari
   - Tests: Mobile Chrome, Mobile Safari
   - Generates detailed reports

## Test Reports

### Local Reports

After running tests, open the HTML report:

```bash
# Web-based HTML report
pnpm --filter @stellar-analytics/e2e exec playwright show-report

# Or access directly
open packages/e2e/playwright-report/index.html
```

### CI Reports

- JUnit XML reports in artifacts
- HTML reports in artifacts
- Duration trend reports in artifacts (see below)
- GitHub PR comments with summary
- GitHub Checks integration

### Test duration trends

<!-- e2e-duration-trends: report:durations -->

Playwright writes `packages/e2e/test-results/junit.xml` on every run. Generate
and inspect a duration trend report from that file with:

```bash
pnpm --filter @stellar-analytics/e2e report:durations
```

The reporter script (`scripts/report-duration-trends.mjs`) parses the JUnit XML
and compares each test with up to `--window` previous runs (default 5):

| File | Purpose |
|------|---------|
| `reports/duration-history.json` | Last `--max-history` runs (default 20); kept outside `test-results/` because Playwright clears that directory when a new run starts |
| `reports/duration-trends.md` | Summary, recent runs, regressions, slowest tests, and all test durations |
| `reports/duration-trends.json` | Machine-readable summary for tooling and PR comments |

A test is marked `slower` (a regression) when its duration is at least
`--threshold` percent (default 20%) above its rolling average. The first
recorded run is a baseline. Skipped tests are counted in totals but are not
trended. Use `--input`, `--history`, `--output`, `--json`, `--threshold`,
`--window`, `--max-history`, `--label`, or `--timestamp` to override defaults.

The `e2e-tests.yml` and `ci.yml` workflows restore history from the Actions
cache, run `report:durations` after the E2E tests even when they fail, save
history on `main` only, and upload `packages/e2e/reports/` with the existing
`e2e-test-results` artifact (14-day retention). PR comments include the total
duration and any slow-test count. A cold cache starts a new baseline.

### Browser failure metadata

When a test fails, the automatic `failure-metadata` fixture attaches a
`browser-failure-metadata.json` file to that attempt. It records the browser
engine and version, project/device, viewport and user agent, locale, colour
scheme, base URL, Playwright/Node versions, test location and retry index, the
GitHub Actions run identifiers, and the failure message. The HTML report shows
it under *Attachments*, and it is uploaded with the existing `test-results/`
artifacts.

Specs opt in by importing the extended fixture:

```typescript
import { test, expect } from './fixtures/failure-metadata';
```

`./fixtures/auth` already extends it, so authenticated suites get metadata
without changes. Smoke tests that only use `request` intentionally do not —
they target deployed environments rather than a browser. See
[`TROUBLESHOOTING.md`](./TROUBLESHOOTING.md#browser-failure-metadata) for how
to read the payload.

### API timeout recovery

`api-timeout-recovery.spec.ts` covers how the dashboard behaves when the
GraphQL API stops responding. Requests are failed at the transport layer with
`fixtures/network-timeout.ts`, which is what a timeout looks like to Apollo;
no real infrastructure is slowed down.

| Scenario | Expected behaviour |
|----------|--------------------|
| One transient timeout | Apollo's `RetryLink` retries and the dashboard renders real data, with no warning shown |
| Sustained timeout | The first page load still completes: fallback metrics render and a *Could not refresh data* warning with a **Retry** button is shown |
| API recovers, user retries | Clicking **Retry** in the warning refreshes the data and the warning disappears |

```bash
# Run just the timeout scenarios
pnpm --filter @stellar-analytics/e2e exec playwright test api-timeout-recovery
```

The simulator is deliberately limited to the HTTP endpoint
(`/graphql`); WebSocket subscriptions are not affected. Install it **after**
the `authenticatedPage` fixture has logged in, otherwise the login mutation is
intercepted as well.

### Visual baseline retention

Visual-regression baselines are committed to git and kept for the lifetime of
their test, while CI artefacts expire. The full policy — paths, retention
windows, update rules, orphan checks and review cadence — lives in
[`VISUAL_BASELINES.md`](./VISUAL_BASELINES.md). Run
`pnpm --filter @stellar-analytics/e2e check:baselines` to verify that no
committed baseline has lost its test.

## Debugging Tests

### Visual Debug Mode
```bash
pnpm test:e2e:debug
```

### Step Through with Inspector
```bash
# Run with Playwright Inspector
PWDEBUG=1 pnpm test:e2e:headed
```

### Record Test Code
```bash
# Interactive test generator
pnpm test:e2e:codegen
```

### Screenshots and Videos
```bash
# View recordings of failed tests
pnpm --filter @stellar-analytics/e2e exec playwright show-report
```

## Best Practices

### ✅ DO

- Use semantic locators: `page.locator('button:has-text("Submit")')`
- Use `data-testid` attributes for critical elements
- Wait for network idle: `await page.waitForLoadState('networkidle')`
- Use fixtures for setup/teardown
- Test user flows, not implementation details
- Add descriptive test names
- Use `expect()` for assertions

### ❌ DON'T

- Don't use flaky selectors (index-based, text with whitespace)
- Don't hardcode wait times (use `waitForURL`, `waitForLoadState`)
- Don't test multiple flows in one test
- Don't ignore errors - investigate failures
- Don't commit tests with `.only` or `.skip`

## Common Issues

### Tests timeout on CI
- Increase timeout in `playwright.config.ts`
- Check service startup in workflow
- Verify environment variables are set

### Authentication fails in CI
- Ensure test user exists in test database
- Check auth service is running
- Verify API endpoint in config

### Tests pass locally but fail in CI
- Check environment variables
- Verify database state
- Check for race conditions
- Review CI logs carefully

## Contributing

When adding new features:

1. **Write tests first** (TDD approach)
2. **Test the happy path** - main user flow
3. **Test error cases** - validation, errors
4. **Test edge cases** - empty states, limits
5. **Add test comments** for complex scenarios

### Adding New Test Files

```typescript
import { test, expect } from './fixtures/auth';

test.describe('Feature Name', () => {
  test.beforeEach(async ({ authenticatedPage }) => {
    // Setup
  });

  test('should do something', async ({ authenticatedPage }) => {
    const page = authenticatedPage;
    
    // Act
    await page.click('selector');
    
    // Assert
    await expect(page).toHaveTitle('Expected Title');
  });
});
```

## Resources

- [Playwright Documentation](https://playwright.dev)
- [Playwright Best Practices](https://playwright.dev/docs/best-practices)
- [Locator API](https://playwright.dev/docs/locators)
- [Testing Practices](https://playwright.dev/docs/intro)

## Support

For issues or questions:

1. Check the [Playwright docs](https://playwright.dev)
2. Review existing tests for examples
3. Check GitHub issues
4. Run tests with `--debug` flag
5. Use `playwright codegen` to explore selectors
6. Run `pnpm --filter @stellar-analytics/e2e report:durations` after a run to inspect duration trends

## Performance Guidelines

Target metrics:

- **Test startup**: < 30s
- **Single test**: < 5s
- **All tests**: < 5 min
- **CI run**: < 10 min (with parallelization)

## Next Steps

- [ ] Add more specific test cases for edge cases
- [ ] Add visual regression tests
- [ ] Add accessibility tests (a11y)
- [ ] Add performance benchmarking
- [ ] Add load testing
- [ ] Integrate with test reporting service
