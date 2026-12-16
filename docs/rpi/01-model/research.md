# 01-model — Research

Scope: every class in `../vts/app/src/main/java/edu/umn/cs/csci3081w/project/model/`.
References are `File.java:line` relative to that directory unless a path is given.
Caller context comes from `../vts/app/src/main/java/edu/umn/cs/csci3081w/project/webserver/`
(`ConfigManager.java`, `VisualTransitSimulator.java`, `GetVehiclesCommand.java`).
The Java toolchain is Java 21 (`../vts/app/build.gradle:21`).

Facts only. No design decisions.

## Class inventory

| Class                      | Kind              | Lines | Depends on                                         |
| -------------------------- | ----------------- | ----- | -------------------------------------------------- |
| `Counter`                  | class             | 35    | —                                                  |
| `Position`                 | class             | 21    | —                                                  |
| `Passenger`                | class             | 69    | `PrintStream`                                      |
| `PassengerFactory`         | class, all static | 86    | `Passenger`, `java.util.Random`                    |
| `PassengerGenerator`       | abstract class    | 36    | `Stop`                                             |
| `RandomPassengerGenerator` | class             | 64    | `PassengerGenerator`, `PassengerFactory`, `Random` |
| `PassengerLoader`          | class             | 31    | `Passenger`                                        |
| `PassengerUnloader`        | class             | 29    | `Passenger`, `Stop`                                |
| `Stop`                     | class             | 108   | `Position`, `Passenger`, `Vehicle`                 |
| `Route`                    | class             | 179   | `Stop`, `PassengerGenerator`                       |
| `Line`                     | class             | 79    | `Route`                                            |
| `StorageFacility`          | class             | 48    | —                                                  |
| `Vehicle`                  | abstract class    | 89    | `PassengerLoader`, `PassengerUnloader`, `Position` |
| `Bus`                      | class (`Vehicle`) | 191   | `Line`, `Route`, `Stop`, `Position`                |
| `Train`                    | class (`Vehicle`) | 191   | `Line`, `Route`, `Stop`, `Position`                |

There are no Java interfaces in the package. `Stop` ↔ `Vehicle` is a two-way reference
(`Stop.loadPassengers(Vehicle)` at `Stop.java:35`; `Bus`/`Train` call `Stop.loadPassengers(this)`).

---

## Counter (`Counter.java`)

Hands out ids. Not static: `VisualTransitSimulator` creates one per simulation
(`webserver/VisualTransitSimulator.java:38`) and passes it to `ConfigManager.readConfig`.

Fields (all `public int`, mutable):

| Field            | Initial | Line |
| ---------------- | ------- | ---- |
| `routeIdCounter` | 10      | 5    |
| `stopIdCounter`  | 100     | 6    |
| `busIdCounter`   | 1000    | 7    |
| `trainIdCounter` | 2000    | 8    |
| `lineIdCounter`  | 10000   | 9    |

Constructor: empty (`:11-13`).

Methods (`:15-33`): `getRouteIdCounterAndIncrement`, `getStopIdCounterAndIncrement`,
`getBusIdCounterAndIncrement`, `getTrainIdCounterAndIncrement`, `getLineIdCounterAndIncrement`.
Each is `return xCounter++;` — post-increment: returns the old value, then adds 1.
The first stop id is 100, the first route id is 10, etc.

## Position (`Position.java`)

Immutable pair of doubles.

- Fields: `private double longitude` (`:5`), `private double latitude` (`:6`).
- Constructor `Position(double longitude, double latitude)` (`:8`) — **longitude first**.
- Methods: `getLongitude()` (`:13`), `getLatitude()` (`:17`). No setters.
- `ConfigManager` reads `latitude, longitude` from the config line and calls
  `new Position(currStopLongitude, currStopLatitude)` (`webserver/ConfigManager.java:102-107`).

## Passenger (`Passenger.java`)

Fields (`:7-10`): `private String name`, `private int destinationStopId`,
`private int waitAtStop`, `private int timeOnVehicle`.

- Constructor `Passenger(int destinationStopId, String name)` (`:18`) — **destination first,
  name second**; the body assigns `name` first, then `destinationStopId`, then `waitAtStop = 0`,
  `timeOnVehicle = 0` (`:19-22`).
