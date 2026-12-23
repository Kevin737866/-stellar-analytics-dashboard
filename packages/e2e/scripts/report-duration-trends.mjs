#!/usr/bin/env node
/**
 * E2E test duration trends reporter (issue #455)
 *
 * Reads the JUnit XML report that Playwright already writes for each run,
 * appends the run to a small history file, and renders a Markdown/JSON report
 * that compares current test durations with earlier runs.
 *
 * Behaviour:
 *   - parses every <testcase> in the JUnit XML (project/suite + classname +
 *     test name form the stable key; skipped tests are counted but not trended)
 *   - stores the last N runs in reports/duration-history.json
 *   - marks tests whose duration grew by at least --threshold percent above
 *     their rolling average as regressions ("slower")
 *   - writes reports/duration-trends.md and reports/duration-trends.json
 *   - exits 0 on success and 1 when the input report is missing or invalid
 *
 * Usage:
 *   pnpm --filter @stellar-analytics/e2e report:durations
 *   node scripts/report-duration-trends.mjs [--input <junit.xml>]
 *     [--history <file>] [--output <markdown>] [--json <file>]
 *     [--threshold <percent>] [--window <runs>] [--max-history <runs>]
 *     [--label <name>] [--timestamp <iso>]
 *
 * The --input/--history/--output/--json overrides exist so the script can be
 * tested against fixture directories (see
 * indexer/src/__tests__/e2e-duration-trends.test.ts).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const DEFAULTS = {
  input: path.join(packageRoot, 'test-results', 'junit.xml'),
  history: path.join(packageRoot, 'reports', 'duration-history.json'),
  output: path.join(packageRoot, 'reports', 'duration-trends.md'),
  json: path.join(packageRoot, 'reports', 'duration-trends.json'),
  threshold: 20,
  window: 5,
  maxHistory: 20,
};

function parseArgs(argv) {
  const options = { ...DEFAULTS, help: false };

  const readNumber = (flag, raw) => {
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`${flag} expects a non-negative number, got "${raw}"`);
    }
    return value;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (argv[i + 1] === undefined) {
        throw new Error(`${arg} requires a value`);
      }
      i += 1;
      return argv[i];
    };

    switch (arg) {
      case '--input':
        options.input = path.resolve(next());
        break;
      case '--history':
        options.history = path.resolve(next());
        break;
      case '--output':
        options.output = path.resolve(next());
        break;
      case '--json':
        options.json = path.resolve(next());
        break;
      case '--threshold':
        options.threshold = readNumber(arg, next());
        break;
      case '--window':
        options.window = Math.max(1, Math.round(readNumber(arg, next())));
        break;
      case '--max-history':
        options.maxHistory = Math.max(1, Math.round(readNumber(arg, next())));
        break;
      case '--label':
        options.label = next();
        break;
      case '--timestamp':
        options.timestamp = next();
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        throw new Error(`Unknown option "${arg}" (try --help)`);
    }
  }

  return options;
}

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeXmlEntities(value) {
  return value.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity) => {
    if (entity[0] === '#') {
      const isHex = entity[1].toLowerCase() === 'x';
      const code = parseInt(isHex ? entity.slice(2) : entity.slice(1), isHex ? 16 : 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return XML_ENTITIES[entity] ?? match;
  });
}

function parseAttributes(attributeText) {
  const attributes = {};
  const pattern = /([A-Za-z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let match;

  while ((match = pattern.exec(attributeText)) !== null) {
    const raw = match[3] !== undefined ? match[3] : match[4];
    attributes[match[1]] = decodeXmlEntities(raw);
  }

  return attributes;
}

function statusForTestCase(body) {
  if (/<(failure|error)\b/.test(body)) return 'failed';
  if (/<skipped\b/.test(body)) return 'skipped';
  return 'passed';
}

function parseTestCaseBlocks(body, suiteName, target) {
  const pattern = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  let match;

  while ((match = pattern.exec(body)) !== null) {
    const attributes = parseAttributes(match[1]);
    const caseBody = match[2] ?? '';
    const name = attributes.name || '(unnamed test)';
    const classname = attributes.classname || '';
    const timeSeconds = Number.parseFloat(attributes.time ?? '0');
    const timeMs = Number.isFinite(timeSeconds) ? Math.round(timeSeconds * 1000) : 0;
    const status = statusForTestCase(caseBody);
    const key = `${suiteName}::${classname}::${name}`;

    const existing = target.get(key);
    if (existing) {
      existing.timeMs += timeMs;
      existing.occurrences += 1;
      if (status === 'failed') existing.status = 'failed';
      else if (existing.status === 'passed' && status === 'skipped') existing.status = 'skipped';
    } else {
      target.set(key, {
        key,
        suite: suiteName,
        classname,
        name,
        timeMs,
        status,
        occurrences: 1,
      });
    }
  }
}

/**
 * Parse a Playwright JUnit XML report into test entries and totals.
 *
 * Playwright writes a <testsuites> root with one <testsuite> per project
 * (e.g. chromium, firefox). Older or hand-written fixtures may omit the
 * wrapper, so bare <testcase> elements are parsed as a fallback.
 */
