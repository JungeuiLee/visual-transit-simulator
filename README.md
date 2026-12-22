# Real-Time Transit Simulator

[![check](https://github.com/JungeuiLee/visual-transit-simulator/actions/workflows/check.yml/badge.svg)](https://github.com/JungeuiLee/visual-transit-simulator/actions/workflows/check.yml)

A real-time simulator of buses and trains on a university campus, drawn on a map in the browser. A
Node.js server runs one simulation for each browser connection and sends its state over a WebSocket.

![Demo: start the simulation, follow a bus, stop a line, hide and show the trains](docs/demo.gif)

## Features

- Buses and trains move on a Mapbox map of the campus, one step per second.
- Start and pause, the number of time steps, and the spacing between vehicles of each line.
- Stop a line for 10 time units with the dropdown: its vehicles stand still.
- Click a vehicle to follow it: its type, position, passengers and the CO2 of its last 5 time units.
- Stops are colored by the number of people waiting (0–4, 5–9, 10+), and vehicles are more solid
  when they carry more passengers.
- A stats panel with the active vehicles, the passengers on board and the CO2 of the current time
  unit.
- Checkboxes to hide and show buses and trains.

## Tech stack and architecture

TypeScript (strict) on Node.js 22, `node:http` and `ws` on the server, p5.js and Mapbox in the
browser, esbuild for the page bundle. Vitest, Playwright, ESLint, Prettier, dependency-cruiser and
GitHub Actions.

```mermaid
flowchart LR
  page["Browser page<br/>src/web<br/>p5.js + Mapbox"] <-->|"WebSocket, JSON"| server["Server<br/>src/server<br/>HTTP + sessions"]
  server --> sim["Simulation<br/>src/simulation<br/>simulator, config, commands"]
  sim --> model["Model<br/>src/model<br/>vehicles, stops, routes, lines"]
```

Each layer only imports the layers below it, and the browser code reaches the server only through
the WebSocket. `npm run arch` enforces these rules. [`ARCHITECTURE.md`](ARCHITECTURE.md) explains
them.

## Run it

You need Node.js 22.

```bash
npm ci
npm run build
npm start
```

Then open <http://localhost:7777/project/web_graphics/project.html>.

The map image needs a Mapbox token. It is optional: without it, everything works except the map
image. To add one, run `cp .env.example .env`, set `MAPBOX_TOKEN` in `.env`, and run
`npm run build` again.

More details (scripts, environment variables, known differences from the Java version) are in
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md).

## Built with AI agents

Claude Code agents wrote most of the code. They used an existing Java version of the simulator as
the specification and ported it to TypeScript, keeping its behavior, with a few
[known differences](docs/DEVELOPMENT.md#known-differences). The port and the page design went
through research, a reviewed plan, and then the code ([`docs/rpi/`](docs/rpi/)). The added features
did not. The rules for the agents are in [`CLAUDE.md`](CLAUDE.md).

- **Edit hooks.** When the agent's Edit or Write tool changes a TypeScript file, hooks run Prettier,
  the type checker, ESLint and the architecture rules ([`.claude/hooks/`](.claude/hooks/)). When a
  check fails, the hook reports the errors to the agent.
- **Reviewer subagent.** [`port-reviewer`](.claude/agents/port-reviewer.md) is a read-only subagent.
  It compares one TypeScript file with the Java class it ports and lists every difference in
  behavior, with file and line on both sides.
- **Stop hook.** The edit hooks run only after the Edit and Write tools, not after shell commands or
  scripts, and the agents sometimes changed files that way. That is why there is a Stop hook
  ([`stop-check.sh`](.claude/hooks/stop-check.sh)). When the agent tries to finish with uncommitted
  changes, it runs the format check, lint, type check, architecture rules and unit tests on the
  whole project. If one fails, it blocks the agent from finishing, but only once.

**Do the guardrails catch bugs?** 10 small bugs were planted, one at a time, in a copy of the code.
Each one changed the messages the server sends to the page.

| Check                                  | Bugs caught    |
| -------------------------------------- | -------------- |
| Type check, lint, architecture rules   | 0 / 10         |
| Unit tests                             | 10 / 10        |
| `port-reviewer` subagent               | 10 / 10        |
| `port-reviewer` on 3 files with no bug | 0 false alarms |

The sample is small: each bug was one small edit in a file with a direct Java version, and each
check ran once per bug. The method, all results and the limits are in
[`docs/experiments/guardrails.md`](docs/experiments/guardrails.md).

## Tests

- **283 unit tests** (Vitest, 41 files in `tests/unit/`): `npm test`
- **87 end-to-end tests** (Playwright, 15 files in `tests/e2e/`). They start real servers and drive
  WebSocket clients and a real Chromium page. Install them once, then run them:

  ```bash
  npm --prefix tests/e2e install
  npx --prefix tests/e2e playwright install chromium
  npm run test:e2e
  ```

  The test that checks the Mapbox map request is skipped when the page has no Mapbox token.

`npm run check` runs the format check, lint, type check, architecture rules, unit tests and
end-to-end tests, in that order. CI runs it on every pull request and every push to `main`.

## Map data

Map tiles from [Mapbox](https://www.mapbox.com/about/maps/), map data from
[OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
