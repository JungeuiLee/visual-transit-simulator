import { describe, expect, it } from "vitest";
import { InitLinesCommand } from "../../../src/simulation/InitLinesCommand.js";
import { VisualTransitSimulator } from "../../../src/simulation/VisualTransitSimulator.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { MISSING_CONFIG, REAL_CONFIG, SMALL_LINE, writeConfig } from "./support/config.js";
import { captureConsole } from "./support/console.js";
import { INIT_LINES_REAL } from "./support/observed.js";
import { fakeSession } from "./support/session.js";

// Expected strings were observed by running the Java InitLinesCommand (research §4.3, §7).

function initLines(config: string): string[] {
  const session = fakeSession();
  const sim = new VisualTransitSimulator(config, session);
  new InitLinesCommand(sim).execute(session);
  return session.sent;
}

describe("InitLinesCommand", () => {
  useDeterministicMode();

  it("S23 real config: one message with both lines", () => {
    const con = captureConsole();
    expect(initLines(REAL_CONFIG)).toEqual([INIT_LINES_REAL]);
    expect(con.log).toEqual([]);
  });

  it("S24a missing config file: no lines", () => {
    captureConsole();
    expect(initLines(MISSING_CONFIG)).toEqual(['{"command":"initLines","numLines":0,"lines":[]}']);
  });

  it("S24b unknown line type is sent as an empty string", () => {
    expect(initLines(writeConfig(SMALL_LINE.replace("BUS_LINE", "TRAM_LINE")))).toEqual([
      '{"command":"initLines","numLines":1,"lines":[{"id":10000,"name":"L1","type":""}]}',
    ]);
  });

  it("S24c odd number of routes: the last route has no line, throws, nothing sent", () => {
    const session = fakeSession();
    const config = writeConfig(SMALL_LINE + "\nROUTE_START, R3\nSTOP, E, 1, 4, 0\nROUTE_END");
    const sim = new VisualTransitSimulator(config, session);
    expect(() => {
      new InitLinesCommand(sim).execute(session);
    }).toThrow("Could not find the line of the route");
    expect(session.sent).toEqual([]);
  });
});