- `pasUpdate()` (`:28-34`): if `isOnVehicle()` then `timeOnVehicle++` else `waitAtStop++`.
- `setOnVehicle()` (`:36-38`): sets `timeOnVehicle = 1` (assignment, not increment).
- `isOnVehicle()` (`:40-42`): `timeOnVehicle > 0`. There is no separate boolean flag.
- `getDestination()` (`:44`): returns `destinationStopId` (the getter name is not
  `getDestinationStopId`).
- `report(PrintStream out)` (`:53-60`) prints six lines:
  ```
  ####Passenger Info Start####
  Name: <name>
  Destination: <destinationStopId>
  Wait at stop: <waitAtStop>
  Time on vehicle: <timeOnVehicle>
  ####Passenger Info End####
  ```
- `getWaitAtStop()` (`:62`), `getTimeOnVehicle()` (`:66`). No getter for `name`.

## PassengerFactory (`PassengerFactory.java`)

All members are static. No constructor is declared (default public constructor exists).

Static fields:

| Field                             | Declaration                                                    | Line     |
| --------------------------------- | -------------------------------------------------------------- | -------- |
| `namePrefix`                      | `private static final String[]`, 7 entries                     | 6, 20-28 |
| `nameSuffix`                      | `private static final String[]`, 16 entries                    | 7, 29-34 |
| `nameStemsArray`                  | `private static final String[]`, 20 entries                    | 8, 35-40 |
| `rand`                            | `private static Random`, `new Random()` once                   | 9, 41    |
| `DETERMINISTIC`                   | `public static boolean = false`                                | 11       |
| `DETERMINISTIC_NAMES`             | `public static final String[] {"Goldy", "President", "Coach"}` | 13       |
| `DETERMINISTIC_NAMES_COUNT`       | `public static int = 0`                                        | 15       |
| `DETERMINISTIC_DESTINATION_COUNT` | `public static int = 0`                                        | 17       |

Array contents, in order:

- `namePrefix` (`:20-28`): `""`, `"bel"`, `"nar"`, `"xan"`, `"bell"`, `"natr"`, `"ev"`.
- `nameSuffix` (`:29-34`): `""`, `"us"`, `"ix"`, `"ox"`, `"ith"`, `"ath"`, `"um"`, `"ator"`,
  `"or"`, `"axia"`, `"imus"`, `"ais"`, `"itur"`, `"orex"`, `"o"`, `"y"`.
- `nameStemsArray` (`:35-40`): `"adur"`, `"aes"`, `"anim"`, `"apoll"`, `"imac"`, `"educ"`,
  `"equis"`, `"extr"`, `"guius"`, `"hann"`, `"equi"`, `"amora"`, `"hum"`, `"iace"`, `"ille"`,
  `"inept"`, `"iuv"`, `"obe"`, `"ocul"`, `"orbis"`.

`generate(int currStop, int lastStop)` (`:51-63`):

1. `newName = nameGeneration()` — called **before** the destination is computed (`:52`).
2. Deterministic (`:54-58`):
   `destination = ((DETERMINISTIC_DESTINATION_COUNT + 1) % (lastStop - currStop)) + currStop + 1`,
   then `DETERMINISTIC_DESTINATION_COUNT++` (the old count is used in the formula).
3. Otherwise (`:60`): `destination = ((rand.nextInt(1000) + 1) % (lastStop - currStop)) + currStop + 1`.
4. `return new Passenger(destination, newName)`.

The result is always in `[currStop + 1, lastStop]` when `lastStop > currStop`. The arguments
are stop **ids**, not list indices (see `RandomPassengerGenerator`).

`nameGeneration()` (`:70-85`):

- Deterministic (`:72-76`): `nameIndex = DETERMINISTIC_NAMES_COUNT % 3`; take that name;
  then `DETERMINISTIC_NAMES_COUNT++`. Sequence: Goldy, President, Coach, Goldy, …
- Otherwise (`:78-80`): three `rand.nextInt(1000)` draws in this order:
  prefix `[(n+1) % 7]`, stem `[(n+1) % 20]`, suffix `[(n+1) % 16]`; concatenated
  prefix + stem + suffix.
- Both branches then capitalize: `str.substring(0, 1).toUpperCase() + str.substring(1)` (`:83`).

Random draw order per generated passenger (non-deterministic): prefix, stem, suffix,
destination — four `nextInt(1000)` calls on the one static `rand`.

