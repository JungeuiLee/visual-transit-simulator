# VTS TypeScript port

TypeScript port of the Java **Visual Transit Simulator** (VTS). The Java application is
in `../vts` (read-only, next to this repo). It simulates buses and trains on a university
campus: a Node server runs one simulation per WebSocket connection, and a p5.js page
draws it on a Mapbox map.

**The Java code is the specification.** Port behaviour exactly, including what looks
wrong: odd conditions, off-by-one loops, magic constants, quirky JSON. If the Java code
does something strange, keep it the same. Do not fix it, do not "improve" it. When in
doubt, read the Java class again; never guess.

Never copy Java code into this repo. Only `config.txt`, the Mapbox token and the browser
libraries we decide to keep (`p5`, `d3`) may come from `../vts`.

## Stack and contract

TypeScript strict, Node 22, npm, ESM. `tsx` for dev, `tsc` for build (output in `dist/`).
HTTP with `node:http`; WebSocket with the `ws` package.

- GUI: `http://localhost:7777/project/web_graphics/project.html`
- WebSocket: `ws://localhost:7777/project/simulator`, subprotocol `web_server`
- `VTS_CONFIG`: path of the configuration file (default: our copy of `config.txt`)
- `VTS_DETERMINISTIC=1`: deterministic passenger generation (see below)
- `PORT`: server port (default 7777; the e2e suite runs servers on 7777–7785)
- `MAPBOX_TOKEN` in `.env` (never committed; template `.env.example`): inlined into the page by `npm run build:web`

## Commands

| Command                | What it does                                                  |
| ---------------------- | ------------------------------------------------------------- |
| `npm run dev`          | `build:web` once, then `tsx watch` the server (7777)          |
| `npm run build`        | `tsc`: server to `dist/`, then `build:web`                    |
| `npm run build:web`    | esbuild: `src/web` to `public/web_graphics/sketch.js` (.env)  |
| `npm start`            | Run the built server (`node dist/server/main.js`)             |
| `npm run typecheck`    | `tsc --noEmit`: root, `src/web`, then the e2e package         |
| `npm run lint`         | ESLint, `--max-warnings 0`                                    |
| `npm run format`       | Prettier, write                                               |
| `npm run format:check` | Prettier, check only                                          |
| `npm test`             | Vitest unit tests (`tests/unit`)                              |
| `npm run test:e2e`     | Playwright (`tests/e2e` package); builds, starts 9 servers    |
| `npm run arch`         | dependency-cruiser rules on `src/`                            |
| `npm run check`        | format:check, lint, typecheck, arch, test, test:e2e, in order |

Run `npm run check` before saying a change is done.

## Layout and Java mapping

```
src/model/       domain model (no I/O, no networking)
src/simulation/  simulator, config reading, commands
src/server/      HTTP server, WebSocket sessions, entry point (main.ts)
src/web/         the page (sketch.ts, p5 global mode), bundled to public/web_graphics/sketch.js
scripts/         build-web.mjs (esbuild, Mapbox token from .env)
public/          static browser files, served under /project/
tests/unit/      Vitest
tests/e2e/       Playwright suite, its own npm package (WebSocket clients and browser)
docs/rpi/        Research-Plan-Implement documents
```

| Java (`../vts/app/src/main/...`)                             | TypeScript                        |
| ------------------------------------------------------------ | --------------------------------- |
| `java/.../project/model/*`                                   | `src/model/`                      |
| `java/.../project/webserver/*` (simulator, config, commands) | `src/simulation/`                 |
| `java/.../project/webserver/WebServerSession*`               | `src/server/`                     |
| `webapp/web_graphics/sketch.js`                              | `src/web/sketch.ts` (new page)    |
| `webapp/web_graphics/*` (`p5.js`, `d3.v4.min.js`)            | `public/web_graphics/` (copies)   |
| `resources/config.txt`                                       | copy in the repo, read by default |

`ARCHITECTURE.md` ("Java → TypeScript mapping") has the full class-by-class table.

## Porting a Java class

- One Java class becomes one module with the same PascalCase name
  (`Bus.java` → `src/model/Bus.ts`), exporting one class. Keep method and field names.
- Keep the same methods, the same order of statements, the same conditions and
  constants. Port line by line; do not merge, reorder or simplify logic.
