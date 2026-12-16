# Architecture

How the TypeScript port of the Visual Transit Simulator (VTS) is organised, and how it maps to the
Java application ([CSCI4821Fall2026/vts](https://github.com/CSCI4821Fall2026/vts)). How to install
and run the port is in `PORT.md`.

## Layers

The port has three server layers and one browser layer. Each server layer may only use the layers
below it. The browser code is separate: it reaches the server only over the WebSocket, never
through an import.

```
 browser   src/client/sketch.ts ──tsc──▶ public/web_graphics/sketch.js
           + project.html, p5.js, d3.v4.min.js   (served under /project/web_graphics/)
                │  WebSocket ws://localhost:7777/project/simulator  (subprotocol web_server)
                ▼
 src/server/      HTTP + WebSocket: serves public/, one WebServerSession per connection
                │
                ▼
 src/simulation/  VisualTransitSimulator, ConfigManager, the six commands, Gson-compatible JSON
                │
                ▼
 src/model/       buses, trains, stops, routes, lines, passengers (pure logic, no I/O)
```

- **`src/model/`**: the domain model. It ports the Java package `project.model`. It does no I/O
  and no networking. Where Java writes to a `PrintStream` (the `report` methods), the caller passes
  one in. `JavaCompat.ts` holds small stand-ins for the Java runtime behaviour the model and the
  simulation rely on: `Double.toString` formatting, `List.get` bounds checks, `String.split`/`trim`,
  `Integer.parseInt`/`Double.parseDouble`, and `Scanner` line reading.
- **`src/simulation/`**: the simulator and its commands. It ports the non-session classes of the
  Java package `project.webserver`. It reads the configuration file (`node:fs`), builds the model,
  advances time steps and answers commands. It sends JSON through the one-method interface
  `JsonSession` (`sendJson`), so it never needs to know about the server. `GsonCompat.ts` writes
  JSON exactly as Gson 2.8.6 does (key order, `1.0` for doubles, Gson's escaping) and reads command
  arguments with Gson's rules.
- **`src/server/`**: the process entry point and everything Tomcat and gretty do for the Java
  application.
  - `main.ts` reads `VTS_CONFIG` and `VTS_DETERMINISTIC` once (through `ServerEnv.ts`), sets the
    deterministic flags, serves `public/` under `/project/` (`static.ts`) and listens on port 7777.
  - `SimulatorEndpoint.ts` is the only module that uses `ws`. It accepts WebSocket upgrades on
    `/project/simulator`, answers with the `web_server` subprotocol when the client offers it, and
    turns socket events into calls on a `WebServerSession`. It also copies Tomcat's error handling:
    a message that throws closes the connection with code 1002, and binary frames are ignored.
  - `WebServerSession.ts` ports the Java class. Each connection gets its own session, which creates
    its own `VisualTransitSimulator` (reading the config file again) and dispatches each JSON
    message to the matching command from `WebServerSessionState.ts`. It implements `JsonSession`
    and sends replies through the small `Session` interface, so it does not depend on `ws` either.
- **`src/client/`**: the browser script. `sketch.ts` ports `sketch.js` line by line as a p5.js
  global-mode classic script (no imports or exports). It has its own `tsconfig.json` (DOM types,
  no Node types), and `npm run build` compiles it to `public/web_graphics/sketch.js`, which is
  generated and not committed. `p5-globals.d.ts` and `mappa.d.ts` declare the p5.js 0.10.0 and
  Mappa functions it uses.
- **`public/`**: the static files the browser loads: `project.html`, the generated `sketch.js`, and
  the libraries `p5.js` and `d3.v4.min.js`, copied unchanged from the Java application.
- **`tests/`**: Vitest unit tests (`tests/unit/`, mirroring `src/`) and Playwright end-to-end tests
  (`tests/e2e/`: WebSocket clients and the browser page). Production code never imports tests.

## Dependency rules

`npm run arch` checks these rules with dependency-cruiser (`.dependency-cruiser.cjs`). Every rule
has severity `error`, and a `PostToolUse` hook runs them after every edit to a file in `src/`.

1. **The model does not use the simulation or the server**
   (`model-not-to-simulation-or-server`). The model is the bottom layer. Buses, stops and
   passengers do not know they are being simulated or shown in a browser, so a change to the
   simulator or the server cannot break the model.
2. **The simulation does not use the server** (`simulation-not-to-server`). The simulator and its
   commands talk to the outside only through the `JsonSession` interface they define themselves.
   The server's `WebServerSession` implements that interface, so the dependency points from the
   server to the simulation and never back.
3. **Only the server does networking** (`model-and-simulation-no-networking`). `src/model` and
   `src/simulation` may not import `ws`, `node:http` or `node:net`. HTTP and WebSocket code stays in
   `src/server`, so the model and the simulation can be unit-tested without a server.
4. **The browser code does not use the server-side code** (`client-not-to-app`). `src/client` may
   not import `src/model`, `src/simulation` or `src/server`. The browser only knows the JSON
   messages it receives over the WebSocket, as the Java page does; importing Node code into it
   would not run in the browser anyway.
5. **The server-side code does not use the browser code** (`app-not-to-client`). `src/model`,
   `src/simulation` and `src/server` may not import `src/client`. The server only serves the
   compiled `sketch.js` as a file; it never runs browser code.
6. **Production code does not use test code** (`src-not-to-tests`). Nothing under `src/` imports
   from `tests/`, so test helpers and fixtures never end up in the built server.
7. **No circular dependencies** (`no-circular`). No module may import itself through a chain of
   other modules. This keeps the layer order above strict even inside a layer.

## Java → TypeScript mapping

Java paths are relative to `../vts/app/src/main/`; `…/` stands for `java/edu/umn/cs/csci3081w/project/`.
Each Java class becomes one module with the same name, exporting one class with the same methods
and fields. Rows in _italics_ are TypeScript modules with no Java class: they stand in for a part
of the Java runtime, a library or the servlet container.

### Model (`…/model/` → `src/model/`)

| Java                                                                                         | TypeScript                              |
| -------------------------------------------------------------------------------------------- | --------------------------------------- |
| `Bus.java`                                                                                   | `src/model/Bus.ts`                      |
| `Counter.java`                                                                               | `src/model/Counter.ts`                  |
| `Line.java`                                                                                  | `src/model/Line.ts`                     |
| `Passenger.java`                                                                             | `src/model/Passenger.ts`                |
| `PassengerFactory.java`                                                                      | `src/model/PassengerFactory.ts`         |
| `PassengerGenerator.java`                                                                    | `src/model/PassengerGenerator.ts`       |
| `PassengerLoader.java`                                                                       | `src/model/PassengerLoader.ts`          |
| `PassengerUnloader.java`                                                                     | `src/model/PassengerUnloader.ts`        |
| `Position.java`                                                                              | `src/model/Position.ts`                 |
| `RandomPassengerGenerator.java`                                                              | `src/model/RandomPassengerGenerator.ts` |
| `Route.java`                                                                                 | `src/model/Route.ts`                    |
| `Stop.java`                                                                                  | `src/model/Stop.ts`                     |
| `StorageFacility.java`                                                                       | `src/model/StorageFacility.ts`          |
| `Train.java`                                                                                 | `src/model/Train.ts`                    |
| `Vehicle.java`                                                                               | `src/model/Vehicle.ts`                  |
| _(Java runtime: `PrintStream`, `Double.toString`, `List.get`, `String.split`, `Scanner`, …)_ | `src/model/JavaCompat.ts`               |

### Simulation (`…/webserver/` → `src/simulation/`)

| Java                                                                    | TypeScript                                 |
| ----------------------------------------------------------------------- | ------------------------------------------ |
| `ConfigManager.java`                                                    | `src/simulation/ConfigManager.ts`          |
| `VisualTransitSimulator.java`                                           | `src/simulation/VisualTransitSimulator.ts` |
| `SimulatorCommand.java`                                                 | `src/simulation/SimulatorCommand.ts`       |
| `InitLinesCommand.java`                                                 | `src/simulation/InitLinesCommand.ts`       |
| `GetRoutesCommand.java`                                                 | `src/simulation/GetRoutesCommand.ts`       |
| `GetVehiclesCommand.java`                                               | `src/simulation/GetVehiclesCommand.ts`     |
| `StartCommand.java`                                                     | `src/simulation/StartCommand.ts`           |
| `UpdateCommand.java`                                                    | `src/simulation/UpdateCommand.ts`          |
| `PauseCommand.java`                                                     | `src/simulation/PauseCommand.ts`           |
| _(Gson 2.8.6: `JsonObject`, `JsonArray`, `getAsInt`, `getAsString`, …)_ | `src/simulation/GsonCompat.ts`             |
| _(the part of `WebServerSession` the commands use: `sendJson`)_         | `src/simulation/JsonSession.ts`            |

### Server (`…/webserver/` → `src/server/`)

| Java                                                                   | TypeScript                            |
| ---------------------------------------------------------------------- | ------------------------------------- |
| `WebServerSession.java`                                                | `src/server/WebServerSession.ts`      |
| `WebServerSessionState.java`                                           | `src/server/WebServerSessionState.ts` |
| _(`javax.websocket.Session`: the `sendText` call used)_                | `src/server/Session.ts`               |
| _(Tomcat: the `@ServerEndpoint` and its error handling)_               | `src/server/SimulatorEndpoint.ts`     |
| _(classpath config and the code-set `DETERMINISTIC` flags)_            | `src/server/ServerEnv.ts`             |
| _(gretty `appRun`: start the server on port 7777, context `/project`)_ | `src/server/main.ts`                  |
| _(Tomcat: static files under `/project/`)_                             | `src/server/static.ts`                |

### Browser (`webapp/web_graphics/` → `src/client/` and `public/web_graphics/`)

| Java                                        | TypeScript port                                                                                |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `webapp/web_graphics/sketch.js`             | `src/client/sketch.ts`, compiled to `public/web_graphics/sketch.js` (generated, not committed) |
| _(p5.js 0.10.0 globals used by the sketch)_ | `src/client/p5-globals.d.ts`                                                                   |
| _(Mappa, loaded from unpkg)_                | `src/client/mappa.d.ts`                                                                        |
| `webapp/web_graphics/project.html`          | `public/web_graphics/project.html` (written for the port: same resources, in the same order)   |
| `webapp/web_graphics/p5.js`                 | `public/web_graphics/p5.js` (copied unchanged)                                                 |
| `webapp/web_graphics/d3.v4.min.js`          | `public/web_graphics/d3.v4.min.js` (copied unchanged)                                          |
| `webapp/web_graphics/p5.min.js`             | not ported: the Java page never loads it                                                       |

### Other files

| Java                                                          | TypeScript port                                                                   |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `resources/config.txt`                                        | `resources/config.txt` (copy; default when `VTS_CONFIG` is unset)                 |
| `app/build.gradle`, `settings.gradle`, `gradle/*`, `gradlew*` | `package.json`, `package-lock.json`, `tsconfig*.json`, `src/client/tsconfig.json` |
| `app/config/checkstyle/google_checks.xml`                     | `eslint.config.js`, `.prettierrc.json`                                            |
