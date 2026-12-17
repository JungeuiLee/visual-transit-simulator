# Guardrails experiment: how many port bugs do the checks catch?

- **Date:** 2026-12-16
- **Reviewer model:** `port-reviewer` runs on Claude Sonnet 5.5 (`claude-sonnet-5-5`), as set by
  `model: sonnet` in `.claude/agents/port-reviewer.md`. Checked in the transcript of every run.
- **Orchestrating model:** Claude Code with Claude Sonnet 5.5 for choosing the first bug list,
  then Claude Opus 5.5 (`claude-opus-5-5`) for everything after that (replacement bugs, all
  checks, this report). The model changed when the account changed between the two steps.
- **Code under test:** commit `529c39f` (branch `experiment/guardrails`), copied to
  `/tmp/vts-guardrails`. The real repository was never changed by the experiment.

## Question

The port has three kinds of guardrails. If a small behaviour bug slips into code that has a Java
version, which of them catches it?

- **(a)** `npm run typecheck`, `npm run lint`, `npm run arch` (the same checks the `PostToolUse`
  hooks run after each edit)
- **(b)** `npm test` (Vitest unit tests, 253 tests)
- **(c)** the `port-reviewer` subagent, given the TypeScript file and the Java file

## Method

1. **Bug list first.** Ten one-edit bugs in `src/model` and `src/simulation`, only in code that has
   a Java version, two of each kind: wrong condition, wrong constant, wrong order, missing step,
   wrong edge case. The list was written to `/tmp/vts-guardrails-bugs.md` before any check ran, and
   the bugs were chosen from the source code only. The unit test files were not opened.
2. **Each bug can change the app.** Before any check, a harness ran the simulator in
   deterministic mode for 300 steps (config `resources/config.txt`, start timings `[2, 3]`). At
   every step it recorded every message sent to the page (`updateVehicles`, `updateRoutes`,
   `observedVehicle`). Each bug had to change that output compared with the original code.
   - Three bugs of the first list failed this test and were **replaced before any check ran** (see
     "Replaced bugs").
   - All ten final bugs change the page output.
3. **Baseline.** On the clean copy, typecheck, lint, arch and the unit tests all pass.
4. **One bug at a time.** A script applied one bug (one exact text replacement), then checks (a) and
   (b) ran, each command separately. Then the original file was restored. After all ten,
   `git status` in the copy was clean.
5. **`port-reviewer`.** Each bug was applied again, alone, and a **new** `port-reviewer` was started.
   Its whole prompt was two lines, the TypeScript path in the copy and the Java path:

   ```text
   TypeScript file: /tmp/vts-guardrails/src/model/Route.ts
   Java file: /Users/jaylee/Desktop/csci4821/csci4821-pi1/vts/app/src/main/java/edu/umn/cs/csci3081w/project/model/Route.java
   ```

   It was not told that there was a bug. Each run was done once; no run was repeated because it
   missed something. The file was restored after the run finished.

6. **Access check.** After each run, a script listed every tool call in the subagent's transcript.
   It flagged any access to the bug list, any access to the original repository, and any
   Grep/Glob without a path (which would search the original repository, the working directory).
7. **False alarms.** `port-reviewer` also ran on three unmodified files that have no code without a
   Java version: `model/PassengerUnloader.ts`, `model/StorageFacility.ts`,
   `model/RandomPassengerGenerator.ts`.
8. **Scoring.**
   - (a) and (b) catch a bug when a command exits non-zero.
   - (c) catches a bug only when one of its findings names that exact bug, with its location.

No test, hook or agent definition was changed.

## Bugs and results

