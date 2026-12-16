# VTS TypeScript port

This repository is a TypeScript port of the **Visual Transit Simulator (VTS)**, a Java application
that simulates buses and trains on the University of Minnesota campus
([CSCI4821Fall2026/vts](https://github.com/CSCI4821Fall2026/vts)). A Node.js server runs one
simulation per browser connection and sends its state over a WebSocket. A p5.js page draws the
vehicles and stops on a Mapbox map. The port keeps the Java application's behaviour, quirks
included; the few known differences are listed at the end.

## Install and run

Requirements: **Node.js 22** and npm.

```bash
npm ci                                  # install the exact dependency versions
npx playwright install chromium         # browser for the end-to-end tests (once)

npm run build && npm start              # build, then run the server as it is graded
# or
npm run dev                             # development server, restarts on changes
```

Then open <http://localhost:7777/project/web_graphics/project.html>. The WebSocket endpoint is
`ws://localhost:7777/project/simulator` with the subprotocol `web_server`.

**Map image**: as in the Java page, the Mapbox token is empty (`const key = "";` on the first line
of `src/client/sketch.ts`). To see the map, put a Mapbox token (`pk.…`) there and run
`npm run build` (or restart `npm run dev`). Without a token everything works except the map image.

The page still loads Mappa (unpkg) and Mapbox's script and stylesheet from the internet, as the
Java page does, so the browser needs internet access for the map.

## npm scripts

| Script                 | What it does                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Compiles `src/client` once, then runs the server on port 7777 with `tsx watch` (restarts on server changes)     |
| `npm run build`        | Compiles the server to `dist/` and `src/client/sketch.ts` to `public/web_graphics/sketch.js` with `tsc`         |
| `npm start`            | Runs the built server (`node dist/server/main.js`)                                                              |
| `npm run typecheck`    | Type-checks sources, tests and configs, then the browser code (`src/client/tsconfig.json`), with `tsc --noEmit` |
| `npm run lint`         | Runs ESLint; any warning fails                                                                                  |
| `npm run format`       | Formats every file with Prettier                                                                                |
| `npm run format:check` | Checks formatting with Prettier without changing files                                                          |
| `npm test`             | Runs the Vitest unit tests in `tests/unit/`                                                                     |
| `npm run test:e2e`     | Builds and starts the server with `VTS_DETERMINISTIC=1`, then runs the Playwright tests in `tests/e2e/`         |
| `npm run arch`         | Checks the dependency rules in `.dependency-cruiser.cjs`                                                        |
| `npm run check`        | Runs format:check, lint, typecheck, arch, test and test:e2e, in that order                                      |

## Environment variables

| Variable            | Effect                                                                                                                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VTS_CONFIG`        | Path of the configuration file. When unset or empty, the server reads `resources/config.txt` (a copy of the Java `config.txt`). The file is read again each time a WebSocket connection opens, as in Java. A relative path is relative to the working directory. |
| `VTS_DETERMINISTIC` | `1` switches on the deterministic passenger generation of the Java code: no random draws, names cycle `Goldy`, `President`, `Coach`, and destinations follow a counter. The counters live for the whole server process. Read once when the server starts.        |

Both are read once by `src/server/main.ts` (through `src/server/ServerEnv.ts`). The end-to-end tests
start the server with `VTS_DETERMINISTIC=1` and the default configuration.

## Layout

```
src/model/        domain model: vehicles, stops, routes, lines, passengers (no I/O)
src/simulation/   simulator, config reading, the six commands, Gson-compatible JSON
src/server/       HTTP server, WebSocket sessions, entry point (main.ts)
src/client/       browser script ported from sketch.js, compiled to public/web_graphics/sketch.js
public/           static files served under /project/ (project.html, p5.js, d3; sketch.js is generated)
resources/        config.txt, the default configuration
tests/unit/       Vitest unit tests, mirroring src/
tests/e2e/        Playwright tests: WebSocket clients and the browser page
docs/rpi/         Research-Plan-Implement documents, one folder per cycle
.claude/          Claude Code harness: hooks, settings and the port-reviewer subagent
```

`ARCHITECTURE.md` explains the layers and their dependency rules and maps every Java class to its
TypeScript module.

## Stack decisions

| Choice                                          | Reason                                                                                                                         |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TypeScript strict on Node.js 22, ESM            | Required by the assignment; strict mode catches the null cases Java leaves to runtime                                          |
| `node:http` for HTTP                            | The server only serves a few static files, so a framework would add nothing                                                    |
| `ws` for the WebSocket                          | The standard Node WebSocket server; it shares the HTTP server's port and lets us control subprotocol choice and close codes    |
| No bundler; `tsc` only                          | The server runs from `dist/` directly, and the browser script is one classic script that `tsc` can emit as is                  |
| `tsx` for development                           | Runs the TypeScript sources directly and restarts on changes, without a build step                                             |
| Vitest for unit tests                           | Fast, native ESM and TypeScript support, Jest-style API                                                                        |
| Playwright for end-to-end tests                 | Starts the real server (`webServer`), and drives both WebSocket clients and a real Chromium page in one suite                  |
| ESLint (typescript-eslint) and Prettier         | Lint and format rules, the role checkstyle plays for the Java code                                                             |
| dependency-cruiser                              | Turns the layering of `ARCHITECTURE.md` into rules that fail the build                                                         |
| Own `GsonCompat.ts` instead of `JSON.stringify` | The browser must receive Gson's exact output (`1.0` for doubles, key order, escaping), which `JSON.stringify` does not produce |

## Known differences

Behaviour that differs from the Java application, on purpose. None of it changes what the browser
page shows or does with the shipped `config.txt`.

1. **Config file that is not valid UTF-8:** the port reads no lines at all. Java's `Scanner` stops at
   the first decoding error and, for files longer than its 1024-character buffer, may first return
   some lines. Reason: copying `Scanner`'s buffering exactly is complex, and a valid config file is
   not affected.
2. **Hexadecimal doubles (`0x1p4`) and non-ASCII digits in `config.txt`:** Java accepts them; the
   port stops reading the config at that line. Reason: no real config uses them.
3. **Numbers above 2^53 in a client message** (for example `"numTimeSteps": 99999999999999999999`):
   the port reads them with `JSON.parse`, which rounds them, so the resulting 32-bit value can differ
   from Gson's. Reason: the browser only sends slider values from 1 to 100.
4. **Exception text:** where a Java exception has no message, the port's error message is the Java
   class name; a `BUSES`/`TRAINS` line before `STORAGE_FACILITY_START` gives a short custom message;
   stack traces are Node stacks, not Java stacks. The same statements throw and the simulation is
   left in the same state. Reason: exception text is not part of the contract, and Node cannot
   reproduce JVM messages.
5. **Lenient JSON:** Gson accepts unquoted keys and strings, single quotes, comments,
   `=`/`=>`/`;` separators and bare `NaN`; the port uses `JSON.parse`, rejects them and closes the
   connection (code 1002) as for any bad JSON. Reason: the browser always sends `JSON.stringify`
   output.
6. **HTTP details:** no `302` redirect from `/project` and `/project/web_graphics`
   (the port answers `404`); the 404 body is `Not found`, not Tomcat's HTML page; content types are
   `text/html; charset=utf-8` and `text/javascript; charset=utf-8` (Java: `text/html`,
   `application/javascript`); `POST` and `OPTIONS` give `405` with `Allow: GET, HEAD` (Java: `200`);
   every method other than `GET`/`HEAD` gets `405` on every path, including missing paths and
   `/project/simulator` (Java: `404` there, and for `PUT`/`DELETE` Java's `Allow` header is
   `OPTIONS, GET, HEAD, POST`); `HEAD` has no `Content-Length` (Java sends the `GET` headers); the
   HTTP keep-alive timeout is Node's default of 5 s (Java: 300 s); no `ETag`, `Last-Modified` or
   `Accept-Ranges` headers. Reason: not part of the contract, and the browser page does not use
   them.
7. **Message size:** Java closes the connection with code 1009 on a text message over
   8192 characters; the port accepts it (the `ws` limit is 100 MiB). Reason: the browser's largest
   message is about 70 characters.
8. **Config location:** Java reads `config.txt` from the classpath, and a missing
   resource closes the connection (code 1000). The port reads `VTS_CONFIG` or
   `resources/config.txt`, and a missing file gives an empty simulation, as Java's `ConfigManager`
   does for a missing file. Reason: the contract defines the configuration by path.
9. **Whitespace in the page body:** the Java `project.html` has a newline and two spaces inside
   `<body>`; the port's has none (Prettier writes `<body></body>`), so the body's first text node
   differs. A side-by-side check of both pages found the same elements, positions and texts, and
   byte-identical screenshots. Reason: no visible or behavioural effect.
