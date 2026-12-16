# 01-model — Plan

Input: `docs/rpi/01-model/research.md` (cited as "R" with its item numbers, e.g. R#12).
Output of this cycle: the 15 model classes ported to `src/model/`, one small support module,
and 37 Vitest unit tests in `tests/unit/model/`.

Status: **implemented.** Approved (D1–D6), done in four parts (Steps 0–4, 5–9, 10–12, 13–16). 40 unit tests pass (38 model, 2 existing), and `npm run check` is green.

---

## 1. Decisions

### D1. Do we port the `report()` methods? — **Yes.**

- CLAUDE.md says to keep the same methods. `report()` is part of the public API of
  `Passenger`, `Stop`, `Route`, `Line`, `Bus`, `Train`, and abstract in `Vehicle`.
  Leaving it out would also make `Vehicle` a different abstract class, and the
  port-reviewer would report every missing method.
- `VisualTransitSimulator` calls `report(System.out)` when `LOGGING` is true
  (`webserver/VisualTransitSimulator.java:53-56, 134-137, 144-146`). We will port that class in a
  later cycle with the same flag and the same calls, so those calls need something to call.
- The tests need it. `distanceRemaining`, `name`, and the `Route.nextStopIndex` marker are private,
  and CLAUDE.md says not to add getters. `report()` is the only way the Java code exposes them, so
  the tests read them from its output (for example M31 checks `Distance to next stop: 999.0`).
- Cost: a `PrintStream` interface and a `doubleToString` function (Java `Double.toString`, R#25).
  Both go in `src/model/JavaCompat.ts`, which does no I/O. The `System.out` adapter
  (`println` → `console.log`) is not part of the model. It comes with the simulator in a later cycle.

How number formatting is done in the report strings:

- Java `int` values (ids, capacity, counts, destination, wait/time counters) use `String(n)`.
- Java `double` values (speed, latitude, longitude, `distanceRemaining`) use `doubleToString(n)`.

The lint rules (`restrict-plus-operands`, `restrict-template-expressions` in `strictTypeChecked`)
do not allow implicit number-to-string conversion. So every number needs one of the two calls
above, which makes the int/double choice visible at each place.

### D2. How do tests turn on deterministic mode? — **Public static class fields, set by a test helper.**

- In `src/model/PassengerFactory.ts`, `DETERMINISTIC`, `DETERMINISTIC_NAMES_COUNT` and
  `DETERMINISTIC_DESTINATION_COUNT` are `public static` mutable class fields, and
  `DETERMINISTIC_NAMES` is `public static readonly`. `RandomPassengerGenerator.DETERMINISTIC` is
  `public static`, and `DETERMINISTIC_VALUE` is `public static readonly`. This is the same shape as
  Java (R#10), and the code accesses them as `PassengerFactory.DETERMINISTIC_NAMES_COUNT`, like Java does.
- Production code never resets them. No `reset()` method is added. A later cycle sets both flags
  once in `main.ts` from `VTS_DETERMINISTIC`.
- Tests use `tests/unit/model/support/deterministic.ts`, which exports `useDeterministicMode()`.
  A test file calls it at the top level. It registers:
  - `beforeEach`: both `DETERMINISTIC = true`, both counters `= 0`, and
    `vi.spyOn(Math, "random").mockImplementation(() => { throw new Error(...) })`. The spy proves that
    the deterministic branches never draw a random number.
  - `afterEach`: both flags `= false`, `vi.restoreAllMocks()`.
- Isolation: Vitest runs each test file in its own module graph (default `isolate: true`), so the
  statics do not leak between files. Inside a file, the `beforeEach` reset makes each test start from
  count 0. Some tests (M11, M20) call the factory twice in one test on purpose, to show that the
  counters continue and are shared.
- Every test file calls `useDeterministicMode()`, including those that never generate passengers,
  so the rule "tests use deterministic mode" holds everywhere. The random branches (`Math.random`)
  are not unit-tested. The port-reviewer checks them against Java.

### D3. Breaking the `Stop` → `Vehicle` → `PassengerUnloader` → `Stop` cycle (found while planning)

The Java imports form a cycle: `Stop` uses `Vehicle`, `Vehicle` uses `PassengerUnloader`, and
`PassengerUnloader` uses `Stop`. `.dependency-cruiser.cjs` has `tsPreCompilationDeps: true`, so
even `import type` counts and `no-circular` would fail.

Choice: `Stop.loadPassengers` takes a structural parameter type,
`vehicle: { loadPassenger(newPassenger: Passenger): number }`, declared inline in `Stop.ts`, and
`Stop.ts` does not import `Vehicle`. Behaviour is the same, because the method only calls
`vehicle.loadPassenger(...)`, and `Bus`/`Train` satisfy the type. We do not change the arch rules.

### D4. Java runtime exceptions on unreachable inputs (found while planning)

Java throws in some places through the JDK, not through VTS code: `list.get(i)` out of range
(`Route.getNextStopDistance` at the end, `Route` with too few distances, empty stop lists), and
`int % 0` (`PassengerFactory.generate` with `lastStop == currStop`). We follow the CLAUDE.md
mapping (`list.get(i)` → `list[i]`, `%` stays `%`) and add no extra `throw`. R#20 and R#7 show that
the simulator never reaches these cases with a valid config. **Please confirm or overrule this.**

### D5. The unused local `speed` (R#13)

`double speed = updateDistance();` (`Bus.java:71`) would fail ESLint `no-unused-vars`, and a
disable comment would be working around the hooks. We port it as the statement
`this.updateDistance();`: the same call, the same side effect, and the result is dropped.

### D6. Small porting conventions for this cycle

- Each file is `src/model/<JavaName>.ts` and exports one class with the same name.
  `JavaCompat.ts` is the only extra module.
- `private` fields use the TypeScript `private` keyword, not `#`. `static final` becomes
  `static readonly`. Abstract stays `abstract`.
- `PrintStream` is `interface PrintStream { println(x: string): void }`.
- Java `new Random()` inside the `RandomPassengerGenerator` loop (R#6) has no TypeScript counterpart
  (`Math.random` is a function, not an object). The deterministic branch draws nothing, as in Java.
- Tests go in `tests/unit/model/<JavaName>.test.ts`. Shared builders go in
  `tests/unit/model/support/fixtures.ts`.

---

## 2. Verification routine (every step)

Each module step below ends with these boxes:

- **hooks** — the PostToolUse hooks pass on every Edit/Write (Prettier, `tsc --noEmit`, ESLint, `npm run arch`).
- **test** — `npm test` is green, including the new tests.
- **review** — run the `port-reviewer` subagent with the TS file and the Java file(s). Fix every
  behavioural difference it reports and re-run it until it reports none. If it reports
  something we keep on purpose (D3–D6), write it under "Deviations" at the end of this file.
- **check** — `npm run check` is green (format, lint, typecheck, arch, unit, e2e).

Java paths below are relative to `../vts/app/src/main/java/edu/umn/cs/csci3081w/project/model/`.

---

## 3. Steps

Order: each module is written after everything it imports exists, because the hooks typecheck
every write.

### Step 0 — `src/model/JavaCompat.ts`

- [x] Export `interface PrintStream` and `function doubleToString(d: number): string`. Rules for
      `doubleToString`: `NaN`, `Infinity`, `-Infinity`; `0.0`/`-0.0`; plain decimal with at least one
      fraction digit when `1e-3 <= |d| < 1e7`; otherwise `d.dddE±n` with at least one fraction digit.
      Digits come from the JS shortest form, the same algorithm as Java 19+.
- [x] `tests/unit/model/JavaCompat.test.ts`
  - [x] **M1** whole numbers keep `.0`: `1 → "1.0"`, `999 → "999.0"`, `0 → "0.0"`, `-0 → "-0.0"`, `0.5 → "0.5"`.
  - [x] **M2** notation limits: `0.001 → "0.001"`, `1e-4 → "1.0E-4"`, `9999999 → "9999999.0"`,
        `1e7 → "1.0E7"`, `12345678.9 → "1.23456789E7"`, `44.97 → "44.97"`, `-93.23 → "-93.23"`.
- [x] hooks · [x] test · [x] check. (No Java class, so no port-reviewer run. Reviewers of later
      modules check that each report line uses the right formatter.)

### Step 1 — `Counter.ts` (Java `Counter.java`)

- [x] Five `public` fields with initial values 10/100/1000/2000/10000. Each `get…AndIncrement()` returns `this.x++`.
- [x] `Counter.test.ts`
  - [x] **M3** each getter first returns 10, 100, 1000, 2000, 10000, then the next value; the public field shows the new value.
  - [x] **M4** a second `new Counter()` starts again from the initial values (one counter per simulation).
- [x] hooks · [x] test · [x] review (`Counter.java`) · [x] check

### Step 2 — `Position.ts` (Java `Position.java`)

- [x] `constructor(longitude, latitude)`, private fields, two getters, no setters.
- [x] `Position.test.ts`
  - [x] **M5** `new Position(-93.2, 44.9)`: `getLongitude() === -93.2`, `getLatitude() === 44.9` (longitude first).
- [x] hooks · [x] test · [x] review (`Position.java`) · [x] check

### Step 3 — `Passenger.ts` (Java `Passenger.java`)

- [x] `constructor(destinationStopId, name)`, `pasUpdate`, `setOnVehicle`, `isOnVehicle`,
      `getDestination`, `report(out)`, `getWaitAtStop`, `getTimeOnVehicle`.
- [x] `Passenger.test.ts`
  - [x] **M6** `new Passenger(105, "Goldy")`: destination 105, wait 0, time 0, not on vehicle;
        two `pasUpdate()` make wait 2.
  - [x] **M7** after wait 2, `setOnVehicle()` makes time exactly 1 and wait stays 2; `pasUpdate()`
        then makes time 2 and leaves wait at 2.
  - [x] **M8** `report` prints exactly the six lines from R (Passenger), in order.
- [x] hooks · [x] test · [x] review (`Passenger.java`) · [x] check

### Step 4 — `PassengerFactory.ts` (Java `PassengerFactory.java`)

- [x] Static arrays in the same order. `DETERMINISTIC*` fields as in D2. `generate()` calls
      `nameGeneration()` first. Random branch: `Math.floor(Math.random() * 1000)` for each `nextInt(1000)`,
      in the order prefix, stem, suffix, destination. Capitalize with `substring(0, 1).toUpperCase()`.
- [x] Create `tests/unit/model/support/deterministic.ts` (`useDeterministicMode()`, D2). For now it
      sets only the `PassengerFactory` fields; Step 9 adds the `RandomPassengerGenerator` flag.
- [x] `PassengerFactory.test.ts`
  - [x] **M9** `nameGeneration()` ×4 → `Goldy`, `President`, `Coach`, `Goldy`.
  - [x] **M10** `generate(100, 102)` ×3 → destinations 102, 101, 102; then `generate(101, 102)` → 102.
  - [x] **M11** the counters are static and independent: after `nameGeneration()` ×2, names count = 2 and
        destination count = 0; then one `generate()` gives the name `Coach` (names counted first) with
        destination from count 0, and both counts move on.
- [x] hooks · [x] test · [x] review (`PassengerFactory.java`) · [x] check

### Step 5 — `PassengerLoader.ts` (Java `PassengerLoader.java`)

- [x] `loadPassenger(newPassenger, maxPass, passengers)`.
- [x] `PassengerLoader.test.ts`
  - [x] **M12** with max 1: the first call returns 1, pushes the passenger, and sets its time to 1;
        the second call returns 0, leaves the list length at 1, and the second passenger stays off the vehicle.
- [x] hooks · [x] test · [x] review (`PassengerLoader.java`) · [x] check

### Step 6 — `Stop.ts` (Java `Stop.java`)

- [x] Structural `vehicle` parameter (D3). `loadPassengers`, `addPassengers`, `update`, `report`, getters.
- [x] `Stop.test.ts`
  - [x] **M13** `addPassengers` returns 1 each time and appends in order.
  - [x] **M14** `loadPassengers` with a stub vehicle that accepts 2 then refuses: returns 2, takes from
        index 0 (FIFO), and the third passenger stays. `getPassengers()` is the same array, now with length 1.
  - [x] **M15** `update()` makes every waiting passenger's wait +1.
  - [x] **M16** `report` prints `Position: <lat>,<lon>` (latitude first, through `doubleToString`),
        `Num passengers waiting: n`, and nested passenger blocks between the `****` lines.
- [x] hooks · [x] test · [x] review (`Stop.java`) · [x] check

### Step 7 — `PassengerUnloader.ts` (Java `PassengerUnloader.java`)

- [x] `unloadPassengers(passengers, currentStop)`: `clear` then `addAll` on the same array
      (`passengers.length = 0; passengers.push(...copyList)`).
- [x] `PassengerUnloader.test.ts`
  - [x] **M17** passengers going to 101, 102, 101, 103 at stop 101: returns 2; the same array instance
        now holds the ones going to 102 and 103, in that order.
- [x] hooks · [x] test · [x] review (`PassengerUnloader.java`) · [x] check

### Step 8 — `PassengerGenerator.ts` (Java `PassengerGenerator.java`)

- [x] `abstract class`. The constructor copies both lists (probabilities list created first).
      `abstract generatePassengers(): number`. Getters return the internal arrays.
- [x] No separate test (abstract). M20 covers the list copy.
- [x] hooks · [x] test · [x] review (`PassengerGenerator.java`) · [x] check

### Step 9 — `RandomPassengerGenerator.ts` (Java `RandomPassengerGenerator.java`)

- [x] Same loops, conditions and variable names as `RandomPassengerGenerator.java:31-64`. Static flags as in D2.
- [x] Extend `support/deterministic.ts` so it also sets and clears `RandomPassengerGenerator.DETERMINISTIC`.
- [x] `RandomPassengerGenerator.test.ts` (stops 100, 101, 102 built with a `Counter`)
  - [x] **M18** probabilities `[0.5, 0.5, 0.5]`: returns 6; stop 100 holds Goldy→102, President→101,
        Coach→102; stop 101 holds three passengers →102; stop 102 holds none.
  - [x] **M19** limits with one passenger each time: `0.25` → 1 per non-last stop; `0.1` → 0
        (`0.1 < 0.1` is false); `0.0001` → 0 (no attempt; destination count stays 0).
  - [x] **M20** ids, not indices: stops with ids 500, 501, 502 give destinations in 501..502. After
        construction, pushing onto the caller's arrays does not change `getStops()`/`getProbabilities()`,
        but `getStops()[0]` is the same `Stop` object.
  - [x] **M21** the last stop never gets passengers even with probability `0.9`: `[0, 0, 0.9]` → returns 0.
- [x] hooks · [x] test · [x] review (`RandomPassengerGenerator.java`, `PassengerGenerator.java`) · [x] check

### Step 10 — `Route.ts` (Java `Route.java`)

- [x] Constructor copies `stops` and `size - 1` distances; `nextStop = stops[0]` taken from the argument.
      `shallowCopy`, `update`, `report`, `isAtEnd`, `prevStop`, `nextStop`, `getNextStopDistance`,
      `generateNewPassengers`, getters.
- [x] `Route.test.ts`
  - [x] **M22** with 3 stops and distances `[1, 2, 99]`: `getNextStop()` is stop 0;
        `getNextStopDistance()` is 0 at index 0; after `nextStop()` it is 1, then 2 (the extra 99 is never stored).
  - [x] **M23** progression: `prevStop()` at index 0 is stop 0, at 1 is stop 0, at 2 is stop 1; after the
        third `nextStop()`, `isAtEnd()` is true, `getNextStop()` and `prevStop()` are the last stop, and a
        fourth `nextStop()` gives `getNextStopIndex() === 4` with the next stop still the last stop.
  - [x] **M24** `shallowCopy()`: same id/name; `getStops()` is a different array holding the same
        `Stop` objects (`toBe`); progress is reset (original advanced to 2, copy at 0); `update()` on the
        original puts passengers in stops the copy can see (shared stops and generator).
  - [x] **M25** `update()` with `[0.5, 0.5, 0.5]`: the passengers just generated have `getWaitAtStop() === 1`.
  - [x] **M26** `report`: the `++++Next Stop Info Start/End++++` lines surround only the stop at
        `nextStopIndex`; `Num stops` comes before `****Stops Info Start****`; no `++++` lines when `isAtEnd()`.
- [x] hooks · [x] test · [x] review (`Route.java`) · [x] check

### Step 11 — `Line.ts` (Java `Line.java`)

- [x] Static `BUS_LINE`/`TRAIN_LINE`, constructor, `report`, `shallowCopy`, getters.
- [x] Create `tests/unit/model/support/fixtures.ts`: `makeLine(options)` builds an outbound and an
      inbound route from a `Counter` (stop ids in sequence), given positions, distances and
      probabilities (defaults below). It returns the line, its routes and stops.
      Default geometry (longitude, latitude): outbound A0 (0,0), A1 (0,1), A2 (0,2), distances `[1, 1]`;
      inbound B0 (1,2), B1 (1,1), B2 (1,0), distances `[1, 1]`; all probabilities 0.
- [x] `Line.test.ts`
  - [x] **M27** `shallowCopy()`: a new `Line` with the same id/name/type; its outbound and inbound
        routes are **not** the original `Route` objects, but `getStops()[i]` are the same `Stop` objects.
  - [x] **M28** `report`: `====Line Info Start====`, `ID`, `Name`, `Type`, then the whole outbound route
        block, then the whole inbound route block, then `====Line Info End====`.
- [x] hooks · [x] test · [x] review (`Line.java`) · [x] check

### Step 12 — `StorageFacility.ts` (Java `StorageFacility.java`)

- [x] Two constructors become one TypeScript constructor with two optional parameters, defaulting
      to 0/0. This is the only way to have two constructors in TypeScript. The reviewer must confirm
      that both Java forms behave the same.
- [x] `StorageFacility.test.ts`
  - [x] **M29** `new StorageFacility()` is 0/0; `new StorageFacility(2, 3)` is 2/3; the setters work;
        `decrementBusesNum()` twice from 1 gives -1 (no bounds check); the increments work.
- [x] hooks · [x] test · [x] review (`StorageFacility.java`) · [x] check

### Step 13 — `Vehicle.ts` (Java `Vehicle.java`)

- [x] `abstract class` with the eight private fields; `name`/`position` start `undefined` (Java `null`).
      Abstract `report`, `isTripComplete`, `loadPassenger`, `move`, `update`, `getCurrentCO2Emission`;
      concrete getters and setters.
- [x] No separate test (abstract). M30 checks `instanceof Vehicle` and the inherited getters.
- [x] hooks · [x] test · [x] review (`Vehicle.java`) · [x] check

### Step 14 — `Bus.ts` (Java `Bus.java`)

- [x] Port `Bus.java` line by line, with D5. In `move()`, the local `nextStop` and the field
      `this.nextStop` stay separate.
- [x] `Bus.test.ts` (fixtures from Step 11; bus = `new Bus(1000, line.shallowCopy(), Bus.CAPACITY, Bus.SPEED)`)
  - [x] **M30** constructor: `instanceof Vehicle`; `BUS_VEHICLE`, `SPEED 0.5`, `CAPACITY 60`; name is
        outbound route name + `"1000"`; `getNextStop()` is the shared outbound stop A0; the position has A0's
        coordinates but is a new `Position` object; there are no passengers yet.
  - [x] **M31** full trip, one `update()` per tick. Positions (lon, lat) after ticks 1–10:
        (0,0) (0,0.5) (0,1) (0,1.5) **(1,2)** (1,2) (1,1.5) (1,1) (1,0.5) (1,0.5). Tick 5 jumps to inbound
        B0; tick 10 does not move. `isTripComplete()` is false after tick 9 and true after tick 10;
        `getNextStop()` is `null`; the report shows `Distance to next stop: 999.0`.
  - [x] **M32** leftover distance is dropped: with outbound distances `[0.75, 1]`, after tick 3 the
        position is exactly A1 (0,1) and after tick 4 it is (0,1.5) with `Distance to next stop: 0.5`.
        If the leftover were carried, these would be (0,1.25) and 0.25.
  - [x] **M33** load/unload with deterministic passengers: outbound probabilities `[0.5, 0.5, 0.5]` and one
        `update()` on the **original** outbound route (the bus runs on a copy). Tick 1: 3 on board, A0 empty,
        CO2 10, every time 1. Tick 3: President (→101) is unloaded at A1 and A1's three board → 5 on board,
        CO2 14; the earlier riders have time 3. Tick 5 at A2 (102): everyone is unloaded, CO2 4.
  - [x] **M34** capacity: `new Bus(1000, copy, 2, Bus.SPEED)` with the same three passengers at A0 loads
        Goldy and President; Coach stays at A0.
  - [x] **M35** `report` after construction: the exact 12 lines, including `Speed: 0.5`, `Capacity: 60`,
        `Position: 0.0,0.0`, `Distance to next stop: 0.0`, `Num of passengers: 0`.
- [x] hooks · [x] test · [x] review (`Bus.java`, `Vehicle.java`) · [x] check

### Step 15 — `Train.ts` (Java `Train.java`)

- [x] Same as `Bus.ts` with the differences listed in R (Bus and Train table): constant name,
      `SPEED 1`, `CAPACITY 120`, report header, CO2 `3n + 6`, `handleTrainStop`.
- [x] `Train.test.ts`
  - [x] **M36** `TRAIN_VEHICLE`, `CAPACITY 120`, name = route name + id; trip with default fixtures:
        positions after ticks 1–6 are (0,0) (0,1) **(1,2)** (1,2) (1,1) (1,1), complete after tick 6;
        CO2 is `3n + 6` with the M33 passengers after tick 1 (3 on board → 15).
  - [x] **M37** `report` header/footer `####Train Info Start/End####` and `Speed: 1.0`.
- [x] hooks · [x] test · [x] review (`Train.java`, `Vehicle.java`) · [x] check

### Step 16 — Close the cycle

- [x] `npm test` reports at least 37 model tests plus the existing ones (above the 20 required for the project).
- [x] One final `port-reviewer` pass per module, given all of `src/model/` and the model package together
      (to catch differences that cross modules, e.g. argument order between `Stop` and `Vehicle`).
- [x] Every row of the table in section 4 is ticked.
- [x] `npm run check` is green.
- [x] Update this plan with any changes and "Deviations". The user commits.

---

## 4. Strange behaviour → module → test

Item numbers are those of the research list.

| R#     | Behaviour                                                                    | Module(s)                                                       | Test(s)                                                 |
| ------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| [x] 1  | `shallowCopy` shares `Stop`s and generator, new `Route`s, progress reset     | `Route`, `Line`                                                 | M24, M27                                                |
| [x] 2  | only original routes generate; vehicles see shared stops                     | `Route` (+ simulator, later)                                    | M24, M33                                                |
| [x] 3  | generator uses stop ids as indices (`stopIndex++`)                           | `RandomPassengerGenerator`                                      | M18, M20                                                |
| [x] 4  | last stop never gets passengers                                              | `RandomPassengerGenerator`                                      | M18, M21                                                |
| [x] 5  | probability multiplied in a loop, `> 0.0001`, strict `<`                     | `RandomPassengerGenerator`                                      | M18, M19 (p ≥ 1 loops forever: review only)             |
| [x] 6  | `new Random()` per attempt / one static `Random`                             | `RandomPassengerGenerator`, `PassengerFactory`                  | review only; `Math.random` guard in every test (D2, D6) |
| [x] 7  | destination `((n+1) % (last-curr)) + curr + 1`                               | `PassengerFactory`                                              | M10 (`% 0`: D4)                                         |
| [x] 8  | name generated before destination                                            | `PassengerFactory`                                              | M11                                                     |
| [x] 9  | name indices `(nextInt(1000)+1) % size`, capitalize                          | `PassengerFactory`                                              | review only (random branch); deterministic names in M9  |
| [x] 10 | factory counters static, never reset                                         | `PassengerFactory`                                              | M11, M20 (D2)                                           |
| [x] 11 | `Counter` per simulation, post-increment                                     | `Counter`                                                       | M3, M4                                                  |
| [x] 12 | `distanceRemaining` set to 0 at every stop                                   | `Bus`, `Train`                                                  | M32 (+ M31)                                             |
| [x] 13 | unused local `speed`                                                         | `Bus`, `Train`                                                  | review (D5); M31                                        |
| [x] 14 | local `nextStop` shadows the field                                           | `Bus`, `Train`                                                  | M33                                                     |
| [x] 15 | ratio check `- 0.00001 < 0`, interpolation, `ratio < 0` clamp                | `Bus`, `Train`                                                  | M31, M32, M36                                           |
| [x] 16 | jump to inbound stop 0 in the same tick                                      | `Bus`, `Train`                                                  | M31, M36                                                |
| [x] 17 | end of trip: `nextStop = null`, `999`, position not updated                  | `Bus`, `Train`                                                  | M31, M36                                                |
| [x] 18 | `setOnVehicle()` sets time to 1; riders updated before boarding              | `Passenger`, `PassengerLoader`, `Bus`                           | M7, M12, M33                                            |
| [x] 19 | new passengers get wait 1 in the same `Route.update()`                       | `Route`                                                         | M25                                                     |
| [x] 20 | `size - 1` distances, `nextStop()` past end, `getNextStopDistance`           | `Route`                                                         | M22, M23 (out-of-range: D4)                             |
| [x] 21 | `Stop.loadPassengers` FIFO, stops at first refusal                           | `Stop`                                                          | M14, M34                                                |
| [x] 22 | unloader mutates the list in place                                           | `PassengerUnloader`                                             | M17                                                     |
| [x] 23 | argument orders                                                              | `Position`, `Passenger`, `PassengerLoader`, `PassengerUnloader` | M5, M6, M12, M17                                        |
| [x] 24 | report formats (`####`, `====`, `****`, `++++`, label texts, lat before lon) | all with `report`                                               | M8, M16, M26, M28, M35, M37                             |
| [x] 25 | Java `Double.toString` in reports                                            | `JavaCompat` (+ every `report`)                                 | M1, M2, M35, M37                                        |
| [x] 26 | Train `SPEED = 1` is a double (`1.0`)                                        | `Train`                                                         | M37                                                     |
| [x] 27 | vehicle name = outbound route name + id                                      | `Bus`, `Train`                                                  | M30, M36                                                |
| [x] 28 | `StorageFacility` has no bounds checks                                       | `StorageFacility`                                               | M29                                                     |
| [x] 29 | getters return the internal lists                                            | `Stop`, `PassengerUnloader`, `Vehicle`                          | M14, M17, M33                                           |

---

## 5. Open points for approval

1. D1: port `report()` with `JavaCompat.ts`.
2. D2: deterministic mode in tests through the public static fields and `useDeterministicMode()`.
3. D3: structural `vehicle` type in `Stop.loadPassengers` to keep `no-circular` green.
4. D4: Java runtime exceptions on unreachable inputs are not reproduced.
5. D5: `this.updateDistance();` instead of an unused `speed` local.
6. D6/Step 12: one `StorageFacility` constructor with optional parameters.

## Deviations

- **Part 1, ESLint `no-extraneous-class`** (strictTypeChecked) rejects `PassengerFactory` because
  all its members are static. With the user's approval, `eslint.config.js` now sets that rule to
  `["error", { allowStaticOnly: true }]` for `**/*.ts`. Nothing else in the lint config changed.
- **Part 1, ESLint `no-useless-assignment`** rejects Java's `int destination = 0;` and
  `String str = "";` in `PassengerFactory` (both branches assign before any read). They are declared
  `let destination: number;` and `let str: string;`. Behaviour is the same. The port-reviewer was told
  and reported nothing.
- **Part 1, extra test helper:** `tests/unit/model/support/capture.ts` (`capturePrintStream()`) records
  `report()` lines for the tests. It was not listed in the plan; it is test-only.
- **Part 1, no test expectation changed:** all of M1–M11 passed as written in the plan.
- **Part 2, `no-useless-assignment` again:** Java's `double generationValue = 0;` in
  `RandomPassengerGenerator` is declared `let generationValue: number;`. Both branches assign before
  the read. The port-reviewer was told and reported nothing.
- **Part 2, M20 expectation fixed before the first run:** the test as first written expected the
  7th deterministic destination to be 101. Working the formula out from `PassengerFactory.java:55-57`
  gives `((6 + 1) % 2) + 100 + 1 = 102`, so the test was wrong, not the port. I corrected it before
  running, and it then passed. This expectation was not part of the plan text, which only said that
  the counters continue across generators.
- **Part 2, extra assertions:** M16 has a second case (`Position: 2.0,0.0`, whole-number coordinates
  through `doubleToString`). M14 also checks that the refused third passenger was offered once, then
  the loop stopped. M19 resets the destination counter between its three sub-cases so that "no attempt"
  can be read from it.
- **Part 3, `Route` field renamed:** Java `Route` has a private field `nextStop` and a public method
  `nextStop()`. TypeScript cannot have both names on one class (TS2300 "Duplicate identifier"), so the
  private field is `nextStopField`. The public `nextStop()` and `getNextStop()` keep their Java names.
  The port-reviewer was told and reported nothing.
- **Part 3, `prefer-for-of`:** the two Java loops `for (i = 0; i < stops.size(); i++)` that copy every
  stop (constructor and `shallowCopy`) are `for...of` loops, as ESLint requires. They visit the same
  elements in the same order. The distance loops (`i < stops.size() - 1`) stay index loops.
- **Part 3, fixtures:** `support/fixtures.ts` also exports `makeRoute()` (used by `Route.test.ts`) and
  the `DEFAULT_OUTBOUND`/`DEFAULT_INBOUND` options. It builds stops, then the generator, then the route
  id, in `ConfigManager` order: outbound stops 100–102 and route 10, inbound stops 103–105 and route 11,
  line 10000.
- **Part 3, extra assertion:** M24 also calls `generateNewPassengers()` on the **copy** and checks
  that it fills the original's stops (6 passengers at stop 0). This proves the generator object is shared.
- **Part 3, no test expectation changed:** M22–M29 passed on the first run.
- **Part 4, `nextStop: Stop | null` guards in `Bus`/`Train`:** Java sets the field to `null` at the end
  of the trip. Under strict null checks, `unloadPassengers()` and `handleBusStop()`/`handleTrainStop()`
  need a check before using it, and the lint rules forbid both `!` and `as Stop`. Each method now has
  `if (this.nextStop === null) throw new Error("NullPointerException: nextStop is null")` at the point
  where Java would first pass or dereference `null`. Java would also fail there (NPE), and the guard
  can't be reached while a trip is running. This is a small exception to D4 (no added `throw`s); the
  types force it.
- **Part 4, `Vehicle.name`/`position`** are declared with definite assignment (`private name!: string`).
  Java leaves them `null` until `Bus`/`Train` set them in their constructors, which always happens
  before the constructor returns.
- **Part 4, `Train.ts`** was generated from `Bus.ts` by a script that applied the 21 text differences
  (constants, report header, CO2 `3n + 6`, `handleTrainStop`, comments). The edit hooks don't run on
  script writes, so Prettier, ESLint, `tsc` and `npm run arch` were run on it by hand (all clean), and
  the port-reviewer compared it with `Train.java`.
- **Part 4, M35 expectation corrected from the plan text:** the plan said "the exact 12 lines".
  `Bus.java:36-51` prints **11** lines when there are no passengers (header, ID, Name, Speed, Capacity,
  Position, Distance, `****` start, `Num of passengers`, `****` end, footer). The test follows Java.
  This was found while writing the test, before it ran. M37 (Train) has the same 11 lines.
- **Part 4, extra test helper:** `tests/unit/model/support/vehicles.ts` (`lonLat`, `runTicks`,
  `reportLines`, `distanceLine`, `nameOf`). It is test-only.
- **Part 4, extra assertions:** M31 also checks that nothing moves on an 11th tick. M32 also checks
  `Distance to next stop` after ticks 2 and 3. M33 checks passenger names and `timeOnVehicle` per rider,
  and that the vehicle's list is the same array after unloading. M36 checks CO2 6 before boarding as
  well as 15 after.
- **Part 4, closing review:** besides the per-module reviews, one port-reviewer run compared all of
  `src/model/` with the whole Java package for differences across modules (argument order, sharing,
  statics, int/double formatting, call order). It found none.
