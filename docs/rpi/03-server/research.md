# 03-server — Research

Scope: the server layer of the Java VTS and the browser page it serves:
`WebServerSession`, `WebServerSessionState`, the gretty settings in `build.gradle`, and every file in
`app/src/main/webapp/web_graphics/`. Also the part "The contract" of this repo's `README.md`.
The model (01) and the simulation (02) are already ported; see `docs/rpi/02-simulation/plan.md`.

References:

- `File.java:line` is relative to `../vts/app/src/main/java/edu/umn/cs/csci3081w/project/webserver/`.
- `build.gradle:line` is `../vts/app/build.gradle`.
- `sketch.js:line` and `project.html:line` are in `../vts/app/src/main/webapp/web_graphics/`.
- `README.md:line` is this repo's README; `vts/README.md:line` is `../vts/README.md`.
- `R2§n` is section n of `docs/rpi/02-simulation/research.md`; `P2` is `docs/rpi/02-simulation/plan.md`.
- `Tomcat X.java:line` is the Apache Tomcat **9.0.58** source (tag `9.0.58` on GitHub,
  `java/org/apache/tomcat/websocket/…`), the version gretty 3.0.9 uses for `tomcat9`.

**How the facts were checked.** The Java server was run unchanged: `../vts` was copied to a scratch
directory outside this repo (`../vts` is read-only) and started with `./gradlew --no-daemon appRun`
(Gradle 8.5 from the wrapper, Temurin JDK 21.0.13; the system JDK 25 cannot run Gradle 8.5).
gretty started **Apache Tomcat/9.0.58** on port 7777 (`project runs at: http://localhost:7777/project`).
It was probed with `curl`, with Node 22's built-in `WebSocket` client, and with Playwright's Chromium
on the real page. Everything marked **(observed)** comes from that output. No probe code is in the repo.

---

## 1. Server settings (`build.gradle`)

| Setting            | Value                                                     | Line     | Meaning (observed / from gretty source)                                                                                                                                                                                                                  |
| ------------------ | --------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| plugins            | `war`, `org.gretty` **3.0.9**                             | `:3-4`   | webapp packaged as a WAR, run by gretty                                                                                                                                                                                                                  |
| `httpPort`         | `7777`                                                    | `:33`    | listens on 7777 (observed `http-nio-7777`)                                                                                                                                                                                                               |
| `contextPath`      | `'/project'`                                              | `:34`    | every URL starts with `/project`                                                                                                                                                                                                                         |
| `servletContainer` | `'tomcat9'`                                               | `:35`    | Tomcat 9.0.58 (observed)                                                                                                                                                                                                                                 |
| `httpIdleTimeout`  | `300000`                                                  | `:36`    | gretty sets the Tomcat connector property **`keepAliveTimeout`** to it (gretty `TomcatServerConfigurer.groovy:111-112`, tag `v3.0.9`). That is the HTTP keep-alive timeout (ms), not a WebSocket timeout. The WebSocket idle timeout is separate (§4.6). |
| `scanInterval`     | `0`                                                       | `:37`    | gretty does not scan for changes (no hot reload)                                                                                                                                                                                                         |
| dependencies       | `javax.websocket-api 1.1`, `gson 2.8.6`, `commons-io 2.7` | `:13-15` | JSR-356 annotations; Tomcat provides the implementation                                                                                                                                                                                                  |

- There is no `web.xml` and no other file in `app/src/main/webapp/` than the five files of
  `web_graphics/` (§5). The endpoint is found by its `@ServerEndpoint` annotation.
- `config.txt` is in `app/src/main/resources/` and is copied to the classpath
  (`app/build/resources/main/config.txt`, observed).
- Stopping: `appRun` prints `Press any key to stop the server.` and stops on Enter (`vts/README.md:64`, observed).
- Tomcat and gretty print their own startup lines (`INFO: Starting Servlet engine: [Apache Tomcat/9.0.58]`,
  `Tomcat 9.0.58 started and listening on port 7777`, …). None of them come from VTS code.

---

## 2. URLs the server answers (observed)

### 2.1 HTTP

The Tomcat default servlet serves the webapp folder under `/project/`.

