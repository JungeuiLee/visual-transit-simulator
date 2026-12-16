import { describe, expect, it } from "vitest";
import { RegisterVehicleCommand } from "../../../src/simulation/RegisterVehicleCommand.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { fakeSession } from "./support/session.js";

// After start([5, 5], 60) and 1 update bus 1000 and train 2000 are in service.
describe("RegisterVehicleCommand", () => {
  useDeterministicMode();
  function running(): { session: ReturnType<typeof fakeSession>; sim: VisualTransitSimulator } {
    captureConsole();
    const session = fakeSession();
    const sim = new VisualTransitSimulator(REAL_CONFIG, session);
    sim.start([5, 5], 60);
    sim.update();
    return { session, sim };
  }
  const texts = (session: { sent: string[] }): string[] =>
    session.sent.map((message) => {
      const data = JSON.parse(message) as { command: string; text: string };
      expect(data.command).toBe("observedVehicle");
      return data.text;
    });

  it("the id as a number, as text or as a one-element array: the text of the vehicle is sent", () => {
    for (const id of [1000, "1000", [1000]]) {
      const { session, sim } = running();
      new RegisterVehicleCommand(sim).execute(session, { command: "registerVehicle", id });
      expect(texts(session), JSON.stringify(id)).toHaveLength(1);
      expect(texts(session)[0]?.startsWith("1000\n")).toBe(true);
    }
  });

  it("an id of no active vehicle is ignored: no reply, no error, the observed vehicle stays", () => {
    const { session, sim } = running();
    new RegisterVehicleCommand(sim).execute(session, { command: "registerVehicle", id: 2000 });
    for (const id of [99999, "abc", 1000.5, true, " 1000", "1000.0"]) {
      new RegisterVehicleCommand(sim).execute(session, { command: "registerVehicle", id });
    }
    expect(texts(session)).toHaveLength(1);
    sim.update(); // train 2000 is still the observed vehicle
    expect(texts(session)).toHaveLength(2);
    expect(texts(session).every((text) => text.startsWith("2000\n"))).toBe(true);
  });

  it("a message without id, or with an id that is not one value, throws", () => {
    const { session, sim } = running();
    expect(() => {
      new RegisterVehicleCommand(sim).execute(session, { command: "registerVehicle" });
    }).toThrow("java.lang.NullPointerException");
    for (const [id, message] of [
      [null, "JsonNull"],
      [{}, "JsonObject"],
      [[], "java.lang.IllegalStateException"],
      [[1000, 2000], "java.lang.IllegalStateException"],
    ] as const) {
      expect(() => {
        new RegisterVehicleCommand(sim).execute(session, { command: "registerVehicle", id });
      }, JSON.stringify(id)).toThrow(message);
    }
    expect(session.sent).toEqual([]);
  });
});