## PassengerGenerator (`PassengerGenerator.java`)

Abstract base class.

- Fields (`:7-8`): `private List<Stop> stops`, `private List<Double> probabilities`.
- Constructor `PassengerGenerator(List<Stop> stops, List<Double> probabilities)` (`:16-25`):
  creates `probabilities` list first, then `stops` list, then copies every element of the
  arguments into them (copies the lists, not the `Stop` objects).
- `public abstract int generatePassengers()` (`:27`).
- `getStops()` (`:29`), `getProbabilities()` (`:33`) return the internal lists themselves.

Caller: `ConfigManager` passes the same `stops` and `probabilities` lists to `new Route(...)`
and `new RandomPassengerGenerator(...)`, then calls `stops.clear()` and
`probabilities.clear()` (`webserver/ConfigManager.java:92-98`). Because both constructors
copy the lists, the clear does not empty them. The `Stop` objects inside are the same objects
in the route and its generator.

## RandomPassengerGenerator (`RandomPassengerGenerator.java`)

Extends `PassengerGenerator`.

- `public static boolean DETERMINISTIC = false` (`:9`).
- `public static final double DETERMINISTIC_VALUE = 0.1` (`:11`).
- Constructor (`:13-15`): `super(stops, probabilities)`.

`generatePassengers()` (`:31-64`), step by step:

```
passengersAdded = 0
probSize   = probabilities.size()
stopSize   = stops.size()
stopIndex  = stops.get(0).getId()                 // an id, e.g. 100
lastStopIndex = stops.get(stops.size()-1).getId() // an id
probCount = 0; stopCount = 0
while (probCount < probSize && stopCount < stopSize):
  initial = probabilities.get(probCount)
  current = initial
  while (current > 0.0001 && stopIndex != lastStopIndex):
    rand = new Random()                           // new object every inner iteration
    generationValue = DETERMINISTIC ? 0.1 : rand.nextDouble()
    if (generationValue < current):
      p = PassengerFactory.generate(stopIndex, lastStopIndex)
      passengersAdded += stops.get(stopCount).addPassengers(p)
    current *= initial
  stopIndex++; probCount++; stopCount++
return passengersAdded
```

Facts:

- `stopIndex` / `lastStopIndex` are stop ids (`:35-36`); `stopIndex++` (`:59`) assumes the
  route's stop ids are consecutive. `ConfigManager` gives each stop of a route the next
  counter value (`webserver/ConfigManager.java:106`), so they are consecutive within a route.
- The passenger is added to `stops.get(stopCount)` (list index), while the factory receives
  `stopIndex` (id).
- The inner loop condition `stopIndex != lastStopIndex` (`:44`) means the last stop of a route
  never gets passengers.
- The probability is multiplied by the initial probability every attempt (`:57`): attempts
  use `p, p², p³, …` while the value is `> 0.0001`. Comparison is strict `<` (`:53`).
- With `p >= 1` the inner loop never ends (`p^k` never drops to 0.0001). With `p <= 0.0001`
  there are no attempts.
- In deterministic mode a passenger is generated on an attempt iff `p^k > 0.1`. The number of
  attempts depends only on `p`.
- `new Random()` is still constructed each inner iteration in deterministic mode (`:46`).
  `rand.nextDouble()` is the only draw from that object.
- Empty `stops` throws (`get(0)` at `:35`).
- `PassengerFactory.generate` is only called with `stopIndex != lastStopIndex`, so the
  `% (lastStop - currStop)` there is never `% 0` from this caller.

## PassengerLoader (`PassengerLoader.java`)

No fields, default constructor.

`loadPassenger(Passenger newPassenger, int maxPass, List<Passenger> passengers)` (`:19-30`):
if `passengers.size() < maxPass` then append to the list, call `newPassenger.setOnVehicle()`,
return 1; otherwise return 0. Argument order: passenger, max, list.

## PassengerUnloader (`PassengerUnloader.java`)

No fields, default constructor.

`unloadPassengers(List<Passenger> passengers, Stop currentStop)` (`:15-28`): builds
`copyList` of passengers whose `getDestination() != currentStop.getId()`, counts the others,
then `passengers.clear()` and `passengers.addAll(copyList)`. The same list object is kept and
mutated in place; order of remaining passengers is kept. Unloaded passengers are dropped
(not stored anywhere). Argument order: list, stop.

