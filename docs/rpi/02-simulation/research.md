# 02-simulation — Research

Scope: the simulation package of the Java VTS:
`ConfigManager`, `VisualTransitSimulator`, `SimulatorCommand` and the six commands
(`InitLinesCommand`, `GetRoutesCommand`, `GetVehiclesCommand`, `StartCommand`, `UpdateCommand`,
`PauseCommand`). `WebServerSession` and `WebServerSessionState` are read only for how they create
and call the simulator and the commands; the server itself is the next cycle.

References are `File.java:line` relative to
`../vts/app/src/main/java/edu/umn/cs/csci3081w/project/webserver/` unless a path is given.
`model/X.java` means `../vts/app/src/main/java/edu/umn/cs/csci3081w/project/model/X.java`.
`sketch.js` means `../vts/app/src/main/webapp/web_graphics/sketch.js`.
"R1#n" refers to item n of the list "Strange or tricky behaviour" in
`docs/rpi/01-model/research.md`.

Libraries (`../vts/app/build.gradle:13-15`): Gson **2.8.6**, commons-io 2.7, javax.websocket-api 1.1.
Java toolchain 21 (`build.gradle:21`).

**How the facts were checked.** Besides reading the code, the original Java classes were compiled
(unchanged) outside the repo with the exact jar versions above (SHA-1 checked against Maven Central)
and run on JDK 25 with small probe programs. A fake `WebServerSession` subclass printed what
`sendJson` received. Every item marked **(observed)** below is copied from that output. JDK 25 and
Java 21 use the same `Double.toString` algorithm (changed in JDK 19). No probe code is in the repo.

Facts only. No design decisions.

---

## 1. Class inventory

| Class                    | Kind           | Lines | Uses                                                                                                                             |
| ------------------------ | -------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------- |
| `ConfigManager`          | class          | 135   | `Counter`, `Line`, `Position`, `RandomPassengerGenerator`, `Route`, `Stop`, `StorageFacility`, `Scanner`, commons-io `FileUtils` |
| `VisualTransitSimulator` | class          | 174   | `ConfigManager`, `Counter`, `Line`, `Route`, `StorageFacility`, `Vehicle`, `Bus`, `Train`, `WebServerSession` (field only)       |
| `SimulatorCommand`       | abstract class | 7     | `WebServerSession`, Gson `JsonObject`                                                                                            |
| `InitLinesCommand`       | class          | 42    | simulator, `Line`, `Route`, Gson                                                                                                 |
| `GetRoutesCommand`       | class          | 51    | simulator, `Route`, Gson                                                                                                         |
| `GetVehiclesCommand`     | class          | 55    | simulator, `Vehicle`, `Bus`, `Train`, Gson                                                                                       |
| `StartCommand`           | class          | 44    | simulator, Gson                                                                                                                  |
| `UpdateCommand`          | class          | 24    | simulator                                                                                                                        |
| `PauseCommand`           | class          | 22    | simulator                                                                                                                        |
| `WebServerSession`       | class          | 96    | `javax.websocket`, Gson, simulator, all six commands                                                                             |
| `WebServerSessionState`  | class          | 17    | `HashMap<String, SimulatorCommand>`                                                                                              |

`ConfigManager.java` imports `java.util.HashSet` and `java.util.Set` (`:12, :15`) and never uses them.
`VisualTransitSimulator.java` imports `com.google.gson.JsonObject` (`:3`) and never uses it.

---

## 2. ConfigManager (`ConfigManager.java`)

### 2.1 Fields and constants

- String constants (`:19-28`, `private static final`): `LINE_START`, `LINE_END`, `ROUTE_START`,
  `ROUTE_END`, `BUS_LINE`, `TRAIN_LINE`, `STORAGE_FACILITY_START`, `BUSES`, `TRAINS`, `STOP`. Each
  value is the same text as its name. There is **no** constant for `STORAGE_FACILITY_END`, so that
  line in `config.txt` (`resources/config.txt:57`) matches nothing and is ignored.
- `private List<Line> lines = new ArrayList<Line>()` (`:30`),
  `private List<Route> routes = new ArrayList<Route>()` (`:31`),
  `private StorageFacility storageFacility` (`:32`), set to `null` in the constructor (`:34-36`).
- Getters return the internal lists / object (`:124-134`).

### 2.2 `readConfig(Counter counter, String fileName)` (`:45-122`), step by step

1. `File configFile = FileUtils.getFile(fileName)` (`:46`). `FileUtils.getFile(String...)` only
   builds a `File`; it does not check that the file exists.
2. Everything else is inside `try { ... } catch (Exception e) { e.printStackTrace(); }` (`:47, :119-121`).
3. Local state (`:48-52`): `currLineName = ""`, `currLineType = ""`, `currRouteName = ""`,
   `stops = new ArrayList<Stop>()`, `probabilities = new ArrayList<Double>()`.
   These are **not** reset per line or route except where listed below.
4. `Scanner scanner = new Scanner(configFile)` (`:53`), then `while (scanner.hasNextLine())` (`:54`).
5. For each text line (`:55-57`): `splits = line.split(",")`, `chunk = splits[0].trim()`.
6. `chunk` is compared with `String.equals` (case-sensitive) in this order, first match wins (`:58-116`):