| Request                                                                           | Status | Headers / body                                                                                               |
| --------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------ |
| `GET /project/web_graphics/project.html`                                          | 200    | `Content-Type: text/html`, `Content-Length: 455`, `Accept-Ranges: bytes`, `ETag: W/"455-…"`, `Last-Modified` |
| `GET /project/web_graphics/sketch.js` (also `p5.js`, `p5.min.js`, `d3.v4.min.js`) | 200    | `Content-Type: application/javascript`, exact file length (15141 / 4292636 / 472574 / 218926)                |
| `GET /project/web_graphics/project.html?x=1`                                      | 200    | query string ignored                                                                                         |
| `GET /project/web_graphics/Project.html`                                          | 404    | paths are case-sensitive                                                                                     |
| `GET /project/web_graphics/nope.js`                                               | 404    | Tomcat HTML error page, `Content-Type: text/html;charset=utf-8`                                              |
| `GET /project/web_graphics/`                                                      | 404    | no directory listing                                                                                         |
| `GET /project/web_graphics`                                                       | 302    | `Location: /project/web_graphics/`                                                                           |
| `GET /project`                                                                    | 302    | `Location: /project/`                                                                                        |
| `GET /project/`                                                                   | 404    | no welcome file                                                                                              |
| `GET /`                                                                           | 404    | outside the context                                                                                          |
| `GET /project/WEB-INF/classes/config.txt`                                         | 404    | `config.txt` is not served                                                                                   |
| `GET /project/simulator` (no upgrade headers)                                     | 404    |                                                                                                              |
| `HEAD` / `POST` on `project.html`                                                 | 200    | same headers; `HEAD` has no body                                                                             |
| `PUT` / `DELETE` on `project.html`                                                | 405    | `Allow: OPTIONS, GET, HEAD, POST`                                                                            |
| `OPTIONS` on `project.html`                                                       | 200    | `Allow: OPTIONS, GET, HEAD, POST`, empty body                                                                |

The GUI page is the one named in `vts/README.md:64` and `README.md:63`:
`http://localhost:7777/project/web_graphics/project.html`.

### 2.2 WebSocket endpoint

- `@ServerEndpoint(value = "/simulator", subprotocols = {"web_server"})` (`WebServerSession.java:14-17`)
  plus the context path → `ws://localhost:7777/project/simulator` (`README.md:63`).
- The browser connects with `new WebSocket("ws://" + location.hostname + (location.port ? ':' + location.port : '') + "/project/simulator", "web_server")`
  (`sketch.js:200`), so host and port come from the page URL.
- Handshake (observed with raw `curl` upgrade requests):

  | `Sec-WebSocket-Protocol` sent by the client | Result                                                       |
  | ------------------------------------------- | ------------------------------------------------------------ |
  | `web_server`                                | `101`, response has `Sec-WebSocket-Protocol: web_server`     |
  | none                                        | `101`, **no** `Sec-WebSocket-Protocol` header; session opens |
  | `other`                                     | `101`, **no** `Sec-WebSocket-Protocol` header; session opens |

  Tomcat only adds the header when a subprotocol was negotiated and never refuses the upgrade for
  a missing one (`Tomcat server/UpgradeUtil.java:122-125, 195-197`). A connection without the
  subprotocol behaves like any other (observed: a Node client with no protocol got `protocol=""`,
  `class loaded …`/`session opened` were printed, and messages were handled the same way).
  The browser sees `socket.protocol === "web_server"` (observed).

---

## 3. `WebServerSession` and `WebServerSessionState`

### 3.1 Code, in order

- Fields: `private Session session`, `private WebServerSessionState webServerState` (`WebServerSession.java:20-21`).
- **Constructor** (`:23-25`): prints `"class loaded " + this.getClass()`.
  Tomcat creates **one `WebServerSession` object per connection** (observed: the line is printed
  once for every connection, just before `session opened`).
- **`@OnOpen onOpen(Session session)`** (`:33-47`), in this order:
  1. print `session opened` (`:35`);
  2. `this.session = session` (`:37`);
  3. `webServerState = new WebServerSessionState()` (`:38`);
  4. `new VisualTransitSimulator(getClass().getClassLoader().getResource("config.txt").getFile(), this)`
     (`:39-40`). The config file is **read at every connection open** (the simulator constructor calls
     `configManager.readConfig`, `VisualTransitSimulator.java:36-40`). Observed: after editing
     `build/resources/main/config.txt` while the server was running, the next connection's
     `initLines` reply had the new line name; the server was not restarted.
  5. put six commands into the map, in this order: `getRoutes`, `getVehicles`, `start`, `update`,
     `initLines`, `pause` (`:41-46`), all sharing that one simulator.
- **`@OnMessage onMessage(String message)`** (`:55-65`):
  `JsonParser.parseString(message).getAsJsonObject()` (`:57`);
  `commandJson.get("command").getAsString()` (`:58`); `if (command != null)` (`:59`, can never be false:
  `getAsString` never returns `null`, R2§7); if the map has the key, `execute(this, commandJson)` (`:60-63`).
  No `try`/`catch`: any exception leaves `onMessage`.
