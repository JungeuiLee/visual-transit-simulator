# 02-simulation — Plan

Input: `docs/rpi/02-simulation/research.md`, cited as "R§n" (section) below.
Output of this cycle: `resources/config.txt`, Java stand-ins added to `src/model/JavaCompat.ts`,
and eleven modules in `src/simulation/` (nine Java classes plus `JsonSession.ts` and `GsonCompat.ts`) with unit tests in `tests/unit/simulation/`.
The server (`WebServerSession`, WebSocket, reading `VTS_CONFIG`/`VTS_DETERMINISTIC`) is the next cycle.

Status: **approved; Steps 0–10 implemented.** Steps 0–4: config.txt, JavaCompat helpers, GsonCompat,
JsonSession, ConfigManager, VisualTransitSimulator (86 unit tests). Steps 5–9: `SimulatorCommand`
and the six commands (108 unit tests, 22 new). port-reviewer found no differences in any ported
class; the final Step 10 pass found one extreme-input difference (int wrap of the timers, now fixed), and
`npm run check` is green. Next cycle: the server.

---

## 1. Decisions

### Q1. How do the commands send JSON without importing `src/server`? — **A one-method interface in `src/simulation`.**

- New module `src/simulation/JsonSession.ts`:
  `export interface JsonSession { sendJson(message: JsonObject): void }`.
- `SimulatorCommand.execute(session: JsonSession, command: Record<string, unknown>)` and
  `new VisualTransitSimulator(configFile: string, webServerSession: JsonSession)` use it where Java
  has `WebServerSession`.
- In the server cycle, `src/server/WebServerSession.ts` will have a `sendJson` method, so it matches the
  interface without `src/simulation` knowing about it. The dependency goes server → simulation only.
- Why: the commands use exactly one member of the session, `sendJson` (R§8.3). This is the same
  approach as `PrintStream` and the structural `vehicle` type in `Stop` (01-model D1, D3). Tests use a
  fake that records what it receives. Nothing is added that Java does not have: the method name and
  argument are Java's.
- The simulator keeps its `webServerSession` field and never reads it, as in Java (R§3.1).
- `command` is the parsed message (Java's `JsonObject`). How the text is parsed (Gson is lenient,
  R§5.6) is decided in the server cycle.

### Q2. Do we match Gson exactly (`1.0` vs `1`)? — **Yes. A small Gson stand-in where each call says int or double.**

- New module `src/simulation/GsonCompat.ts` with two classes, `JsonObject` and `JsonArray`, that only
  cover what the commands use:
  - `JsonObject.addProperty(name, value: string)`, `addIntProperty(name, value: number)`,
    `addDoubleProperty(name, value: number)`, `add(name, element: JsonObject | JsonArray)`, `toString()`.
  - `JsonArray.add(element: JsonObject)`, `toString()`.
- A TypeScript `number` does not say whether Java had an `int` or a `double`, so the port has to say it.
  Java's one `addProperty(String, Number)` becomes two methods; the choice is visible at each call
  and the port-reviewer checks it against the Java type (R§4.3–4.5 tables). This is the same rule as
  `String(n)` vs `doubleToString(n)` in 01-model D1.
- `toString()` writes Gson's format (R§5): no spaces, keys in insertion order (a `Map`; setting an
  existing key keeps its first position), ints with `String(n)`, doubles with the existing
  `doubleToString` (it already gives `1.0`, `1.0E-4`, bare `NaN`/`Infinity`), strings with Gson's escape
  rules (R§5.4). We do not use `JSON.stringify`: it prints `1` for `1.0`, `0.0001` for `1.0E-4`, `null`
  for `NaN`, and does not escape `U+2028`/`U+2029`.
- How a test checks it: the fake session stores `message.toString()`, and the test compares it with
  the **exact string** the Java code printed (copied from R§4.3–4.5, which were observed by running Java).
  A string comparison catches `1` vs `1.0`, key order and spacing. One extra test uses a small config
  with whole-number coordinates, so `"longitude":0.0` must appear (the real config never has whole
  numbers, so it cannot catch a wrong `addIntProperty` on a coordinate).
- Reading the message: `GsonCompat.ts` also exports `getAsInt(value: unknown): number` and
  `getAsJsonArray(object, key): unknown[]`, which follow the observed table in R§5.6 (truncate toward
  zero then wrap to 32 bits; numeric strings like `"3"` accepted; one-element array unwraps; `null`,
  booleans, objects, bad strings, missing keys and non-arrays throw). `StartCommand` uses them so
  `[2.9, "3"]` gives `[2, 3]` like Java.