| `chunk`                  | Lines   | What happens                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LINE_START`             | 58-66   | `currLineType = ""`; `lineTypeFromConfig = splits[1].trim()`; if it equals `"BUS_LINE"` → `currLineType = Line.BUS_LINE`, else if `"TRAIN_LINE"` → `Line.TRAIN_LINE`, else stays `""`. Then `currLineName = splits[2].trim()`.                                                                                                                  |
| `LINE_END`               | 67-72   | `lines.add(new Line(counter.getLineIdCounterAndIncrement(), currLineName, currLineType, routes.get(routes.size() - 2), routes.get(routes.size() - 1)))`; then `currLineType = ""`, `currLineName = ""`. The id is taken **before** the two `routes.get` calls run.                                                                              |
| `ROUTE_START`            | 73-74   | `currRouteName = splits[1].trim()`. Nothing else (stops are not cleared here).                                                                                                                                                                                                                                                                  |
| `ROUTE_END`              | 75-99   | Only `if (stops.size() > 0)`: compute distances (2.3), `routes.add(new Route(counter.getRouteIdCounterAndIncrement(), currRouteName, stops, distances, new RandomPassengerGenerator(stops, probabilities)))`, then `currRouteName = ""`, `stops.clear()`, `probabilities.clear()`. If there are no stops, **nothing** happens (name not reset). |
| `STOP`                   | 100-107 | `currStopName = splits[1].trim()`; `lat = Double.valueOf(splits[2].trim())`; `lon = Double.valueOf(splits[3].trim())`; `probability = Double.valueOf(splits[4].trim())`; `probabilities.add(probability)`; `stops.add(new Stop(counter.getStopIdCounterAndIncrement(), currStopName, new Position(lon, lat)))`.                                 |
| `STORAGE_FACILITY_START` | 108-109 | `this.storageFacility = new StorageFacility()` (0 buses, 0 trains).                                                                                                                                                                                                                                                                             |
| `BUSES`                  | 110-112 | `numBuses = Integer.parseInt(splits[1].trim())`; `this.storageFacility.setBusesNum(numBuses)`.                                                                                                                                                                                                                                                  |
| `TRAINS`                 | 113-115 | `numTrains = Integer.parseInt(splits[1].trim())`; `this.storageFacility.setTrainsNum(numTrains)`.                                                                                                                                                                                                                                               |
| anything else            | —       | Ignored (blank lines, `STORAGE_FACILITY_END`, lowercase keywords, comments).                                                                                                                                                                                                                                                                    |

7. After the loop, `scanner.close()` (`:118`). It is **not** closed if an exception is thrown.

Order details:

- In a `STOP` line the order in the file is `name, latitude, longitude, probability`
  (`:101-104`), but `Position` takes `(longitude, latitude)` (`:107`, R1#23).
- The four `splits[...]` reads and `Double.valueOf` calls happen before anything is added, so a bad
  `STOP` line adds neither a stop nor a probability, and **no stop id is used**. The probability is
  added before the stop, but both happen after all parsing.
- The `Stop` id is taken when the `STOP` line is read; the `Route` id is taken at `ROUTE_END` (after
  its stops); the `Line` id at `LINE_END` (after its routes). The `RandomPassengerGenerator` is built
  at `ROUTE_END` before the `Route` constructor runs, but takes no id.
- `RandomPassengerGenerator` and `Route` both copy the lists they get (01-model research,
  `PassengerGenerator` and `Route` sections), so the later `stops.clear()` and `probabilities.clear()`
  do not empty them. The `Stop` objects themselves are shared by the route and its generator.
- `LINE_END` uses the **last two routes in the list**, whatever block they came from. There is no
  check that they were read inside this `LINE_START … LINE_END` block.

### 2.3 Distances (`:76-91`)

For `stopIndex = 1 .. stops.size() - 1`, with `prev = stops[stopIndex - 1]`, `curr = stops[stopIndex]`:

```
prevLatitude  = prev.lat * 69 * 2      currLatitude  = curr.lat * 69 * 2
prevLongitude = prev.lon * 55 * 2      currLongitude = curr.lon * 55 * 2
dist = Math.sqrt((currLatitude - prevLatitude) * (currLatitude - prevLatitude)
               + (currLongitude - prevLongitude) * (currLongitude - prevLongitude))
