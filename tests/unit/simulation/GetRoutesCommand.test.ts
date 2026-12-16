import { describe, expect, it } from "vitest";
import { GetRoutesCommand } from "../../../src/simulation/GetRoutesCommand.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { MISSING_CONFIG, REAL_CONFIG, writeConfig } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { ROUTES_BEFORE_START, ROUTES_STEP_3 } from "./support/observed.js";
import { fakeSession } from "./support/session.js";

// Expected strings were observed by running the Java GetRoutesCommand (research §4.4).

describe("GetRoutesCommand", () => {
  useDeterministicMode();

  it("S25 real config before start: all routes and stops, 0 people", () => {
    const session = fakeSession();
    const sim = new VisualTransitSimulator(REAL_CONFIG, session);
    new GetRoutesCommand(sim).execute(session);
    expect(session.sent).toEqual([ROUTES_BEFORE_START]);
  });

  it("S26 after 3 steps of start([2, 3], 3): waiting passengers per stop", () => {
    const con = captureConsole();
    const session = fakeSession();
    const sim = new VisualTransitSimulator(REAL_CONFIG, session);
    sim.start([2, 3], 3);
    sim.update();
    sim.update();
    sim.update();
    new GetRoutesCommand(sim).execute(session);
    expect(session.sent).toEqual([ROUTES_STEP_3]);
    expect(con.log).toHaveLength(3);
  });

  it("S27 whole-number coordinates are sent as doubles", () => {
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
    new GetRoutesCommand(sim).execute(session);
    expect(session.sent).toEqual([
      '{"command":"updateRoutes","routes":[{"id":10,"stops":[' +
        '{"id":100,"numPeople":0,"position":{"longitude":0.0,"latitude":1.0}},' +
        '{"id":101,"numPeople":0,"position":{"longitude":0.5,"latitude":-2.0}}]},' +
        '{"id":11,"stops":[{"id":102,"numPeople":0,"position":{"longitude":3.0,"latitude":1.0}}]}]}',
    ]);
  });

  it("no routes (missing config file): empty list", () => {
    captureConsole();
    const session = fakeSession();
    const sim = new VisualTransitSimulator(MISSING_CONFIG, session);
    new GetRoutesCommand(sim).execute(session);
    expect(session.sent).toEqual(['{"command":"updateRoutes","routes":[]}']);
  });
});