export function parseJUnitXml(xml) {
  const tests = new Map();
  const suitePattern = /<testsuite\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testsuite>)/g;
  let suiteMatch;
  let suiteCount = 0;

  while ((suiteMatch = suitePattern.exec(xml)) !== null) {
    suiteCount += 1;
    const suiteAttributes = parseAttributes(suiteMatch[1]);
    const suiteName = suiteAttributes.name || '';
    parseTestCaseBlocks(suiteMatch[2] ?? '', suiteName, tests);
  }

  if (suiteCount === 0) {
    parseTestCaseBlocks(xml, '', tests);
  }

  const allCases = [...tests.values()];
  const skippedCases = allCases.filter((test) => test.status === 'skipped');
  const executedCases = allCases.filter((test) => test.status !== 'skipped');

  const totals = {
    tests: allCases.reduce((sum, test) => sum + test.occurrences, 0),
    passed: 0,
    failed: 0,
    skipped: 0,
    timeMs: 0,
  };

  for (const test of allCases) {
    totals[test.status] += test.occurrences;
    totals.timeMs += test.timeMs;
  }

  return {
    totals,
    tests: executedCases,
    skippedTests: skippedCases,
  };
}

function loadHistory(historyPath) {
  if (!fs.existsSync(historyPath)) {
    return { version: 1, runs: [] };
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
  } catch (error) {
    throw new Error(`Unable to read duration history ${historyPath}: ${error.message}`);
  }

  if (Array.isArray(parsed)) {
    return { version: 1, runs: parsed };
  }
  if (parsed && Array.isArray(parsed.runs)) {
    return { version: parsed.version ?? 1, runs: parsed.runs };
  }

  throw new Error(`Duration history ${historyPath} must contain a "runs" array`);
}

