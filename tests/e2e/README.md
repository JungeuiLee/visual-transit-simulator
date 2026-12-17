# VTS end-to-end tests

These are 87 end-to-end cases (numbered 1–67, 70–74, 80–86 and 90–97, see Layout below). They only use the
public interface of the simulator: HTTP for the page and the WebSocket at
`/project/simulator` (subprotocol `web_server`). Nothing in them depends on the source
code in `src/`.

## Running

From the repository root:

```bash
npm --prefix tests/e2e install
npx --prefix tests/e2e playwright install chromium   # once, for the cases that open the page

npm run test:e2e
```

Or from this folder:

```bash
cd tests/e2e
npm install
npx playwright install chromium      # once, for the cases that open the page

npm test                             # Playwright builds and starts the servers (webServer)
```

Each mode needs its own server, started fresh for the run:

| server mode                                                                                       | project(s)      | cases                    | port      |
| ------------------------------------------------------------------------------------------------- | --------------- | ------------------------ | --------- |
| deterministic passengers                                                                          | `deterministic` | 1–5, 43–49, 51–57, 61–67 | 7778      |
| normal (random passengers)                                                                        | `random`, `gui` | 6–21, 24–36, 50, 58–60, 70–74, 80–86, 90–96 | 7777 |
| `fixtures/test-config.txt` as the config                                                          | `testconfig`    | 22–23                    | 7779      |
| deterministic, `fixtures/configs/<name>.txt` (one server per file, `fixtures/configs/index.json`) | `config-<name>` | 37–42, 97                | 7780–7785 |

`npx playwright test` (what `npm test` here and the root `npm run test:e2e` run) uses
Playwright's `webServer` (`playwright.config.ts`): from the repository root (`../..`) it runs
`npm run build && npm start` for the first server, then `npm start` for the other eight, with
`PORT`, `VTS_DETERMINISTIC=1` and/or `VTS_CONFIG=<abs path of the config file>` in the
environment. Each project talks to its server through its `baseURL`. Nothing may already
listen on 7777–7785. Playwright stops the servers when the run ends.

To run only some of the cases, pass Playwright arguments, for example
`npm run test:e2e -- -- --grep "case 2[0-4]"` from the repository root, or
`npx playwright test --project=gui` here.

### Phase runner

`scripts/run-e2e.mjs` is an alternative to `webServer` that uses a single port. It starts
**one server per phase** (`deterministic`; `random` with the GUI; `testconfig`;
`config-<name>` for each other config file), runs that phase's projects with `VTS_BASE_URL`
set (then Playwright starts no server), and stops it. `npm run build` runs once in the
repository root, then `npm start` for each phase, with `VTS_DETERMINISTIC=1` or
`VTS_CONFIG=<abs path of the config file>` (and `PORT=7777`) in the environment:

```bash
cd tests/e2e
npm run test:phases                  # or: node scripts/run-e2e.mjs [options]
```

Options (after `npm run test:phases --`): `--phases random,testconfig`, `--port 7777`,
`--root <dir>` (default `../..`), and `-- <playwright args>` (for example
`-- --grep "case 2[0-4]"`). With `--external`, you start the server yourself
and the runner uses the one already running at `VTS_BASE_URL`, for example
`VTS_BASE_URL=http://localhost:7777 node scripts/run-e2e.mjs --external --phases random`.
Server logs go to `server-logs/` and HTML reports to `playwright-report/<phase>/`.

## Expected values

- Every expected value is written in the cases themselves. For example: case 1, bus
  1000 has 25 passengers and CO2 54; case 4, buses 1006–1009 carry 5/11/0/12 passengers.
- Many cases run several steps and record a snapshot after each one (`lib/steps.ts`); the
  checks then read particular steps (ids, types, capacities, passengers, CO2, people waiting)
  or every step (for example, cases 24–27 check that each vehicle is on its route).
- When the simulator's behaviour changes on purpose, update the expected values in the
  affected cases in the same change.

## Notes

- **Fresh server for cases 1–5.** The deterministic name and destination counters are
  global to the server process and keep counting across connections, so the deterministic
  server must not have served anything before. `webServer` and the runner both start a new
  one; with `VTS_BASE_URL` or `--external`, restart the server first. Cases 43–49, 51–57 and 61–67 run
  after them on the same server and do not depend on the counters. Playwright runs the files of a
  project in alphabetical order, so a new file for this server must sort after
  `deterministic.spec.ts`.
- **Port.** The tests expect the page and the socket on the same host and port. The
  server listens on `PORT` (default 7777).
- **Mapbox key.** Case 29 needs a Mapbox key in the served `sketch.js`, because without one
  Mappa never requests the map; without a key it is skipped. The build takes the key from
  `MAPBOX_TOKEN` in the `.env` file at the repository root.
  The GUI tests replace the map image with a plain grey image and
  serve `mappa.js` locally, so the map content and network access don't affect pixel
  checks.
- **TS build.** If the TS build or lint picks up `tests/e2e/` (for example, a root
  `tsconfig` that includes `**/*`), add it to its `exclude`.
- **Close reason.** When a message makes the server fail, only the close code (1002) is
  checked, not the close reason text.

## Layout

```
playwright.config.ts    projects, and webServer (nine servers, one per mode)
scripts/run-e2e.mjs     phase runner (starts/stops one server per phase)
scripts/servers.mjs     starts and stops the server under test
lib/ws-client.ts        WebSocket client
lib/config.ts           stops/routes/lines expected from config.txt and the test config
lib/steps.ts            per-step snapshots: update, then read the vehicles and routes
lib/gui.ts              page helpers: map projection, canvas pixels, drawn text, sent/received frames,
                        the stop colour rule (`stopRgb`, `sampledStops`, `hoverTarget`) and the route colour
tests/deterministic.spec.ts   1–5
tests/line-issue.spec.ts 43–49
tests/occupancy.spec.ts 61–64 (opens the page, like the GUI cases)
tests/stop-colors.spec.ts 65–67 (opens the page, like the GUI cases)
tests/vehicle-co2.spec.ts 51–57
tests/random-passengers.spec.ts 6
tests/protocol.spec.ts  7–21
tests/test-config.spec.ts 22–23
tests/simulation.spec.ts 24–27
tests/gui.spec.ts       28–36, 50, 58–60
tests/vehicle-filter.spec.ts 70–74 (opens the page, project gui)
tests/stats-panel.spec.ts 80–86 (opens the page, project gui)
tests/page-design.spec.ts 90–96 (opens the page, project gui: layout, status, legend, scrolling)
tests/configs.spec.ts   37–42 (one project per config file, `grep` picks its case)
tests/config-page.spec.ts 97 (the page with three-lines.txt; `pageCase` in index.json, project config-three-lines)
fixtures/               test-config.txt, configs/*.txt + index.json
```