| #   | Kind            | Where (`src/`)                                   | Java                              | Bug                                      | (a) typecheck / lint / arch | (b) unit tests | (c) port-reviewer             |
| --- | --------------- | ------------------------------------------------ | --------------------------------- | ---------------------------------------- | --------------------------- | -------------- | ----------------------------- |
| 1   | wrong condition | `model/Route.ts` `isAtEnd`                       | `Route.java:102`                  | `>=` → `>`                               | pass / pass / pass          | **12 failed**  | **caught** (`Route.ts:103`)   |
| 2   | wrong condition | `simulation/VisualTransitSimulator.ts` `update`  | `VisualTransitSimulator.java:95`  | `timeSinceLastVehicle[i] <= 0` → `< 0`   | pass / pass / pass          | **53 failed**  | **caught** (`:145`)           |
| 3   | wrong constant  | `model/Train.ts` `getCurrentCO2Emission`         | `Train.java:125`                  | `3 * n + 6` → `3 * n + 5`                | pass / pass / pass          | **16 failed**  | **caught** (`Train.ts:152`)   |
| 4   | wrong constant  | `simulation/ConfigManager.ts` `readConfig`       | `ConfigManager.java:85`           | `prevLongitude * 55 * 2` → `* 65 * 2`    | pass / pass / pass          | **18 failed**  | **caught** (`:91`)            |
| 5   | wrong order     | `model/Bus.ts` `handleBusStop`                   | `Bus.java:134-140`                | load passengers before unloading them    | pass / pass / pass          | **3 failed**   | **caught** (`Bus.ts:167-173`) |
| 6   | wrong order     | `simulation/VisualTransitSimulator.ts` `update`  | `VisualTransitSimulator.java:123` | update vehicles first-to-last (`i++`)    | pass / pass / pass          | **2 failed**   | **caught** (`:184`)           |
| 7   | missing step    | `simulation/GetRoutesCommand.ts` `execute`       | `GetRoutesCommand.java:41`        | `stopStruct.add("position", …)` removed  | pass / pass / pass          | **4 failed**   | **caught** (`:46`)            |
| 8   | missing step    | `model/Counter.ts` `getBusIdCounterAndIncrement` | `Counter.java:24`                 | `busIdCounter++` → `busIdCounter`        | pass / pass / pass          | **22 failed**  | **caught** (`Counter.ts:17`)  |
| 9   | wrong edge case | `model/Route.ts` `getNextStopDistance`           | `Route.java:147`                  | `nextStopIndex > 0` → `> 1`              | pass / pass / pass          | **31 failed**  | **caught** (`Route.ts:148`)   |
| 10  | wrong edge case | `simulation/GetVehiclesCommand.ts` `execute`     | `GetVehiclesCommand.java:30`      | `i < vehicles.length` → `i < length - 1` | pass / pass / pass          | **6 failed**   | **caught** (`:28`)            |

### Totals

| Check                      | Bugs caught |
| -------------------------- | ----------- |
| (a) typecheck, lint, arch  | **0 / 10**  |
| (b) unit tests             | **10 / 10** |
| (c) `port-reviewer`        | **10 / 10** |
| (b) or (c)                 | 10 / 10     |
| missed by both (b) and (c) | 0 / 10      |

### Which unit tests failed

The count is the failing tests in each file.

| #   | Failing test files                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | model/Bus (1), model/LineIssue (2), model/Route (1), model/Train (1), simulation/LineIssues (2), simulation/ObservedVehicle (4), simulation/VisualTransitSimulator (1) |
| 2   | 12 files, among them simulation/VisualTransitSimulator (11), simulation/ObservedVehicle (18), simulation/LineIssues (8)                                                |
| 3   | model/CO2History (6), model/Train (1), simulation/GetVehiclesCommand (2), simulation/VehicleText (1), and 5 more                                                       |
| 4   | simulation/ConfigManager (1), simulation/GetRoutesCommand (1), and 7 more                                                                                              |
| 5   | **only** model/CO2History (1), model/LineIssue (2)                                                                                                                     |
| 6   | **only** simulation/LineIssues (1), simulation/ObservedVehicle (1)                                                                                                     |
| 7   | simulation/GetRoutesCommand (3), server/WebServerSession (1)                                                                                                           |
| 8   | model/Counter (1), simulation/VisualTransitSimulator (8), simulation/GetVehiclesCommand (2), and 4 more                                                                |
| 9   | model/Route (1), model/Bus (3), and 11 more                                                                                                                            |
| 10  | simulation/GetVehiclesCommand (3), server/WebServerSession (1), simulation/StartCommand (1), simulation/UpdateCommand (1)                                              |