```

Java evaluates `a * 69 * 2` left to right as `(a * 69) * 2` (all `double`). The list has
`stops.size() - 1` entries; a one-stop route gets an empty list.

### 2.4 Ids with the real `config.txt` (observed)

`config.txt` has 57 lines (`../vts/app/src/main/resources/config.txt`). With a fresh `Counter`:

| Item                                | Ids                       |
| ----------------------------------- | ------------------------- |
| "East Bound" stops (8)              | 100–107, route **10**     |
| "West Bound" stops (9)              | 108–116, route **11**     |
| line "Campus Connector", `BUS_LINE` | **10000** (out 10, in 11) |
| "East Bound Train" stops (3)        | 117–119, route **12**     |
| "West Bound Train" stops (3)        | 120–122, route **13**     |
| line "Express Train", `TRAIN_LINE`  | **10001** (out 12, in 13) |
| storage facility                    | 5 buses, 2 trains         |

The config has a stop probability of `0` on each route's last stop and values like `.15`, `.025`
(leading dot). The repo does not yet contain a copy of `config.txt`.

### 2.5 Bad or missing input (observed)

Any exception inside the loop stops reading: the `catch` at `:119-121` calls `e.printStackTrace()`
(to **stderr**: first line `e.toString()`, then `\tat …` frames), and `readConfig` returns
normally. Lines, routes and the storage facility read **before** the bad line are kept. Nothing after
it is read. The simulator is then built with whatever was kept.

| Input                                                                        | Exception (first stderr line)                                                                                              | Result                                                                |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| file does not exist                                                          | `java.io.FileNotFoundException: <path> (No such file or directory)` (from `new Scanner`)                                   | 0 lines, 0 routes, storage `null`                                     |
| a line `,,,` or `,` (split gives an **empty** array)                         | `java.lang.ArrayIndexOutOfBoundsException: Index 0 out of bounds for length 0` at `:57`                                    | reading stops there                                                   |
| `LINE_START` with no type (`LINE_START`)                                     | `ArrayIndexOutOfBoundsException: Index 1 out of bounds for length 1`                                                       | reading stops                                                         |
| `LINE_START, BUS_LINE` (no name)                                             | `ArrayIndexOutOfBoundsException: Index 2 …` (type already set, name not)                                                   | reading stops                                                         |
| `STOP` with fewer than 5 fields                                              | `ArrayIndexOutOfBoundsException`                                                                                           | reading stops; no stop added                                          |
| `STOP, X, notanumber, 2, 0`                                                  | `java.lang.NumberFormatException: For input string: "notanumber"`                                                          | reading stops; no stop added, no id used                              |
| `BUSES, 3` before `STORAGE_FACILITY_START`                                   | `java.lang.NullPointerException: Cannot invoke "…StorageFacility.setBusesNum(int)" because "this.storageFacility" is null` | reading stops                                                         |
| `BUSES, 5.0` / `BUSES, 2147483648`                                           | `NumberFormatException`                                                                                                    | reading stops                                                         |
| `LINE_END` with fewer than 2 routes read                                     | `java.lang.IndexOutOfBoundsException: Index -1 out of bounds for length 1` (or `-2 … 0`)                                   | reading stops; line id **already incremented**                        |
| `LINE_START` with an unknown type (e.g. `TRAM_LINE`)                         | none                                                                                                                       | line with type `""`                                                   |
| `ROUTE_START … ROUTE_END` with no `STOP`                                     | none                                                                                                                       | no route; `currRouteName` keeps its value                             |
| `STOP` lines outside a route block                                           | none                                                                                                                       | they go into the next route that ends with stops                      |
| `ROUTE_START R1`, `ROUTE_END` (empty), stops, `ROUTE_START R1b`, `ROUTE_END` | none                                                                                                                       | one route named `R1b` holding those stops                             |
| an odd number of routes (3 routes, 1 line)                                   | none in `readConfig`                                                                                                       | 3 routes; the third has no line (see 4.1 and 7)                       |
| no `STORAGE_FACILITY_START`                                                  | none                                                                                                                       | storage `null`; the simulator uses `Integer.MAX_VALUE` for both (3.2) |
| two `STORAGE_FACILITY_START`                                                 | none                                                                                                                       | the second one replaces the first with 0/0                            |
| extra fields after the needed ones                                           | none                                                                                                                       | ignored                                                               |
| lowercase keyword (`stop, …`)                                                | none                                                                                                                       | line ignored                                                          |
| Windows line endings (`\r\n`)                                                | none                                                                                                                       | `\r` removed by `trim()` / Scanner                                    |
| stop probability `>= 1` or `Infinity`                                        | none while reading                                                                                                         | `RandomPassengerGenerator` loops forever on the first `update` (R1#5) |
| stop probability `NaN` or negative                                           | none                                                                                                                       | that stop never gets passengers (`current > 0.0001` is false)         |

### 2.6 Java string and number parsing used here (observed)

| Call                  | Facts                                                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `String.split(",")`   | Regex split; **trailing empty strings are removed**. `"".split(",")` → `[""]` (length 1); `","` and `",,,"` → `[]` (length 0); `"STOP,,,"` → `["STOP"]`; `"a,,b,,"` → `["a", "", "b"]`.                                         |
| `String.trim()`       | Removes characters `<= U+0020` at both ends (spaces, tabs, `\r`, other control chars). Does **not** remove `U+00A0` (no-break space) or `U+FEFF` (BOM).                                                                         |
| `Double.valueOf(s)`   | Accepts `.15`, `1e-3`, `+.5`, `-0` (→ `-0.0`), `1d`, `1f`, hex `0x1p4` (→ 16.0), `NaN`, `Infinity`. Rejects `""` (`NumberFormatException: empty String`), `1_000`, `1,5`, `0.1 2`.                                              |
| `Integer.parseInt(s)` | Accepts `5`, `+5`, `-0`, `05`. Rejects `5.0`, `""`, `0x5`, values above `2147483647`.                                                                                                                                           |
| `Scanner.nextLine()`  | Line separators: `\n`, `\r\n`, `\r`, `U+2028`, `U+2029`, `U+0085`. A last line without a newline is returned. `"x\n\n"` gives 2 lines (`"x"`, `""`). `new Scanner(File)` uses the platform default charset (UTF-8 on Java 18+). |

---

## 3. VisualTransitSimulator (`VisualTransitSimulator.java`)

### 3.1 Fields (`:16-28`)

| Field                   | Type                        | Initial value                                    |
| ----------------------- | --------------------------- | ------------------------------------------------ |
| `LOGGING`               | `private static boolean`    | `false`; never assigned anywhere else; no setter |
| `numTimeSteps`          | `int`                       | `0`                                              |
| `simulationTimeElapsed` | `int`                       | `0`                                              |
| `counter`               | `Counter`                   | set in constructor                               |
| `lines`, `routes`       | `List<Line>`, `List<Route>` | the `ConfigManager`'s own lists (not copied)     |
| `activeVehicles`        | `List<Vehicle>`             | new empty list                                   |
| `completedTripVehicles` | `List<Vehicle>`             | new empty list; only ever added to, never read   |
| `vehicleStartTimings`   | `List<Integer>`             | new empty list; replaced by `start`              |
| `timeSinceLastVehicle`  | `List<Integer>`             | new empty list; appended to by `start`           |
| `storageFacility`       | `StorageFacility`           | from config, or `MAX_VALUE`/`MAX_VALUE`          |
| `webServerSession`      | `WebServerSession`          | constructor argument; **stored and never used**  |
| `paused`                | `boolean`                   | `false`                                          |

### 3.2 Constructor `VisualTransitSimulator(String configFile, WebServerSession webServerSession)` (`:36-58`)

In order:

1. `this.webServerSession = webServerSession` (`:37`).
2. `this.counter = new Counter()` (`:38`) — one counter per simulator (R1#11).
3. `new ConfigManager()`, `readConfig(counter, configFile)` (`:39-40`).
4. `lines = getLines()`, `routes = getRoutes()` (`:41-42`).
5. Four new empty lists (`:43-46`).
6. `storageFacility = getStorageFacility()`; if `null`,
   `new StorageFacility(Integer.MAX_VALUE, Integer.MAX_VALUE)` (`:47-50`).
7. If `LOGGING`: `System.out.println("////Simulation Routes////")` then `routes.get(i).report(System.out)`
   for every route (`:52-57`). With `LOGGING = false` this never runs.

The constructor does not throw for a bad or missing config file (2.5).

### 3.3 `start(List<Integer> vehicleStartTimings, int numTimeSteps)` (`:66-73`)

1. `this.vehicleStartTimings = vehicleStartTimings` — keeps the caller's list object (`:67`).
2. `this.numTimeSteps = numTimeSteps` (`:68`).
3. `for (i = 0; i < vehicleStartTimings.size(); i++) timeSinceLastVehicle.add(i, 0)` (`:69-71`):
   **inserts** a `0` at index `i`. On a fresh simulator this is the same as appending. The list is
   **not cleared** first, so on a second `start` the new zeros go in front and the old entries move
   back (see 7).
4. `simulationTimeElapsed = 0` (`:72`).

`start` does **not** reset `paused`, `activeVehicles`, `completedTripVehicles`, the storage
facility, the routes, the stops' passengers, or the `Counter`.

### 3.4 `togglePause()` (`:78-80`)

`paused = !paused`. Works before `start` too.

### 3.5 `update()` (`:85-149`) — exact order

```
1. if paused: do nothing at all (return without any change)            :86
2. simulationTimeElapsed++                                             :87
3. if simulationTimeElapsed > numTimeSteps: return                     :88-90
4. System.out.println("~~~~The simulation time is now at time step "
                      + simulationTimeElapsed + "~~~~")                :91-92
