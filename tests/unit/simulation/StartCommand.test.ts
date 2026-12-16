import { describe, expect, it } from "vitest";
import { GetVehiclesCommand } from "../../../src/simulation/GetVehiclesCommand.js";
import { StartCommand } from "../../../src/simulation/StartCommand.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { VEHICLES_STEP_1, VEHICLES_STEP_2, VEHICLES_STEP_3 } from "./support/observed.js";
import { fakeSession } from "./support/session.js";

// Expected lines and exceptions were observed by running the Java StartCommand (research §4.6, §7).

function step(n: number): string {
  return "~~~~The simulation time is now at time step " + String(n) + "~~~~";
}

function setup(): {
  con: { log: string[] };
  session: ReturnType<typeof fakeSession>;
  sim: VisualTransitSimulator;
  start: StartCommand;
} {
  const con = captureConsole();
  const session = fakeSession();
  const sim = new VisualTransitSimulator(REAL_CONFIG, session);
  return { con, session, sim, start: new StartCommand(sim) };
}

describe("StartCommand", () => {
  useDeterministicMode();

  it("S30 the browser's start message: four lines, then the S13 run; nothing sent", () => {
    const { con, session, sim, start } = setup();
    start.execute(session, { command: "start", numTimeSteps: 3, timeBetweenVehicles: [2, 3] });
    expect(con.log).toEqual([
      "Time between vehicles for route  0: 2",
      "Time between vehicles for route  1: 3",
      "Number of time steps for simulation is: 3",
      "Starting simulation",
    ]);
    expect(session.sent).toEqual([]);

    const vehicles = fakeSession();
    for (let i = 0; i < 4; i++) {
      sim.update();
      new GetVehiclesCommand(sim).execute(vehicles);
    }
    expect(vehicles.sent).toEqual([
      VEHICLES_STEP_1,
      VEHICLES_STEP_2,
      VEHICLES_STEP_3,
      VEHICLES_STEP_3,
    ]);
    expect(con.log.slice(4)).toEqual([step(1), step(2), step(3)]);
  });

  it('S31 "7" and [2.9, "3"] are read as 7 and [2, 3]', () => {
    const { con, session, start } = setup();
    start.execute(session, { numTimeSteps: "7", timeBetweenVehicles: [2.9, "3"] });
    expect(con.log).toEqual([
      "Time between vehicles for route  0: 2",
      "Time between vehicles for route  1: 3",
      "Number of time steps for simulation is: 7",
      "Starting simulation",
    ]);
  });

  it.each([
    ["numTimeSteps missing", { timeBetweenVehicles: [1] }],
    ["timeBetweenVehicles missing", { numTimeSteps: 3 }],
    ["timeBetweenVehicles not an array", { numTimeSteps: 3, timeBetweenVehicles: 5 }],
    ["a bad element", { numTimeSteps: 3, timeBetweenVehicles: [1, "x"] }],
  ])("S32 %s: throws, prints nothing, simulator unchanged", (_name, message) => {
    const { con, session, sim, start } = setup();
    expect(() => {
      start.execute(session, message);
    }).toThrow();
    expect(con.log).toEqual([]);
    sim.update();
    expect(con.log).toEqual([]);
    expect(sim.getActiveVehicles()).toEqual([]);
  });

  it('S32 a bad element throws Java\'s message: For input string: "x"', () => {
    const { session, start } = setup();
    expect(() => {
      start.execute(session, { numTimeSteps: 3, timeBetweenVehicles: [1, "x"] });
    }).toThrow('For input string: "x"');
  });

  it("S33 an empty array prints only the last two lines", () => {
    const { con, session, start } = setup();
    start.execute(session, { numTimeSteps: 2, timeBetweenVehicles: [] });
    expect(con.log).toEqual(["Number of time steps for simulation is: 2", "Starting simulation"]);
  });
});
