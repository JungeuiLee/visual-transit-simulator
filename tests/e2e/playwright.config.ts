import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// `npm run test:e2e` at the repository root, or `npm test` / `npx playwright test` here:
// Playwright's webServer builds the simulator (`npm run build`) and starts it (`npm start`) once
// per mode, each on its own port:
//   7777  normal (random) mode, default config   → projects random, gui
//   7778  deterministic mode (VTS_DETERMINISTIC=1) → project deterministic
//   7779  the small test configuration (VTS_CONFIG) → project testconfig
//   7780… one per file of fixtures/configs/index.json, deterministic → project config-<name>
// The servers are fresh for every run: the deterministic counters live as long as the server.
//
// A server you started yourself: set VTS_BASE_URL and Playwright starts nothing.
// scripts/run-e2e.mjs does this, one server per phase on a single port.
const external = process.env.VTS_BASE_URL;
const phase = process.env.VTS_PHASE ?? (external ? 'manual' : 'all');

const ROOT = path.resolve(__dirname, '../..');
const PAGE = '/project/web_graphics/project.html';
const DEFAULT_CONFIG = path.join(ROOT, 'resources/config.txt');
const TEST_CONFIG = path.join(__dirname, 'fixtures/test-config.txt');
const CONFIGS_DIR = path.join(__dirname, 'fixtures/configs');
// cases 37–42: other configuration files, each on its own fresh deterministic server
const CONFIGS: Array<{ case: number; name: string; port: number; pageCase?: number }> = JSON.parse(
  fs.readFileSync(path.join(CONFIGS_DIR, 'index.json'), 'utf8'),
);

const PORTS = { random: 7777, deterministic: 7778, testconfig: 7779 };
const baseURL = (port: number) => external ?? `http://localhost:${port}`;

function server(port: number, command: string, env: Record<string, string>) {
  return {
    command,
    cwd: ROOT,
    url: `http://localhost:${port}${PAGE}`,
    env: { PORT: String(port), VTS_DETERMINISTIC: '0', VTS_CONFIG: DEFAULT_CONFIG, ...env },
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'ignore' as const,
    stderr: 'pipe' as const,
    // stop with SIGTERM so that the server exits normally (and writes any V8 coverage data)
    gracefulShutdown: { signal: 'SIGTERM' as const, timeout: 5_000 },
  };
}

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 5_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: `playwright-report/${phase}` }]],
  outputDir: `test-results/${phase}`,
  // The servers start one after the other: the first one builds, the others reuse the build.
  webServer: external
    ? undefined
    : [
        server(PORTS.random, 'npm run build && npm start', {}),
        server(PORTS.deterministic, 'npm start', { VTS_DETERMINISTIC: '1' }),
        server(PORTS.testconfig, 'npm start', { VTS_CONFIG: TEST_CONFIG }),
        ...CONFIGS.map((c) =>
          server(c.port, 'npm start', { VTS_DETERMINISTIC: '1', VTS_CONFIG: path.join(CONFIGS_DIR, `${c.name}.txt`) }),
        ),
      ],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // deterministic mode (VTS_DETERMINISTIC=1). One worker runs the files of a project in
    // alphabetical order, and cases 1–5 (deterministic.spec.ts) need a server that has served
    // nothing yet: a file added here must sort after "deterministic". occupancy.spec.ts opens the
    // page, so this project needs Chromium too.
    { name: 'deterministic', testMatch: /(deterministic|line-issue|occupancy|vehicle-co2|stop-colors)\.spec\.ts/, use: { baseURL: baseURL(PORTS.deterministic) } },
    // normal server, default config
    { name: 'random', testMatch: /(random-passengers|protocol|simulation)\.spec\.ts/, use: { baseURL: baseURL(PORTS.random) } },
    // the GUI cases, the vehicle type filter (cases 70–74) and the stats panel (cases 80–86) and the page design (cases 90–96), which open the page
    { name: 'gui', testMatch: /(gui|vehicle-filter|stats-panel|page-design)\.spec\.ts/, use: { baseURL: baseURL(PORTS.random) } },
    // fixtures/test-config.txt (VTS_CONFIG)
    { name: 'testconfig', testMatch: /test-config\.spec\.ts/, use: { baseURL: baseURL(PORTS.testconfig) } },
    // fixtures/configs/<name>.txt, deterministic: one project per file, running only that file's case,
    // and its page case (`pageCase` in index.json, config-page.spec.ts) when it has one. config-page sorts
    // before configs, so the page case runs first: it opens the page but never clicks Start, so the
    // passenger counters of the fresh server are still at zero for the file's case.
    ...CONFIGS.map((c) => ({
      name: `config-${c.name}`,
      testMatch: /(configs|config-page)\.spec\.ts/,
      grep: new RegExp(`case (${[c.case, ...(c.pageCase ? [c.pageCase] : [])].join('|')}):`),
      use: { baseURL: baseURL(c.port) },
    })),
  ],
});