## Stop (`Stop.java`)

Fields (`:9-12`): `private int id`, `private String name`, `private Position position`,
`private List<Passenger> passengers`.

- Constructor `Stop(int id, String name, Position position)` (`:21-27`); `passengers = new ArrayList<>()`.
- `loadPassengers(Vehicle vehicle)` (`:35-43`): while the stop list is non-empty **and**
  `vehicle.loadPassenger(passengers.get(0)) > 0`, remove index 0 and count. FIFO; stops at the
  first refusal. Returns the count.
- `addPassengers(Passenger pass)` (`:51-60`): appends, always returns 1.
- `update()` (`:65-70`): calls `pasUpdate()` on every waiting passenger. Waiting passengers have
  `timeOnVehicle == 0`, so this increments `waitAtStop`.
- `report(PrintStream out)` (`:77-90`):
  ```
  ####Stop Info Start####
  ID: <id>
  Name: <name>
  Position: <latitude>,<longitude>
  ****Passengers Info Start****
  Num passengers waiting: <n>
  <each Passenger.report>
  ****Passengers Info End****
  ####Stop Info End####
  ```
  Position is printed **latitude first** (`:81`), the reverse of the constructor order.
- Getters: `getId()` (`:92`), `getName()` (`:97`), `getPosition()` (`:101`),
  `getPassengers()` (`:105`, returns the internal list).

## Route (`Route.java`)

Fields (`:9-15`): `private int id`, `private String name`,
`private List<Stop> stops = new ArrayList<Stop>()`,
`private List<Double> distances = new ArrayList<Double>()`, `private int nextStopIndex`,
`private Stop nextStop`, `private PassengerGenerator generator`.

Constructor `Route(int id, String name, List<Stop> stops, List<Double> distances, PassengerGenerator generator)` (`:26-39`):

- Copies every stop (`:30-32`).
- Copies `distances.get(i)` for `i < stops.size() - 1` (`:33-35`): exactly one fewer distance
  than stops; extra entries are ignored, too few throws.
- `nextStopIndex = 0`; `nextStop = stops.get(0)` (`:37-38`) — read from the **argument** list.
  Empty stops throws.

`shallowCopy()` (`:48-60`): new stop list with the same `Stop` objects, new distance list
(again `size - 1` entries), and `new Route(this.id, this.name, stops, distances, this.generator)`.
The copy has the same id and name, the same `PassengerGenerator` object, and
`nextStopIndex = 0` / `nextStop = stops[0]` (progress is not copied).

`update()` (`:65-71`): `generateNewPassengers()` first, then `update()` on every stop.
A passenger generated in this call gets `waitAtStop = 1` in the same call.

`report(PrintStream out)` (`:78-99`):

```
####Route Info Start####
ID: <id>
Name: <name>
Num stops: <n>
****Stops Info Start****
[++++Next Stop Info Start++++]   only around the stop at nextStopIndex
<Stop.report>
[++++Next Stop Info End++++]
...
****Stops Info End****
####Route Info End####
```

Note `Num stops` is printed before `****Stops Info Start****` and the iterator is created
between them (`:82-85`). When `nextStopIndex >= size` no stop is marked.

`isAtEnd()` (`:101-103`): `nextStopIndex >= stops.size()`.

`prevStop()` (`:110-118`): index 0 → `stops[0]`; `0 < i < size` → `stops[i-1]`; `i >= size` → last stop.

`nextStop()` (`:123-130`): `nextStopIndex++`; if still `< size`, `nextStop = stops[nextStopIndex]`,
else `nextStop = stops[size-1]` (stays on the last stop; `nextStopIndex` keeps growing).

`getNextStopDistance()` (`:146-152`), returns boxed `Double`: `nextStopIndex > 0` →
`distances.get(nextStopIndex - 1)`; else `0.0`. When `nextStopIndex == size` this is
`distances.get(size - 1)`, which is out of range (distances has `size - 1` entries) and would
throw `IndexOutOfBoundsException`. (In `Bus`/`Train` it is only called on a route that is not at
its end — see below.)

`generateNewPassengers()` (`:159-162`): returns `generator.generatePassengers()`.

Getters: `getId()`, `getName()`, `getStops()` (internal list), `getNextStopIndex()` (`:164-178`).
No getter for `distances`, `generator` or a setter of any kind.