5. generate vehicles: for i = 0 .. timeSinceLastVehicle.size() - 1     :94-121
   a. if timeSinceLastVehicle[i] <= 0:
        outbound = routes.get(2 * i)                                   :96
        inbound  = routes.get(2 * i + 1)   (never used afterwards)     :97
        line = findLineBasedOnRoute(outbound)                          :98
        if line.getType().equals(Line.BUS_LINE):                       :99
           if storageFacility.getBusesNum() > 0:                       :100
              activeVehicles.add(new Bus(counter.getBusIdCounterAndIncrement(),
                                  line.shallowCopy(), Bus.CAPACITY, Bus.SPEED))   :101-103
              storageFacility.decrementBusesNum()                      :104
           timeSinceLastVehicle[i] = vehicleStartTimings[i]            :106
           timeSinceLastVehicle[i] = timeSinceLastVehicle[i] - 1       :107
        else if line.getType().equals(Line.TRAIN_LINE):                :108
           same with getTrainsNum / Train / getTrainIdCounterAndIncrement /
           Train.CAPACITY / Train.SPEED / decrementTrainsNum           :109-116
        (any other type: nothing, the timer is NOT changed)
   b. else: timeSinceLastVehicle[i] = timeSinceLastVehicle[i] - 1      :118-120
6. update vehicles: for i = activeVehicles.size() - 1 down to 0        :123-139
      v = activeVehicles.get(i); v.update()
      if v.isTripComplete():
         activeVehicles.remove(i); completedTripVehicles.add(v)
         if v instanceof Bus: storageFacility.incrementBusesNum()
         else if v instanceof Train: storageFacility.incrementTrainsNum()
      else if LOGGING: v.report(System.out)
7. update routes: for i = 0 .. routes.size() - 1                        :141-147
      routes.get(i).update(); if LOGGING: routes.get(i).report(System.out)