- **`sendJson(JsonObject message)`** (`:72-78`): `session.getBasicRemote().sendText(message.toString())`,
  synchronous; an `IOException` is caught and `printStackTrace()`d (`:75-77`).
- **`@OnError onError(Throwable e)`** (`:80-83`): `e.printStackTrace()` only.
- **`@OnClose onClose(Session session)`** (`:90-95`): prints `session closed`, sets `this.session = null`.
  Nothing else is cleaned up.
- `WebServerSessionState` (`WebServerSessionState.java:6-17`): a `HashMap<String, SimulatorCommand>`
  created in the constructor and `getCommands()`. Nothing else.

### 3.2 Every console message of this layer

| Text (exact)                                                                 | Stream | Where                      | When                                       |
| ---------------------------------------------------------------------------- | ------ | -------------------------- | ------------------------------------------ |
| `class loaded class edu.umn.cs.csci3081w.project.webserver.WebServerSession` | stdout | `WebServerSession.java:24` | each new connection, before `onOpen`       |
| `session opened`                                                             | stdout | `WebServerSession.java:35` | first statement of `onOpen`                |
| `session closed`                                                             | stdout | `WebServerSession.java:92` | `onClose`, for every way a connection ends |
| stack trace of the exception                                                 | stderr | `WebServerSession.java:82` | `onError`                                  |
| stack trace of the `IOException`                                             | stderr | `WebServerSession.java:76` | `sendText` failed (not observed)           |

The simulation layer prints the `start` and step messages (R2§6.1); during a session they appear between
`session opened` and `session closed`. Because stack traces go to stderr and the other lines to
stdout, the two can interleave out of order in a merged console (observed: a `Caused by:` line
printed after `session closed`).

### 3.3 Observed sequences

| What the client does                                                           | Server output, in order                                                                                                                                                                                                                                                | What the client sees                                                                                           |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| opens, closes normally (Node client code 1000; Playwright closing the browser) | `class loaded …`, `session opened`, `session closed`                                                                                                                                                                                                                   | close 1000                                                                                                     |
| opens, drops TCP without a close frame (`curl` timeout)                        | `class loaded …`, `session opened`, `java.io.EOFException` (stack trace), `session closed`                                                                                                                                                                             | —                                                                                                              |
| sends a message that throws (§4)                                               | `class loaded …`, `session opened`, the exception's stack trace, `session closed`                                                                                                                                                                                      | close **1002**, reason `An unrecoverable IOException occurred so the connection was closed`                    |
| opens while `config.txt` is missing from the classpath                         | `class loaded …`, `session opened`, `java.lang.NullPointerException: Cannot invoke "java.net.URL.getFile()" because the return value of "java.lang.ClassLoader.getResource(String)" is null` `at …WebServerSession.onOpen(WebServerSession.java:40)`, `session closed` | `open`, then close **1000** with empty reason (about 2 ms later); a message sent right after open got no reply |

The last row is Tomcat's handling of an exception from `@OnOpen`: call `onError`, then
`session.close()` (normal close) (`Tomcat pojo/PojoEndpointBase.java:81-83, 89-97`). In that case the
command map is empty, because `onOpen` stopped at `:40`.

---

## 4. Messages from the client (observed)

### 4.1 Results

One connection per row; each row ended with `{"command":"initLines"}` to check whether the connection
was still usable. "closed 1002" means: stack trace printed, then the server closes with code 1002 and
reason `An unrecoverable IOException occurred so the connection was closed`, then `session closed`.