Distances come from `ConfigManager` (`webserver/ConfigManager.java:77-90`):
`sqrt((Δlat·69·2)² + (Δlon·55·2)²)` between consecutive stops.

## Line (`Line.java`)

- `public static final String BUS_LINE = "BUS_LINE"`, `TRAIN_LINE = "TRAIN_LINE"` (`:7-8`).
- Fields (`:9-13`): `private int id`, `private String name`, `private String type`,
  `private Route outboundRoute`, `private Route inboundRoute`.
- Constructor `Line(int id, String name, String type, Route outboundRoute, Route inboundRoute)` (`:24-30`).
- `report(PrintStream out)` (`:37-45`):
  ```
  ====Line Info Start====
  ID: <id>
  Name: <name>
  Type: <type>
  <outboundRoute.report>
  <inboundRoute.report>
  ====Line Info End====
  ```
  (uses `====`, not `####`).
- `shallowCopy()` (`:54-58`): `new Line(id, name, type, outboundRoute.shallowCopy(), inboundRoute.shallowCopy())`.
  The Javadoc (`:49-50`) says "routes are shared across copied lines", but the code creates new
  `Route` objects; what is shared is the `Stop` objects and the `PassengerGenerator` inside them.
- Getters (`:60-78`): `getId`, `getName`, `getType`, `getOutboundRoute`, `getInboundRoute`.

`ConfigManager` builds a line from the last two routes read: `routes.get(size-2)` is outbound,
`routes.get(size-1)` is inbound (`webserver/ConfigManager.java:67-70`). Each route has its own
`Stop` objects; an outbound stop and an inbound stop with the same name are different objects
with different ids.

## StorageFacility (`StorageFacility.java`)

- Fields (`:4-5`): `private int busesNum`, `private int trainsNum`.
- `StorageFacility()` (`:7-10`): both 0. `StorageFacility(int busesNum, int trainsNum)` (`:12-15`).
- Getters/setters (`:17-31`), `decrementBusesNum`, `decrementTrainsNum`, `incrementBusesNum`,
  `incrementTrainsNum` (`:33-47`): plain `--`/`++`, no bounds checks.
- When the config has no storage facility, the simulator uses
  `new StorageFacility(Integer.MAX_VALUE, Integer.MAX_VALUE)` (`webserver/VisualTransitSimulator.java:47-50`).

## Vehicle (`Vehicle.java`)

Abstract class.

- Fields (`:8-16`): `private int id`, `private int capacity`, `private double speed`,
  `private PassengerLoader loader`, `private PassengerUnloader unloader`,
  `private List<Passenger> passengers`, `private String name`, `private Position position`.
- Constructor `Vehicle(int id, int capacity, double speed, PassengerLoader loader, PassengerUnloader unloader)`
  (`:28-36`): sets the five arguments and `passengers = new ArrayList<Passenger>()`.
  `name` and `position` stay `null` until set by the subclass.
- Abstract (`:38-48`): `report(PrintStream)`, `isTripComplete()`, `loadPassenger(Passenger)` → int,
  `move()`, `update()`, `getCurrentCO2Emission()` → int.
- Concrete (`:50-88`): `getId`, `getCapacity`, `getSpeed`, `getPassengerLoader`,
  `getPassengerUnloader`, `getPassengers` (internal list), `getName`/`setName`,
  `getPosition`/`setPosition`.

## Bus (`Bus.java`) and Train (`Train.java`)

The two files are identical line for line (191 lines each) except:

| Item                      | Bus                           | Train                             | Line    |
| ------------------------- | ----------------------------- | --------------------------------- | ------- |
| type constant             | `BUS_VEHICLE = "BUS_VEHICLE"` | `TRAIN_VEHICLE = "TRAIN_VEHICLE"` | 6       |
| `SPEED`                   | `0.5`                         | `1` (a `double`)                  | 7       |
| `CAPACITY`                | `60`                          | `120`                             | 8       |
| report header/footer      | `####Bus Info Start/End####`  | `####Train Info Start/End####`    | 37, 50  |
| `getCurrentCO2Emission()` | `2 * passengers + 4`          | `3 * passengers + 6`              | 125     |
| stop handler name         | `handleBusStop()`             | `handleTrainStop()`               | 74, 132 |
| comments                  | "bus"                         | "train"                           | —       |