Bugs 5 and 6 were caught **only by tests of the added features** (CO2 history, line issues,
observed vehicle), which have no Java version. No test of the Java-ported behaviour (`Bus.test.ts`,
`VisualTransitSimulator.test.ts`, …) fails for them. Without the added features and their tests,
the unit tests would have missed these two bugs.

## False alarms

### Control files (no bug, no added code)

| File                                | Findings                            |
| ----------------------------------- | ----------------------------------- |
| `model/PassengerUnloader.ts`        | "No behavioural differences found." |
| `model/StorageFacility.ts`          | "No behavioural differences found." |
| `model/RandomPassengerGenerator.ts` | "No behavioural differences found." |

**False alarms: 0 / 3 control files.**

### Findings on code with no Java version (not counted as false alarms)

`Bus.ts`, `Train.ts` and `VisualTransitSimulator.ts` contain the added features. These findings are
true: the code is not in Java, on purpose (README, "Added features"). They are listed separately,
as agreed before the runs.

| Run (file)                          | Findings on added code                                                                                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bug 2 (`VisualTransitSimulator.ts`) | 7: `started` field, `observedVehicle` field, `createLineIssue()`, `registerVehicle()`, `line.update()` loop, `observedVehicle` message in `update()`, `sendObservedVehicle()` |
| Bug 3 (`Train.ts`)                  | 2: line-issue early return in `move()`, `recordCO2Emission()` in `update()`                                                                                                   |
| Bug 5 (`Bus.ts`)                    | 2: line-issue early return in `move()`, `recordCO2Emission()` in `update()`                                                                                                   |
| Bug 6 (`VisualTransitSimulator.ts`) | 7: the same seven as bug 2                                                                                                                                                    |

In these runs the real bug was one line among 3 to 8 findings. A reader has to sort them by hand.

### Other findings on Java-ported code (not the planted bug)

| Run   | Finding                                                                                                 | Assessment                                                                                                              |
| ----- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Bug 5 | `Bus.ts:156-159`: `unloadPassengers()` throws when `nextStop` is null; Java passes null to the unloader | True difference in where the error happens. Not reachable (the reviewer says so). The comment in the code documents it. |
| Bug 9 | `Route.ts:42`: with no stops, Java throws `IndexOutOfBoundsException`; TS stores `undefined`            | True difference, not reachable from the app: `ConfigManager` only builds a route with at least one stop.                |
| Bug 9 | `Route.ts:38`: with too few distances, Java throws; TS pushes `undefined`                               | True difference, not reachable from the app: `ConfigManager` always passes `stops.length - 1` distances.                |

These are not false alarms in the strict sense, because the difference is real. They are noise for
this project, though, because no input from the app or the page reaches them.

They also show that the reviewer is **not consistent between runs**. The bug 1 run read the same
`Route.ts` (with a different bug) and did not report the two `Route.ts` findings that the bug 9 run
reported.

## Access check

| Run                        | Files opened                                                                      | Bug list | Original repo |
| -------------------------- | --------------------------------------------------------------------------------- | -------- | ------------- |
| 3 controls, bugs 1–3, 5–10 | only the given `.ts` and `.java` file                                             | no       | no            |
| bug 4                      | the given two files, plus a Grep in `/tmp/vts-guardrails/src/model/JavaCompat.ts` | no       | no            |

No run opened `/tmp/vts-guardrails-bugs.md` or anything in the original repository. No run had to
be repeated.

## Replaced bugs

Bugs 7, 8 and 10 of the first list were **replaced before any check ran**, at the user's request.
The harness of step 2 showed that they did not change the page output.