```

Facts that follow from this order (all observed with the real config):

- The time step counter is incremented **before** the end check, so steps `1 … numTimeSteps` run
  and every later `update()` only increments the counter and returns (nothing printed).
- When paused, `simulationTimeElapsed` does not change.
- Vehicles created in step 5 are updated in step 6 of the **same** call: after step 1 a new bus is at
  its first stop with its first passengers loaded (R1 "Trace of a vehicle's life").
- Vehicles are updated from the **end** of the list to the front; new vehicles are appended at the end.
- Passengers are generated (step 7) **after** vehicles move, and only on the simulator's original
  routes; vehicles run on `shallowCopy()` routes sharing the same `Stop` objects (R1#1, R1#2).
- A completed vehicle is removed in the same call it completes, and its slot goes back to storage.
- The bus/train id is taken only if storage has a vehicle. The timer is reset even when storage is empty.
- Index `i` of `timeSinceLastVehicle` / `vehicleStartTimings` is line `i`, using routes `2i` (outbound)
  and `2i + 1`. `routes.get(2 * i + 1)` is evaluated even though `inbound` is never used, so it can throw.
- Timer values: after a vehicle is created on line `i`, the timer is `t - 1` where `t =
vehicleStartTimings[i]`. So `t = 0` and `t = 1` both create a vehicle **every** step, `t = 2` every
  2 steps, `t = n` every `n` steps (for `n >= 1`), and a negative `t` every step. The first vehicle of
  every line is created at step 1 (timer starts at 0). Observed with `[0, 2]`: buses at steps 1–5
  (then storage of 5 is empty), trains at steps 1 and 3 (storage of 2).
- `numTimeSteps <= 0`: no step ever runs.
- `simulationTimeElapsed` is an `int` and is incremented by every unpaused `update()`, also after the
  end and before `start`; it wraps after `2^31 - 1` increments.

### 3.6 `findLineBasedOnRoute(Route route)` (`:157-165`)

Iterates `lines` in order and returns the first line whose outbound **or** inbound route has the
same `getId()` (int `==`). If none: `throw new RuntimeException("Could not find the line of the route")`.

### 3.7 Getters (`:167-173`)

`getRoutes()` and `getActiveVehicles()` return the internal lists. There is no getter for
`lines`, `paused`, `simulationTimeElapsed`, `numTimeSteps`, the storage facility or the counter.

---

## 4. Commands

### 4.1 Common shape

- `SimulatorCommand` (`SimulatorCommand.java:5-7`): `public abstract class` with one method
  `public abstract void execute(WebServerSession session, JsonObject command)`.
- Each concrete command has one `private VisualTransitSimulator` field set by its one-argument
  constructor. In `PauseCommand` the field is named `visSim` (`PauseCommand.java:6-10`); in the five
  others it is `simulator`.
- The commands are created once per connection, all with the same simulator (`WebServerSession.java:39-46`).
- The only use of `session` in any command is `session.sendJson(data)`, called once at the end of
  `InitLinesCommand`, `GetRoutesCommand` and `GetVehiclesCommand`. `StartCommand`, `UpdateCommand`
  and `PauseCommand` never use `session` and send nothing.

### 4.2 Summary table

| Message `command` | Class                | Reads from the message                                  | Calls on simulator                      | Sends                        | Prints               |
| ----------------- | -------------------- | ------------------------------------------------------- | --------------------------------------- | ---------------------------- | -------------------- |
| `initLines`       | `InitLinesCommand`   | nothing                                                 | `getRoutes()`, `findLineBasedOnRoute()` | `"command":"initLines"`      | nothing              |
| `getRoutes`       | `GetRoutesCommand`   | nothing                                                 | `getRoutes()`                           | `"command":"updateRoutes"`   | nothing              |
| `getVehicles`     | `GetVehiclesCommand` | nothing                                                 | `getActiveVehicles()`                   | `"command":"updateVehicles"` | nothing              |
| `start`           | `StartCommand`       | `numTimeSteps` (int), `timeBetweenVehicles` (int array) | `start(list, n)`                        | nothing                      | see 4.6              |
| `update`          | `UpdateCommand`      | nothing                                                 | `update()`                              | nothing                      | via `update()` (3.5) |
| `pause`           | `PauseCommand`       | nothing                                                 | `togglePause()`                         | nothing                      | nothing              |

Note: the reply to `getRoutes` is `updateRoutes` and the reply to `getVehicles` is `updateVehicles`.

### 4.3 `InitLinesCommand.execute` (`InitLinesCommand.java:23-40`)

1. `int numLines = (simulator.getRoutes().size()) / 2` — integer division (`:24`).
2. `data`: `command` = `"initLines"`, `numLines` = `numLines` (`:25-27`).
3. For `i = 0, 2, 4, … < routes.size()` (`:29`): route `i`, `line = findLineBasedOnRoute(route)`,
   object `{id, name, type}` from `line.getId()`, `getName()`, `getType()` (`:30-36`).
4. `data.add("lines", array)` (`:38`), `session.sendJson(data)` (`:39`).

Exact output with the real config **(observed)**:

```json
{
  "command": "initLines",
  "numLines": 2,
  "lines": [
    { "id": 10000, "name": "Campus Connector", "type": "BUS_LINE" },
    { "id": 10001, "name": "Express Train", "type": "TRAIN_LINE" }
  ]
}
```

| Key path       | Java type | Example                              |
| -------------- | --------- | ------------------------------------ |
| `command`      | String    | `"initLines"`                        |
| `numLines`     | int       | `2`                                  |
| `lines[].id`   | int       | `10000`                              |
| `lines[].name` | String    | `"Campus Connector"`                 |
| `lines[].type` | String    | `"BUS_LINE"`, `"TRAIN_LINE"` or `""` |

- One entry per **even route index**, not per `Line` object. With an odd number of routes the loop
  also visits the last route; if it belongs to no line, `findLineBasedOnRoute` throws
  `RuntimeException("Could not find the line of the route")` and nothing is sent (observed). If it
  did belong to a line, `lines` would have `numLines + 1` entries.
- With no routes: `{"command":"initLines","numLines":0,"lines":[]}` (observed, missing config file).
- An unknown line type gives `"type":""` (observed).

### 4.4 `GetRoutesCommand.execute` (`GetRoutesCommand.java:23-49`)

For every route in `simulator.getRoutes()` (the original routes, in config order): `{id, stops}`;
for every stop of that route: `{id, numPeople, position: {longitude, latitude}}` (`:28-46`).
`numPeople` is `stop.getPassengers().size()`. Longitude is added **before** latitude (`:37-40`).
The route name is not sent.

Start of the exact output after construction **(observed)** (all 4 routes, 23 stops follow the same pattern):

```json
{"command":"updateRoutes","routes":[{"id":10,"stops":[{"id":100,"numPeople":0,"position":{"longitude":-93.243774,"latitude":44.972392}},{"id":101,"numPeople":0,"position":{"longitude":-93.235071,"latitude":44.97358}}, … ]}, … ,{"id":13,"stops":[ … ,{"id":122,"numPeople":0,"position":{"longitude":-93.22277,"latitude":44.974769}}]}]}
```

Note `44.97358` (config text `44.973580`) and `-93.22277` (config `-93.222770`): the value is printed
with `Double.toString`, not as written in the file.

| Key path                              | Java type | Example          |
| ------------------------------------- | --------- | ---------------- |
| `command`                             | String    | `"updateRoutes"` |
| `routes[].id`                         | int       | `10`             |
| `routes[].stops[].id`                 | int       | `100`            |
| `routes[].stops[].numPeople`          | int       | `0`, `6`         |
| `routes[].stops[].position.longitude` | double    | `-93.243774`     |
| `routes[].stops[].position.latitude`  | double    | `44.972392`      |

With no routes: `{"command":"updateRoutes","routes":[]}`.

### 4.5 `GetVehiclesCommand.execute` (`GetVehiclesCommand.java:25-53`)

For every vehicle in `simulator.getActiveVehicles()` (list order): keys in this order
`id`, `numPassengers` (`getPassengers().size()`), `capacity`, `type`, `co2`
(`getCurrentCO2Emission()`), `position` `{longitude, latitude}` (`:30-49`).
`type` is `Bus.BUS_VEHICLE` if `instanceof Bus`, else `Train.TRAIN_VEHICLE` if `instanceof Train`,
else `""` (`:36-43`).

Exact outputs **(observed)**, real config, deterministic passengers, `start` with
`numTimeSteps 3`, `timeBetweenVehicles [2, 3]`:

```json
{ "command": "updateVehicles", "vehicles": [] }
```

after step 1:

```json
{
  "command": "updateVehicles",
  "vehicles": [
    {
      "id": 1000,
      "numPassengers": 0,
      "capacity": 60,
      "type": "BUS_VEHICLE",
      "co2": 4,
      "position": { "longitude": -93.243774, "latitude": 44.972392 }
    },
    {
      "id": 2000,
      "numPassengers": 0,
      "capacity": 120,
      "type": "TRAIN_VEHICLE",
      "co2": 6,
      "position": { "longitude": -93.22277, "latitude": 44.974769 }
    }
  ]
}
```

after step 2:

```json
{
  "command": "updateVehicles",
  "vehicles": [
    {
      "id": 1000,
      "numPassengers": 0,
      "capacity": 60,
      "type": "BUS_VEHICLE",
      "co2": 4,
      "position": { "longitude": -93.23929376663813, "latitude": 44.973003572702964 }
    },
    {
      "id": 2000,
      "numPassengers": 0,
      "capacity": 120,
      "type": "TRAIN_VEHICLE",
      "co2": 6,
      "position": { "longitude": -93.21487083580965, "latitude": 44.97118223539062 }
    }
  ]
}
```

after step 3 (bus 1001 appended at the end):

```json
{
  "command": "updateVehicles",
  "vehicles": [
    {
      "id": 1000,
      "numPassengers": 2,
      "capacity": 60,
      "type": "BUS_VEHICLE",
      "co2": 8,
      "position": { "longitude": -93.235071, "latitude": 44.97358 }
    },
    {
      "id": 2000,
      "numPassengers": 2,
      "capacity": 120,
      "type": "TRAIN_VEHICLE",
      "co2": 12,
      "position": { "longitude": -93.210371, "latitude": 44.969139 }
    },
    {
      "id": 1001,
      "numPassengers": 2,
      "capacity": 60,
      "type": "BUS_VEHICLE",
      "co2": 8,
      "position": { "longitude": -93.243774, "latitude": 44.972392 }
    }
  ]
}
```

A 4th `update` (past `numTimeSteps`) printed nothing and the next `getVehicles` reply was identical.

| Key path                        | Java type | Example                              |
| ------------------------------- | --------- | ------------------------------------ |
| `command`                       | String    | `"updateVehicles"`                   |
| `vehicles[].id`                 | int       | `1000`                               |
| `vehicles[].numPassengers`      | int       | `2`                                  |
| `vehicles[].capacity`           | int       | `60`, `120`                          |
| `vehicles[].type`               | String    | `"BUS_VEHICLE"`, `"TRAIN_VEHICLE"`   |
| `vehicles[].co2`                | int       | `4` (bus `2n+4`), `6` (train `3n+6`) |
| `vehicles[].position.longitude` | double    | `-93.23929376663813`                 |
| `vehicles[].position.latitude`  | double    | `44.973003572702964`                 |

Completed vehicles are not in the list (removed in `update`, 3.5 step 6).

### 4.6 `StartCommand.execute` (`StartCommand.java:28-42`)

In order:

1. `timeBetweenVehicles = new ArrayList<Integer>()` (`:29`).
2. `int numTimeSteps = command.get("numTimeSteps").getAsInt()` (`:30`).
3. `JsonArray arr = command.getAsJsonArray("timeBetweenVehicles")` (`:31`).
4. For each element: `timeBetweenVehicles.add(arr.get(i).getAsInt())` (`:32-34`).
5. For each value: `System.out.println("Time between vehicles for route  " + i + ": " + value)` (`:35-38`).
   Note: **two spaces** after `route`, and the word is "route" although `i` is a line index.
6. `System.out.println("Number of time steps for simulation is: " + numTimeSteps)` (`:39`).
7. `System.out.println("Starting simulation")` (`:40`).
8. `simulator.start(timeBetweenVehicles, numTimeSteps)` (`:41`).

All reading (steps 2–4) happens before any print and before `simulator.start`. If reading throws,
nothing is printed and the simulator is unchanged (observed, 7). The command does not check the
array length against the number of lines.

Output **(observed)** for `{"command":"start","numTimeSteps":3,"timeBetweenVehicles":[2,3]}`:

```
Time between vehicles for route  0: 2
Time between vehicles for route  1: 3
Number of time steps for simulation is: 3
Starting simulation
```

With `"timeBetweenVehicles":[]` only the last two lines are printed.

How values are converted (Gson 2.8.6 `getAsInt`, observed) — see 5.6.

### 4.7 `UpdateCommand.execute` (`UpdateCommand.java:20-22`) and `PauseCommand.execute` (`PauseCommand.java:19-21`)

`simulator.update()` / `visSim.togglePause()`. Nothing read, nothing sent.

---

## 5. Gson 2.8.6 output and input

### 5.1 How a message becomes text

`WebServerSession.sendJson` sends `message.toString()` (`WebServerSession.java:74`).
`JsonElement.toString()` in Gson 2.8.6 writes with a `JsonWriter` set to lenient, no indentation,
`htmlSafe` off (the default). Result: compact JSON, no spaces or newlines anywhere (observed).

### 5.2 Key order

`JsonObject` keeps keys in **insertion order** (`LinkedTreeMap`). Adding an existing key again
replaces the value but keeps the key in its **first** position (observed: `"i"` added first with 1,
later with 2, printed first as `"i":2`). The commands never add a key twice.

### 5.3 Numbers

`addProperty(String, Number)` stores the boxed Java value; the writer prints `value.toString()`.

| Java value                     | Printed                      |
| ------------------------------ | ---------------------------- |
| `int 1`                        | `1`                          |
| `int 2147483647`               | `2147483647`                 |
| `double 1.0`                   | `1.0`                        |
| `double 0.5`                   | `0.5`                        |
| `double -93.243774`            | `-93.243774`                 |
| `double 44.973580` (from text) | `44.97358`                   |
| `double 1.0/3`                 | `0.3333333333333333`         |
| `double 0.0001`                | `1.0E-4`                     |
| `double 9999999.0`             | `9999999.0`                  |
| `double 1.0E7`                 | `1.0E7`                      |
| `double -0.0`                  | `-0.0`                       |
| `double NaN`                   | `NaN` (bare, not valid JSON) |
| `double +Infinity`             | `Infinity` (bare)            |

(All observed.) So `int` and `double` fields print differently even with the same numeric value:
a `double` that is a whole number keeps `.0`. Doubles use Java's `Double.toString` — the same rules
as `doubleToString` in `src/model/JavaCompat.ts` (plain decimal for `1e-3 <= |d| < 1e7`, otherwise
`E` notation). In this package, the only `double`s sent are stop and vehicle `longitude`/`latitude`;
every other number (`id`, `numLines`, `numPeople`, `numPassengers`, `capacity`, `co2`) is an `int`.

For comparison (JavaScript fact, not Java): `JSON.stringify(1.0)` gives `1`, `JSON.stringify(1e-4)`
gives `0.0001`, `JSON.stringify(1e21)` gives `1e+21`, and `JSON.stringify(NaN)` gives `null`.

### 5.4 Strings

Observed escaping by `JsonWriter` (htmlSafe off):

| Character                              | Written as                             |
| -------------------------------------- | -------------------------------------- |
| `"`                                    | `\"`                                   |
| `\`                                    | `\\`                                   |
| newline, tab, CR, backspace, form feed | `\n` `\t` `\r` `\b` `\f`               |
| other `U+0000`–`U+001F`                | `\u00XX` lowercase hex (e.g. `\u0001`) |
| `U+2028`, `U+2029`                     | `\u2028`, `\u2029`                     |
| `U+007F`, `/`, `<`, `>`, `&`, `'`, `=` | unchanged                              |
| non-ASCII (`é`, `ü`, `U+00A0`, emoji)  | unchanged (raw UTF-16 characters)      |

