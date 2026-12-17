import { describe, expect, it } from "vitest";
import { listGet } from "../../../src/model/JavaCompat.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { MISSING_CONFIG, REAL_CONFIG, SMALL_LINE, writeConfig } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { fakeSession } from "./support/session.js";

// Expected ids, positions, messages and exceptions were observed by running the Java simulator
// with deterministic passengers (docs/rpi/02-simulation/research.md §3.5, §4.5, §7).

function newSim(config = REAL_CONFIG): VisualTransitSimulator {
  return new VisualTransitSimulator(config, fakeSession());
}

function ids(sim: VisualTransitSimulator): number[] {
  return sim.getActiveVehicles().map((v) => v.getId());
}

function positions(sim: VisualTransitSimulator): [number, number][] {
  return sim
    .getActiveVehicles()
    .map((v) => [v.getPosition().getLongitude(), v.getPosition().getLatitude()]);
}

function waiting(sim: VisualTransitSimulator): number[] {
  return sim.getRoutes().flatMap((r) => r.getStops().map((s) => s.getPassengers().length));
}

function step(n: number): string {
  return "~~~~The simulation time is now at time step " + String(n) + "~~~~";
}

describe("VisualTransitSimulator normal run", () => {
  useDeterministicMode();

  it("S13 start([2, 3], 3): vehicles, positions and messages per step", () => {
    const con = captureConsole();
    const sim = newSim();
    sim.start([2, 3], 3);

    sim.update();
    expect(ids(sim)).toEqual([1000, 2000]);
    expect(positions(sim)).toEqual([
      [-93.243774, 44.972392],
      [-93.22277, 44.974769],
    ]);

    sim.update();
    expect(ids(sim)).toEqual([1000, 2000]);
    expect(positions(sim)).toEqual([
      [-93.23929376663813, 44.973003572702964],
      [-93.21487083580965, 44.97118223539062],
    ]);

    sim.update();
    expect(ids(sim)).toEqual([1000, 2000, 1001]);
    expect(sim.getActiveVehicles().map((v) => v.getPassengers().length)).toEqual([2, 2, 2]);
    expect(sim.getActiveVehicles().map((v) => v.getCurrentCO2Emission())).toEqual([8, 12, 8]);

    expect(con.log).toEqual([step(1), step(2), step(3)]);

    const before = positions(sim);
    const waitingBefore = waiting(sim);
    sim.update();
    expect(con.log).toEqual([step(1), step(2), step(3)]);
    expect(ids(sim)).toEqual([1000, 2000, 1001]);
    expect(positions(sim)).toEqual(before);
    expect(waiting(sim)).toEqual(waitingBefore);
    // Stop counts after 3 steps, as observed in Java's getRoutes reply.
    expect(waitingBefore).toEqual([
      1, 1, 0, 0, 0, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 3, 0, 3, 1, 0, 6, 3, 0,
    ]);
  });

  it("S53 update() updates the active vehicles from last to first", () => {
    // Java VisualTransitSimulator.update (VisualTransitSimulator.java:123):
    // for (int i = activeVehicles.size() - 1; i >= 0; i--). Vehicles as in S13 after step 3.
    captureConsole();
    const sim = newSim();
    sim.start([2, 3], 10);
    sim.update();
    sim.update();
    sim.update();
    expect(ids(sim)).toEqual([1000, 2000, 1001]);

    const order: number[] = [];
    for (const vehicle of sim.getActiveVehicles()) {
      const update = vehicle.update.bind(vehicle);
      vehicle.update = () => {
        order.push(vehicle.getId());
        update();
      };
    }
    sim.update(); // 4
    expect(order).toEqual([1001, 2000, 1000]);
  });
});

