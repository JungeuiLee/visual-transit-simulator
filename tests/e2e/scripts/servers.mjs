// Starts and stops the VTS server under test in one of the modes of PHASES:
//   random          – the normal server (random passengers, default config.txt)
//   deterministic   – deterministic passenger generation
//   testconfig      – the small test configuration in fixtures/test-config.txt
//   config-<name>   – deterministic, with fixtures/configs/<name>.txt (fixtures/configs/index.json)
//
// `npm run build` runs once (buildServer), then each phase runs `npm start` with
// VTS_DETERMINISTIC=1 and/or VTS_CONFIG=<file> (and PORT) in the environment.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const E2E_DIR = path.resolve(here, '..');
/** The repository root: the folder with the simulator's package.json. */
export const REPO_ROOT = path.resolve(E2E_DIR, '../..');
export const TEST_CONFIG = path.join(E2E_DIR, 'fixtures', 'test-config.txt');
const CONFIGS_DIR = path.join(E2E_DIR, 'fixtures', 'configs');
const CONFIGS = JSON.parse(fs.readFileSync(path.join(CONFIGS_DIR, 'index.json'), 'utf8'));

/** Each phase: the Playwright projects it runs, and how its server is set up. */
export const PHASES = {
  deterministic: { projects: ['deterministic'], deterministic: true, config: null },
  random: { projects: ['random', 'gui'], deterministic: false, config: null },
  testconfig: { projects: ['testconfig'], deterministic: false, config: TEST_CONFIG },
  ...Object.fromEntries(
    CONFIGS.map((c) => [
      `config-${c.name}`,
      { projects: [`config-${c.name}`], deterministic: true, config: path.join(CONFIGS_DIR, `${c.name}.txt`) },
    ]),
  ),
};

const PAGE_PATH = '/project/web_graphics/project.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitForHttp(baseUrl, timeoutMs, child) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) {
      throw new Error(`server process exited early with code ${child.exitCode}`);
    }
    try {
      const res = await fetch(baseUrl + PAGE_PATH);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(1000);
  }
  throw new Error(`server at ${baseUrl} did not come up within ${timeoutMs / 1000}s`);
}

async function waitForPortFree(baseUrl, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await fetch(baseUrl + PAGE_PATH, { signal: AbortSignal.timeout(1000) });
    } catch {
      return true;
    }
    await sleep(500);
  }
  return false;
}

function killGroup(child, signal) {
  try {
    process.kill(-child.pid, signal);
  } catch {
    /* already gone */
  }
}

function pipeLog(child, logFile) {
  const out = fs.createWriteStream(logFile, { flags: 'a' });
  child.stdout?.pipe(out);
  child.stderr?.pipe(out);
}

/**
 * @param {{root:string, mode:string, port:number, logDir:string}} opts
 * @returns {Promise<{baseUrl:string, logFile:string, stop:()=>Promise<void>}>}
 */
export async function startServer(opts) {
  const { root, mode, port, logDir } = opts;
  const baseUrl = `http://localhost:${port}`;
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, `${mode}.log`);
  fs.writeFileSync(logFile, '');

  if (!(await waitForPortFree(baseUrl, 1000))) {
    throw new Error(`something is already listening on port ${port}; stop it first`);
  }

  const env = { ...process.env, PORT: String(port) };
  delete env.VTS_DETERMINISTIC;
  delete env.VTS_CONFIG;
  if (PHASES[mode].deterministic) env.VTS_DETERMINISTIC = '1';
  if (PHASES[mode].config) env.VTS_CONFIG = PHASES[mode].config;
  const child = spawn('npm', ['start'], { cwd: root, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  pipeLog(child, logFile);
  await waitForHttp(baseUrl, 2 * 60_000, child);

  // Give the WebSocket endpoint a moment after the page is served.
  await sleep(1000);

  return {
    baseUrl,
    logFile,
    async stop() {
      const exited = new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
      killGroup(child, 'SIGTERM');
      await Promise.race([exited, sleep(5_000)]);
      killGroup(child, 'SIGKILL');
      if (!(await waitForPortFree(baseUrl, 30_000))) {
        throw new Error(`server on port ${port} did not shut down`);
      }
    },
  };
}

/** `npm run build` in the repository root; throws (log in logDir/build.log) when it fails. */
export function buildServer(root, logDir) {
  fs.mkdirSync(logDir, { recursive: true });
  const res = spawnSync('npm', ['run', 'build'], { cwd: root, encoding: 'utf8' });
  fs.writeFileSync(path.join(logDir, 'build.log'), (res.stdout ?? '') + (res.stderr ?? ''));
  if (res.status !== 0) throw new Error(`npm run build failed (see ${path.join(logDir, 'build.log')})`);
}