| Message                                                                           | Result                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{"command":"initLines"}` and the other five commands                             | handled; replies as in R2§4 (`initLines` → `initLines`, `getRoutes` → `updateRoutes`, `getVehicles` → `updateVehicles`; `start`/`update`/`pause` send nothing)                                                 |
| `{"command":"registerVehicle","id":1000}`, `{"command":"lineIssue","id":"10000"}` | ignored, nothing printed, nothing sent; connection stays open                                                                                                                                                  |
| `{"command":"InitLines"}`, `{"command":" initLines"}`                             | ignored (exact, case-sensitive key match); stays open                                                                                                                                                          |
| `{"command":5}`                                                                   | `getAsString()` → `"5"`, not a key; ignored; stays open                                                                                                                                                        |
| `{"command":["initLines"]}`                                                       | one-element array unwraps → `initLines` handled                                                                                                                                                                |
| `{}` (no `command`)                                                               | `java.lang.NullPointerException: Cannot invoke "com.google.gson.JsonElement.getAsString()" because the return value of "com.google.gson.JsonObject.get(String)" is null` → closed 1002                         |
| `{"command":null}`                                                                | `java.lang.UnsupportedOperationException: JsonNull` → closed 1002                                                                                                                                              |
| `{"command":{}}`                                                                  | `java.lang.UnsupportedOperationException: JsonObject` → closed 1002                                                                                                                                            |
| `not json`                                                                        | `com.google.gson.JsonSyntaxException: com.google.gson.stream.MalformedJsonException: Use JsonReader.setLenient(true) to accept malformed JSON at line 1 column 6 path $` → closed 1002                         |
| `{"command":`                                                                     | `com.google.gson.JsonSyntaxException: java.io.EOFException: End of input at line 1 column 12 path $.command` → closed 1002                                                                                     |
| `{"command":"initLines"} trailing`                                                | `JsonSyntaxException … MalformedJsonException … at line 1 column 26 path $` → closed 1002                                                                                                                      |
| `{"command":"initLines"};`                                                        | `JsonSyntaxException … at line 1 column 25 path $` → closed 1002                                                                                                                                               |
| `"initLines"`                                                                     | `java.lang.IllegalStateException: Not a JSON Object: "initLines"` → closed 1002                                                                                                                                |
| empty text frame (0 characters)                                                   | `java.lang.IllegalStateException: Not a JSON Object: null` → closed 1002                                                                                                                                       |
| `{command:initLines}`, `{'command':'getVehicles'}`                                | lenient parse; handled (replies sent)                                                                                                                                                                          |
| `" \n {"command":"initLines"} \n "` (whitespace around)                           | handled                                                                                                                                                                                                        |
| `{"command":"initLines","command":"getVehicles"}`                                 | last value wins → `updateVehicles` reply (and the reverse order → `initLines`)                                                                                                                                 |
| `{"command":"start"}` (command throws)                                            | `java.lang.NullPointerException: Cannot invoke "com.google.gson.JsonElement.getAsInt()" because the return value of "com.google.gson.JsonObject.get(String)" is null` → closed 1002                            |
| `start [3,3]`, `update`, `start [3,3]`, `update` ×3                               | prints both start blocks and steps 1, 1, 2, 3; at the third update `java.lang.IndexOutOfBoundsException: Index 4 out of bounds for length 4` (R2§7) → closed 1002                                              |
| binary frame (23 bytes of `{"command":"initLines"}`)                              | ignored silently; nothing printed; stays open (next text message answered)                                                                                                                                     |
| text frame of 8193 characters (also with `é`: 8193 chars, 16356 bytes)            | **not** delivered to `onMessage`; nothing printed but `session closed`; close **1009**, reason `The decoded text message was too big for the output buffer and the endpoint does not support partial messages` |
| text frame of 8192 characters (also 8192 `é`-padded chars = 16354 bytes)          | handled normally                                                                                                                                                                                               |

### 4.2 Does the connection stay open after an error? — **No.**

Any exception thrown in `onMessage` (parsing, `command` lookup, or inside a command) ends the
connection, and with it that connection's simulator:

- Tomcat catches the `Throwable` from the message handler (`Tomcat WsFrameBase.java:417-418`), calls
  the endpoint's `onError` (→ `printStackTrace`, `WebServerSession.java:82`), and throws a close with
  `CloseCodes.CLOSED_ABNORMALLY` (1006) and the text `wsFrame.ioeTriggeredClose`
  (`Tomcat WsFrameBase.java:577-583`; text `An unrecoverable IOException occurred so the connection was closed`,
  `Tomcat LocalStrings.properties:67`).
- 1006 may not be sent on the wire, so Tomcat writes **1002** (protocol error) in the close frame with
  the same reason (`Tomcat WsSession.java:810-813`). The client gets a clean close (`wasClean=true`),
  code 1002, that reason.
- `onClose` then runs → `session closed`.
- Messages sent after that are never processed (observed: the probe's follow-up `initLines` was not sent
  because the socket was already closed ~3 ms after the bad message).
- The exception happens at the same statement as in R2: what the command did before the throw stays
  done (e.g. the step message of the failing `update` is printed), but the session is gone.

### 4.3 Binary frames

`WebServerSession` has only a `String` `@OnMessage`, so there is no binary handler; Tomcat reads and drops
binary frames (`Tomcat WsFrameBase.java:304-305`, `swallowInput()`). Observed: no output, no close.

### 4.4 Size limit

Tomcat's default text buffer is `8 * 1024` (`Tomcat Constants.java:44-45`, `DEFAULT_BUFFER_SIZE`;
`WsSession.java:112`). It counts **decoded characters**, not bytes (observed limits above). A larger
text message closes the connection with 1009 (`CloseCodes.TOO_BIG`) and the text
`wsFrame.textMessageTooBig` (`Tomcat WsFrameBase.java:447-448`, `LocalStrings.properties:77`);
`onError` is not called (no stack trace observed). The largest message `sketch.js` sends is `start`
with one number per line (about 70 characters with the real config).

### 4.5 Order and threading

Messages of one connection are handled one at a time, in arrival order; replies come back in the same
order (observed in the browser run: each `getRoutes` reply comes before the following `getVehicles` reply).
`sendJson` uses the blocking `getBasicRemote()` (`WebServerSession.java:74`).

### 4.6 Idle connections

The WebSocket session idle timeout defaults to `0` = none (`Tomcat WsSession.java:113`,
`WsWebSocketContainer.java:102`), and the code never sets one. `httpIdleTimeout` (§1) is the HTTP
keep-alive timeout. Observed: a connection that sent nothing for 370 s (longer than `300000` ms) was
still open, and its `initLines` at 370 s was answered; the server never closed it.

### 4.7 Several connections

Each connection has its own `WebServerSession`, `WebServerSessionState`, `VisualTransitSimulator`
(with its own `Counter`) and commands (`WebServerSession.java:38-46`; `README.md:63`). Observed with
two connections at once: both started `[1,1]`; A after 2 steps and B after 1 step each had their own bus
`1000` at different positions; closing A did not affect B (B's `initLines` still answered).
Static fields are shared by all connections of the process: `PassengerFactory.DETERMINISTIC_NAMES_COUNT`,
`DETERMINISTIC_DESTINATION_COUNT` and the two `DETERMINISTIC` flags (`model/PassengerFactory.java:11-17`,
`model/RandomPassengerGenerator.java:9-11`). They are never reset by the server.

---

## 5. Browser files

### 5.1 What is in `web_graphics/`

| File           | Size (bytes) | Version (from its header)        | Loaded by `project.html`? | Notes                                                                                    |
| -------------- | ------------ | -------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------- |
| `project.html` | 455          | —                                | (the page)                | first line is empty; no `<!doctype>`, no `<title>`; empty `<body>` (`project.html:1-14`) |
| `sketch.js`    | 15141        | —                                | yes, `:10` (last)         | the client; `const key = '';` on `:1`                                                    |
| `p5.js`        | 4292636      | `p5.js v0.10.0 October 14, 2019` | yes, `:6`                 | contains `createSlider`/`createSelect` (DOM functions are in this build)                 |
| `p5.min.js`    | 472574       | `p5.js v0.9.0 July 01, 2019`     | **no**                    | a different version; it has no `createSlider` (p5.dom was separate in 0.9.0)             |
| `d3.v4.min.js` | 218926       | `d3js.org Version 4.9.1`         | yes, `:5`                 | `sketch.js` never calls `d3`                                                             |

`project.html` loads, in this order (`project.html:5-10`): `d3.v4.min.js`, `p5.js`,
`https://unpkg.com/mappa-mundi/dist/mappa.js`, `https://api.mapbox.com/mapbox.js/v3.2.1/mapbox.js`,
the stylesheet `https://api.mapbox.com/mapbox.js/v3.2.1/mapbox.css`, then `sketch.js`.
All scripts are classic, synchronous `<script>` tags; `sketch.js` uses p5's global mode
(`setup`/`draw` as globals).

### 5.2 Which files may be copied

- `README.md:16`: nothing may come from the Java repo except `config.txt`, the Mapbox token and
  "the browser libraries you decide to keep". CLAUDE.md names `p5` and `d3` as those libraries.
- The local files are `p5.js`, `p5.min.js`, `d3.v4.min.js` (libraries) and `project.html`, `sketch.js`
  (VTS files, not libraries). This repo's `public/web_graphics/` has only a placeholder `project.html`
  (`<title>Visual Transit Simulator</title>`, empty body).
- `README.md:71`: the page must look and behave like the Java one, "the same map (same Mapbox options;
  the token in `sketch.js` may be reused), the same controls in the same places".