describe("VisualTransitSimulator strange input", () => {
  useDeterministicMode();

  it("S14 update before start does nothing; start then begins at step 1", () => {
    const con = captureConsole();
    const sim = newSim();
    sim.update();
    sim.update();
    expect(con.log).toEqual([]);
    expect(ids(sim)).toEqual([]);
    expect(waiting(sim).every((n) => n === 0)).toBe(true);
    sim.start([1, 1], 2);
    sim.update();
    expect(con.log).toEqual([step(1)]);
    expect(ids(sim)).toEqual([1000, 2000]);
  });

  it("S15 pause before start is kept by start; a paused update uses no step", () => {
    const con = captureConsole();
    const sim = newSim();
    sim.togglePause();
    sim.start([1, 1], 3);
    sim.update();
    expect(con.log).toEqual([]);
    expect(ids(sim)).toEqual([]);
    sim.togglePause();
    sim.update();
    expect(con.log).toEqual([step(1)]);
    expect(ids(sim)).toEqual([1000, 2000]);
    sim.togglePause();
    sim.update();
    sim.togglePause();
    sim.update();
    expect(con.log).toEqual([step(1), step(2)]);
    sim.update();
    sim.update();
    sim.update();
    expect(con.log).toEqual([step(1), step(2), step(3)]);
    expect(ids(sim)).toEqual([1000, 2000, 1001, 2001, 1002]);
  });

  it("S16 timings [0, 2]: 0 means every step; storage limits buses to 5, trains to 2", () => {
    const sim = newSim();
    sim.start([0, 2], 8);
    const perStep: number[][] = [];
    for (let i = 0; i < 8; i++) {
      sim.update();
      perStep.push(ids(sim));
    }
    const five = [1000, 2000, 1001, 1002, 2001, 1003, 1004];
    expect(perStep).toEqual([
      [1000, 2000],
      [1000, 2000, 1001],
      [1000, 2000, 1001, 1002, 2001],
      [1000, 2000, 1001, 1002, 2001, 1003],
      five,
      five,
      five,
      five,
    ]);
  });

  it("S17 start twice: zeros are inserted in front, step 3 throws before vehicles move", () => {
    const con = captureConsole();
    const sim = newSim();
    sim.start([3, 3], 10);
    sim.update();
    expect(ids(sim)).toEqual([1000, 2000]);
    sim.start([3, 3], 10);
    sim.update();
    expect(ids(sim)).toEqual([1000, 2000, 1001, 2001]);
    sim.update();
    expect(ids(sim)).toEqual([1000, 2000, 1001, 2001]);

    const before = positions(sim);
    const waitingBefore = waiting(sim);
    expect(() => {
      sim.update();
    }).toThrow("Index 4 out of bounds for length 4");
    expect(con.log).toEqual([step(1), step(1), step(2), step(3)]);
    expect(ids(sim)).toEqual([1000, 2000, 1001, 2001]);
    expect(positions(sim)).toEqual(before);
    expect(waiting(sim)).toEqual(waitingBefore);

    expect(() => {
      sim.update();
    }).toThrow("Index 4 out of bounds for length 4");
    expect(ids(sim)).toEqual([1000, 2000, 1001, 2001, 1002]);
    expect(positions(sim).slice(0, 4)).toEqual(before);
    expect(() => {
      sim.update();
    }).toThrow("Index 4 out of bounds for length 4");
    expect(ids(sim)).toEqual([1000, 2000, 1001, 2001, 1002]);
    expect(con.log).toEqual([step(1), step(1), step(2), step(3), step(4), step(5)]);
  });

  it("S18 more timings than lines: every step throws, vehicles never move", () => {
    const con = captureConsole();
    const sim = newSim();
    sim.start([1, 1, 1], 10);
    const perStep: number[][] = [];
    for (let i = 0; i < 8; i++) {
      expect(() => {
        sim.update();
      }).toThrow("Index 4 out of bounds for length 4");
      perStep.push(ids(sim));
    }
    const all = [1000, 2000, 1001, 2001, 1002, 1003, 1004];
    expect(perStep).toEqual([
      [1000, 2000],
      [1000, 2000, 1001, 2001],
      [1000, 2000, 1001, 2001, 1002],
      [1000, 2000, 1001, 2001, 1002, 1003],
      all,
      all,
      all,
      all,
    ]);
    const bus: [number, number] = [-93.243774, 44.972392];
    const train: [number, number] = [-93.22277, 44.974769];
    expect(positions(sim)).toEqual([bus, train, bus, train, bus, bus, bus]);
    expect(sim.getActiveVehicles().every((v) => v.getPassengers().length === 0)).toBe(true);
    expect(waiting(sim).every((n) => n === 0)).toBe(true);
    expect(con.log).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(step));
  });

  it("S19 fewer timings than lines, and no timings", () => {
    const few = newSim();
    few.start([1], 3);
    few.update();
    few.update();
    few.update();
    expect(ids(few)).toEqual([1000, 1001, 1002]);

    const none = newSim();
    none.start([], 2);
    none.update();
    expect(ids(none)).toEqual([]);
    expect(listGet(listGet(none.getRoutes(), 0).getStops(), 0).getPassengers()).toHaveLength(1);
  });
});

