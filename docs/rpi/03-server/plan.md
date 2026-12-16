# 03-server — Plan

Input: `docs/rpi/03-server/research.md`, cited as "R§n". `P2` is `docs/rpi/02-simulation/plan.md`,
`R2§n` is `docs/rpi/02-simulation/research.md`.
Output of this cycle: the WebSocket server (`src/server/`), the browser page (`src/client/` ported from
`sketch.js`, our own `public/web_graphics/project.html`, the two copied libraries), reading
`VTS_CONFIG` / `VTS_DETERMINISTIC`, unit tests in `tests/unit/server/`, and the end-to-end suite in `tests/e2e/`.

Status: **approved (all six open points). Part 1 (Steps 0–6, the server) and Part 2 (Steps 7–9, the page) and Part 3 (Step 10, the e2e tests) implemented.**
Round 1 answers: port `sketch.js` instead of copying it; copy only `p5.js` and `d3.v4.min.js`; browser code in
its own folder with an arch rule; console output is not part of the contract (CLAUDE.md line fixed);
abrupt disconnect → only `session closed`; Playwright proxy only when `HTTPS_PROXY` is set; network
dependency on unpkg/Mapbox accepted.

---

## 1. Decisions

### D1. Mapbox token — keep `const key = '';`

- The ported sketch keeps `const key = '';` as its first line (`sketch.js:1`). No token is added anywhere.
- `PORT.md` (later) says: put a Mapbox token (`pk.…`) in that line of `src/client/sketch.ts`, then
  `npm run build`; without it the map image is not shown, and everything else works (R§7).
- Tests do not need the map image: with the empty key the page still connects, draws the controls and
  runs the simulation (R§6.3 was observed that way).

### D2. Browser files

| File in `public/web_graphics/` | Where it comes from                                                                            |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `p5.js`                        | copied from `../vts`, **byte-identical** (p5 v0.10.0)                                          |
| `d3.v4.min.js`                 | copied from `../vts`, **byte-identical** (d3 4.9.1)                                            |
| `project.html`                 | **written by us** (D3)                                                                         |
| `sketch.js`                    | **generated** by `tsc` from `src/client/sketch.ts` (D4); in `.gitignore`, never edited by hand |

- `p5.min.js`, the Java `project.html` and the Java `sketch.js` are not copied.
- `mappa.js` and `mapbox.js`/`.css` still load from the internet, as in Java (R§5.3); this is accepted.
- `.prettierignore` += `public/web_graphics/p5.js`, `public/web_graphics/d3.v4.min.js`,
  `public/web_graphics/sketch.js`. ESLint already ignores `public/` (`eslint.config.js:6`).

### D3. Our `project.html`

- Loads the same resources in the same order (R§5.1, `project.html:5-10`): `d3.v4.min.js`, `p5.js`,
  `https://unpkg.com/mappa-mundi/dist/mappa.js`, `https://api.mapbox.com/mapbox.js/v3.2.1/mapbox.js`,
  the stylesheet `https://api.mapbox.com/mapbox.js/v3.2.1/mapbox.css`, then `sketch.js`. All classic,
  synchronous `<script>` tags; the unpkg URL keeps **no version**, like Java.
- `<meta charset="UTF-8">`, empty `<body>`, **no `<!doctype>` and no `<title>`**, like the Java page. Without a
  doctype the browser uses quirks mode, which changes how a full-window canvas is laid out (no extra line
  below an inline canvas); keeping it out keeps the page looking the same. Written from the research facts,
  not copied.

### D4. Port of `sketch.js` — `src/client/sketch.ts`

- **Folder:** `src/client/` holds only browser code: `sketch.ts` plus declaration files for the globals it uses
  (`p5-globals.d.ts`, `mappa.d.ts`). Own `src/client/tsconfig.json`: `lib: ["ES2023", "DOM"]`, `types: []`,
  `outDir: "../../public/web_graphics"`. The root `tsconfig.json` and `tsconfig.build.json` get
  `exclude: ["src/client"]` (they have Node types and no DOM).
- **Global mode:** p5 starts global mode when `window.setup` or `window.draw` is a function (Context7,
  p5.js wiki "Global and instance mode"). So `sketch.ts` is a **classic script**: no `import`/`export`,
  top-level `function setup()`, `function draw()` and the other functions, exactly as in `sketch.js`. `tsc`
  emits it as one classic script.
- **Line by line**, in the same order: same global variables, the same constants
  (`updateTime = 1000`, the y positions `simInfoYRectPos … startYPos`, `imageX = 250`, `imageY = 1`), the same
  functions (`setupSocket`, `mapClick`, `setup`, `dropDownSelect`, `draw`, `update`, `render`, `drawGui`,
  `doNothing`, `start`, `pause`, `initLineSliders`, `drawInfo`, `drawObservedInfo`), the same conditions
  (`abs(mouseX - pos.x) < 25 && abs(mouseY - pos.y) < 15`, `elapsedTime > updateTime && totalUpdates < numTimeSteps`,
  `if(paused){ totalUpdates--; } totalUpdates++;`), the same texts (`'Number of time steps to run:  '`,
  `'Time steps between busses for line '`, …), the same map options (lat 44.9765, lng -93.215, zoom 13,
  900×600, scale 1, pitch 0, `dark-v9`), the same messages to the server (R§6.2, `JSON.stringify` of the same
  object literals with the same key order).
