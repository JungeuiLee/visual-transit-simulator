#!/usr/bin/env node
// Runs the end-to-end suite one phase at a time, all on a single port.
//
//   node scripts/run-e2e.mjs                 # from tests/e2e/; builds and tests the repository root
//
// Options:
//   --root <dir>                               repository root to build and start (default: ../..)
//   --phases deterministic,random,testconfig   which server modes to run (default: all, in the order of
//                                              PHASES in servers.mjs; config-<name> for each other config)
//   --port 7777                                port the server listens on (default 7777)
//   --external                                 don't build or start/stop servers; use the one already
//                                              running at VTS_BASE_URL (or --port) for every requested phase
//   -- <args>                                  extra arguments passed to `playwright test`
//
// Each phase starts a fresh server in the right mode, runs its Playwright
// projects, then stops the server:
//   deterministic -> project "deterministic"   (cases 1–5, 43–49, 51–57, 61–67)
//   random        -> projects "random", "gui"  (cases 6–21, 24–36, 50, 58–60, 70–74, 80–86, 90–96)
//   testconfig    -> project "testconfig"      (cases 22–23)
//   config-<name> -> project "config-<name>"   (cases 37–42 and 97, deterministic, fixtures/configs/<name>.txt)

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { E2E_DIR, PHASES, REPO_ROOT, buildServer, startServer } from './servers.mjs';

const PHASE_PROJECTS = Object.fromEntries(Object.entries(PHASES).map(([name, p]) => [name, p.projects]));

function parseArgs(argv) {
  const opts = { root: REPO_ROOT, phases: Object.keys(PHASE_PROJECTS), port: 7777, external: false, extra: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      opts.extra = argv.slice(i + 1);
      break;
    } else if (a === '--root') opts.root = path.resolve(argv[++i]);
    else if (a === '--phases') opts.phases = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--port') opts.port = Number(argv[++i]);
    else if (a === '--external') opts.external = true;
    else throw new Error(`unknown argument ${a}`);
  }
  for (const p of opts.phases) if (!PHASE_PROJECTS[p]) throw new Error(`unknown phase ${p}`);
  return opts;
}

function runPlaywright(projects, baseUrl, phase, opts) {
  const env = { ...process.env, VTS_BASE_URL: baseUrl, VTS_PHASE: opts.external ? `external-${phase}` : phase };
  const args = ['playwright', 'test', ...projects.map((p) => `--project=${p}`), ...opts.extra];
  console.log(`\n▶ ${phase}: npx ${args.join(' ')}  (${baseUrl})`);
  const res = spawnSync('npx', args, { cwd: E2E_DIR, env, stdio: 'inherit' });
  return res.status ?? 1;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const logDir = path.join(E2E_DIR, 'server-logs');
  const results = [];

  if (!opts.external) {
    console.log('building the simulator (npm run build)…');
    buildServer(opts.root, logDir);
  }

  for (const phase of opts.phases) {
    const projects = PHASE_PROJECTS[phase];
    if (opts.external) {
      const baseUrl = process.env.VTS_BASE_URL ?? `http://localhost:${opts.port}`;
      results.push([phase, runPlaywright(projects, baseUrl, phase, opts)]);
      continue;
    }
    console.log(`\n■ starting the server in ${phase} mode on port ${opts.port}…`);
    let server;
    try {
      server = await startServer({ root: opts.root, mode: phase, port: opts.port, logDir });
    } catch (e) {
      console.error(`could not start the server for ${phase}: ${e.message} (logs in ${logDir})`);
      results.push([phase, 1]);
      continue;
    }
    try {
      results.push([phase, runPlaywright(projects, server.baseUrl, phase, opts)]);
    } finally {
      console.log(`■ stopping the server (${phase})…`);
      await server.stop().catch((e) => console.error(e.message));
    }
  }

  console.log('\nSummary');
  for (const [phase, code] of results) console.log(`  ${code === 0 ? 'PASS' : 'FAIL'}  ${phase} (${PHASE_PROJECTS[phase].join(', ')})`);
  process.exit(results.every(([, c]) => c === 0) ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
