import { describe, expect, it } from "vitest";
import { Bus } from "../../../src/model/Bus.js";
import { PassengerFactory } from "../../../src/model/PassengerFactory.js";
import type { Vehicle } from "../../../src/model/Vehicle.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { fakeSession } from "./support/session.js";

const ids = (s: VisualTransitSimulator): number[] => s.getActiveVehicles().map((v) => v.getId());

// Default configuration, a vehicle every 5 time units: bus 1000 and train 2000 enter service at
// time unit 1, bus 1001 and train 2001 at 6. At time unit 1 nobody waits at a stop yet, so both
// vehicles are empty. Train 2000 completes its trip in time unit 10.
describe("observed vehicle", () => {
  useDeterministicMode();
  type Capture = ReturnType<typeof fakeSession>;
  const BUS_1000_AT_1 =
    "1000\n-----------------------------\n* Type: BUS\n* Position: (-93.243774,44.972392)\n* Passengers: 0\n* CO2: 4";
  const TRAIN_2000_AT_1 =
    "2000\n-----------------------------\n* Type: TRAIN\n* Position: (-93.22277,44.974769)\n* Passengers: 0\n* CO2: 6";

  /** A started simulator after `updates` updates, and its session. */
  function started(
    updates: number,
    numTimeSteps = 60,
  ): { s: VisualTransitSimulator; session: Capture } {
    captureConsole();
    const session = fakeSession();
    const s = new VisualTransitSimulator(REAL_CONFIG, session);
    s.start([5, 5], numTimeSteps);
    for (let i = 0; i < updates; i++) s.update();
    return { s, session };
  }
  const observed = (text: string): string => JSON.stringify({ command: "observedVehicle", text });
  const find = (s: VisualTransitSimulator, id: number): Vehicle => {
    const vehicle = s.getActiveVehicles().find((v) => v.getId() === id);
    if (!vehicle) throw new Error(`vehicle ${String(id)} is not active`);
    return vehicle;
  };
  /** The six lines of a vehicle; `co2` holds the values the test collected, newest first. */
  const textOf = (vehicle: Vehicle, co2: number[]): string =>
    [
      String(vehicle.getId()),
      "-----------------------------",
      `* Type: ${vehicle instanceof Bus ? "BUS" : "TRAIN"}`,
      `* Position: (${String(vehicle.getPosition().getLongitude())},${String(vehicle.getPosition().getLatitude())})`,
      `* Passengers: ${String(vehicle.getPassengers().length)}`,
      `* CO2: ${co2.join(", ")}`,
    ].join("\n");
  /** Runs one update and puts the CO2 of the vehicle at the front of `co2` (at most five). */
  const updateAndCollect = (s: VisualTransitSimulator, id: number, co2: number[]): void => {
    s.update();
    co2.unshift(find(s, id).getCurrentCO2Emission());
    co2.length = Math.min(co2.length, 5);
  };

  it("registerVehicle sends the six lines of the bus at once, command before text", () => {
    const { s, session } = started(1);
    s.registerVehicle("1000");
    expect(session.sent).toEqual([
      '{"command":"observedVehicle","text":"1000\\n-----------------------------\\n* Type: BUS\\n* Position: (-93.243774,44.972392)\\n* Passengers: 0\\n* CO2: 4"}',
    ]);
  });

  it("registering the train sends its text; registering it again sends the text again", () => {
    const { s, session } = started(1);
    s.registerVehicle("1000");
    s.registerVehicle("2000");
    expect(session.sent).toEqual([observed(BUS_1000_AT_1), observed(TRAIN_2000_AT_1)]);
    s.registerVehicle("2000");
    expect(session.sent).toHaveLength(3);
    expect(session.sent[2]).toBe(observed(TRAIN_2000_AT_1));
  });

  it("an id of no active vehicle sends nothing", () => {
    const { s, session } = started(1);
    expect(() => {
      for (const id of ["99999", "abc", "", " 1000"]) s.registerVehicle(id);
    }).not.toThrow();
    expect(session.sent).toEqual([]);
  });

  it("before start, and before the first update, there is no vehicle: nothing is sent", () => {
    captureConsole();
    const session = fakeSession();
    const s = new VisualTransitSimulator(REAL_CONFIG, session);
    s.registerVehicle("1000");
    s.start([5, 5], 60);
    s.registerVehicle("1000");
    expect(session.sent).toEqual([]);
  });

  it("while paused the text is sent at once", () => {
    const { s, session } = started(1);
    s.togglePause();
    s.registerVehicle("1000");
    expect(session.sent).toEqual([observed(BUS_1000_AT_1)]);
  });

  it("after the last time unit the text is still sent", () => {
    const { s, session } = started(0, 3);
    const co2: number[] = [];
    for (let t = 1; t <= 3; t++) updateAndCollect(s, 2000, co2);
    s.update(); // 4 and 5 are past the end
    s.update();
    s.registerVehicle("2000");
    expect(session.sent).toEqual([observed(textOf(find(s, 2000), co2))]);
    expect(co2).toHaveLength(3);
  });

  it("every active vehicle has one value per time unit in service, at most five", () => {
    const { s } = started(0);
    const timeUnits = new Map<number, number>();
    for (let t = 1; t <= 12; t++) {
      s.update();
      for (const vehicle of s.getActiveVehicles()) {
        const inService = (timeUnits.get(vehicle.getId()) ?? 0) + 1;
        timeUnits.set(vehicle.getId(), inService);
        const history = vehicle.getCO2History();
        expect(
          history,
          `vehicle ${String(vehicle.getId())} after update ${String(t)}`,
        ).toHaveLength(Math.min(inService, 5));
        expect(history[0]).toBe(vehicle.getCurrentCO2Emission());
      }
    }
    expect(timeUnits.get(1000)).toBe(12);
    expect(timeUnits.get(2000)).toBe(9); // left in time unit 10
    expect(timeUnits.get(2002)).toBe(2); // entered service in time unit 11
  });

  it("the active vehicles are in the order in which they entered service, the bus line first", () => {
    const { s } = started(6);
    expect(ids(s)).toEqual([1000, 2000, 1001, 2001]);
  });

  it("the text goes to the session of the simulator that was asked", () => {
    const first = started(1);
    const second = started(1);
    first.s.registerVehicle("1000");
    expect(first.session.sent).toEqual([observed(BUS_1000_AT_1)]);
    expect(second.session.sent).toEqual([]);
  });

  it("after every update that runs, one message with the text of that time unit", () => {
    const { s, session } = started(0);
    const co2: number[] = [];
    updateAndCollect(s, 1000, co2);
    s.registerVehicle("1000");
    const texts = [BUS_1000_AT_1];
    for (let t = 2; t <= 9; t++) {
      updateAndCollect(s, 1000, co2);
      texts.push(textOf(find(s, 1000), co2));
      expect(session.sent, `after update ${String(t)}`).toEqual(texts.map(observed));
    }
    const positionLine = (text: string | undefined): string | undefined => text?.split("\n")[3];
    expect(positionLine(texts[1])).not.toBe(positionLine(texts[0])); // the bus moved in update 2
    const co2Values = texts.map((text) => text.split("\n")[5]?.split(", ").length);
    expect(co2Values).toEqual([1, 2, 3, 4, 5, 5, 5, 5, 5]);
  });

  it("a paused update sends nothing; after the resume the next update sends one message", () => {
    const { s, session } = started(1);
    s.registerVehicle("1000");
    s.togglePause();
    s.update();
    s.update();
    expect(session.sent).toHaveLength(1);
    s.togglePause();
    s.update();
    expect(session.sent).toHaveLength(2);
  });

  it("updates after the last time unit send nothing", () => {
    const { s, session } = started(1, 3);
    s.registerVehicle("1000");
    s.update(); // 2
    s.update(); // 3, the last time unit
    expect(session.sent).toHaveLength(3);
    s.update();
    s.update();
    expect(session.sent).toHaveLength(3);
  });

  it("a simulator that observes nothing sends nothing", () => {
    const { session } = started(12);
    expect(session.sent).toEqual([]);
  });

  it("a bus that is stopped by a line issue gets one more CO2 value in every time unit", () => {
    const { s, session } = started(0);
    s.createLineIssue("10000");
    s.update();
    s.registerVehicle("1000");
    for (let t = 2; t <= 6; t++) s.update();
    const standing = (id: number, co2: string): string =>
      observed(
        `${String(id)}\n-----------------------------\n* Type: BUS\n* Position: (-93.243774,44.972392)\n* Passengers: 0\n* CO2: ${co2}`,
      );
    expect(session.sent).toEqual([
      standing(1000, "4"),
      standing(1000, "4, 4"),
      standing(1000, "4, 4, 4"),
      standing(1000, "4, 4, 4, 4"),
      standing(1000, "4, 4, 4, 4, 4"),
      standing(1000, "4, 4, 4, 4, 4"),
    ]);
    // bus 1001 entered service in time unit 6, during the issue
    s.registerVehicle("1001");
    s.update();
    expect(session.sent.slice(6)).toEqual([standing(1001, "4"), standing(1001, "4, 4")]);
  });

  it("observing a vehicle does not change the simulation", () => {
    const { s, session } = started(0);
    const { s: twin, session: twinSession } = started(0);
    const places = (x: VisualTransitSimulator): number[][] =>
      x
        .getActiveVehicles()
        .map((v) => [v.getId(), v.getPosition().getLongitude(), v.getPosition().getLatitude()]);
    for (let t = 1; t <= 30; t++) {
      s.update();
      twin.update();
      if (t === 1) s.registerVehicle("1000");
      if (t === 20) s.registerVehicle("2003");
      expect(places(s), `after update ${String(t)}`).toEqual(places(twin));
    }
    expect(ids(s)).toEqual([1000, 1001, 1002, 1003, 1004, 2005]);
    // both requests were answered: train 2003 was in service at time unit 20
    expect(session.sent.filter((message) => message.includes('"2003\\n'))).not.toEqual([]);
    const waiting = (x: VisualTransitSimulator): number[][] =>
      x.getRoutes().map((route) => route.getStops().map((stop) => stop.getPassengers().length));
    expect(waiting(s)).toEqual(waiting(twin));
    expect(twinSession.sent).toEqual([]);
  });

  // The two simulators above share the counters of PassengerFactory, so their passengers differ.
  // Here one run follows the other, and the counters start at 0 for both.
  it("observing a vehicle changes neither the passengers nor the CO2 of any vehicle", () => {
    /** After each of 30 updates: every vehicle and the people at every stop. */
    const run = (observe: boolean): unknown[] => {
      PassengerFactory.DETERMINISTIC_NAMES_COUNT = 0;
      PassengerFactory.DETERMINISTIC_DESTINATION_COUNT = 0;
      const { s, session } = started(0);
      const states: unknown[] = [];
      for (let t = 1; t <= 30; t++) {
        s.update();
        if (observe && t === 1) s.registerVehicle("1000");
        if (observe && t === 20) s.registerVehicle("2003");
        states.push({
          vehicles: s.getActiveVehicles().map((v) => ({
            id: v.getId(),
            longitude: v.getPosition().getLongitude(),
            latitude: v.getPosition().getLatitude(),
            passengers: v.getPassengers().length,
            co2: v.getCO2History(),
          })),
          waiting: s
            .getRoutes()
            .map((route) => route.getStops().map((stop) => stop.getPassengers().length)),
        });
      }
      // bus 1000: its text at 1 and after 2–20. Train 2003: at 20, after 21–24, the empty text at 25
      expect(session.sent).toHaveLength(observe ? 26 : 0);
      return states;
    };
    const observing = run(true);
    expect(observing).toEqual(run(false));
    // the runs are worth comparing: vehicles carried passengers
    expect(JSON.stringify(observing[29])).toMatch(/"passengers":[1-9]/);
  });

  it("when the observed train leaves, one empty text is sent and nothing is observed", () => {
    const { s, session } = started(0);
    const co2: number[] = [];
    updateAndCollect(s, 2000, co2);
    s.registerVehicle("2000");
    const messages = [observed(TRAIN_2000_AT_1)];
    for (let t = 2; t <= 9; t++) {
      updateAndCollect(s, 2000, co2);
      messages.push(observed(textOf(find(s, 2000), co2)));
    }
    expect(session.sent).toEqual(messages);
    s.update(); // 10: train 2000 completes its trip
    expect(ids(s)).not.toContain(2000);
    expect(session.sent.slice(9)).toEqual(['{"command":"observedVehicle","text":""}']);
    s.update(); // 11
    expect(session.sent).toHaveLength(10);

    // the train is gone: a request for it is ignored; another vehicle can be observed
    s.registerVehicle("2000");
    expect(session.sent).toHaveLength(10);
    s.registerVehicle("1000");
    s.update(); // 12
    expect(session.sent).toHaveLength(12);
    expect(session.sent.slice(10).every((message) => message.includes('"1000\\n'))).toBe(true);
  });

  it("registering another vehicle replaces the observed one", () => {
    const { s, session } = started(1);
    s.registerVehicle("1000");
    s.registerVehicle("2000");
    for (let i = 0; i < 3; i++) s.update();
    expect(session.sent).toHaveLength(5);
    expect(session.sent.slice(2).every((message) => message.includes('"2000\\n'))).toBe(true);
  });

  it("an id of no active vehicle keeps the vehicle observed so far", () => {
    const { s, session } = started(1);
    s.registerVehicle("2000");
    for (const id of ["99999", "abc", ""]) s.registerVehicle(id);
    expect(session.sent).toHaveLength(1);
    s.update();
    expect(session.sent).toHaveLength(2);
    expect(session.sent[1]?.includes('"2000\\n')).toBe(true);
  });

  it("registering the observed vehicle again: still one message per update", () => {
    const { s, session } = started(1);
    s.registerVehicle("2000");
    s.registerVehicle("2000");
    s.update();
    expect(session.sent).toHaveLength(3);
  });

  it("each session gets only the texts of its own vehicle", () => {
    const first = started(1);
    const second = started(1);
    first.s.registerVehicle("1000");
    second.s.registerVehicle("2000");
    for (let i = 0; i < 4; i++) {
      first.s.update();
      second.s.update();
    }
    expect(first.session.sent).toHaveLength(5);
    expect(second.session.sent).toHaveLength(5);
    expect(first.session.sent.every((message) => message.includes('"1000\\n'))).toBe(true);
    expect(second.session.sent.every((message) => message.includes('"2000\\n'))).toBe(true);
  });
});
