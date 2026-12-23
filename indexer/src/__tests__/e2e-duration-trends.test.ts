/**
 * Issue #455 – E2E test duration trends report.
 *
 * The reporter script parses Playwright's JUnit XML, records a short history,
 * and compares current test durations with earlier runs. These tests cover:
 *   - JUnit parsing (projects, passed/failed/skipped, self-closing tags)
 *   - baseline, slower, faster and stable trends
 *   - history trimming and missing-input error handling
 *   - package script, workflow, cache and documentation wiring
 */

import { spawnSync, type SpawnSyncReturns } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const repoRoot = path.resolve(__dirname, '../../../');
const scriptPath = path.join(repoRoot, 'packages/e2e/scripts/report-duration-trends.mjs');

interface CaseFixture {
  name: string;
  classname: string;
  time: number;
  status?: 'passed' | 'failed' | 'skipped';
}

function junitXml(suites: Array<{ name: string; cases: CaseFixture[] }>): string {
  const suiteXml = suites
    .map((suite) => {
      const cases = suite.cases
        .map((test) => {
          const body =
            test.status === 'failed'
              ? '<failure message="boom"/>'
              : test.status === 'skipped'
                ? '<skipped/>'
                : '';
          const close = body ? `>${body}</testcase>` : ' />';
          return `<testcase name="${test.name}" classname="${test.classname}" time="${test.time}"${close}`;
        })
        .join('\n');
      return `<testsuite name="${suite.name}">\n${cases}\n</testsuite>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites>\n${suiteXml}\n</testsuites>\n`;
}

function runReport(args: string[]): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
}

function readRepoFile(relativePath: string): string {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

describe('E2E test duration trends (issue #455)', () => {
  it('records a baseline run from JUnit XML and excludes skipped tests from trends', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-durations-'));
    const input = path.join(tmpRoot, 'junit.xml');
    const history = path.join(tmpRoot, 'duration-history.json');
    const output = path.join(tmpRoot, 'duration-trends.md');
    const json = path.join(tmpRoot, 'duration-trends.json');

    try {
      fs.writeFileSync(
        input,
        junitXml([
          {
            name: 'chromium',
            cases: [
              { name: 'logs in successfully', classname: 'auth.spec.ts', time: 2 },
              { name: 'skipped test', classname: 'auth.spec.ts', time: 0, status: 'skipped' },
            ],
          },
          {
            name: 'firefox',
            cases: [
              {
                name: 'renders dashboard',
                classname: 'dashboard.spec.ts',
                time: 5,
                status: 'failed',
              },
            ],
          },
        ])
      );

      const result = runReport([
        '--input',
        input,
        '--history',
        history,
        '--output',
        output,
        '--json',
        json,
        '--timestamp',
        '2026-12-22T10:00:00.000Z',
        '--label',
        'main',
      ]);

      expect(result.status).toBe(0);
      expect(result.stdout).toContain('E2E test duration trends');

      const stored = JSON.parse(fs.readFileSync(history, 'utf8'));
      expect(stored.runs).toHaveLength(1);

      const report = JSON.parse(fs.readFileSync(json, 'utf8'));
      expect(report.summary).toMatchObject({
        testCount: 3,
        passed: 1,
        failed: 1,
        skipped: 1,
        totalDurationMs: 7000,
        baselineRun: true,
        regressionCount: 0,
      });
      expect(report.tests.map((test: { name: string }) => test.name)).toEqual([
        'renders dashboard',
        'logs in successfully',
      ]);
      expect(report.regressions).toEqual([]);

      const markdown = fs.readFileSync(output, 'utf8');
      expect(markdown).toContain('# E2E Test Duration Trends');
      expect(markdown).toContain('This is the first recorded run');
      expect(markdown).toContain('auth.spec.ts › logs in successfully');
      expect(markdown).toContain('dashboard.spec.ts › renders dashboard');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('flags slower tests, improves faster tests, and compares against rolling history', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-durations-'));
    const input = path.join(tmpRoot, 'junit.xml');
    const history = path.join(tmpRoot, 'duration-history.json');
    const output = path.join(tmpRoot, 'duration-trends.md');
    const json = path.join(tmpRoot, 'duration-trends.json');

    const writeCases = (times: { login: number; logout: number; dashboard: number }) => {
      fs.writeFileSync(
        input,
        junitXml([
          {
            name: 'chromium',
            cases: [
              { name: 'logs in successfully', classname: 'auth.spec.ts', time: times.login },
              { name: 'logs out successfully', classname: 'auth.spec.ts', time: times.logout },
              {
                name: 'renders dashboard',
                classname: 'dashboard.spec.ts',
                time: times.dashboard,
              },
            ],
          },
        ])
      );
    };

    const args = [
      '--input',
      input,
      '--history',
      history,
      '--output',
      output,
      '--json',
      json,
      '--threshold',
      '20',
    ];

    try {
      writeCases({ login: 2, logout: 2, dashboard: 5 });
      expect(
        runReport([...args, '--timestamp', '2026-12-22T10:00:00.000Z', '--label', 'main']).status
      ).toBe(0);

      writeCases({ login: 3, logout: 1, dashboard: 5 });
      const second = runReport([
        ...args,
        '--timestamp',
        '2026-12-22T11:00:00.000Z',
        '--label',
        'main',
      ]);
      expect(second.status).toBe(0);

      const report = JSON.parse(fs.readFileSync(json, 'utf8'));
      expect(report.summary).toMatchObject({
        baselineRun: false,
        regressionCount: 1,
        improvementCount: 1,
        previousDurationMs: 9000,
        totalDurationMs: 9000,
      });
      expect(report.regressions).toEqual(['chromium::auth.spec.ts::logs in successfully']);

      const byName = Object.fromEntries(
        report.tests.map((test: { name: string; trend: string; averageDeltaPct: number }) => [
          test.name,
          test,
        ])
      );
      expect(byName['logs in successfully'].trend).toBe('slower');
      expect(byName['logs in successfully'].averageDeltaPct).toBeCloseTo(50, 5);
      expect(byName['logs out successfully'].trend).toBe('faster');
      expect(byName['logs out successfully'].averageDeltaPct).toBeCloseTo(-50, 5);
      expect(byName['renders dashboard'].trend).toBe('stable');

      const markdown = fs.readFileSync(output, 'utf8');
      expect(markdown).toContain('## Regressions');
      expect(markdown).toContain('⚠️ slower');
      expect(markdown).toContain('✅ faster');
      expect(markdown).toContain('## Recent runs');

      const stored = JSON.parse(fs.readFileSync(history, 'utf8'));
      expect(stored.runs).toHaveLength(2);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('trims history to max-history and fails clearly when the JUnit report is missing', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-durations-'));
    const input = path.join(tmpRoot, 'junit.xml');
    const history = path.join(tmpRoot, 'duration-history.json');
    const output = path.join(tmpRoot, 'duration-trends.md');
    const json = path.join(tmpRoot, 'duration-trends.json');

    try {
      fs.writeFileSync(
        input,
        junitXml([
          {
            name: 'chromium',
            cases: [{ name: 'works', classname: 'sample.spec.ts', time: 1 }],
          },
        ])
      );

      for (const hour of ['10', '11', '12']) {
        const result = runReport([
          '--input',
          input,
          '--history',
          history,
          '--output',
          output,
          '--json',
          json,
          '--max-history',
          '2',
          '--timestamp',
          `2026-12-22T${hour}:00:00.000Z`,
        ]);
        expect(result.status).toBe(0);
      }

      const stored = JSON.parse(fs.readFileSync(history, 'utf8'));
      expect(stored.runs).toHaveLength(2);
      expect(stored.runs.map((run: { timestamp: string }) => run.timestamp)).toEqual([
        '2026-12-22T11:00:00.000Z',
        '2026-12-22T12:00:00.000Z',
      ]);

      const missing = runReport([
        '--input',
        path.join(tmpRoot, 'does-not-exist.xml'),
        '--history',
        history,
        '--output',
        output,
        '--json',
        json,
      ]);
      expect(missing.status).toBe(1);
      expect(missing.stderr).toContain('JUnit report not found');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('wires the report into package scripts, E2E workflows, artifacts and docs', () => {
    const pkg = JSON.parse(readRepoFile('packages/e2e/package.json'));
    expect(pkg.scripts['report:durations']).toContain('report-duration-trends.mjs');

    for (const workflow of ['e2e-tests.yml', 'ci.yml']) {
      const content = readRepoFile(`.github/workflows/${workflow}`);
      expect(content).toContain('Report E2E test duration trends');
      expect(content).toContain('report:durations');
      expect(content).toContain('Restore E2E duration history');
      expect(content).toContain('Save E2E duration history');
      expect(content).toContain('e2e-duration-history-');
      expect(content).toContain('actions/cache/restore@');
      expect(content).toContain('actions/cache/save@');
      expect(content).toContain('packages/e2e/reports/');
      expect(content).toContain('duration-trends.json');
    }

    const guide = readRepoFile('packages/e2e/E2E_TESTING_GUIDE.md');
    expect(guide).toContain('e2e-duration-trends: report:durations');
    expect(guide).toContain('report:durations');
    expect(guide).toContain('reports/duration-history.json');
    expect(guide).toContain('reports/duration-trends.md');
    expect(guide).toContain('--threshold');

    const readme = readRepoFile('packages/e2e/README.md');
    expect(readme).toContain('report:durations');
    expect(readme).toContain('scripts/report-duration-trends.mjs');

    const notes = readRepoFile('docs/CI_OPERATIONAL_NOTES.md');
    expect(notes).toContain('report:durations');
    expect(notes).toContain('duration-trends.md');
    expect(notes).toContain('duration-history.json');
    expect(notes).toContain('e2e-duration-history-');

    const gettingStarted = readRepoFile('packages/e2e/GETTING_STARTED.md');
    expect(gettingStarted).toContain('report:durations');
  });
});