Everything below uses `Bus.java` line numbers; `Train.java` has the same numbers.

Fields (`:9-11`): `private Line line`, `private double distanceRemaining`, `private Stop nextStop`.

Constructor `Bus(int id, Line line, int capacity, double speed)` (`:21-29`):
`super(id, capacity, speed, new PassengerLoader(), new PassengerUnloader())`;
`distanceRemaining = 0`; `nextStop = line.getOutboundRoute().getNextStop()`;
`setName(outboundRoute.getName() + id)` (string concatenation, e.g. `"<route name>1000"`);
`setPosition(new Position(nextStop longitude, nextStop latitude))` — a new `Position` object.
The simulator always passes `line.shallowCopy()`, `Bus.CAPACITY`, `Bus.SPEED`
(`webserver/VisualTransitSimulator.java:101-103`, Train at `:110-112`).

`report(PrintStream out)` (`:36-51`):

```
####Bus Info Start####
ID: <id>
Name: <name>
Speed: <speed>
Capacity: <capacity>
Position: <latitude>,<longitude>
Distance to next stop: <distanceRemaining>
****Passengers Info Start****
Num of passengers: <n>
<each Passenger.report>
****Passengers Info End****
####Bus Info End####
```

(`Num of passengers` here vs `Num passengers waiting` in `Stop`.) `speed`, latitude, longitude
and `distanceRemaining` are Java `double`s printed with `Double.toString` (e.g. Train speed
prints `1.0`, finished distance prints `999.0`).

`isTripComplete()` (`:53-55`): outbound `isAtEnd()` && inbound `isAtEnd()`.

`loadPassenger(Passenger)` (`:57-59`): `loader.loadPassenger(newPassenger, getCapacity(), getPassengers())`.

`update()` (`:115-117`): just `move()`.

`move()` (`:64-110`), in order:

1. `pasUpdate()` on every passenger on board (`:67-69`) — before moving, so passengers loaded
   later in this call are not updated this tick.
2. `double speed = updateDistance();` (`:71`) — the local `speed` is never used.
3. If `!isTripComplete() && distanceRemaining <= 0` (`:72`):
   `passengersHandled = handleBusStop()`; `if (passengersHandled >= 0) distanceRemaining = 0;`
   (`:75-77`); then `toNextStop()`.
4. Pick the route (`:83-89`): outbound; if outbound at end then return if inbound is also at
   end, else inbound. (Same choice as `currentRoute()`, written out inline.)
5. `prevStop = route.prevStop()`, local `nextStop = route.getNextStop()` (shadows the field),
   `distanceBetween = route.getNextStopDistance()` (`:90-92`).
6. Ratio (`:94-104`): if `distanceBetween - 0.00001 < 0` then `ratio = 1`; else
   `ratio = distanceRemaining / distanceBetween`, and if `ratio < 0` then `ratio = 0` and
   `distanceRemaining = 0`.
7. Position (`:105-109`): `lon = next.lon * (1 - ratio) + prev.lon * ratio`, same for latitude,
   `setPosition(new Position(newLongitude, newLatitude))`. Longitude is computed first.

`handleBusStop()` (`:132-143`, private): `unloadPassengers()` then `nextStop.loadPassengers(this)`
(both using the **field** `nextStop`); if the sum `!= 0` set `distanceRemaining = 0`; return the sum.

`unloadPassengers()` (`:128-130`, private): `unloader.unloadPassengers(getPassengers(), nextStop)`.

`toNextStop()` (`:145-161`, private): `currentRoute().nextStop()`; then if `!isTripComplete()`:
field `nextStop = currentRoute().getNextStop()` and
`distanceRemaining += currentRoute().getNextStopDistance()` (`currentRoute()` re-evaluated, may now
be inbound); else `nextStop = null`, `distanceRemaining = 999`.

`updateDistance()` (`:163-174`, private): return 0 if trip complete; return 0 if `getSpeed() < 0`;
else `distanceRemaining -= getSpeed()` and return `getSpeed()`.

`currentRoute()` (`:176-182`, private): outbound if not at end, else inbound.

`getNextStop()` (`:184`) returns the field (can be `null` after the trip); `getLine()` (`:188`).

### Trace of a vehicle's life (derived from the code above)