A `null` String in `addProperty` prints as `null` (observed); no command can produce one here
(names and types default to `""`, 2.2).

### 5.5 Arrays and nesting

`JsonArray` prints `[a,b]`; empty arrays print `[]`; nested objects follow the same rules.

### 5.6 Reading the client message (`JsonParser` / `getAs…`)

`WebServerSession.onMessage` uses `JsonParser.parseString(message).getAsJsonObject()`
(`WebServerSession.java:57`). Observed behaviour of Gson 2.8.6:

- Parsing is **lenient**: `{command:'start', /* c */ numTimeSteps:3, timeBetweenVehicles:[1,2]}`
  (unquoted keys, single quotes, comments) parses. A bare `NaN` value is read as the **string** `"NaN"`.
  Trailing commas in objects, a second top-level value (`{} {}`), and truncated input (`{`) throw
  `JsonSyntaxException`. An empty message parses to `JsonNull`, and `getAsJsonObject()` then throws.
  A non-object (`[1]`) throws `IllegalStateException: Not a JSON Object: [1]`.
- Duplicate keys: the **last** value wins and the key keeps its first position (`{"a":1,"b":2,"a":3}` → `{"a":3,"b":2}`).
- `get(key)` returns `null` for a missing key; calling a method on it throws `NullPointerException`.
- `getAsJsonArray(key)` returns `null` for a missing key (then `arr.size()` throws NPE) and throws
  `ClassCastException` if the value is not an array.

`getAsInt()` on different values (observed):

