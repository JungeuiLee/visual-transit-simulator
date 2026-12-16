import { describe, expect, it } from "vitest";
import { LineIssueCommand } from "../../../src/simulation/LineIssueCommand.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { fakeSession } from "./support/session.js";

// After start([5, 5], 60) and 2 updates bus 1000 is between stops 100 and 101; the next update
// takes it to stop 101 unless its line has an issue.
describe("LineIssueCommand", () => {
  useDeterministicMode();
  const STOP_101 = [-93.235071, 44.97358];
  const busPosition = (sim: VisualTransitSimulator): number[] => {
    const position = sim.getActiveVehicles()[0].getPosition();
    return [position.getLongitude(), position.getLatitude()];
  };
  function running(): { session: ReturnType<typeof fakeSession>; sim: VisualTransitSimulator } {
    captureConsole();
    const session = fakeSession();
    const sim = new VisualTransitSimulator(REAL_CONFIG, session);
    sim.start([5, 5], 60);
    sim.update();
    sim.update();
    return { session, sim };
  }

  it("the id as text or as a number stops the line; no reply", () => {
    for (const id of ["10000", 10000]) {
      const { session, sim } = running();
      const before = busPosition(sim);
      new LineIssueCommand(sim).execute(session, { command: "lineIssue", id });
      sim.update();
      expect(busPosition(sim)).toEqual(before);
      expect(before).not.toEqual(STOP_101);
      expect(session.sent).toEqual([]);
    }
  });

  it("an unknown id is ignored: no reply, no error, the bus goes on", () => {
    const { session, sim } = running();
    new LineIssueCommand(sim).execute(session, { command: "lineIssue", id: "99999" });
    sim.update();
    expect(busPosition(sim)).toEqual(STOP_101);
    expect(session.sent).toEqual([]);
  });

  it("a one-element array names its element; an id that is almost a line id names no line", () => {
    const { session, sim } = running();
    const before = busPosition(sim);
    new LineIssueCommand(sim).execute(session, { command: "lineIssue", id: ["10000"] });
    sim.update();
    expect(busPosition(sim)).toEqual(before);

    const other = running();
    for (const id of [" 10000", "10000.0"]) {
      new LineIssueCommand(other.sim).execute(other.session, { command: "lineIssue", id });
    }
    other.sim.update();
    expect(busPosition(other.sim)).toEqual(STOP_101);
  });

  it("an id that is null, an object, or an array without exactly one element throws", () => {
    const { session, sim } = running();
    for (const [id, message] of [
      [null, "JsonNull"],
      [{}, "JsonObject"],
      [[], "java.lang.IllegalStateException"],
      [["10000", "10001"], "java.lang.IllegalStateException"],
    ] as const) {
      expect(() => {
        new LineIssueCommand(sim).execute(session, { command: "lineIssue", id });
      }, JSON.stringify(id)).toThrow(message);
    }
    sim.update();
    expect(busPosition(sim)).toEqual(STOP_101); // none of them created an issue
  });

  it("a message without id throws", () => {
    const { session, sim } = running();
    expect(() => {
      new LineIssueCommand(sim).execute(session, { command: "lineIssue" });
    }).toThrow("java.lang.NullPointerException");
  });

  it("before start it does nothing: no reply, the bus moves as usual after start", () => {
    captureConsole();
    const session = fakeSession();
    const sim = new VisualTransitSimulator(REAL_CONFIG, session);
    new LineIssueCommand(sim).execute(session, { command: "lineIssue", id: "10000" });
    sim.start([5, 5], 60);
    sim.update();
    sim.update();
    sim.update();
    expect(busPosition(sim)).toEqual(STOP_101);
    expect(session.sent).toEqual([]);
  });
});