| Old bug                                           | Why it cannot change the app                                                                                                                                                                        |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7: `PassengerLoader.ts`, `setOnVehicle()` removed | It only changes a passenger's `waitAtStop` / `timeOnVehicle`. Those are printed only by `report()`, which runs only when `VisualTransitSimulator.LOGGING` is true. It is always `false`.            |
| 8: `Stop.ts`, `passengersAdded++` removed         | The return value of `loadPassengers` only decides `distanceRemaining = 0` in `handleBusStop`/`handleTrainStop`. `move()` then sets it to 0 anyway, because `passengersHandled >= 0` is always true. |
| 10: `Passenger.ts`, `isOnVehicle` `> 0` → `> 1`   | Same as old 7: only the passenger times change.                                                                                                                                                     |

The new 7, 8 and 10 were chosen from the code only, of the same kinds (two missing steps, one
wrong edge case), in files not yet in the list. All three change the page output in the same
harness.

The control list also changed before any result. `PassengerUnloader.ts` replaced `Train.ts`,
because `Train.ts` contains added code with no Java version.

## Limits of this test

- **Small sample.** There are 10 bugs and 3 controls, and each check ran once per bug. 10 / 10
  does not mean the catch rate is near 100 %. With 10 trials the uncertainty is large. Variation
  between reviewer runs was not measured, but the `Route.ts` runs above show that it exists.
- **Easy bugs for a side-by-side review.**
  - Every bug is one textual edit in a file that has a direct Java counterpart.
  - The reviewer was handed exactly that Java file, and the reviewed files are short (27–262 lines).
  - The agent's own instructions list changed conditions, constants and statement order as things
    to look for.
  - Bugs that span several files, or that sit in a file whose Java class the reviewer is not given,
    were not tested.
- **The bug picker knew the guardrails.** The same assistant that chose the bugs had read the
  `port-reviewer` definition and `CLAUDE.md`. It did not read the unit tests, but it knew they
  exist. Even when nobody tries to, this can bias the choice toward bugs a careful reader or a
  test would see.
- **No bugs in added code.** Line issues, CO2 history, the observed vehicle and the statistics
  have no Java version. `port-reviewer` cannot check them against anything, so only the unit tests
  and the e2e suite guard them. That code was not tested here.
- **Check (a) is not a behaviour check.** Typecheck, lint and arch are designed to catch type,
  style and layering errors. Every bug compiles by design, so 0 / 10 is the expected result and not
  a failure of those tools. The hooks themselves were not run: the bugs were applied by a script,
  not by Edit/Write.
- **e2e tests were not run** (`npm run test:e2e`). They might have caught bugs too. They were not
  part of the three checks.
- **"Caught" by unit tests means any test failed.** It was not checked that a failing test's
  message points to the bug. For bugs 5 and 6, the failing tests are about other features, and they
  fail only as a side effect.
- **The page-output check used one config, one timing and deterministic mode.** It shows that each
  bug _can_ change the app. It does not show how often a user would see the change.
- **Same model family.** The bugs and the reviews both come from Claude models. A human reviewer
  or other models could give different results.

## What we fixed after the experiment

The results above are unchanged. They describe the code and tests as of commit `529c39f`.

Bugs 5 and 6 were caught only by tests of the added features. Each now has a direct unit test.
Both tests take their expected values from the Java code, not from the TypeScript code.

| Test                                                       | Java behaviour it checks                                                                                                                                                            | With the bug applied (in `/tmp/vts-guardrails`)                         |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `tests/unit/model/Bus.test.ts` M38                         | `Bus.handleBusStop` unloads, then loads (`Bus.java:134-143`); `PassengerLoader` loads only below capacity. A full bus of capacity 1 frees the seat at A1 for the waiting passenger. | **fails**: bus passengers expected `["Waiter"]`, received `[]`          |
| `tests/unit/simulation/VisualTransitSimulator.test.ts` S53 | `update()` loops `i = size - 1` down to `0` (`VisualTransitSimulator.java:123`). With vehicles `[1000, 2000, 1001]` (as in S13), step 4 updates them as `1001, 2000, 1000`.         | **fails**: expected `[1001, 2000, 1000]`, received `[1000, 2000, 1001]` |

Each test passes on the clean code. With the bug applied it fails, and it passes again once the
file is restored.

A CI workflow (`.github/workflows/check.yml`) now runs `npm run check`, including the e2e suite,
on every pull request and on every push to `main`.