| JSON value               | `getAsInt()`                                   |
| ------------------------ | ---------------------------------------------- |
| `5`, `5.0`               | `5`                                            |
| `5.7` / `-5.7`           | `5` / `-5` (truncated toward zero)             |
| `1e2`                    | `100`                                          |
| `3000000000`             | `-1294967296` (wraps to 32 bits)               |
| `99999999999999999999`   | `1661992959` (low 32 bits)                     |
| `"5"` (string)           | `5`                                            |
| `"5.0"`, `"abc"`, `true` | `NumberFormatException: For input string: "…"` |
| `null`                   | `UnsupportedOperationException: JsonNull`      |
| `[7]`                    | `7` (one-element array unwraps)                |
| `[7,8]`                  | `IllegalStateException`                        |
| `{}`                     | `UnsupportedOperationException: JsonObject`    |

`getAsString()` on `5` gives `"5"`; on `null` throws `UnsupportedOperationException: JsonNull`.

---

## 6. Every console message

### 6.1 `System.out.println` (stdout)

| #   | Exact text                                                                                                         | Where                                 | When                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1   | `class loaded ` + `this.getClass()` → `class loaded class edu.umn.cs.csci3081w.project.webserver.WebServerSession` | `WebServerSession.java:24`            | each time a `WebServerSession` object is constructed (server cycle)                                               |
| 2   | `session opened`                                                                                                   | `WebServerSession.java:35`            | start of `onOpen`, before the simulator is built                                                                  |
| 3   | `////Simulation Routes////` + every `Route.report`                                                                 | `VisualTransitSimulator.java:53-56`   | simulator constructor, **only if `LOGGING`** (always `false`)                                                     |
| 4   | `Time between vehicles for route  <i>: <value>` (two spaces)                                                       | `StartCommand.java:36-37`             | `start`, once per array element, in order                                                                         |
| 5   | `Number of time steps for simulation is: <n>`                                                                      | `StartCommand.java:39`                | `start`, after 4                                                                                                  |
| 6   | `Starting simulation`                                                                                              | `StartCommand.java:40`                | `start`, after 5, before `simulator.start`                                                                        |
| 7   | `~~~~The simulation time is now at time step <n>~~~~`                                                              | `VisualTransitSimulator.java:91-92`   | each `update()` that is not paused and has `simulationTimeElapsed <= numTimeSteps`, before vehicles are generated |
| 8   | `Vehicle.report` per active vehicle that is not complete                                                           | `VisualTransitSimulator.java:135-137` | `update()`, **only if `LOGGING`**                                                                                 |
| 9   | `Route.report` per route                                                                                           | `VisualTransitSimulator.java:144-146` | `update()`, **only if `LOGGING`**                                                                                 |
| 10  | `session closed`                                                                                                   | `WebServerSession.java:92`            | `onClose`                                                                                                         |

`<i>`, `<value>`, `<n>` are Java `int`s concatenated into the string (no decimals).
No command and no other simulator method prints anything. The model classes print only through
`report()` (01-model).

### 6.2 `printStackTrace` (stderr)

| Where                      | When                                         |
| -------------------------- | -------------------------------------------- |
| `ConfigManager.java:120`   | any exception while reading the config (2.5) |
| `WebServerSession.java:76` | `IOException` from `sendText` (server cycle) |
| `WebServerSession.java:82` | `@OnError` (server cycle)                    |

Exceptions thrown inside `update()` or a command are **not** caught in this package; they leave
`execute` and `onMessage` (`WebServerSession.java:56-65` has no `try`).

---

## 7. Strange input (all observed with the real config unless stated)

