import { describe, expect, it } from "vitest";
import { GetVehiclesCommand } from "../../../src/simulation/GetVehiclesCommand.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG, writeConfig } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import {
  VEHICLES_AFTER_TOO_MANY_TIMINGS,
  VEHICLES_BEFORE_START,
  VEHICLES_STEP_1,
  VEHICLES_STEP_2,
  VEHICLES_STEP_3,
  VEHICLES_STEP_4,
} from "./support/observed.js";
import { fakeSession } from "./support/session.js";

// Expected strings were observed by running the Java GetVehiclesCommand (research §4.5, §7).

describe("GetVehiclesCommand", () => {
  useDeterministicMode();

  it("S28 start([2, 3], 3): the reply before start and after each step", () => {
    captureConsole();
    const session = fakeSession();
    const sim = new VisualTransitSimulator(REAL_CONFIG, session);
    const command = new GetVehiclesCommand(sim);
    command.execute(session);
    sim.start([2, 3], 3);
    for (let i = 0; i < 4; i++) {
      sim.update();
      command.execute(session);
    }
    expect(session.sent).toEqual([
      VEHICLES_BEFORE_START,
      VEHICLES_STEP_1,
      VEHICLES_STEP_2,
      VEHICLES_STEP_3,
      VEHICLES_STEP_4,
    ]);
    // A 4th update is past numTimeSteps: the reply does not change.
    expect(VEHICLES_STEP_4).toBe(VEHICLES_STEP_3);
  });

  it("S29 start([1, 1, 1], 8): every update throws; 7 vehicles at their first stop", () => {
    captureConsole();
    const session = fakeSession();
    const sim = new VisualTransitSimulator(REAL_CONFIG, session);
    sim.start([1, 1, 1], 8);
    for (let i = 0; i < 8; i++) {
      expect(() => {
        sim.update();
      }).toThrow("Index 4 out of bounds for length 4");
    }
    new GetVehiclesCommand(sim).execute(session);
    expect(session.sent).toEqual([VEHICLES_AFTER_TOO_MANY_TIMINGS]);
  });

  it("whole-number position is sent as doubles", () => {
    captureConsole();
    const session = fakeSession();
    const config = writeConfig(
      [
        "LINE_START, BUS_LINE, L1",
        "ROUTE_START, R1",
        "STOP, A, 1, 0, 0",
        "STOP, B, -2, 0.5, 0",
        "ROUTE_END",
        "ROUTE_START, R2",
        "STOP, C, 1, 3, 0",
        "ROUTE_END",
        "LINE_END",
      ].join("\n"),
    );
    const sim = new VisualTransitSimulator(config, session);
    sim.start([1], 1);
    sim.update();
    new GetVehiclesCommand(sim).execute(session);
    expect(session.sent).toEqual([
      '{"command":"updateVehicles","vehicles":[{"id":1000,"numPassengers":0,"capacity":60,' +
        '"type":"BUS_VEHICLE","co2":4,"position":{"longitude":0.0,"latitude":1.0}}]}',
    ]);
  });
});
