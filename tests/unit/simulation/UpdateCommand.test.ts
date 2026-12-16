import { describe, expect, it } from "vitest";
import { GetVehiclesCommand } from "../../../src/simulation/GetVehiclesCommand.js";
import { UpdateCommand } from "../../../src/simulation/UpdateCommand.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { VEHICLES_STEP_1 } from "./support/observed.js";
import { fakeSession } from "./support/session.js";

describe("UpdateCommand", () => {
  useDeterministicMode();

  it("S34 runs one simulation step and sends nothing", () => {
    const con = captureConsole();
    const session = fakeSession();
    const sim = new VisualTransitSimulator(REAL_CONFIG, session);
    sim.start([2, 3], 3);
    new UpdateCommand(sim).execute();
    expect(con.log).toEqual(["~~~~The simulation time is now at time step 1~~~~"]);
    expect(session.sent).toEqual([]);
    new GetVehiclesCommand(sim).execute(session);
    expect(session.sent).toEqual([VEHICLES_STEP_1]);
  });
});