function writeFileEnsuringDir(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function percentDelta(current, reference) {
  if (reference === null || reference === undefined || reference <= 0) return null;
  return ((current - reference) / reference) * 100;
}

function average(values) {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function buildRun(parsed, metadata = {}) {
  const tests = {};
  for (const test of parsed.tests) {
    tests[test.key] = {
      suite: test.suite,
      classname: test.classname,
      name: test.name,
      timeMs: test.timeMs,
      status: test.status,
      occurrences: test.occurrences,
    };
  }

  return {
    timestamp: metadata.timestamp || new Date().toISOString(),
    label: metadata.label ?? null,
    branch: metadata.branch ?? null,
    commit: metadata.commit ?? null,
    totals: parsed.totals,
    tests,
  };
}

/**
 * Compare the current run against prior runs.
 *
 * previousRun is the most recent earlier run that contains the test; the
 * rolling average uses up to `window` prior runs that contain the test.
 */
export function computeTrends(currentRun, previousRuns, options = {}) {
  const threshold = options.threshold ?? DEFAULTS.threshold;
  const window = options.window ?? DEFAULTS.window;
  const recentRuns = previousRuns.slice(-window);

  const tests = Object.entries(currentRun.tests)
    .map(([key, test]) => {
      const referenceEntries = recentRuns.map((run) => run.tests?.[key]).filter(Boolean);
      const previousEntry =
        [...previousRuns].reverse().find((run) => run.tests?.[key])?.tests?.[key] ?? null;

      const averageMs = average(referenceEntries.map((entry) => entry.timeMs));
      const previousDeltaMs = previousEntry ? test.timeMs - previousEntry.timeMs : null;
      const previousDeltaPct = previousEntry
        ? percentDelta(test.timeMs, previousEntry.timeMs)
        : null;
      const averageDeltaMs = averageMs !== null ? test.timeMs - averageMs : null;
      const averageDeltaPct = averageMs !== null ? percentDelta(test.timeMs, averageMs) : null;

      let trend = 'new';
      if (averageDeltaPct !== null) {
        if (averageDeltaPct >= threshold) trend = 'slower';
        else if (averageDeltaPct <= -threshold) trend = 'faster';
        else trend = 'stable';
      }

      return {
        key,
        suite: test.suite,
        classname: test.classname,
        name: test.name,
        status: test.status,
        timeMs: test.timeMs,
        occurrences: test.occurrences,
        previousMs: previousEntry ? previousEntry.timeMs : null,
        previousDeltaMs,
        previousDeltaPct,
        averageMs,
        averageDeltaMs,
        averageDeltaPct,
        trend,
        isRegression: trend === 'slower',
        isImprovement: trend === 'faster',
      };
    })
    .sort((a, b) => b.timeMs - a.timeMs || a.key.localeCompare(b.key));

  const previousRun = previousRuns.length > 0 ? previousRuns[previousRuns.length - 1] : null;
  const previousTotalMs = previousRun?.totals?.timeMs ?? null;
  const averageTotalMs = average(recentRuns.map((run) => run.totals?.timeMs ?? 0));
  const totalDurationMs = currentRun.totals.timeMs;

  const summary = {
    testCount: currentRun.totals.tests,
    previousTestCount: previousRun?.totals?.tests ?? null,
    passed: currentRun.totals.passed,
    failed: currentRun.totals.failed,
    skipped: currentRun.totals.skipped,
    totalDurationMs,
    previousDurationMs: previousTotalMs,
    totalDeltaMs: previousTotalMs !== null ? totalDurationMs - previousTotalMs : null,
    totalDeltaPct: previousTotalMs !== null ? percentDelta(totalDurationMs, previousTotalMs) : null,
    averageDurationMs: averageTotalMs,
    averageDeltaMs: averageTotalMs !== null ? totalDurationMs - averageTotalMs : null,
    averageDeltaPct: averageTotalMs !== null ? percentDelta(totalDurationMs, averageTotalMs) : null,
    regressionThresholdPct: threshold,
    regressionCount: tests.filter((test) => test.isRegression).length,
    improvementCount: tests.filter((test) => test.isImprovement).length,
    baselineRun: previousRuns.length === 0,
  };

  return {
    summary,
    tests,
    regressions: tests.filter((test) => test.isRegression).map((test) => test.key),
  };
}

function formatMs(ms) {
  if (ms === null || ms === undefined) return 'n/a';
  if (ms >= 60000) {
    return `${Math.floor(ms / 60000)}m ${((ms % 60000) / 1000).toFixed(1)}s`;
  }
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}

function formatDeltaPct(pct) {
  if (pct === null || pct === undefined) return 'n/a';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

function formatDeltaMs(ms) {
  if (ms === null || ms === undefined) return 'n/a';
  const sign = ms > 0 ? '+' : ms < 0 ? '-' : '';
  return `${sign}${formatMs(Math.abs(ms))}`;
}

function markdownCell(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ');
}

function testLabel(test) {
  const location = test.classname ? `${test.classname} › ` : '';
  return `${location}${test.name}`;
}

function trendIcon(trend) {
  if (trend === 'slower') return '⚠️ slower';
  if (trend === 'faster') return '✅ faster';
  if (trend === 'stable') return '➖ stable';
  return '🆕 baseline';
}

export function renderMarkdown(report, options = {}) {
  const { summary, tests } = report;
  const lines = [];
  const threshold = summary.regressionThresholdPct;
  const window = options.window ?? DEFAULTS.window;

  lines.push('# E2E Test Duration Trends');
  lines.push('');
  lines.push(`- Generated: ${report.generatedAt}`);
  lines.push(`- Run label: ${report.current.label ?? 'local'}`);
  if (report.current.branch) lines.push(`- Branch: ${report.current.branch}`);
  if (report.current.commit) lines.push(`- Commit: ${report.current.commit}`);
  lines.push(`- JUnit input: \`${options.inputPath ?? DEFAULTS.input}\``);
  lines.push(`- History runs recorded: ${report.historyRuns}`);
  lines.push('');

  lines.push('## Summary');
  lines.push('');
  lines.push(
    '| Metric | Current | Previous | Change | Avg (last ' + window + ') | Change vs avg |'
  );
  lines.push('|---|---:|---:|---:|---:|---:|');
  lines.push(
    `| Total duration | ${formatMs(summary.totalDurationMs)} | ${formatMs(summary.previousDurationMs)} | ${formatDeltaPct(summary.totalDeltaPct)} | ${formatMs(summary.averageDurationMs)} | ${formatDeltaPct(summary.averageDeltaPct)} |`
  );
  lines.push(
    `| Tests | ${summary.testCount} | ${summary.previousTestCount ?? 'n/a'} | n/a | n/a | n/a |`
  );
  lines.push(
    `| Passed / failed / skipped | ${summary.passed} / ${summary.failed} / ${summary.skipped} | | | | |`
  );
  lines.push(
    `| Slow tests / improvements (threshold ±${threshold}%) | ${summary.regressionCount} / ${summary.improvementCount} | | | | |`
  );
  lines.push('');

  if (summary.baselineRun) {
    lines.push(
      'This is the first recorded run. It becomes the baseline for the next run; re-run the E2E suite to see duration trends.'
    );
    lines.push('');
  }

  const recentRuns = options.recentRuns ?? [];
  if (recentRuns.length > 0) {
    lines.push('## Recent runs');
    lines.push('');
    lines.push('| Run | Timestamp | Tests | Total duration | Change |');
    lines.push('|---|---|---:|---:|---:|');
    let previous = null;
    for (const run of recentRuns) {
      const delta = previous !== null ? percentDelta(run.totals.timeMs, previous) : null;
      lines.push(
        `| ${markdownCell(run.label ?? 'local')} | ${markdownCell(run.timestamp)} | ${run.totals.tests} | ${formatMs(run.totals.timeMs)} | ${formatDeltaPct(delta)} |`
      );
      previous = run.totals.timeMs;
    }
    lines.push('');
  }

  lines.push('## Regressions');
  lines.push('');
  const regressions = tests.filter((test) => test.isRegression);
  if (regressions.length === 0) {
    lines.push(`No test grew by ${threshold}% or more above its rolling average.`);
  } else {
    lines.push('| Suite | Test | Current | Avg | Change |');
    lines.push('|---|---|---:|---:|---:|');
    for (const test of regressions) {
      lines.push(
        `| ${markdownCell(test.suite || '—')} | ${markdownCell(testLabel(test))} | ${formatMs(test.timeMs)} | ${formatMs(test.averageMs)} | ${formatDeltaPct(test.averageDeltaPct)} |`
      );
    }
  }
  lines.push('');

  lines.push('## Slowest tests');
  lines.push('');
  const slowest = tests.slice(0, 15);
  if (slowest.length === 0) {
    lines.push('No executed test durations were found in the JUnit report.');
  } else {
    lines.push('| Suite | Test | Current | Prev | Δ avg | Trend |');
    lines.push('|---|---|---:|---:|---:|---|');
    for (const test of slowest) {
      lines.push(
        `| ${markdownCell(test.suite || '—')} | ${markdownCell(testLabel(test))} | ${formatMs(test.timeMs)} | ${formatMs(test.previousMs)} | ${formatDeltaPct(test.averageDeltaPct)} | ${trendIcon(test.trend)} |`
      );
    }
  }
  lines.push('');

  lines.push('## All tests');
  lines.push('');
  lines.push('| Suite | Test | Current | Previous | Δ prev | Avg | Δ avg | Trend |');
  lines.push('|---|---|---:|---:|---:|---:|---:|---|');
  for (const test of tests) {
    lines.push(
      `| ${markdownCell(test.suite || '—')} | ${markdownCell(testLabel(test))} | ${formatMs(test.timeMs)} | ${formatMs(test.previousMs)} | ${formatDeltaMs(test.previousDeltaMs)} | ${formatMs(test.averageMs)} | ${formatDeltaPct(test.averageDeltaPct)} | ${trendIcon(test.trend)} |`
    );
  }
  lines.push('');
  lines.push(
    `Trends compare each test with the average of up to ${window} previous runs. Tests at least ${threshold}% slower are marked as regressions; skipped tests are counted in totals but not trended.`
  );
  lines.push('');

  return lines.join('\n');
}

function printHelp() {
  console.log(
    [
      'Usage: node scripts/report-duration-trends.mjs [options]',
      '',
      'Options:',
      '  --input <file>        Playwright JUnit XML (default: packages/e2e/test-results/junit.xml)',
      '  --history <file>      Duration history JSON (default: packages/e2e/reports/duration-history.json)',
      '  --output <file>       Markdown report (default: packages/e2e/reports/duration-trends.md)',
      '  --json <file>         JSON report (default: packages/e2e/reports/duration-trends.json)',
      '  --threshold <pct>     Slower threshold for regressions (default: 20)',
      '  --window <runs>       Previous runs in the rolling average (default: 5)',
      '  --max-history <runs>  Runs kept in history (default: 20)',
      '  --label <name>        Label for this run (default: GITHUB_REF_NAME or local)',
      '  --timestamp <iso>     Override run timestamp (default: now)',
      '  --help, -h            Show this help',
    ].join('\n')
  );
}

function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    printHelp();
    return 0;
  }

  if (!fs.existsSync(options.input)) {
    console.error(
      `[e2e-durations] JUnit report not found: ${options.input}. Run the E2E suite first (pnpm test:e2e).`
    );
    return 1;
  }

  const xml = fs.readFileSync(options.input, 'utf8');
  const parsed = parseJUnitXml(xml);

  const metadata = {
    timestamp: options.timestamp || new Date().toISOString(),
    label: options.label || process.env.GITHUB_REF_NAME || 'local',
    branch: process.env.GITHUB_REF_NAME || null,
    commit: process.env.GITHUB_SHA || null,
  };
  const currentRun = buildRun(parsed, metadata);

  const history = loadHistory(options.history);
  const previousRuns = history.runs;
  const trends = computeTrends(currentRun, previousRuns, options);
  const runs = [...previousRuns, currentRun].slice(-options.maxHistory);

  const report = {
    generatedAt: metadata.timestamp,
    input: options.input,
    current: currentRun,
    historyRuns: runs.length,
    summary: trends.summary,
    regressions: trends.regressions,
    tests: trends.tests,
    skippedTests: parsed.skippedTests,
  };

  writeFileEnsuringDir(options.history, `${JSON.stringify({ version: 1, runs }, null, 2)}\n`);
  writeFileEnsuringDir(options.json, `${JSON.stringify(report, null, 2)}\n`);
  writeFileEnsuringDir(
    options.output,
    renderMarkdown(report, {
      window: options.window,
      inputPath: options.input,
      recentRuns: runs,
    })
  );

  const { summary } = report;
  console.log('[e2e-durations] E2E test duration trends');
  console.log(
    `  tests: ${summary.testCount} | total: ${formatMs(summary.totalDurationMs)} | ` +
      `previous: ${formatMs(summary.previousDurationMs)} (${formatDeltaPct(summary.totalDeltaPct)}) | ` +
      `avg: ${formatMs(summary.averageDurationMs)} (${formatDeltaPct(summary.averageDeltaPct)})`
  );
  console.log(
    `  regressions (>= +${summary.regressionThresholdPct}%): ${summary.regressionCount} | ` +
      `improvements: ${summary.improvementCount}`
  );
  console.log(`  report: ${options.output}`);
  console.log(`  json: ${options.json}`);
  console.log(`  history: ${options.history} (${runs.length} run(s))`);

  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error(`[e2e-durations] ${error.message}`);
    process.exitCode = 1;
  }
}