### Q3. How do we throw where Java throws `IndexOutOfBoundsException`? — **One helper, used for every Java `get(i)` in `src/simulation`.**

- Add to `src/model/JavaCompat.ts`:
  `listGet<T>(list: readonly T[], index: number): T` — returns `list[index]`, or throws
  `new Error("Index " + index + " out of bounds for length " + list.length)` (Java's message text)
  when `index < 0 || index >= list.length`.
- Rule for this cycle: **every** Java `list.get(i)` and array read `a[i]` in the ported
  `src/simulation` code goes through `listGet`, not only the ones we know can fail. One rule is easy to
  review and cannot miss a case. Other list calls follow CLAUDE.md (`remove(i)` → `splice(i, 1)[0]`,
  `add(i, x)` → `splice(i, 0, x)`, `set(i, x)` → `list[i] = x` after the same index was read).
- Same effect on the simulation: the port keeps Java's statement order, so the throw happens at the
  same statement and everything before it has already happened (step message printed, vehicles of the
  earlier lines created, timers changed) and nothing after it (vehicles not moved, routes not updated).
  `findLineBasedOnRoute` throws `new Error("Could not find the line of the route")`.
- The error is not caught in `src/simulation`, like Java (R§6.2). What the server does with it is
  decided in the server cycle.
- Tests check the throw (message text) **and** the state after it: the start-twice and too-many-values
  scenarios from R§7, step by step.
- The model is not changed: 01-model D4 stays as it is. `listGet` is only used in `src/simulation`.

### Q4. How do we parse `config.txt` so bad lines behave the same? — **Port the Java calls as small functions, then port `readConfig` line by line.**

Add to `src/model/JavaCompat.ts` (next to `doubleToString`; they are Java runtime stand-ins, no I/O):

- [x] `javaSplit(s: string, sep: string): string[]` — Java `split` with a one-character literal: if `s`
      has no `sep`, return `[s]`; else JS `split`, then remove trailing `""` entries. Gives `"" → [""]`,
      `",,," → []`, `"a,,b,," → ["a", "", "b"]` (R§2.6).
- [x] `javaTrim(s: string): string` — remove characters `<= U+0020` at both ends; keeps `U+00A0` and `U+FEFF`.
- [x] `parseDouble(s: string): number` — Java `Double.valueOf`: trim like `javaTrim`, then accept
      `[+-]?(NaN|Infinity|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)[fFdD]?`, convert with `Number(...)` (both
      languages round correctly to the nearest double); anything else throws
      `new Error('For input string: "' + s + '"')` (`"empty String"` for `""`).
- [x] `parseInt(s: string): number` — Java `Integer.parseInt`: `[+-]?\d+` and inside the 32-bit range,
      else throws `new Error('For input string: "' + s + '"')`. (Named `parseInt` as a module export; it
      does not replace the global.)
- [x] `readLines(text: string): string[]` — Java `Scanner.nextLine()` splitting: separators `\r\n`, `\n`,
      `\r`, `U+2028`, `U+2029`, `U+0085`; a last line without separator is kept; text ending with a
      separator gives no extra empty line.

`ConfigManager.readConfig`:

- Reads the whole file with `readFileSync(fileName, "utf8")` (synchronous like Java; `node:fs` is allowed
  by the arch rules). Node keeps a BOM, like Java's Scanner.
- Then the same `if / else if` chain as `ConfigManager.java:58-116`, using `javaSplit`, `javaTrim`,
  `listGet(splits, k)`, `parseDouble`, `parseInt`, and `listGet(routes, routes.length - 2)`.
- The whole body is in `try { … } catch (e) { console.error(e); }` — the place of
  `e.printStackTrace()`. It goes to stderr and its text is not compared (a Node stack is not a Java
  stack). A missing file throws from `readFileSync` before any line is read, like `new Scanner(File)`.
- Reading all lines first and then looping gives the same result as Java's line-by-line loop, because
  nothing in the loop depends on whether the next line was read yet.

Known differences we accept (please confirm): Java also accepts hexadecimal doubles (`0x1p4`) and
non-ASCII digits in `Integer.parseInt`; we throw for both. No real config uses them.

### Q5. Where is `VTS_DETERMINISTIC` read? — **In the server cycle, in `src/server/main.ts`.**

- It is read once when the server starts (CLAUDE.md), and the server entry point is where the process
  environment is read. `main.ts` will set `PassengerFactory.DETERMINISTIC` and
  `RandomPassengerGenerator.DETERMINISTIC`. Nothing in `src/simulation` reads `process.env`, like the
  Java simulation package.
- This cycle the tests turn deterministic mode on with the existing `useDeterministicMode()` helper
  (01-model D2), which also makes `Math.random` throw.

### Q6. How do we keep the console text exact? — **Write each message inline, in Java's form, and compare whole lines in tests.**

- `System.out.println(a + b)` becomes `console.log(a + String(b))` at the same place, with the literal
  text copied from Java (R§6.1), e.g. `"Time between vehicles for route  " + String(i) + ": " + String(value)`
  (two spaces). Every number printed in this package is an `int`, so `String(n)`.
- No shared message constants: each message appears once in Java and once in the port, next to the same code.
- `LOGGING` stays `private static LOGGING = false`. Its `report(System.out)` calls need a
  `PrintStream`; `VisualTransitSimulator.ts` has a module-level
  `const SYSTEM_OUT: PrintStream = { println: (x) => { console.log(x); } }` (01-model D1 said it would
  come with the simulator).
- Tests: `vi.spyOn(console, "log")` and compare the **full list** of lines with the expected lines,
  copied from Java's observed output (R§4.6, R§7). This checks text, order, and that nothing extra is printed.

### Q7. Where does `config.txt` go and how is it found? — **`resources/config.txt`; the default path is decided in `main.ts`.**

- [x] Copy `../vts/app/src/main/resources/config.txt` to `resources/config.txt` (repo root, same folder
      name as Java). Byte-identical (`cmp` must show no difference), including the missing final newline.
- In Java, `WebServerSession.onOpen` finds the file (R§8.1); the simulator only gets a path. The port
  does the same: `VisualTransitSimulator` takes a path, and the server cycle will compute it in
  `main.ts` as `process.env.VTS_CONFIG ?? path.resolve(<directory of main.ts/main.js>, "../../resources/config.txt")`.
  That relative path works from both `src/server` (tsx) and `dist/server` (node), like `PUBLIC_DIR` now.
  `tsc` does not copy `.txt` files, so the file stays at the repo root and is not moved into `dist/`.
- This cycle the tests use `resources/config.txt` directly.

### Q8. Small conventions for this cycle

- One Java class → one module with the same name in `src/simulation/`, exporting one class.
  `JsonSession.ts` (interface) and `GsonCompat.ts` are the only extra modules.
- Java `List<Integer>` becomes `number[]`. `start` keeps the **caller's** array (Java keeps the list object).
- `int` arithmetic in the simulator is only `++`, `- 1`, `2 * i`, `2 * i + 1` and `size() / 2`
  (`Math.trunc`), all on small values.
- Tests go in `tests/unit/simulation/<JavaName>.test.ts`; helpers in `tests/unit/simulation/support/`:
  `fakeSession()` (records `toString()` of each message), `writeConfig(text)` (writes a temp file and
  returns its path, so each bad-config test shows its text inline), `REAL_CONFIG` (path of
  `resources/config.txt`), `captureConsole()` (spy on `console.log`/`console.error`).
- Every test file calls `useDeterministicMode()`. Its counters start at 0 for each test, which matches
  the fresh JVM used for the observed outputs in the research.

---

## 2. Verification routine (every step)

- **hooks** — the PostToolUse hooks pass on every Edit/Write.
- **test** — `npm test` is green, including the new tests.
- **review** — run the `port-reviewer` subagent with the TS file and its Java file(s); fix every
  behavioural difference; anything kept on purpose (Q1–Q8) goes under "Deviations".
- **check** — `npm run check` is green.

Java paths are relative to `../vts/app/src/main/java/edu/umn/cs/csci3081w/project/webserver/`.

---

## 3. Steps

### Step 0 — `resources/config.txt`

- [x] Copy the file (Q7). `cmp ../vts/app/src/main/resources/config.txt resources/config.txt` is silent.
- [x] `npm run format:check` still passes (Prettier does not handle `.txt`).

### Step 1 — Java stand-ins in `src/model/JavaCompat.ts`

- [x] `listGet` (Q3); `javaSplit`, `javaTrim`, `parseDouble`, `parseInt`, `readLines` (Q4).
- [x] Extend `tests/unit/model/JavaCompat.test.ts`:
  - [x] **S1** `listGet([5], 0)` is 5; index `-1` throws `Index -1 out of bounds for length 1`; index 1 throws `Index 1 out of bounds for length 1`.
  - [x] **S2** `javaSplit`: `"" → [""]`, `"," → []`, `",,," → []`, `"STOP,,," → ["STOP"]`, `" ,a" → [" ", "a"]`, `"a,,b,," → ["a", "", "b"]`.
  - [x] **S3** `javaTrim` removes spaces, tabs, `\r`, `\u0001`; keeps `\u00a0` and `\uFEFF`.
  - [x] **S4** `parseDouble` accepts `.15`, `1e-3`, `+.5`, `-0` (→ `-0`), `1d`, `1f`, `NaN`, `Infinity`, `" 2 "`;
        rejects `""`, `1_000`, `1,5`, `0.1 2`, `abc` with the Java message.
        `parseInt` accepts `5`, `+5`, `-0`, `05`; rejects `5.0`, `""`, `0x5`, `2147483648`.
  - [x] **S5** `readLines("a\rb\r\nc\u2028d\u0085e\nf")` → `a…f` (6 lines); `"x\n\n"` → `["x", ""]`.
- [x] hooks · [x] test · [x] check (no single Java class; reviewers of Steps 3–9 check each use)

### Step 2 — `src/simulation/GsonCompat.ts` and `src/simulation/JsonSession.ts`

- [x] `JsonObject`, `JsonArray`, `getAsInt`, `getAsJsonArray` (Q2); `JsonSession` (Q1).
- [x] Create `tests/unit/simulation/support/` helpers (Q8).
- [x] `GsonCompat.test.ts`:
  - [x] **S6** numbers: int `1` → `1`; double `1` → `1.0`; `0.5`; `-93.243774`; `1e-4` → `1.0E-4`;
        `1e7` → `1.0E7`; `-0` → `-0.0`; `NaN` → `NaN`; int `2147483647`.
  - [x] **S7** strings: `"` `\` `\n` `\t` `\r` `\b` `\f` `\u0001` `\u2028` `\u2029` escaped as in R§5.4;
        `\u007f` `/ < > & ' =` `é` and an emoji unchanged.
  - [x] **S8** key order is insertion order; adding `"i"` again keeps its first position with the new value;
        nested objects/arrays; empty array `[]`; no spaces anywhere.
  - [x] **S9** `getAsInt` table of R§5.6 (`5`, `5.7`, `-5.7`, `1e2`, `3000000000` → `-1294967296`, `"5"`,
        `[7]` → values; `"5.0"`, `"abc"`, `true`, `null`, `[7,8]`, `{}`, `undefined` → throw).
        `getAsJsonArray` throws for a missing key and for `5`.
- [x] hooks · [x] test · [x] check (Gson is a library, not a VTS class; S6–S9 come from observed Gson output)

### Step 3 — `ConfigManager.ts` (Java `ConfigManager.java`)

- [x] Constants, fields, `readConfig(counter, fileName)` line by line (Q4), getters. The two unused
      Java imports (`HashSet`, `Set`) have no counterpart.
- [x] `ConfigManager.test.ts`:
  - [x] **S10** real config: ids/names/types of R§2.4 (routes 10–13, stops 100–122, lines 10000/10001,
        storage 5/2); stop 100 position is longitude `-93.243774`, latitude `44.972392`; the first
        distance of route 10 (read with `shallowCopy().nextStop()` + `getNextStopDistance()`) equals
        the R§2.3 formula; probabilities reach the generator (one `update()` of route 10 in deterministic
        mode gives the expected passenger count).
  - [x] **S11** reading stops at the bad line, earlier data kept, `console.error` called once: `,,,`;
        `STOP, X, notanumber, 2, 0`; `BUSES, 3` before `STORAGE_FACILITY_START`; `LINE_START` alone;
        `LINE_END` after one route (and `counter.lineIdCounter` is already `10001`); missing file (0 lines,
        0 routes, storage `null`).
  - [x] **S12** no error: unknown line type → `""`; empty route block keeps the name (`R1b` case of R§2.5);
        stops outside a route go into the next route; lowercase `stop` ignored; `\r\n` endings;
        `STORAGE_FACILITY_END` ignored; a second `STORAGE_FACILITY_START` resets to 0/0; extra fields ignored.
- [x] hooks · [x] test · [x] review (`ConfigManager.java`) · [x] check

### Step 4 — `VisualTransitSimulator.ts` (Java `VisualTransitSimulator.java`)

- [x] Fields, constructor, `start`, `togglePause`, `update` in the order of R§3.5, `findLineBasedOnRoute`,
      getters. `LOGGING`, `SYSTEM_OUT` (Q6). `listGet` everywhere (Q3). `add(i, 0)` → `splice(i, 0, 0)`.
- [x] `VisualTransitSimulator.test.ts` (real config unless stated; vehicle ids read from `getActiveVehicles()`):
  - [x] **S13** normal run `start([2, 3], 3)`: active ids after steps 1–3 are `[1000, 2000]`,
        `[1000, 2000]`, `[1000, 2000, 1001]`; console lines are exactly the three step messages;
        a 4th `update()` prints nothing and changes nothing.
  - [x] **S14** `update()` twice before `start`: nothing printed, no vehicles, every stop still empty;
        then `start([1, 1], 2)` and `update()` print step **1** and create 1000 and 2000.
  - [x] **S15** pause: `togglePause()` before `start` → `update()` does nothing; toggle again → step 1 runs;
        a paused `update()` uses no time step.
  - [x] **S16** timings `[0, 2]`, 8 steps: buses at steps 1–5 only (storage 5), trains at steps 1 and 3 (storage 2).
  - [x] **S17** start twice (`[3, 3]`, 1 update, `[3, 3]` again): steps 1–2 fine with 1001/2001 added;
        step 3 throws `Index 4 out of bounds for length 4` after printing the step message; vehicle
        positions are the same as before step 3 and no stop got new passengers; step 4 adds 1002 and
        throws again.
  - [x] **S18** `[1, 1, 1]`: every update throws `Index 4 out of bounds for length 4`; after 8 steps the ids
        are 1000–1004 and 2000–2001, all at their first stop with 0 passengers.
  - [x] **S19** `[1]` → only line 0 gets vehicles; `[]` → no vehicles, but stops get passengers.
  - [x] **S20** small configs: unknown type → no vehicles and no error; no routes (missing file) → `update()`
        with `[1]` throws `Index 0 out of bounds for length 0`; one route without a line → throws
        `Index 1 out of bounds for length 1` (`routes.get(2 * i + 1)`); no storage section → more than 5
        buses are created.
  - [x] **S21** a vehicle that completes its trip leaves `getActiveVehicles()` and its storage slot comes
        back: small config with `BUSES, 1` and timing 1 → after bus 1000 completes, bus 1001 is created.
  - [x] **S22** `findLineBasedOnRoute` on a route not in any line throws `Could not find the line of the route`.
- [x] hooks · [x] test · [x] review (`VisualTransitSimulator.java`) · [x] check

### Step 5 — `SimulatorCommand.ts` (Java `SimulatorCommand.java`)

- [x] `export abstract class SimulatorCommand { abstract execute(session: JsonSession, command: Record<string, unknown>): void }`.
- [x] No separate test (abstract); Steps 6–9 test the subclasses.
- [x] hooks · [x] review (`SimulatorCommand.java`) · [x] check

### Step 6 — `InitLinesCommand.ts` (Java `InitLinesCommand.java`)

- [x] `InitLinesCommand.test.ts`:
  - [x] **S23** real config: one message, exactly the R§4.3 string.
  - [x] **S24** missing file → `{"command":"initLines","numLines":0,"lines":[]}`; unknown type → `"type":""`;
        odd number of routes → throws `Could not find the line of the route` and nothing is sent.
- [x] hooks · [x] test · [x] review (`InitLinesCommand.java`) · [x] check

### Step 7 — `GetRoutesCommand.ts` (Java `GetRoutesCommand.java`)

- [x] `GetRoutesCommand.test.ts`:
  - [x] **S25** real config before start: the full observed string (all 4 routes, 23 stops, `44.97358`, `-93.22277`).
  - [x] **S26** after the S13 run (3 steps): the full observed string with `numPeople` 1, 1, 6, 3, 3, 1, 6, 3 at the observed stops.
  - [x] **S27** small config with whole-number coordinates: `"position":{"longitude":0.0,"latitude":1.0}` (Q2).
- [x] hooks · [x] test · [x] review (`GetRoutesCommand.java`) · [x] check

### Step 8 — `GetVehiclesCommand.ts` (Java `GetVehiclesCommand.java`)

- [x] `GetVehiclesCommand.test.ts`:
  - [x] **S28** the four observed strings of R§4.5: before start, after steps 1, 2 and 3 of the S13 run
        (including `-93.23929376663813`, `co2` 4/6/8/12, 1001 last), and the same string after a 4th update.
  - [x] **S29** after the S18 run: the observed 7-vehicle string (all at first stops, 0 passengers).
- [x] hooks · [x] test · [x] review (`GetVehiclesCommand.java`) · [x] check

### Step 9 — `StartCommand.ts`, `UpdateCommand.ts`, `PauseCommand.ts`

- [x] `PauseCommand` keeps the field name `visSim`.
- [x] `StartCommand.test.ts`:
  - [x] **S30** `{"numTimeSteps":3,"timeBetweenVehicles":[2,3]}` prints exactly the four lines of R§4.6
        (two spaces after `route`), then the simulator behaves as in S13; nothing is sent.
  - [x] **S31** `"7"` and `[2.9, "3"]` → prints `… route  0: 2`, `… route  1: 3`, `… is: 7`.
  - [x] **S32** missing `numTimeSteps`, missing array, array `5`, `[1, "x"]`: each throws, prints nothing,
        and the simulator is unchanged (a following `update()` prints nothing and creates no vehicle).
  - [x] **S33** `[]` prints only the last two lines.
- [x] `UpdateCommand.test.ts` / `PauseCommand.test.ts`:
  - [x] **S34** `UpdateCommand` runs one step (same as `update()`), sends nothing; `PauseCommand` toggles
        (two executes → running again), sends nothing.
- [x] hooks · [x] test · [x] review (each command with its Java file) · [x] check

### Step 10 — Close the cycle

- [x] One final `port-reviewer` pass over all of `src/simulation/` with the whole Java package (except
      `WebServerSession*`), for differences across modules (int/double per JSON key, call order, shared lists).
- [x] Every row of section 4 is ticked.
- [x] `npm run check` is green.
- [x] Update this plan with changes and "Deviations". The user commits.

---

## 4. Research facts → module → test

| R§          | Behaviour                                                             | Module(s)                                | Test(s)                 |
| ----------- | --------------------------------------------------------------------- | ---------------------------------------- | ----------------------- |
| [x] 2.2     | `if/else` chain, ids taken at STOP / ROUTE_END / LINE_END             | `ConfigManager`                          | S10                     |
| [x] 2.3     | distance formula                                                      | `ConfigManager`                          | S10                     |
| [x] 2.5     | bad line stops reading, earlier data kept, stderr                     | `ConfigManager`, `JavaCompat`            | S11, S12                |
| [x] 2.6     | Java `split`, `trim`, `Double.valueOf`, `parseInt`, line separators   | `JavaCompat`                             | S2–S5                   |
| [x] 3.2     | no storage → `MAX_VALUE`                                              | `VisualTransitSimulator`                 | S20                     |
| [x] 3.3     | `start` inserts zeros, keeps everything else                          | `VisualTransitSimulator`                 | S17                     |
| [x] 3.5     | `update` order, timers, storage, reverse vehicle loop                 | `VisualTransitSimulator`                 | S13–S16, S19, S21       |
| [x] 3.6     | `findLineBasedOnRoute` message                                        | `VisualTransitSimulator`                 | S22, S24                |
| [x] 4.3–4.5 | exact JSON, int vs double per key                                     | commands, `GsonCompat`                   | S23–S29                 |
| [x] 4.6     | start reads all before printing; two spaces                           | `StartCommand`                           | S30–S33                 |
| [x] 5       | Gson numbers, strings, key order, `getAsInt`                          | `GsonCompat`                             | S6–S9                   |
| [x] 6.1     | console text                                                          | `VisualTransitSimulator`, `StartCommand` | S13, S30, S31, S33      |
| [x] 7       | strange input (before start, pause, twice, too many/few, bad message) | simulator, `StartCommand`                | S14, S15, S17–S20, S32  |
| [x] 8.3     | commands only use `sendJson`; no import of `src/server`               | `JsonSession`, commands                  | `npm run arch`, S23–S34 |

---

## 5. Open points for approval

1. Q1: `JsonSession` interface in `src/simulation`.
2. Q2: `GsonCompat.ts` with `addIntProperty` / `addDoubleProperty`, tests compare exact Java strings.
3. Q3: `listGet` for every `get(i)` in `src/simulation`, Java's message text.
4. Q4: Java stand-ins in `JavaCompat.ts`; hexadecimal doubles and non-ASCII digits are not reproduced.
5. Q5: `VTS_DETERMINISTIC` (and `VTS_CONFIG`) read in `main.ts` in the server cycle.
6. Q6: inline messages, `console.log` spy comparing full line lists.
7. Q7: `resources/config.txt`, default path computed in `main.ts`.

## Deviations

- **Steps 0–4, invalid UTF-8 in the config file (new case, found while porting `readConfig`).**
  The research did not cover it. Running Java showed that `Scanner` treats a decoding error as the
  end of input, without an exception: a small file with bad bytes anywhere gives **no lines at all**,
  and a longer file (observed: 4 KB, bad byte at the end) first returns the lines before the bad
  bytes, depending on `Scanner`'s 1024-character buffer. Reproducing that buffering exactly is not
  simple, so the new `scannerText()` in `JavaCompat.ts` returns no text when the file is not valid
  UTF-8 (matches Java for small files, and never reads a line Java would not read). Nothing is
  printed, like Java. A BOM is kept (observed in Java: the first line is then not recognised).
  Test S12f/S12g. **Confirmed by the user** (Steps 5–10 session); listed under "Known differences" below.
- **Step 1, extra helper `scannerText()`** in `JavaCompat.ts` (above). `readConfig` uses
  `readLines(scannerText(readFileSync(file)))`.
- **Step 2, extra function `getMemberAsInt(object, key)`** in `GsonCompat.ts` for Java's
  `command.get(key).getAsInt()`. It reads the key only if the object has it as its own property
  (so `"toString"` is a missing key, like Java), then calls `getAsInt`.
- **Step 2, error messages** for Gson/Java exceptions whose Java message is `null`
  (`IllegalStateException`, `ClassCastException`, `NullPointerException`) use the Java class name,
  e.g. `java.lang.ClassCastException`. Where Java has a message it is copied (`JsonNull`,
  `JsonObject`, `For input string: "x"`, `Index 4 out of bounds for length 4`).
- **Step 2, `getAsInt` on very large numbers:** the port gets numbers from `JSON.parse`, which
  rounds literals above 2^53 (e.g. `99999999999999999999` becomes `1e20`), so the low 32 bits can
  differ from Gson's. Numbers the client sends (sliders 1–100) are not affected.
- **Step 3, `BUSES`/`TRAINS` before `STORAGE_FACILITY_START`:** Java throws a
  `NullPointerException` from `this.storageFacility.setBusesNum` after `Integer.parseInt`. Strict
  null checks need an explicit check, so the port throws
  `Error("java.lang.NullPointerException: storageFacility is null")` at the same point (after
  `parseInt`). Same effect: reading stops there. The port-reviewer was told and reported nothing.
- **Step 4, unused local `inbound`:** `Route inbound = routes.get(2 * i + 1);` is ported as the bare
  call `listGet(this.routes, 2 * i + 1);` (same call, same possible exception), like 01-model D5.
- **Step 4, `Integer.MAX_VALUE`** is written `2147483647`.
- **Test expectation corrected (S12c):** the test as first written expected the header
  `lines=1 routes=2` for a config with three routes, because I reused the base case's header. The Java
  run on the same file printed `lines=1 routes=3` (research §2.5, "odd number of routes"), so the
  test was wrong, not the port. I fixed the expectation; the port was not changed.
- **Extra Java runs for expected values:** besides the research outputs, I ran the original Java
  code (outside the repo) for: more `Double.valueOf`/`Integer.parseInt` inputs (S4: signed `NaN`,
  suffixes, Java's message quoting the untrimmed input), Gson `\u001f`, `[[7]]`, `[]` and `null`
  (S7, S9), invalid UTF-8 and BOM (S12f, S12g), and the small-config runs of S20d and S21
  (bus 1000 finishes at step 4, bus 1001 is created at step 5).
- **Test helpers:** `tests/unit/simulation/support/config.ts` also exports `MISSING_CONFIG` and
  `SMALL_LINE`; `writeConfig` also accepts bytes (for S12f/S12g).
- **Tool note:** writing `\u2028`-style escapes through the shell turned them into raw characters
  (in `JavaCompat.ts`, its test, and earlier in `plan.md` and `research.md`). All were changed back to
  escape sequences; the source files now contain only ASCII apart from comments. `JavaCompat.ts`
  and its test were first written through the shell, so the hook checks (Prettier, `tsc`, ESLint,
  `npm run arch`) were run on them by hand, then they were edited again with the Edit tool.
- **Steps 6–9, unused parameters left out.** ESLint (`no-unused-vars`, strict config) rejects an unused
  `command` parameter. TypeScript lets an override take fewer parameters, so `InitLinesCommand`,
  `GetRoutesCommand`, `GetVehiclesCommand` declare `execute(session)`, and `UpdateCommand`,
  `PauseCommand` declare `execute()`. `SimulatorCommand.execute(session, command)` keeps both, so
  the server calls every command the same way, like Java. No behaviour change: Java never reads
  these parameters. `StartCommand` keeps both (it uses `command`). The doc comment of each method
  says which parameter was left out. The lint config was not changed.
- **Steps 6–9, expected strings from a Java run.** The research shows only parts of the
  `getRoutes` reply and the S29 reply. The full strings in
  `tests/unit/simulation/support/observed.ts` were produced by running the original Java commands
  (compiled unchanged outside the repo, Gson 2.8.6) with a fake session, and written to the file
  by a script from that output, not copied by hand. The extra cases (S24 small configs, S27
  whole-number coordinates, S31–S34) were also run in Java, and the tests match its output. No
  test expectation had to be corrected in these steps.
- **Step 8, extra test:** `GetVehiclesCommand` with whole-number coordinates (`"longitude":0.0`),
  like S27 for routes. **Step 7, extra test:** `getRoutes` with no routes (`"routes":[]`, research §4.4).
- **Step 9, S32:** each bad message is checked for a throw, no printed line, and an unchanged
  simulator. The exact message is checked for `[1, "x"]` (`For input string: "x"`); the other
  three use the Java class name (Step 2 deviation) and their text is not compared, because Java's
  JDK 25 NPE/ClassCastException messages describe Java internals.
- **Step 10, fix after the final review: 32-bit wrap of the vehicle timers.** The final port-reviewer
  pass found that Java's `timeSinceLastVehicle.get(i) - 1` (`VisualTransitSimulator.java:107,116,119`)
  is `int` arithmetic: a timing of `-2147483648` wraps to `2147483647`, so that line gets no more
  vehicles. The port's three subtractions (`VisualTransitSimulator.ts:122,136,139`) are now
  `(… - 1) | 0`, which wraps the same way. Test S35 (`start([-2147483648], 3)` gives only bus
  1000, observed in Java). At first this was listed as a known difference; the user asked for the fix.

## Known differences (collect into `PORT.md`)

Behaviour that differs from the Java application on purpose. Copy this list into the
"Known differences" section of `PORT.md` when it is written.

1. **Config file that is not valid UTF-8:** the port reads no lines at all. Java's `Scanner` stops at
   the first decoding error and, for files longer than its 1024-character buffer, may first return
   some lines before it. Reason: copying `Scanner`'s buffering exactly is complex, and a valid
   config file is not affected. (Confirmed by the user.)
2. **Hexadecimal doubles (`0x1p4`) and non-ASCII digits** in `config.txt`: Java accepts them, the
   port stops reading the config at that line. Reason: no real config uses them (Q4).
3. **Numbers above 2^53 in a client message** (e.g. `numTimeSteps: 99999999999999999999`): the port
   reads them with `JSON.parse`, which rounds them, so the 32-bit value can differ from Gson's.
   Reason: the browser only sends slider values 1–100.
4. **Exception text:** where Java's exception has no message, the port's `Error` message is the
   Java class name; `NullPointerException` from `BUSES`/`TRAINS` before `STORAGE_FACILITY_START`
   has a short custom text; `printStackTrace` output is a Node stack, not a Java stack. The same
   statements throw and the same state is left behind. Reason: the text of a stack trace is not part
   of the contract, and Node cannot reproduce Java's JVM messages.