- Abstract classes stay `abstract`; interfaces stay `interface`; `instanceof` checks stay.
- `private`/`public` stay; public mutable fields stay fields (no getters added).
- Java `static` fields become module-level `let` or `static` class fields: they live for
  the whole server process.
- `int` arithmetic: use `Math.trunc` for integer division, and watch `%` with negatives
  and `++` post-increment semantics. `double` is `number`.
- `List<T>` becomes `T[]`; `list.get(i)` becomes `list[i]`; `remove(i)` becomes
  `splice(i, 1)[0]`; `add(i, x)` becomes `splice(i, 0, x)`.
- `String.equals` becomes `===`; `RuntimeException` becomes `throw new Error(...)`.
- JSON sent to the browser must match Gson output: same keys, same order, same values.
- Console output is **not** part of the contract ("Stack and contract" above). Keep the
  `console.log` messages already ported from `System.out.println`, but do not add work or
  tests just to match Java's console text.
- Imports use the `.js` extension (`import { Bus } from "./Bus.js"`).

## Randomness and deterministic mode

- Java uses `java.util.Random` in `PassengerFactory` (names, destinations) and
  `RandomPassengerGenerator` (whether a passenger appears). The port uses `Math.random()`
  in the same places, with the same expressions (`nextInt(1000)` →
  `Math.floor(Math.random() * 1000)`).
- `VTS_DETERMINISTIC=1`, read once when the server starts, turns on the deterministic
  branches of both classes (Java's `DETERMINISTIC` flags). In that mode:
  - `RandomPassengerGenerator` uses the fixed value `0.1` instead of a random draw.
  - `PassengerFactory` cycles names `Goldy`, `President`, `Coach` and computes the
    destination from `DETERMINISTIC_DESTINATION_COUNT`.
- The `PassengerFactory` counters (`DETERMINISTIC_NAMES_COUNT`,
  `DETERMINISTIC_DESTINATION_COUNT`) are shared by the whole server process, like Java
  static fields. They are never reset when a session opens or closes.
- The id `Counter` (routes 10, stops 100, buses 1000, trains 2000, lines 10000) is new
  for each session: each `VisualTransitSimulator` creates its own.

## Workflow: Research-Plan-Implement

Every change goes through Research-Plan-Implement. Documents go in `docs/rpi/NN-name/`
(`01-model`, `02-server`, ...):

1. **Research** (`research.md`): read the Java classes involved, list their behaviour,
   quirks and JSON formats with file:line references. No code.
2. **Plan** (`plan.md`): the modules to write, in order, the tests to add, and how each
   step will be verified. Wait for approval before implementing.
3. **Implement**: follow the plan, update it if it changes, keep `npm run check` green.

After porting a module, run the `port-reviewer` subagent with the TypeScript file and the
Java class(es) it ports, and fix every behavioural difference it reports.

## Library documentation

Use the Context7 MCP server to look up documentation for **p5.js, Vitest, Playwright and
ws** (`resolve-library-id`, then fetch the docs) instead of guessing APIs from memory.

## Architecture rules

Enforced by `npm run arch` (`.dependency-cruiser.cjs`), all at severity `error`:

1. `src/model` does not import `src/simulation` or `src/server`.
2. `src/simulation` does not import `src/server`.
3. `src/model` and `src/simulation` do not import `ws`, `node:http` or `node:net`.
4. `src` does not import `tests`.
5. No circular dependencies.
6. `src/web` does not import `src/model`, `src/simulation` or `src/server`.
7. `src/model`, `src/simulation` and `src/server` do not import `src/web`.

`ARCHITECTURE.md` ("Dependency rules") explains each rule.

## Hooks

`PostToolUse` hooks on `Edit|Write` (`.claude/hooks/`): Prettier on the changed `.ts` file,
`tsc --noEmit`, ESLint on the file, and `npm run arch` for files in `src/`. A blocked edit
(exit 2) must be fixed before going on; do not work around the hooks.

A `Stop` hook (`stop-check.sh`) also catches files changed with Bash: when there are uncommitted
changes, it runs format:check, lint, typecheck, arch and the unit tests on the whole project before
Claude finishes, and blocks once (exit 2) if one fails.

## Git

Never commit or push. The user makes all git commits.