- Constructed: `distanceRemaining = 0`, field `nextStop` = outbound stop 0, position = stop 0.
- Tick 1: `distanceRemaining` becomes `-speed` → arrives at outbound stop 0, unloads/loads,
  `distanceRemaining = 0`, `nextStopIndex = 1`, `distanceRemaining = distances[0]`, ratio 1 →
  position = stop 0.
- Each arrival: `distanceRemaining` is set to 0, then the next segment's full distance is added.
- Last outbound stop: `toNextStop` makes outbound `isAtEnd()`; `currentRoute()` is now inbound
  with `nextStopIndex = 0`, so `getNextStopDistance()` is `0.0`; `distanceRemaining = 0`;
  `distanceBetween = 0` → ratio 1 → position jumps to inbound stop 0 in the same tick.
  Next tick: arrives at inbound stop 0 (unload/load there), then continues.
- Last inbound stop: `toNextStop` makes the trip complete → field `nextStop = null`,
  `distanceRemaining = 999`; step 4 returns early, position not updated this tick. The simulator
  then sees `isTripComplete()` and moves the vehicle to `completedTripVehicles`
  (`webserver/VisualTransitSimulator.java:124-133`).
- `getNextStopDistance()` is never called on a route that `isAtEnd()` in `move`/`toNextStop`, so
  the out-of-range `distances.get(size-1)` in `Route` is not reached from here.

---

## Strange or tricky behaviour that must stay the same

1. **Shared objects through `shallowCopy`.** `Line.shallowCopy` (`Line.java:54-58`) creates two new
   `Route`s via `Route.shallowCopy` (`Route.java:48-60`). The new routes have new lists but the
   same `Stop` objects and the same `PassengerGenerator` object as the originals. Every vehicle on a
   line, and the simulator's original routes, all share the same stops (and their waiting
   passengers) and generator. Each copy has its own `nextStopIndex`/`nextStop`, reset to 0.
   The Javadoc of `Line.shallowCopy` says routes are shared; the code does not share them.
2. **Only the original routes generate passengers.** The simulator calls `update()` on
   `configManager.getRoutes()` (`webserver/VisualTransitSimulator.java:141-147`); vehicles never call
   `Route.update()` on their copies. Passengers appear on the shared stops, so all vehicles see them.
3. **`RandomPassengerGenerator` uses stop ids as indices.** `stopIndex` starts at the first stop's id
   and is `++` per stop (`RandomPassengerGenerator.java:35, 59`); it relies on consecutive ids. The
   passenger is added at list index `stopCount` but its destination is computed from the id.
4. **Last stop never gets passengers** (`stopIndex != lastStopIndex`, `RandomPassengerGenerator.java:44`).
5. **Probability multiplied in a loop.** `current *= initial` (`RandomPassengerGenerator.java:57`):
   attempts at `p, p², p³, …` while `> 0.0001`. `p >= 1` loops forever. Comparison `generationValue < current`
   is strict.
6. **`new Random()` per attempt** in `RandomPassengerGenerator` (`:46`), even in deterministic mode;
   `PassengerFactory` uses one static `Random` (`PassengerFactory.java:9, 41`).
7. **Destination formula** `((n + 1) % (lastStop - currStop)) + currStop + 1` with `n` from
   `nextInt(1000)` or the deterministic counter (`PassengerFactory.java:55-60`). Integer `%`.
   Non-uniform distribution. `lastStop == currStop` would be `% 0` (Java `ArithmeticException`).
8. **Name is generated before the destination** (`PassengerFactory.java:52`), so in deterministic mode
   `DETERMINISTIC_NAMES_COUNT` is incremented before `DETERMINISTIC_DESTINATION_COUNT`, and in random mode
   the three name draws come before the destination draw.
9. **Name indices are `(nextInt(1000) + 1) % size`** (`PassengerFactory.java:78-80`), not
   `nextInt(size)`; prefix can be `""`; the result is capitalized with `substring(0,1).toUpperCase()`.
10. **PassengerFactory counters are static.** `DETERMINISTIC_NAMES_COUNT` and
    `DETERMINISTIC_DESTINATION_COUNT` (`PassengerFactory.java:15, 17`) are never reset by any model code;
    they live for the whole JVM. Both `DETERMINISTIC` flags are public static non-final booleans
    (`PassengerFactory.java:11`, `RandomPassengerGenerator.java:9`).