### 5.3 What loads from the internet (observed in Chromium)

| URL                                                  | Status                                        | Notes                                                                                      |
| ---------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `https://unpkg.com/mappa-mundi/dist/mappa.js`        | 302 → `/mappa-mundi@0.0.5/dist/mappa.js`, 200 | **no version** in the URL: unpkg serves the latest (`0.0.5` today). Prints `Mappa loaded!` |
| `https://api.mapbox.com/mapbox.js/v3.2.1/mapbox.js`  | 200                                           | no token needed                                                                            |
| `https://api.mapbox.com/mapbox.js/v3.2.1/mapbox.css` | 200                                           | no token needed                                                                            |
| the Mapbox Static Images URL (§7)                    | needs a token                                 | loaded by p5 `loadImage` (`sketch.js:249`)                                                 |

`README.md:61`: "No external service is needed at runtime other than Mapbox, which serves the map image
and the map library as it does for the Java page." (The Java page also gets `mappa.js` from unpkg.)
Mappa's own code has `mapbox.js v3.1.1` URLs; they are only for its tile maps, and `sketch.js` uses a
static map (`sketch.js:248`), so they are not requested (observed).

---

## 6. What the browser sends, and when (`sketch.js`)

### 6.1 Startup (`setup`, `sketch.js:198-251`)