describe("VisualTransitSimulator with small configs", () => {
  useDeterministicMode();

  it("S20a unknown line type: no vehicles, no error", () => {
    const sim = newSim(writeConfig(SMALL_LINE.replace("BUS_LINE", "TRAM_LINE")));
    sim.start([1], 2);
    sim.update();
    sim.update();
    expect(ids(sim)).toEqual([]);
  });

  it("S20b no routes (missing file): routes.get(0) throws", () => {
    captureConsole();
    const sim = newSim(MISSING_CONFIG);
    sim.start([1], 2);
    expect(() => {
      sim.update();
    }).toThrow("Index 0 out of bounds for length 0");
  });

  it("S20c one route without a line: the unused routes.get(2 * i + 1) throws", () => {
    captureConsole();
    const sim = newSim(
      writeConfig(
        "LINE_START, BUS_LINE, L1\nROUTE_START, R1\nSTOP, A, 1, 2, 0\nROUTE_END\nLINE_END\n",
      ),
    );
    sim.start([1], 2);
    expect(() => {
      sim.update();
    }).toThrow("Index 1 out of bounds for length 1");
  });

  it("S20d no storage section: buses are not limited", () => {
    const sim = newSim(writeConfig(SMALL_LINE));
    sim.start([1], 7);
    for (let i = 0; i < 7; i++) {
      sim.update();
    }
    expect(ids(sim)).toEqual([1000, 1001, 1002, 1003, 1004, 1005, 1006]);
  });

  it("S21 a completed vehicle leaves the list and returns to storage", () => {
    // All four stops at the same place: the trip takes 4 steps. One bus in storage.
    const text = [
      "LINE_START, BUS_LINE, L1",
      "ROUTE_START, R1",
      "STOP, A, 1, 2, 0",
      "STOP, B, 1, 2, 0",
      "ROUTE_END",
      "ROUTE_START, R2",
      "STOP, C, 1, 2, 0",
      "STOP, D, 1, 2, 0",
      "ROUTE_END",
      "LINE_END",
      "STORAGE_FACILITY_START",
      "BUSES, 1",
      "TRAINS, 0",
    ].join("\n");
    const sim = newSim(writeConfig(text));
    sim.start([1], 10);
    const perStep: number[][] = [];
    for (let i = 0; i < 10; i++) {
      sim.update();
      perStep.push(ids(sim));
    }
    expect(perStep).toEqual([
      [1000],
      [1000],
      [1000],
      [],
      [1001],
      [1001],
      [1001],
      [],
      [1002],
      [1002],
    ]);
  });

  it("S22 findLineBasedOnRoute throws for a route that is in no line", () => {
    const text = SMALL_LINE + "\nROUTE_START, R3\nSTOP, E, 1, 2, 0\nSTOP, F, 1, 3, 0\nROUTE_END\n";
    const sim = newSim(writeConfig(text));
    expect(sim.findLineBasedOnRoute(listGet(sim.getRoutes(), 1)).getId()).toBe(10000);
    expect(() => sim.findLineBasedOnRoute(listGet(sim.getRoutes(), 2))).toThrow(
      "Could not find the line of the route",
    );
  });

  it("S35 timing -2147483648 wraps to 2147483647 like Java int: one bus only", () => {
    // Observed in Java: start [-2147483648], 3 steps → only bus 1000 is created.
    captureConsole();
    const sim = newSim();
    sim.start([-2147483648], 3);
    sim.update();
    sim.update();
    sim.update();
    expect(ids(sim)).toEqual([1000]);
  });
});