11. **`Counter` is per simulation**, not static, and uses post-increment (`Counter.java:15-33`).
12. **`distanceRemaining` is always 0 after a stop.** In `move()`, `if (passengersHandled >= 0)
distanceRemaining = 0` (`Bus.java:75-77`) is always true (the sum of two non-negative counts).
    Any negative leftover is discarded, even though the comment in `toNextStop` (`Bus.java:154-156`)
    says it carries over. `handleBusStop` also sets it to 0 when the sum `!= 0` (`Bus.java:139-141`),
    which is redundant but present.
13. **Unused local `speed`** from `updateDistance()` (`Bus.java:71`).
14. **Local `nextStop` shadows the field** in `move()` (`Bus.java:91`); loading/unloading uses the field.
15. **Ratio check `distanceBetween - 0.00001 < 0`** (`Bus.java:96`), interpolation
    `next * (1 - ratio) + prev * ratio` (`:105-108`), and `ratio < 0` also zeroes `distanceRemaining`
    (`:100-103`).
16. **Jump between routes.** At the last outbound stop the vehicle is placed at inbound stop 0 in the
    same tick and arrives there (unload/load) on the next tick.
17. **End of trip**: `nextStop = null`, `distanceRemaining = 999` (`Bus.java:157-160`); position is not
    updated on that tick (`:84-87`).
18. **`setOnVehicle()` sets `timeOnVehicle = 1`** (`Passenger.java:37`), and `isOnVehicle()` is
    `timeOnVehicle > 0` (`:41`). Passengers already on board are updated at the start of `move()`
    before new ones board, so a passenger boarding this tick has `timeOnVehicle = 1` after the tick.
19. **Passengers generated in `Route.update()` get `waitAtStop = 1` immediately** (generation before
    `Stop.update()`, `Route.java:66-70`).
20. **Route keeps `stops.size() - 1` distances** in constructor and `shallowCopy` (`Route.java:33, 54`);
    `nextStop()` past the end keeps the last stop (`:127-129`); `getNextStopDistance()` returns `0.0`
    at index 0 and would throw at `nextStopIndex == size` (`:146-152`).
21. **`Stop.loadPassengers` is FIFO and stops at the first refusal** (`Stop.java:37`).
22. **`PassengerUnloader` mutates the vehicle's list in place** (`clear` + `addAll`,
    `PassengerUnloader.java:25-26`); unloaded passengers disappear.
23. **Argument orders**: `Position(longitude, latitude)`, `Passenger(destinationStopId, name)`,
    `PassengerLoader.loadPassenger(passenger, max, list)`, `PassengerUnloader.unloadPassengers(list, stop)`.
24. **Report formats**: positions printed `latitude,longitude` (`Stop.java:81`, `Bus.java:42`);
    `Num passengers waiting` (Stop) vs `Num of passengers` (Bus/Train); `====` for Line, `####`
    for the others, `****` for sub-sections, `++++` for the next stop in Route.
25. **Java `double` printing.** Report lines concatenate `double`s with `Double.toString` (Java 21):
    whole numbers keep `.0` (`1.0`, `0.5`, `999.0`), and values below `1e-3` or at/above `1e7` use
    `E` notation (e.g. `1.0E-4`). `int` fields print without decimals.
26. **Train `SPEED = 1`** is declared `double` (`Train.java:7`); `Bus.CAPACITY`/`Train.CAPACITY` are `int`.
27. **Bus/Train name** is `outboundRoute.getName() + id` (`Bus.java:26`).
28. **`StorageFacility` has no bounds checks** (`StorageFacility.java:33-47`).
29. **Getters return internal mutable lists** (`Stop.getPassengers`, `Route.getStops`,
    `Vehicle.getPassengers`, `PassengerGenerator.getStops/getProbabilities`).

## Model data used by other packages (for later cycles)

- `GetVehiclesCommand` reads `getCurrentCO2Emission()` into the `"co2"` JSON property
  (`webserver/GetVehiclesCommand.java:44`). The full JSON formats belong to the server research.
- `VisualTransitSimulator` uses `Line.getType()` against `Line.BUS_LINE`/`TRAIN_LINE`, `instanceof Bus`/
  `Train`, `StorageFacility` increment/decrement, and `report(System.out)` only when its
  `LOGGING` flag is true; `LOGGING` is `private static boolean = false`
  (`webserver/VisualTransitSimulator.java:16`).