1. `console.log(location.port)` (`:199`, observed `7777`).
2. Open the WebSocket (`:200`, §2.2), then `setupSocket()` (`:86-180`) sets `onmessage` and
   `onopen`; `connected = false` (`:173`).
3. Canvas `windowWidth × windowHeight` (`:207`; observed 1280×720 by default in headless Chromium).
4. Controls, in creation order: `numTimeStepsSlider = createSlider(1, 100, 50, 1)` at (10, 65), 200 px
   (`:211-213`); `Start` button at (10, 550) (`:215-219`); `Pause` button at (10, 580) (`:221-225`);
   drop-down at (10, 610) with one empty option `''` (`:227-232`).
5. Map: `new Mappa('Mapbox', key)`, `mappa.staticMap(options)`, `loadImage(myMap.imgUrl)` (`:235-249`, §7).
6. `document.getElementById("defaultCanvas0").onclick = mapClick` (`:250`).

When the socket opens: `connected = true`, send `{"command":"initLines"}` (`:176-179`).
When the `initLines` reply comes (`:92-107`): one drop-down option per line
(`"<id> <name> (Bus)"` for `BUS_LINE`, `"<id> <name> (Train)"` for `TRAIN_LINE`, `:98-103`), then
`initLineSliders()`: one slider per line, `createSlider(1, 10, 5, 1)` at y = `140 + 100*i + 30` (`:432-438`).
Observed: options `["", "10000 Campus Connector (Bus)", "10001 Express Train (Train)"]`, sliders
`[1,100,50,1]`, `[1,10,5,1]`, `[1,10,5,1]`, `socket.protocol` `"web_server"`.

### 6.2 Every message the browser can send

| Trigger                                                                           | Message (exact `JSON.stringify` output)                                | Line       |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------- |
| socket `open`                                                                     | `{"command":"initLines"}`                                              | `:178`     |
| Start button (first press only: it replaces its handler with `doNothing`, `:409`) | `{"command":"start","numTimeSteps":N,"timeBetweenVehicles":[t0,t1,…]}` | `:408-418` |
| every `draw()` frame while `started && connected`                                 | `{"command":"getRoutes"}` then `{"command":"getVehicles"}`             | `:264-276` |
| same frame, if `millis() - startTime > 1000 && totalUpdates < numTimeSteps`       | `{"command":"update"}` (after the two above)                           | `:279-287` |
| Pause/Resume button, only if `started`                                            | `{"command":"pause"}`                                                  | `:420-430` |
| drop-down change, if `started && connected` and the id part is not `''`           | `{"command":"lineIssue","id":"<id string>"}`                           | `:253-261` |
| click on the canvas within 25 px (x) and 15 px (y) of a vehicle                   | `{"command":"registerVehicle","id":<number>}`                          | `:182-196` |

Details:

- `N` is `numTimeStepsSlider.value()`, `tᵢ` are the line sliders' values (`:410-413`). In p5 0.10.0
  `value()` of a slider is a **number** (observed `typeof` `"number"`), so they are JSON integers.
  If Start is pressed before the `initLines` reply, there are no line sliders and the array is `[]`.
- `update` timing: `startTime` is reset after each `update` (`:282`). When `paused`, `totalUpdates--` then
  `totalUpdates++` (`:283-286`), so updates sent while paused are not counted; the client keeps sending
  them every second (the server ignores them while paused, R2§3.5).
