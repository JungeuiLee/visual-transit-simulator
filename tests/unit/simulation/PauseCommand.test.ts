import { describe, expect, it } from "vitest";
import { PauseCommand } from "../../../src/simulation/PauseCommand.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { fakeSession } from "./support/session.js";

// Observed in Java: start [1, 1], pause, update → nothing; pause, update → step 1 (research §7).

describe("PauseCommand", () => {
  useDeterministicMode();

  it("S34 toggles pause: one execute pauses, a second resumes; sends nothing", () => {
    const con = captureConsole();
    const session = fakeSession();
    const sim = new VisualTransitSimulator(REAL_CONFIG, session);
    const pause = new PauseCommand(sim);
    sim.start([1, 1], 3);

    pause.execute();
    sim.update();
    expect(con.log).toEqual([]);
    expect(sim.getActiveVehicles()).toEqual([]);

    pause.execute();
    sim.update();
    expect(con.log).toEqual(["~~~~The simulation time is now at time step 1~~~~"]);
    expect(sim.getActiveVehicles().map((v) => v.getId())).toEqual([1000, 2000]);
    expect(session.sent).toEqual([]);
  });
});
