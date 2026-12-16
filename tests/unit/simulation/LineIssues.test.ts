import { describe, expect, it } from "vitest";
import { listGet } from "../../../src/model/JavaCompat.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { fakeSession } from "./support/session.js";

const sim = (): VisualTransitSimulator => {
  captureConsole();
  return new VisualTransitSimulator(REAL_CONFIG, fakeSession());
};

// Default configuration, a vehicle every 5 time units: buses 1000–1004 enter service at 1, 6, 11,
// 16 and 21, and then the storage facility has no bus left. After update 23, buses 1002 and 1003
// are between two stops; trains 2003 and 2004 are in service.
describe("line issues", () => {
  useDeterministicMode();
  type Place = [id: number, longitude: number, latitude: number];
  const places = (s: VisualTransitSimulator): Place[] =>
    s
      .getActiveVehicles()
      .map((v) => [v.getId(), v.getPosition().getLongitude(), v.getPosition().getLatitude()]);
  const buses = (s: VisualTransitSimulator): Place[] => places(s).filter(([id]) => id < 2000);
  const trains = (s: VisualTransitSimulator): Place[] => places(s).filter(([id]) => id >= 2000);
  const place = (s: VisualTransitSimulator, id: number): Place | undefined =>
    places(s).find((p) => p[0] === id);
  const run = (s: VisualTransitSimulator, updates: number): void => {
    for (let i = 0; i < updates; i++) s.update();
  };
  /** A started simulator after `updates` updates. */
  const started = (
    updates: number,
    timings = [5, 5],
    numTimeSteps = 60,
  ): VisualTransitSimulator => {
    const s = sim();
    s.start(timings, numTimeSteps);
    run(s, updates);
    return s;
  };
  /** Each of the next `updates` updates leaves the vehicles picked by `pick` where they are. */
  const expectStanding = (
    s: VisualTransitSimulator,
    pick: (s: VisualTransitSimulator) => Place[],
    first: number,
    last: number,
  ): void => {
    const before = pick(s);
    for (let t = first; t <= last; t++) {
      s.update();
      expect(pick(s).slice(0, before.length), `after update ${String(t)}`).toEqual(before);
    }
  };
  const BLEGEN_HALL = [-93.243774, 44.972392]; // stop 100, the first stop of the bus line
  const peopleAtStop100 = (s: VisualTransitSimulator): number =>
    s.getRoutes()[0]?.getStops()[0]?.getPassengers().length ?? NaN;
  const passengersOf = (s: VisualTransitSimulator, id: number): number | undefined =>
    s
      .getActiveVehicles()
      .find((v) => v.getId() === id)
      ?.getPassengers().length;

  it("an issue at 23 stops the buses in the updates 24–33; they move again at 34", () => {
    const s = started(23);
    const twin = started(23);
    s.createLineIssue("10000");
    const at23 = buses(s);
    expect(at23.map(([id]) => id)).toEqual([1000, 1001, 1002, 1003, 1004]);
    expectStanding(s, buses, 24, 33);
    s.update(); // 34
    twin.update(); // 24
    expect(place(s, 1002)).not.toEqual(at23[2]);
    expect(buses(s)).toEqual(buses(twin));
  });

  it("createLineIssue before start has no effect", () => {
    const s = sim();
    const twin = sim();
    s.createLineIssue("10000");
    for (const each of [s, twin]) {
      each.start([5, 5], 60);
      run(each, 3);
    }
    expect(place(s, 1000)).toEqual([1000, -93.235071, 44.97358]); // at stop 101
    expect(places(s)).toEqual(places(twin));
  });

  it("an id of no line is ignored", () => {
    const s = started(2);
    const twin = started(2);
    expect(() => {
      s.createLineIssue("99999");
      s.createLineIssue("abc");
      s.createLineIssue("");
    }).not.toThrow();
    for (let t = 3; t <= 13; t++) {
      s.update();
      twin.update();
      expect(places(s), `after update ${String(t)}`).toEqual(places(twin));
    }
  });

  it("paused updates are not counted: 3 of the 10 before the pause, 7 after it", () => {
    const s = started(23);
    s.createLineIssue("10000");
    const at23 = buses(s);
    expectStanding(s, buses, 24, 26);
    s.togglePause();
    run(s, 5);
    s.togglePause();
    expectStanding(s, buses, 27, 33);
    s.update(); // 34
    expect(place(s, 1002)).not.toEqual(at23[2]);
  });

  it("an issue created during a pause stops the first 10 updates after the resume", () => {
    const s = started(23);
    const at23 = buses(s);
    s.togglePause();
    s.createLineIssue("10000");
    run(s, 3);
    s.togglePause();
    expectStanding(s, buses, 24, 33);
    s.update(); // 34
    expect(place(s, 1002)).not.toEqual(at23[2]);
  });

  it("an issue created after start and before the first update stops the updates 1–10", () => {
    const s = started(0);
    s.createLineIssue("10000");
    for (let t = 1; t <= 10; t++) {
      s.update();
      const expected =
        t < 6
          ? [[1000, ...BLEGEN_HALL]]
          : [
              [1000, ...BLEGEN_HALL],
              [1001, ...BLEGEN_HALL],
            ];
      expect(buses(s), `after update ${String(t)}`).toEqual(expected);
    }
  });

  it("two lines with an issue each count their own 10 updates", () => {
    const s = started(20);
    s.createLineIssue("10000");
    const busesAt20 = buses(s);
    expect(busesAt20.map(([id]) => id)).toEqual([1000, 1001, 1002, 1003]);
    expectStanding(s, buses, 21, 23);
    s.createLineIssue("10001");
    const trainsAt23 = trains(s);
    expect(trainsAt23.map(([id]) => id)).toEqual([2003, 2004]);
    expectStanding(s, (x) => [...buses(x).slice(0, 4), ...trains(x)], 24, 30);
    expectStanding(s, trains, 31, 33);
    expect(place(s, 1001)).not.toEqual(busesAt20[1]); // the buses moved again at 31
    s.update(); // 34
    expect(place(s, 2004)).not.toEqual(trainsAt23[1]);
  });

  it("an issue does not make the simulation longer", () => {
    const s = started(23, [5, 5], 30);
    const twin = started(23, [5, 5], 30);
    s.createLineIssue("10000");
    expectStanding(s, buses, 24, 30);
    run(twin, 7);
    for (const each of [s, twin]) {
      expectStanding(each, places, 31, 35); // past the last time unit: nothing changes
    }
  });

  it("createLineIssue after the last time unit changes nothing", () => {
    const s = started(32, [5, 5], 30);
    const at30 = places(s);
    expect(() => {
      s.createLineIssue("10000");
    }).not.toThrow();
    run(s, 3);
    expect(places(s)).toEqual(at30);
  });

  it("the trains are not affected by an issue on the bus line", () => {
    const s = started(23);
    const twin = started(23);
    s.createLineIssue("10000");
    for (let t = 24; t <= 34; t++) {
      s.update();
      twin.update();
      expect(trains(s), `after update ${String(t)}`).toEqual(trains(twin));
    }
    expect(trains(s).map(([id]) => id)).toEqual([2005, 2006]);
  });

  it("the stops keep getting passengers: one more at stop 100 in every update", () => {
    const s = started(23);
    s.createLineIssue("10000");
    const waiting: number[] = [];
    for (let t = 24; t <= 33; t++) {
      s.update();
      waiting.push(peopleAtStop100(s));
    }
    // bus 1004 took everybody at 21; 3 people after 23
    expect(waiting).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });

  it("every stop of both lines keeps getting its passengers during the issue", () => {
    const s = started(23);
    const twin = started(23);
    s.createLineIssue("10000");
    const people = (x: VisualTransitSimulator, route: number): number[] =>
      listGet(x.getRoutes(), route)
        .getStops()
        .map((stop) => stop.getPassengers().length);
    let before = [people(s, 0), people(s, 1)];
    for (let t = 24; t <= 33; t++) {
      s.update();
      twin.update();
      const now = [people(s, 0), people(s, 1)];
      const gained = now.map((route, i) => route.map((n, j) => n - (before[i]?.[j] ?? NaN)));
      // bus line: no bus loads, so a stop gains what deterministic mode gives it per update
      expect(gained, `gained in update ${String(t)}`).toEqual([
        [1, 1, 0, 0, 0, 0, 0, 0],
        [2, 0, 0, 0, 0, 0, 0, 1, 0],
      ]);
      // train line: the same people wait as without the issue
      expect([people(s, 2), people(s, 3)], `after update ${String(t)}`).toEqual([
        people(twin, 2),
        people(twin, 3),
      ]);
      before = now;
    }
    expect([people(s, 2).length, people(s, 3).length]).toEqual([3, 3]);
  });

  it("a bus that enters service during the issue waits empty at its first stop", () => {
    const s = started(23, [10, 10]); // buses enter service at 1, 11, 21 and 31
    s.createLineIssue("10000");
    run(s, 7);
    expect(place(s, 1003)).toBeUndefined(); // after update 30
    for (let t = 31; t <= 33; t++) {
      s.update();
      expect(place(s, 1003), `after update ${String(t)}`).toEqual([1003, ...BLEGEN_HALL]);
      expect(passengersOf(s, 1003), `after update ${String(t)}`).toBe(0);
    }
    expect(peopleAtStop100(s)).toBe(13);
    s.update(); // 34: the line moves again, bus 1003 serves its first stop
    expect(place(s, 1003)).toEqual([1003, ...BLEGEN_HALL]);
    expect(passengersOf(s, 1003)).toBe(13);
    s.update(); // 35
    expect(place(s, 1003)).not.toEqual([1003, ...BLEGEN_HALL]);
  });

  it("several buses at the first stop when the issue ends: the newest takes the people", () => {
    const s = started(0);
    s.createLineIssue("10000");
    run(s, 10);
    expect(peopleAtStop100(s)).toBe(10);
    s.update(); // 11: bus 1002 enters service and is updated first
    expect(buses(s)).toEqual([
      [1000, ...BLEGEN_HALL],
      [1001, ...BLEGEN_HALL],
      [1002, ...BLEGEN_HALL],
    ]);
    expect([1000, 1001, 1002].map((id) => passengersOf(s, id))).toEqual([0, 0, 10]);
  });

  it("a second createLineIssue at 28 moves the end of the issue from 33 to 38", () => {
    const s = started(23);
    s.createLineIssue("10000");
    const at23 = buses(s);
    expectStanding(s, buses, 24, 28);
    s.createLineIssue("10000");
    expectStanding(s, buses, 29, 38);
    s.update(); // 39
    expect(place(s, 1002)).not.toEqual(at23[2]);
  });

  it("createLineIssue after an issue has ended stops the line for 10 updates again", () => {
    const s = started(23);
    s.createLineIssue("10000");
    run(s, 5);
    s.createLineIssue("10000"); // at 28: the issue ends with update 38
    run(s, 12);
    s.createLineIssue("10000"); // at 40: bus 1002 is between two stops again
    const at40 = buses(s);
    expectStanding(s, buses, 41, 50);
    s.update(); // 51
    expect(place(s, 1002)).not.toEqual(at40[2]);
  });
});