- `lineIssue`'s id is the text before the first space of the option (`:256`), a **string**.
- `pause` flips the client's `paused` and the button text `Pause`/`Resume` (`:423-428`).
- The client never closes the socket and never sends anything else. It handles replies with
  `command` `initLines`, `updateVehicles`, `updateRoutes`, `observedVehicle`, `debug` (`:92-167`);
  the Java server never sends the last two (R2§8.4).

### 6.3 Observed order (Chromium, real page, Java server)

Slider set to 3 time steps, line sliders at their default 5, then Start; Pause after 1.5 s; Resume
2.5 s later; drop-down → option 1; Start again; a click on an empty part of the map.

```
   195ms  {"command":"initLines"}
  3288ms  {"command":"start","numTimeSteps":3,"timeBetweenVehicles":[5,5]}
  4303ms  {"command":"update"}                (after 61 getRoutes+getVehicles pairs)
  4841ms  {"command":"pause"}                 (after 32 pairs)
  5301ms  {"command":"update"}                (paused; 28 pairs)
  6319ms  {"command":"update"}                (paused; 61 pairs)
  7337ms  {"command":"update"}                (paused; 61 pairs)
  7392ms  {"command":"pause"}                 (Resume; 3 pairs)
  7913ms  {"command":"lineIssue","id":"10000"}
  8337ms  {"command":"update"}                (second Start press sent nothing)
  9356ms  {"command":"update"}
          … then only getRoutes+getVehicles pairs until the page closed (192 more pairs)
```

- Every frame after Start sent exactly `getRoutes` then `getVehicles` (strict alternation over 1123 frames);
  median interval 17 ms (≈ 60 frames/s). Before Start, only `initLines` was sent.
- 6 `update`s were sent, 3 while paused; the server printed steps 1, 2, 3 only, and the client stopped
  sending `update` when `totalUpdates` reached 3.
- Server output for the whole run: `class loaded …`, `session opened`, the four `start` lines
  (`… route  0: 5`, `… route  1: 5`, `Number of time steps for simulation is: 3`, `Starting simulation`),
  the three step lines, and `session closed` when the browser closed.

---

## 7. The Mapbox token

- `sketch.js:1`: `const key = '';` — **empty** in `../vts` (its only commit, `75f420c Initial commit`,
  never had a token). `vts/README.md:62`: each user creates a token (starts with `pk.`) at
  `account.mapbox.com` and writes it into that line; without it the browser reports `401` from
  `api.mapbox.com` and no map is shown. No token exists in this repo (searched for `pk.`).
- It is used once: `new Mappa('Mapbox', key)` (`sketch.js:247`); Mappa copies it into the options as
  `key` (`mappa.js` 0.0.5, `Mappa.staticMap`) and puts it in the image URL. It is a client-side token:
  it is in the served `sketch.js` and in the image URL.
- Map options (`sketch.js:235-244`): `lat 44.9765`, `lng -93.215`, `zoom 13`, `width 900`, `height 600`,
  `scale 1`, `pitch 0`, `style 'dark-v9'`. The image is drawn at (`imageX` 250, `imageY` 1) (`:7-8, 293`)
  and `myMap.latLngToPixel` places stops and vehicles on it (`:302, 322, 341`).
- URL built by Mappa with a key (observed with a placeholder key `pk.test` injected at load time):
  `https://api.mapbox.com/styles/v1/mapbox/dark-v9/static/-93.215,44.9765,13,0,0/900x600?access_token=pk.test&attribution=false&logo=false&before_layer=false`
  (HTTP 401 for that fake key; p5 then logs `It looks like there was a problem loading your image…`).
- With the empty key (the file as it is), observed: Mappa's `createImage` returns early
  (`if (!this.options.key)`), logs
  `Mapbox Static API needs a key to work. To get a key visit: https://www.mapbox.com/api-documentation/#static`
  as `console.error`, and `imgUrl` stays `https://api.mapbox.com/styles/v1/`. `loadImage` of that URL fails
  (CORS error, page error `Failed to fetch`). No map is drawn, but the WebSocket, the controls, and the
  stop/vehicle drawing work (the whole §6.3 run was done that way).
- `README.md:16` allows the token to be copied; `README.md:71` says it "may be reused".

---

## 8. The contract (`README.md:57-71`)

Text summarised point by point (the README numbers them 1, 2, 3, 5, 6, 7; there is no point 4):

1. **Commands** (`:61`): the npm scripts listed there must work; `package-lock.json` committed; only
   Mapbox as an external runtime service.
2. **Addresses** (`:63`): port **7777**; GUI at `http://localhost:7777/project/web_graphics/project.html`;
   WebSocket `ws://localhost:7777/project/simulator` with subprotocol `web_server`; **each connection
   gets its own simulation, created from the configuration file when the connection opens**, "exactly as
   the Java `WebServerSession` does".