- **Quirks kept:**
  - `Position`, `Bus`, `Train`, `Stop`, `Route`, `Line` become classes with the same fields; `instanceof Bus` /
    `instanceof Train` stay (`sketch.js:345, 357`).
  - `Bus`/`Train` take a parameter `numPasengers` but store the **global** `numPassengers` (`sketch.js:54-60`);
    the port does the same (the global was just set to the same value at `:114`, so the result is equal).
  - Variables assigned without a declaration in `sketch.js` (`id`, `type`, `numPassengers`, `capacity`, `position`,
    `co2`, `route_stop_indices`, `stop_id`, `numPeople`, `identifier`, `canvas`) become top-level `let`s with the
    same names (same global lifetime). `name` (`:96`) is `window.name` in a browser; the port writes
    `window.name` too, so the value is coerced to a string and kept by the tab, as in Java.
  - `int(data.numLines)` (p5's `int`), `lineDropDown.option('')`, the `try { … } catch { alert('<p>Error' + exception) }`
    around the handler assignment, `console.log(location.port)`, the `debug` handler and `observedVehicle` text stay.
  - `var` inside loops becomes `let` (each one is only used inside its iteration, so the values are the same);
    top-level `var` becomes `let` (nothing reads them through `window`).
- **Types:** `p5-globals.d.ts` declares only the p5 functions, variables and element methods `sketch.js` uses
  (about 40: `createCanvas`, `createSlider`, `createButton`, `createSelect`, `loadImage`, `image`, `millis`, `abs`,
  `int`, `mouseX`, `windowWidth`, `CENTER`, `LEFT`, `push`, `pop`, `fill`, `rect`, `text`, …; element
  `position`, `style`, `mousePressed`, `changed`, `option`, `value`, `elt`). Each signature is checked with
  Context7 (p5.js reference) and against the copied `p5.js` 0.10.0. We do not add `@types/p5`: it describes p5 1.x/2.x
  and would accept functions that 0.10.0 does not have. `mappa.d.ts` declares `Mappa` (`staticMap`, `imgUrl`,
  `latLngToPixel`) from `mappa.js` 0.0.5 (R§7). Messages from the server get small interfaces
  (`initLines`, `updateVehicles`, `updateRoutes`, `observedVehicle`, `debug`) for `JSON.parse`.
- **Build:** `npm run build` = `tsc -p tsconfig.build.json && tsc -p src/client`; `npm run dev` =
  `tsc -p src/client && tsx watch src/server/main.ts` (the client is compiled when dev starts; restart dev after
  changing it); `npm run typecheck` = `tsc --noEmit && tsc --noEmit -p src/client`. `npm start` is unchanged
  (needs a build, as now).
- **Lint:** a new block in `eslint.config.js` for `src/client/**/*.ts`: `globals.browser`, `sourceType: "script"`,
  same strict type-checked rules (the type service finds `src/client/tsconfig.json`). Functions only p5 calls are
  listed in an `/* exported setup, draw */` comment. No rule is turned off; if a strict rule cannot be met without
  changing behaviour, I stop and ask.
- **Hook:** `.claude/hooks/typecheck.sh` runs `npx tsc --noEmit` (root config only), which would not check
  `src/client`. It changes to `npm run --silent typecheck`, so both configs are checked.

### D5. Arch rules for the client

New rules in `.dependency-cruiser.cjs`, severity `error`:

- `client-not-to-app`: from `^src/client/` to `^src/(model|simulation|server)/`. (Your request.)
- `app-not-to-client`: from `^src/(model|simulation|server)/` to `^src/client/`. (Added by me: the server serves
  the generated file, it never imports browser code. Drop it if you do not want it.)

Checked by adding a temporary forbidden import and seeing `npm run arch` fail, then removing it.
CLAUDE.md (layout, Java mapping row for `webapp/web_graphics/*`, architecture rules 6–7) and later
`ARCHITECTURE.md` are updated.

### D6. Parsing — `JSON.parse`, then Gson's `getAsJsonObject` / `getAsString` rules (approved)

- The server parses with `JSON.parse`. Anything it rejects throws, so it is handled like any other
  exception (D7): stack trace, close 1002.
- Forms only lenient Gson accepts (unquoted keys/strings, single quotes, comments, `=`/`=>`/`;` separators,
  bare `NaN`) are rejected → Known difference K5.
- Two functions added to `src/simulation/GsonCompat.ts` (next to `getAsInt`, same style):
  - `getAsJsonObject(value: unknown): Record<string, unknown>` — returns a plain object (not `null`, not an array);
    otherwise throws `Error("Not a JSON Object: " + JSON.stringify(value))`.
  - `getMemberAsString(object, key): string` — the key must be an **own** property (like `getMemberAsInt`), else
    throws `Error("java.lang.NullPointerException")`; then `getAsString(value)`: string → itself; number →
    `String(n)`; boolean → `"true"`/`"false"`; `null` → throws `Error("JsonNull")`; object → throws
    `Error("JsonObject")`; array of length 1 → `getAsString` of its element; other arrays → throws
    `Error("java.lang.IllegalStateException")`.
- The command lookup uses a `Map` (Java `HashMap`), so `"toString"` or `"__proto__"` are unknown commands.
- Duplicate keys: `JSON.parse` keeps the last value, like Gson (R§4.1).

### D7. A message that throws — do what Tomcat does

In this order (R§4.2): `onError(e)` (`console.error(e)`); close with code **1002** and reason
`An unrecoverable IOException occurred so the connection was closed`; ignore every later message on that
connection; when the connection is closed, `onClose` (`session closed`).
An exception in `onOpen` (cannot happen with the real code, D9) → `onError(e)`, then a normal close (1000, no reason).

### D8. Unknown commands — ignored, connection stays open

`if (map.has(command)) execute(...)`, nothing else (`WebServerSession.java:59-63`).

### D9. Config — read again at every connection open (approved, empty `VTS_CONFIG` = not set)

- `main.ts` computes the path once: `VTS_CONFIG` if it is set and not empty, else
  `path.resolve(<dir of main.ts/main.js>, "../../resources/config.txt")` (P2 Q7). A relative path is relative to the
  server's working directory.
- Each `onOpen` creates `new VisualTransitSimulator(configFile, this)`, which calls `readConfig`.
- A missing file: `readConfig` already catches it (0 routes, P2 Q4); the session opens with an empty simulation → K8.

### D10. `VTS_DETERMINISTIC` — read once at start

`main.ts` reads it once, before listening. Exactly `"1"` → sets `PassengerFactory.DETERMINISTIC` and
`RandomPassengerGenerator.DETERMINISTIC` to `true`; anything else leaves them `false`. The counters are static fields,
so they live for the whole process and are never reset.

### D11. Console output

Console output is not part of the contract (`README.md:59`; CLAUDE.md now says so). The server keeps the three
Java lines at their Java places (`class loaded class edu.umn.cs.csci3081w.project.webserver.WebServerSession`,
`session opened`, `session closed`) and `console.error(e)` in `onError`, because they are one line each. No test
checks console text. An abrupt disconnect prints only `session closed`. The `VTS listening on …` line in
`main.ts` stays.

### D12. Tomcat HTTP details are not copied

`src/server/static.ts` stays as it is. The differences go to K6 (redirects, 404 page, content types,
`POST`/`OPTIONS`, `ETag` etc.); the 8192-character text limit goes to K7.

### D13. Server modules

| Module                                | Ports                                     | Content                                                                                              |
| ------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/server/Session.ts`               | `javax.websocket.Session` (the part used) | `export interface Session { sendText(text: string): void }` — stands for `getBasicRemote().sendText` |
| `src/server/WebServerSessionState.ts` | `WebServerSessionState.java`              | `commands: Map<string, SimulatorCommand>`, `getCommands()`                                           |
| `src/server/WebServerSession.ts`      | `WebServerSession.java`                   | `implements JsonSession`; constructor, `onOpen`, `onMessage`, `sendJson`, `onError`, `onClose`       |
| `src/server/SimulatorEndpoint.ts`     | Tomcat's role (no Java class)             | the `ws` server: upgrade on `/project/simulator`, subprotocol, events → session methods, D7 rules    |
| `src/server/ServerEnv.ts`             | gretty / classpath (no Java class)        | `readServerEnv(env, defaultConfig): { configFile: string; deterministic: boolean }` (pure, testable) |
| `src/server/main.ts` (changed)        | gretty `appRun`                           | read env once, set the flags, HTTP static server + `SimulatorEndpoint`, listen on 7777               |

- `WebServerSession`: `constructor(configFile: string)` (Java gets the path from the classpath in `onOpen`, `:40`).
  Fields `session: Session | null` and `webServerState`; `onClose` sets `session = null`. Map insertion order
  `getRoutes, getVehicles, start, update, initLines, pause`.
- `onMessage(message: string)`: parse → `getAsJsonObject` → `getMemberAsString(…, "command")` → `if (commands.has(command))`
  → `execute(this, commandJson)`. Java's `if (command != null)` can never be false (R§3.1) and `getMemberAsString`
  returns `string`, so it has no counterpart (noted in Deviations, like P2 Steps 6–9).
- `sendJson(message)` → `session.sendText(message.toString())`. `ws.send` is asynchronous; a send error arrives in its
  callback, where the adapter calls `console.error` (place of the caught `IOException`, `:75-77`). Replies keep their order.
- `WebServerSession` does not import `ws`; all `ws` code is in `SimulatorEndpoint`.

### D14. WebSocket details in `SimulatorEndpoint`

- `new WebSocketServer({ noServer: true, handleProtocols })`; the HTTP server's `upgrade` event calls `handleUpgrade`
  only for pathname `/project/simulator` (query ignored); other paths get `HTTP/1.1 404 Not Found` and the socket is destroyed.
- `handleProtocols(protocols)` returns `"web_server"` if offered, else `false` → accepted **without** a
  `Sec-WebSocket-Protocol` header, as Tomcat (R§2.2). (`ws` by default would select the client's first protocol.)
  Checked in Context7 before coding.
- Per connection: `new WebServerSession(configFile)`, then `onOpen(adapter)` in `try`/`catch` (D7).
- `message`: binary frames ignored (R§4.3); after a D7 close, every message ignored; else
  `onMessage(data.toString("utf8"))` in `try`/`catch` → D7.
- `error` event → `onError(err)`; `close` event → `onClose()`, once. No idle timeout (R§4.6; `ws` has none).

### D15. Dependencies

- `npm install ws`, `npm install -D @types/ws` (exact versions in `package-lock.json`). No `@types/p5` (D4).
- Context7 for `ws` (`WebSocketServer` options, `handleUpgrade`, `handleProtocols`, `close(code, reason)`,
  `isBinary`), p5.js (every function in `p5-globals.d.ts`) and Playwright (`webServer.env`, `page.on("websocket")`, `use.proxy`).

### D16. Tests

- Unit tests continue P2's numbering: **S36–S52**, in `tests/unit/server/` and `tests/unit/simulation/GsonCompat.test.ts`,
  with the existing helpers (`useDeterministicMode()`, `captureConsole()` only to keep test output quiet, `writeConfig()`,
  `REAL_CONFIG`). The browser script has no unit tests (it is a p5 global-mode script); it is checked by the
  parity check (Step 8) and the GUI e2e tests.
- End-to-end tests **E1–E14**. Expected simulation strings come from `tests/unit/simulation/support/observed.ts`
  (Java output, deterministic, fresh JVM); close codes, reasons, handshake and browser facts from R§2–§7.

---

## 2. Verification routine (every step)

- **hooks** — the PostToolUse hooks pass on every Edit/Write.
- **test** — `npm test` is green, including the new tests.
- **review** — `port-reviewer` with the TS file and its source: the Java file(s); for `SimulatorEndpoint.ts`,
  `WebServerSession.java` plus R§2.2, R§3.3, R§4; for `sketch.ts`, `../vts/app/src/main/webapp/web_graphics/sketch.js`.
- **check** — `npm run check` is green (it includes e2e, so the current `tests/e2e/page.spec.ts` must keep passing
  until Step 7 changes the page).

---

## 3. Steps

### Step 0 — Dependencies and libraries

- [x] `ws` + `@types/ws` (D15).
- [x] Copy `p5.js` and `d3.v4.min.js` (D2); `cmp` each against `../vts`.
- [x] `.prettierignore` += the three `public/web_graphics/` entries (D2); `.gitignore` += `public/web_graphics/sketch.js`.
- [x] check

### Step 1 — `GsonCompat.ts`: `getAsJsonObject`, `getMemberAsString`

- [x] D6.
- [x] `GsonCompat.test.ts`:
  - [x] **S36** `getAsJsonObject(JSON.parse(...))`: `{}` and `{"a":1}` → object; `[]`, `5`, `"x"`, `null` → throw
        `Not a JSON Object: []` / `5` / `"x"` / `null`.
  - [x] **S37** `getMemberAsString`: `"initLines"` → same; `5` → `"5"`; `true` → `"true"`; `["initLines"]` → `"initLines"`;
        `[["a"]]` → `"a"`; missing key and inherited key (`"toString"`) → NPE text; `null` → `JsonNull`; `{}` → `JsonObject`;
        `[]` and `["a","b"]` → `java.lang.IllegalStateException`.
- [x] hooks · test · review (Gson behaviour from R§4.1, R2§5.6) · check

### Step 2 — `ServerEnv.ts`

- [x] `readServerEnv(env: Record<string, string | undefined>, defaultConfig: string)` (D9, D10).
- [x] `ServerEnv.test.ts`:
  - [x] **S38** no `VTS_CONFIG` → default; `/x/c.txt` → that path; `""` → default; a relative path is kept as given.
  - [x] **S39** `VTS_DETERMINISTIC`: `"1"` → true; unset, `""`, `"0"`, `"true"`, `" 1"` → false.
- [x] hooks · test · check

### Step 3 — `Session.ts`, `WebServerSessionState.ts`

- [x] D13. `getCommands()` returns the map itself.
- [x] hooks · review (`WebServerSessionState.java`) · check

### Step 4 — `WebServerSession.ts` (Java `WebServerSession.java`)

- [x] D6, D8, D11, D13, line by line.
- [x] `WebServerSession.test.ts` (fake `Session` that records `sendText`; deterministic):
  - [x] **S40** `onOpen` registers the six commands in Java's order (`[...getCommands().keys()]`); `onClose` sets `session` to `null`.
  - [x] **S41** `{"command":"initLines"}` → one `sendText`, exactly the observed string.
  - [x] **S42** S13 run through `onMessage` (`start [2,3] 3`, three `update`, then `getVehicles`, `getRoutes`) → the sent
        strings equal the observed.ts strings; `start`/`update` send nothing.
  - [x] **S43** ignored: `registerVehicle`, `lineIssue`, `InitLines`, `" initLines"`, `5`, `"toString"`, `"__proto__"` → nothing
        sent, no throw. `["initLines"]` → handled.
  - [x] **S44** throws and sends nothing: `not json`, `{"command":`, `{"command":"initLines"} trailing`, `""`, `"initLines"`, `[]`,
        `{}`, `{"command":null}`, `{"command":{}}`, `{"command":"start"}`, `{command:initLines}`.
  - [x] **S45** start twice (R§4.1): the third `update` after the second `start` throws `Index 4 out of bounds for length 4`.
  - [x] **S46** config read at each open: temp config; session A `initLines` → line name `L1`; rewrite the file; new session B
        → `L2`; A still answers `L1`.
  - [x] **S47** missing config path → `onOpen` does not throw; `initLines` → `{"command":"initLines","numLines":0,"lines":[]}`.
- [x] hooks · test · review (`WebServerSession.java`, `WebServerSessionState.java`) · check

### Step 5 — `SimulatorEndpoint.ts`

- [x] D7, D14. `attach(httpServer: Server, configFile: string): void`.
- [x] `SimulatorEndpoint.test.ts` — a real `node:http` server on port 0 with the endpoint attached, `ws` client:
  - [x] **S48** subprotocol: offered `web_server` → `protocol === "web_server"`; none → `""`; `other` → `""` and no
        `Sec-WebSocket-Protocol` response header; all three get the `initLines` reply.
  - [x] **S49** bad message → close code `1002`, reason exactly `An unrecoverable IOException occurred so the connection was closed`.
  - [x] **S50** two frames back to back (`not json`, `{"command":"initLines"}`) → no reply to the second.
  - [x] **S51** binary frame ignored; the next text frame is answered.
  - [x] **S52** upgrade to another path (`/project/other`, `/simulator`) → handshake fails with 404; `onOpen` throwing
        (a `WebServerSession` subclass in the test) → close `1000` with empty reason.
- [x] hooks · test · review (`WebServerSession.java` + R§2.2, R§3.3, R§4) · check

### Step 6 — `main.ts`

- [x] `readServerEnv(process.env, DEFAULT_CONFIG)` once, set the two `DETERMINISTIC` flags, create the HTTP server (unchanged
      handler), `attach` the endpoint, listen on `0.0.0.0:7777`.
- [x] Manual check with a WebSocket client: `npm run dev` → `initLines` answered; `VTS_CONFIG=<small file> npm start` →
      `initLines` shows the small config.
- [x] hooks · check

### Step 7 — Browser page: harness, `project.html`, `src/client/sketch.ts`

- [x] Harness (D4, D5): `src/client/tsconfig.json`; `exclude` in the root configs; `build` / `dev` / `typecheck` scripts;
      ESLint block; `typecheck.sh` → `npm run --silent typecheck`; the two arch rules (checked with a temporary bad import);
      CLAUDE.md layout, mapping row and arch rules.
- [x] `p5-globals.d.ts`, `mappa.d.ts` (each p5 signature checked in Context7 and in `p5.js` 0.10.0).
- [x] `sketch.ts`, line by line (D4). `npm run build` writes `public/web_graphics/sketch.js`, a classic script.
- [x] `public/web_graphics/project.html` (D3).
- [x] `tests/e2e/page.spec.ts`: the page has no `<title>` any more, so the title check becomes "status 200 and the
      body loads `sketch.js`" (replaced fully in Step 10).
- [x] hooks · review (`sketch.ts` with `sketch.js`; `project.html` with the Java `project.html`) · check

### Step 8 — Parity check with the Java page (manual, outside the repo)

The Java server is started from the scratch copy as in the research (not in the repo, not in the test suite), on
port 7778; the port on 7777. With Playwright's Chromium, the same viewport (1400×800), the same actions as R§6.3:

- [x] DOM: the same elements in the same order, with the same `style` (positions, widths, heights) and texts;
      the same drop-down options and slider attributes.
- [x] Screenshot before Start: pixel-identical canvas (both without a map image).
- [x] Frames sent: the same messages in the same order (initLines, start, getRoutes/getVehicles pairs, update after > 1 s, pause, lineIssue, no second start).
- [x] Hover info box over a stop and over a vehicle after 3 steps: same texts and positions.
- [x] Results written under Deviations; every difference fixed in `sketch.ts` or `project.html`, or asked about.

### Step 9 — Close the code part

- [x] One `port-reviewer` pass over `src/server/` (Java files + R§2–§4) and one over `src/client/` (`sketch.js`).
- [x] Section 4 table ticked up to the E-tests; Known differences updated.

### Step 10 — End-to-end tests (last step)

Setup:

- [x] `playwright.config.ts`: `webServer.env: { VTS_DETERMINISTIC: "1" }` (no `VTS_CONFIG`: the real config);
      `workers: 1`; `use.proxy` (bypass `localhost`) and `ignoreHTTPSErrors` **only when `HTTPS_PROXY` is set**;
      without it the config is as today.
- [x] Helper `tests/e2e/support/client.ts`: `connect(protocols?)`, `send(json)`, `nextMessage()`, `closed()` (code + reason)
      on the `ws` client; a test fails after 5 s without the expected event.
- [x] Passenger counters are shared by the whole server process (D10), so test order changes passenger names and
      destinations. Before writing E5: run the S13 scenario in the unit simulation with
      `DETERMINISTIC_NAMES_COUNT`/`DETERMINISTIC_DESTINATION_COUNT` advanced by 7 and compare with observed.ts. If the
      strings are the same, E5 compares exact strings; if not, E5 compares the exact `updateRoutes` string and every
      `updateVehicles` field except `numPassengers`, and the reason goes under Deviations.

WebSocket tests (`tests/e2e/websocket.spec.ts`), JSON messages only:

- [x] **E1** handshake: `web_server` echoed; a client without subprotocol is accepted and answered.
- [x] **E2** `initLines` → exact observed string.
- [x] **E3** before `start`: `getRoutes` → exact S25 string; `getVehicles` → `{"command":"updateVehicles","vehicles":[]}`.
- [x] **E4** `start`, `update`, `pause` send nothing (no message within 500 ms), then `getVehicles` answers.
- [x] **E5** deterministic run S13 (`start [2,3] 3`, 3× `update`) → `getVehicles` and `getRoutes` (see setup).
- [x] **E6** pause: `start`, `pause`, 2× `update` → vehicles still `[]`; `pause`, `update` → bus 1000 and train 2000.
- [x] **E7** unknown commands (`registerVehicle`, `lineIssue`, `5`) ignored; the connection stays open; `initLines` answered.
- [x] **E8** bad JSON → close 1002 with the exact reason (one test per message: `not json`, `{}`, `{"command":null}`, `"x"`,
      `{command:initLines}`).
- [x] **E9** a command that throws (start twice, third `update`) → close 1002.
- [x] **E10** two connections: each gets its own simulation (both have bus `1000`); closing one does not affect the other.

HTTP and GUI tests (`tests/e2e/page.spec.ts`, replaces the current test):

- [x] **E11** HTTP: `project.html`, `sketch.js`, `p5.js`, `d3.v4.min.js` → 200; `p5.js` and `d3.v4.min.js` exactly the bytes of the
      Java files' copies; `p5.min.js` → 404; `GET /project/simulator` → 404; `project.html` loads the six resources in D3's order.
- [x] **E12** GUI start-up: the socket uses `web_server`; first frame `{"command":"initLines"}`; drop-down
      `["", "10000 Campus Connector (Bus)", "10001 Express Train (Train)"]`; sliders `[1,100,50,1]`, `[1,10,5,1]`×2;
      buttons `Start`, `Pause`; controls at the Java positions (slider (10, 65), Start (10, 550), Pause (10, 580),
      drop-down (10, 610), line sliders (10, 170) and (10, 270), widths 200 px; `sketch.js:211-232, 434-436`).
- [x] **E13** GUI run: steps slider set to 3 (`numTimeStepsSlider.value(3)`, as in R§6.3), click Start → frames: `start` with
      `"numTimeSteps":3,"timeBetweenVehicles":[5,5]`, then alternating `getRoutes`/`getVehicles`, an `update` after more
      than 1 s; after 3 counted updates no more `update`; the page's `vehicles` has bus 1000 and train 2000; a second
      Start click sends nothing.
- [x] **E14** GUI pause: Start, Pause → a `pause` frame and button text `Resume`; updates sent while paused are not counted
      (`totalUpdates` unchanged); Resume → a `pause` frame and text `Pause`; selecting a line sends `lineIssue` with the id string.
- [x] `npm run test:e2e` green; `npm run check` green.
- [x] Update this plan (Deviations, Known differences). The user commits.

---

## 4. Research facts → module → test

`[x]` = module done and its S-tests (and, for §5–§7, the Step 8 parity check) pass; the E-tests come in
Step 10. §2.1 is checked only by E11/E12 (done in Step 10).

| R§           | Behaviour                                                              | Module(s)                         | Test(s)                   |
| ------------ | ---------------------------------------------------------------------- | --------------------------------- | ------------------------- |
| [x] 2.1      | GUI page and the static files under `/project/web_graphics/`           | `public/`, `main.ts`, `static.ts` | E11, E12                  |
| [x] 2.2      | endpoint path; subprotocol echoed only if offered; accepted without it | `SimulatorEndpoint`               | S48, S52, E1              |
| [x] 3.1      | one session + simulator per connection; command map order              | `WebServerSession`, `…State`      | S40, E10                  |
| [x] 3.1, 4.7 | config read at each open                                               | `WebServerSession`                | S46, S47                  |
| [x] 3.3      | close sequences (onMessage error, onOpen error)                        | `SimulatorEndpoint`               | S49, S52                  |
| [x] 4.1      | message table: handled / ignored / throws                              | `WebServerSession`, `GsonCompat`  | S36, S37, S43–S45, E7, E8 |
| [x] 4.2      | close 1002 + reason; later messages ignored                            | `SimulatorEndpoint`               | S49, S50, E8, E9          |
| [x] 4.3      | binary frames ignored                                                  | `SimulatorEndpoint`               | S51                       |
| [x] 5        | libraries copied; resources in the same order                          | `public/`, `project.html`         | E11, Step 8               |
| [x] 6        | browser controls, messages and their order                             | `src/client/sketch.ts`            | E12–E14, Step 8           |
| [x] 7        | empty token kept; page works without the map                           | `src/client/sketch.ts`            | E12, E13                  |
| [x] 8 (5, 6) | `VTS_CONFIG`, `VTS_DETERMINISTIC`                                      | `ServerEnv`, `main.ts`            | S38, S39, E5              |

---

## 5. Open points for approval

1. D5: the second arch rule `app-not-to-client` (my addition).
2. D4: own `p5-globals.d.ts` instead of `@types/p5`, and `window.name` kept as the Java page writes it.
3. D3: no `<!doctype>` and no `<title>` in our `project.html`, to look the same as the Java page.
4. D4: `npm run dev` compiles the client once at start (no watch for `src/client`).
5. Step 8: the manual parity check runs the Java server from the scratch copy (outside the repo) on port 7778.

## Deviations

Part 1 (Steps 0–6):

- **Step 1, number as command (review finding, no change).** Gson's `getAsString` on a parsed number returns its
  source text (`5.0` → `"5.0"`, `1e2` → `"1e2"`); after `JSON.parse` the port gives `String(n)` (`"5"`, `"100"`).
  No command name is a number, so either way the command is unknown and ignored: nothing a client can see changes.
- **Step 1, tool note.** S36/S37 were appended to `GsonCompat.test.ts` through the shell, so the hooks did not run on
  that edit; Prettier, `tsc` and ESLint were run on both files by hand. All later files were written with Edit/Write.
- **Step 4, test accessors.** `WebServerSession` has `getWebServerState()` and `getSession()` so tests can read the two
  private Java fields; Java reaches them only inside the class. `onMessage` uses `getWebServerState()`, which throws
  like Java's `NullPointerException` if `onOpen` never ran. `sendJson` with a `null` session throws the same way (Java
  `:74` would throw a `NullPointerException`; it cannot happen through the endpoint).
- **Step 4, unused parameter left out.** `onClose(Session)` → `onClose()`, like P2 Steps 6–9 (ESLint `no-unused-vars`).
- **Step 5, close code after a failing `onOpen`.** `ws`'s `close()` without a code sends an empty close frame (the client
  sees 1005); Tomcat's `session.close()` sends 1000. The endpoint calls `close(1000)` (S52).
- **Step 5, `SessionFactory` parameter.** `attach(httpServer, configFile, createSession?)`: the third parameter (default:
  `new WebServerSession(configFile)`) lets S52 use a `WebServerSession` subclass whose `onOpen` throws.
- **Step 5, review findings.** (1) A request target that is not a valid URL path (`//`) made `new URL` throw in the
  `upgrade` handler and stopped the process; Tomcat answers 404. The existing HTTP handler in `main.ts` (from the
  harness) had the same crash for `GET //`. Both now use `requestPathname()` in `static.ts`, which returns `null` for such a
  target → 404 (tests: `static.test.ts` `requestPathname`, S52 raw upgrade on `//`). (2) No `onError` before `onClose` on an
  abrupt TCP drop (Tomcat: `EOFException`): kept, as decided (only `session closed`).
- **Step 5, send callback.** `ws` calls the `send` callback with `null` on success; the first version printed `null` after
  every reply (found in the Step 6 manual check). The check is now `err !== undefined && err !== null`.
- **Step 6, manual check.** `npx tsx watch src/server/main.ts`, `node dist/server/main.js`, and
  `VTS_CONFIG=<small config> VTS_DETERMINISTIC=1 node dist/server/main.js` were each started alone and probed with a
  WebSocket client: `initLines` (the small config gave `numLines 1`, line `Small`), `start`, `update`, `getVehicles`, then
  `not json` → close 1002 with Tomcat's reason; `GET //` and an upgrade on `//` → 404 and the server kept running. With the
  small config and `[2,3]`, the first `update` threw `Index 2 out of bounds for length 2` (more timings than lines, R2§7) and
  closed the connection. (My first two attempts left the `tsx watch` process running, so their later probes reached the
  dev server; the results above are from the third attempt, with one server at a time.)

Part 2 (Steps 7–9):

- **Step 7, lint-driven changes (no behaviour change).** ESLint's strict/stylistic rules asked for: `const` for top-level
  variables that are never reassigned (`imageX`, the y positions, `lines`, …); `for-of` where the index only indexed the
  array (10 loops; the loops that also use the index, e.g. `stopIndices[j + 1]`, `lineTimeOffsets[i]`, stay index loops);
  `String(x)` in `+` concatenations with numbers (same text); a comment in the empty `doNothing`. `imageHeight` is assigned
  and never read (as in Java), so it is listed in `/* exported */` instead of being removed. No rule was turned off.
- **Step 7, `!= undefined && != null` → `.at(i) != undefined`** (`sketch.js:391`): the second test is always true after
  the first, and `no-unnecessary-condition` rejects it. Same result.
- **Step 7, `mapClick()` without its unused `event` parameter** (`sketch.js:182`), like `onClose()` in Step 4. The click
  event is still passed by the browser and ignored.
- **Step 7, `(… as HTMLCanvasElement).onclick`** (`sketch.js:250`): only a type for `getElementById`; at run time it is
  the same assignment (and throws the same way if the canvas is missing).
- **Step 7, `window.name` and `window.canvas`.** Java assigns the undeclared globals `name` and `canvas`, which are
  `window.name` and the `window.canvas` that p5 sets in global mode (p5.js `_setProperty`). The port writes both through
  `window`, so `window.canvas` ends up as the renderer, as in Java (review finding; first version used a `let canvas`).
  The other undeclared globals (`id`, `type`, …) are top-level `let`s, as planned: not properties of `window`.
- **Step 7, sloppy mode.** `src/client/tsconfig.json` has `alwaysStrict: false`, so `sketch.js` has no `"use strict"`,
  like the Java script; `moduleDetection: "legacy"` keeps it a classic script (the root `package.json` is `type: module`).
- **Step 7, `mappa.d.ts`** was checked against `mappa.js` 0.0.5 (downloaded to the scratch directory, not the repo):
  `new Mappa(provider, key)`, `staticMap(options)`, `imgUrl`, `latLngToPixel(lat, lng)` → `{x, y}`.
- **Step 8, parity check (results).** Java server from a scratch copy of `../vts` (port 7778, gradle `appRun`, JDK 21),
  the port's built server on 7777, Playwright Chromium 1400×800, no Mapbox key on either side; script and output in the
  session's scratch directory, not in the repo. Two runs (the second added the click on a vehicle). **Same:** `compatMode` (quirks); every body element in the same
  order with the same attributes, `style` strings, texts and bounding boxes (canvas 1400×800 at (8, 8); slider (12, 67);
  Start (10, 550); Pause (10, 580); select (10, 610) with the same three options; line sliders at top 170 and 270);
  document scroll size; `socket.protocol` `web_server`; `myMap.imgUrl`; `typeof` slider value `number`; `window.name`;
  `window.canvas` type; the `lines` objects; canvas pixels before Start (`toDataURL`, identical) and the full page
  screenshot before Start (byte-identical PNG); vehicles after 3 steps (class, id, position); hover over stop 100 and over
  bus 1000: same mouse positions, same number and order of `text()` calls with the same labels and coordinates; a click on
  bus 1000 sends `{"command":"registerVehicle","id":1000}` on both; the frame sequence of R§6.3 (initLines, start with
  `[5,5]`, 6 updates of which 3 while paused, pause, pause, `lineIssue` `"10000"`, no second start, strict
  getRoutes/getVehicles alternation); `totalUpdates` 3; button text `Pause` at the end; console output apart from the
  printed port number. **Different, not from the page:** passenger counts and CO2 in the hover texts in the second run (neither
  server is deterministic; Java's flags are set only from code), and in the second run an `update` fell on the other side of a
  300 ms phase boundary of the script (wall-clock timing); both matched exactly in the first run.
  **Different, from the page:** the body's leading whitespace text node: Java `"\n  \n\n"` (the Java file has a newline and
  two spaces inside `<body>`), port `"\n\n"` (Prettier writes `<body></body>`). No visible or behavioural effect (same
  boxes, identical screenshots). Left as is and reported to the user (not changed without approval).

Part 3 (Step 10):

- **E5 counter offsets (setup check).** The S13 run was replayed through `WebServerSession` with both passenger counters
  set to every offset from 0 to 30 (7 included): `getVehicles` and `getRoutes` were exactly `VEHICLES_STEP_3` and
  `ROUTES_STEP_3` each time, so E5 compares exact strings. With the `DETERMINISTIC` flags off, the strings never matched
  (offsets 0–9), so E5 also shows that `webServer.env` reaches the server. Probe scripts in the session's scratch
  directory, not in the repo. `--repeat-each=3` (all 54 runs in one server process, counters advancing) was green.
- **No expected value changed.** Every E-test expectation is the plan's / research's value. One first-run failure was in
  the test helper, not the server: `ws`'s `close()` without a code sends an empty close frame (1005); the helper's
  `close()` now sends 1000 (E10 checks that the closed connection reports 1000).
- **E8 `{command:initLines}`** expects 1002 although Java handles it: this is Known difference 5, as planned.
- **E9 sequence** is R§4.1's: `start [3,3]`, `update`, `start [3,3]`, `update` ×2, `getVehicles` (answered), then the
  third `update` → 1002. **E10** uses `start [1,1]` with 5 steps, A 2 updates and B 1 (R§4.7).
- **E11 library bytes** are checked by length and SHA-256 of the `../vts` files (hard-coded), so the test does not read
  `../vts`.
- **E12 positions** are checked as p5 writes them (`style.position/left/top/width`, p5.js 0.10.0 `position()`), not as
  bounding boxes (the slider's box is (12, 67) because of its margin, Step 8).
- **E13 timing:** the first `update` frame is checked to come more than 1000 ms after the `start` frame, using the times
  the test records for Playwright's `framesent` events.
- **Browser code in tests as strings.** The root `tsconfig.json` has no DOM lib, so `page.evaluate` gets string expressions
  (`"totalUpdates"`, `"socket.protocol"`, the `querySelectorAll` calls) instead of typed callbacks.
- **Tool note.** Part of `page.spec.ts` was changed through the shell (a Python replace), so the hooks did not run on that
  edit; Prettier, `npm run typecheck` and ESLint were run on it by hand. No hook script's content was changed, but
  `.claude/hooks/typecheck.sh` had been rewritten through the shell and left with mode 711; it was set back to 755
  like the other hooks (same content as HEAD, git mode 100755).

## Known differences (add to `PORT.md` with P2's list 1–4)

5. **Lenient JSON:** Gson accepts unquoted keys and strings, single quotes, comments, `=`/`=>`/`;` separators and bare
   `NaN`; the port uses `JSON.parse`, rejects them, and closes the connection (1002) as for any bad JSON. Reason: the
   browser always sends `JSON.stringify` output (D6).
6. **HTTP details:** no `302` from `/project` and `/project/web_graphics` (port: `404`); the 404 body is `Not found`, not
   Tomcat's HTML page; content types `text/html; charset=utf-8` and `text/javascript; charset=utf-8` (Java: `text/html`,
   `application/javascript`); `POST`/`OPTIONS` give `405` with `Allow: GET, HEAD` (Java: `200`); every method other than `GET`/`HEAD` gets `405`
   on every path, also missing paths and `/project/simulator` (Java: `404` there; for `PUT`/`DELETE` Java's `Allow` is
   `OPTIONS, GET, HEAD, POST`); `HEAD` has no `Content-Length` (Java sends the `GET` headers); Node's default HTTP
   keep-alive timeout of 5 s (Java: `httpIdleTimeout` 300000 ms); no `ETag`, `Last-Modified` or `Accept-Ranges`. Reason: not part of the contract; the browser does not use them (D12).
7. **Message size:** Java closes with 1009 a text message over 8192 characters; the port accepts it (`ws` limit: 100 MiB).
   Reason: the browser's largest message is about 70 characters (D12).
8. **Config location:** Java reads `config.txt` from the classpath; a missing resource makes `onOpen` throw and the
   connection close (1000). The port reads `VTS_CONFIG` or `resources/config.txt`; a missing file gives an empty
   simulation, as `ConfigManager` does for a missing file (R2§2.5). Reason: the contract defines the config by path.