| Case                                                                                            | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `update` before `start`                                                                         | `numTimeSteps` is 0, so `simulationTimeElapsed` goes 1, 2, … and `update` returns at step 3 of 3.5; nothing printed, no vehicles, routes not updated (no passengers). A later `start` resets the counter to 0 and step 1 runs normally.                                                                                                                                                                                                                                                                                                                   |
| `getVehicles` / `getRoutes` / `initLines` before `start`                                        | Work normally (empty vehicle list; routes with 0 people).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `pause` before `start`                                                                          | `paused` becomes `true`; `start` does not clear it, so `update` does nothing until the next `pause`.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `pause` twice                                                                                   | Back to running. While paused, `update` changes nothing (no time step used).                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `update` after the last step                                                                    | Returns at step 3 of 3.5; nothing printed; vehicles do not move; `getVehicles` keeps returning the same data.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `start` twice (`[3,3]`, 1 update, then `[3,3]` again)                                           | `timeSinceLastVehicle` becomes `[0,0,2,2]` (zeros inserted in front). Step 1 again: new bus 1001 and train 2001 (vehicles, ids, storage and passengers from the first run stay). Step 3: index 2 reaches `0` → `routes.get(4)` → `IndexOutOfBoundsException: Index 4 out of bounds for length 4`, thrown **after** the step message and after lines 0–1 were handled, **before** vehicles and routes are updated. Every later step throws the same way, so vehicles never move again; new vehicles are still created on lines 0–1 until storage is empty. |
| more `timeBetweenVehicles` values than lines (`[1,1,1]`)                                        | All three are printed. Every step: the step message, buses/trains created for lines 0–1, then index 2 (timer `0`, never reset) → `routes.get(4)` → `IndexOutOfBoundsException: Index 4 out of bounds for length 4`. Vehicles are never updated: after 8 steps there were 5 buses (1000–1004, storage exhausted) and 2 trains (2000–2001), all at their first stop with 0 passengers.                                                                                                                                                                      |
| fewer values than lines (`[1]`)                                                                 | Only line 0 gets vehicles (1000, 1001, 1002 in steps 1–3). Line 1 never gets any. No error.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| empty array (`[]`)                                                                              | Only the last two start messages print; steps run; no vehicles; passengers are still generated on the routes.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| timing `0`                                                                                      | Same as `1`: a vehicle every step (until storage is empty).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `numTimeSteps` as a string `"7"`, timings `[2.9, "3"]`                                          | Accepted as `7`, `[2, 3]` (5.6); prints `… route  0: 2`, `… route  1: 3`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `numTimeSteps` missing                                                                          | `NullPointerException` at `StartCommand.java:30`; nothing printed; simulator unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `timeBetweenVehicles` missing                                                                   | `NullPointerException` at `StartCommand.java:32` (`arr.size()`); nothing printed; unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `timeBetweenVehicles` not an array (`5`)                                                        | `ClassCastException` at `:31`; nothing printed; unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| a bad element (`[1,"x"]`)                                                                       | `NumberFormatException: For input string: "x"` in the loop; nothing printed; unchanged (a following `update` before any good `start` does nothing).                                                                                                                                                                                                                                                                                                                                                                                                       |
| line with unknown type (config)                                                                 | `initLines` sends `"type":""`; `update` creates no vehicle for it and never changes its timer.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| odd number of routes (config)                                                                   | `initLines` throws `RuntimeException: Could not find the line of the route`, nothing sent. `update` with `[1]` works for line 0.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| one route, no line (config, `LINE_END` failed)                                                  | `initLines` throws the same `RuntimeException`. `update` with one timing throws `IndexOutOfBoundsException: Index 1 out of bounds for length 1` from `routes.get(2 * i + 1)` (`:97`), before `findLineBasedOnRoute`.                                                                                                                                                                                                                                                                                                                                      |
| no routes (missing config file)                                                                 | `initLines` → `numLines 0`, `lines []`; `update` with one timing → `IndexOutOfBoundsException: Index 0 out of bounds for length 0` at `:96`.                                                                                                                                                                                                                                                                                                                                                                                                              |
| no storage facility in config                                                                   | `Integer.MAX_VALUE` buses and trains: storage never limits vehicle creation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| message `command` not in the map (`registerVehicle`, `lineIssue`, sent by `sketch.js:192, 258`) | Ignored silently (`WebServerSession.java:60`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| message without `command` / `command: null`                                                     | `NullPointerException` / `UnsupportedOperationException` at `WebServerSession.java:58` (server cycle). The `command != null` check (`:59`) can never be false.                                                                                                                                                                                                                                                                                                                                                                                            |
| `command` given as a number (`5`)                                                               | `getAsString()` gives `"5"`; not in the map; ignored.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

---

## 8. How the server uses the simulator and the commands (for the dependency only)

### 8.1 `WebServerSession` (`WebServerSession.java`)

- Endpoint `/simulator`, subprotocol `web_server` (`:14-17`); the app context path is `/project`
  (`build.gradle:34`).
- `onOpen(Session)` (`:34-47`), in order: print `session opened`; save the session;
  `webServerState = new WebServerSessionState()`; create **one** `VisualTransitSimulator` with
  `getClass().getClassLoader().getResource("config.txt").getFile()` and `this`; then put six commands
  into the map, in this order: `getRoutes`, `getVehicles`, `start`, `update`, `initLines`, `pause`.
  So there is one simulator, one `Counter`, and one set of commands per connection.
- `onMessage(String)` (`:56-65`): parse (5.6); `command = commandJson.get("command").getAsString()`;
  if the map contains it, `execute(this, commandJson)` — the **whole** parsed message is passed.
- `sendJson(JsonObject message)` (`:72-78`): `session.getBasicRemote().sendText(message.toString())`;
  catches only `IOException`. After `onClose` sets `session = null` (`:94`), a call would throw
  `NullPointerException` (not caught).
- `onClose` prints `session closed` and sets `session = null` (`:91-95`). The simulator is not stopped
  or cleared; it simply is no longer reachable.

### 8.2 `WebServerSessionState` (`WebServerSessionState.java:6-17`)

Holds `Map<String, SimulatorCommand> commands = new HashMap<>()` and `getCommands()`. Nothing else.

### 8.3 The dependency between the simulation package and the session

- `SimulatorCommand.execute` takes a `WebServerSession` (`SimulatorCommand.java:6`). The commands
  use **one** member of it: `sendJson(JsonObject)` (`InitLinesCommand.java:39`,
  `GetRoutesCommand.java:48`, `GetVehiclesCommand.java:52`). No command reads anything from the session.
- `VisualTransitSimulator` takes a `WebServerSession` in its constructor and stores it in a private
  field (`VisualTransitSimulator.java:27, 37`); it is never read afterwards and has no getter.
- The value passed to `sendJson` is a Gson `JsonObject`; the text that reaches the client is its
  `toString()` (5.1).
- In this repo, `src/simulation` must not import `src/server` (`.dependency-cruiser.cjs` rule
  `simulation-not-to-server`, `:12-16`), and `src/model`/`src/simulation` must not import `ws`,
  `node:http` or `node:net` (`model-and-simulation-no-networking`, `:19-23`). `no-circular` also applies.
  `WebServerSession` maps to `src/server/` (CLAUDE.md table).

### 8.4 What the browser client sends (`sketch.js`)

| When                                               | Message                                                                              | Line           |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------- |
| socket opens                                       | `{"command":"initLines"}`                                                            | `:176-179`     |
| Start button (once; button then does nothing)      | `{"command":"start","numTimeSteps":N,"timeBetweenVehicles":[…]}`                     | `:407-418`     |
| every `draw()` frame after start                   | `{"command":"getRoutes"}` then `{"command":"getVehicles"}`                           | `:264-276`     |
| every ≥1000 ms while `totalUpdates < numTimeSteps` | `{"command":"update"}` (also while paused; the client does not count paused updates) | `:10, 280-287` |
| Pause button (only after start)                    | `{"command":"pause"}`                                                                | `:420-423`     |
| click on a vehicle                                 | `{"command":"registerVehicle","id":…}` (not handled by Java)                         | `:192`         |
| line issue button                                  | `{"command":"lineIssue","id":…}` (not handled by Java)                               | `:258`         |

Sliders: `numTimeSteps` 1–100, default 50 (`:211`); one timing slider per line from `initLines`,
1–10, default 5 (`:434`). So the normal client sends exactly one integer per line, all `>= 1`.
The client also handles `observedVehicle` and `debug` replies (`:161, 165`); the Java code never sends them.

---

## 9. What already exists in this repo (from 01-model)

- `src/model/`: all 15 model classes, plus `JavaCompat.ts` with `PrintStream`
  (`println(x: string)`) and `doubleToString` (Java `Double.toString`).
- Constants used by the simulator exist as static readonly fields: `Line.BUS_LINE`/`TRAIN_LINE`,
  `Bus.BUS_VEHICLE`/`SPEED`/`CAPACITY`, `Train.TRAIN_VEHICLE`/`SPEED`/`CAPACITY`.
- `StorageFacility` has one constructor `(busesNum = 0, trainsNum = 0)` covering both Java
  constructors (01-model plan, Step 12).
- `Counter` has the five `get…IdCounterAndIncrement()` methods (post-increment).
- `PassengerFactory.DETERMINISTIC` and `RandomPassengerGenerator.DETERMINISTIC` are public static
  fields; nothing sets them from `VTS_DETERMINISTIC` yet.
- `src/simulation/` contains only `.gitkeep`.
- `src/server/main.ts` serves static files on port 7777 under `/project/`; it has no WebSocket and
  does not read `VTS_CONFIG`.
- There is no copy of `config.txt` in the repo yet.
- Unit tests live in `tests/unit/model/` with helpers in `tests/unit/model/support/`
  (`deterministic.ts`, `capture.ts`, `fixtures.ts`, `vehicles.ts`).