3. **Behaviour** (`:65`): same configuration file + same sequence of commands → same output as Java.
   `:59`: graded by tests "which talk to your server exactly as the browser page does" and a GUI
   walk-through. "Anything not listed here (console output, the names of your files, the structure of
   your code) is yours to decide."
4. **`VTS_CONFIG`** (`:67`): the server reads the configuration file from the path in `VTS_CONFIG`; when
   the variable is not set, it reads the copy of `config.txt` committed in the repo
   (in this repo: `resources/config.txt`, byte-identical to the Java one, P2 Q7/Step 0).
5. **`VTS_DETERMINISTIC`** (`:69`): `VTS_DETERMINISTIC=1`, "set when the server starts", turns on the
   deterministic mode of `RandomPassengerGenerator` and `PassengerFactory` (Java: `DETERMINISTIC`
   static flags, `false` by default and only set from code, `model/RandomPassengerGenerator.java:9`,
   `model/PassengerFactory.java:11`). Same passengers, names and destinations as Java's deterministic
   branches, "with counters that live for the whole server process as the Java static fields do".
6. **GUI** (`:71`): same map (same Mapbox options), same controls in the same places.

Also from `README.md:106`: the end-to-end tests run against the real server started by Playwright's
`webServer` with `npm run build` and `npm start`, and run in deterministic mode where they check passengers.

---

## 9. What exists in this repo for this cycle

- `src/simulation/JsonSession.ts`: `interface JsonSession { sendJson(message: JsonObject): void }`;
  `VisualTransitSimulator(configFile, webServerSession: JsonSession)` and
  `SimulatorCommand.execute(session, command: Record<string, unknown>)` use it (P2 Q1). `command` is the
  parsed message; P2 Q1 left "how the text is parsed (Gson is lenient)" to this cycle.
- `src/simulation/GsonCompat.ts`: `JsonObject`/`JsonArray` with Gson's `toString()`, `getAsInt`,
  `getMemberAsInt`, `getAsJsonArray` (P2 Q2 and Deviations). It has no parser and no `getAsString`.
- Errors from the simulator and commands are not caught in `src/simulation` (P2 Q3).
- P2 Q5: `VTS_DETERMINISTIC` is to be read in `src/server/main.ts`, setting
  `PassengerFactory.DETERMINISTIC` and `RandomPassengerGenerator.DETERMINISTIC`.
  P2 Q7: default config path `path.resolve(<dir of main.ts/main.js>, "../../resources/config.txt")`.
- P2 "Known differences" 1–4 (config not valid UTF-8; hex doubles / non-ASCII digits; numbers above 2^53
  in a client message; exception text) are to go into `PORT.md`.
- `src/server/main.ts` (current): `node:http` server on `0.0.0.0:7777`, serves `public/` under `/project/`
  via `static.ts`; methods other than `GET`/`HEAD` → `405` with `Allow: GET, HEAD`; unknown path → `404`
  `Not found`; no WebSocket. `static.ts` content types: `.html` → `text/html; charset=utf-8`,
  `.js` → `text/javascript; charset=utf-8` (Java: `text/html`, `application/javascript`, §2.1).
  There is no redirect for `/project` or `/project/web_graphics`.
- `package.json`: no `ws` dependency yet. `playwright.config.ts` already has `webServer`
  `npm run build && npm start` and `baseURL` `http://localhost:7777`; `tests/e2e/page.spec.ts` exists.
- CLAUDE.md: WebSocket with the `ws` package; `src/server` holds `WebServerSession*` and `main.ts`;
  arch rules 1–5 (`src/model`/`src/simulation` may not import `ws`, `node:http`, `node:net` or `src/server`).

---

## 10. Facts the plan has to take into account (no decisions here)

- After any exception in `onMessage`, Java closes the connection (1002 + reason); after an exception in
  `onOpen`, it closes with 1000. Binary frames are ignored; text over 8192 characters → 1009.
- A connection without the `web_server` subprotocol is accepted by Java.
- Messages are parsed leniently by Gson (R2§5.6), but `GsonCompat.ts` has no parser and no `getAsString`.
- `config.txt` is read at every connection open, not at server start.
- The Java `config.txt` path comes from the classpath; the port's comes from `VTS_CONFIG` or its default.
- `p5.min.js` is not loaded by the page; `d3.v4.min.js` is loaded but unused; Mappa is loaded from unpkg
  without a version.
- The Java `sketch.js` has an empty token; the map image needs one.
