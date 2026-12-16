import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Session } from "../../../src/server/Session.js";
import { WebServerSession } from "../../../src/server/WebServerSession.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { MISSING_CONFIG, REAL_CONFIG, writeConfig } from "../simulation/support/config.js";
import { captureConsole } from "../simulation/support/console.js";
import { INIT_LINES_REAL, ROUTES_STEP_3, VEHICLES_STEP_3 } from "../simulation/support/observed.js";

/** A Session that records the text of every message sent to the client. */
function fakeSession(): Session & { sent: string[] } {
  const sent: string[] = [];
  return {
    sent,
    sendText(text: string): void {
      sent.push(text);
    },
  };
}

/** A WebServerSession on `configFile` after onOpen, with its fake Session. */
function open(configFile = REAL_CONFIG): {
  server: WebServerSession;
  client: Session & { sent: string[] };
} {
  const server = new WebServerSession(configFile);
  const client = fakeSession();
  server.onOpen(client);
  return { server, client };
}

function smallConfig(lineName: string): string {
  return [
    `LINE_START, BUS_LINE, ${lineName}`,
    "ROUTE_START, R1",
    "STOP, A, 1, 2, 0",
    "STOP, B, 3, 4, 0",
    "ROUTE_END",
    "ROUTE_START, R2",
    "STOP, B, 3, 4, 0",
    "STOP, A, 1, 2, 0",
    "ROUTE_END",
    "LINE_END",
  ].join("\n");
}

describe("WebServerSession", () => {
  useDeterministicMode();

  it("S40 onOpen registers the six commands in Java's order; onClose clears the session", () => {
    captureConsole();
    const { server, client } = open();
    expect([...server.getWebServerState().getCommands().keys()]).toEqual([
      "getRoutes",
      "getVehicles",
      "start",
      "update",
      "initLines",
      "pause",
    ]);
    expect(server.getSession()).toBe(client);
    server.onClose();
    expect(server.getSession()).toBeNull();
  });

  it("S41 initLines sends exactly the Java reply", () => {
    captureConsole();
    const { server, client } = open();
    server.onMessage('{"command":"initLines"}');
    expect(client.sent).toEqual([INIT_LINES_REAL]);
  });

  it("S42 the S13 run through onMessage sends the observed Java strings", () => {
    captureConsole();
    const { server, client } = open();
    server.onMessage('{"command":"start","numTimeSteps":3,"timeBetweenVehicles":[2,3]}');
    server.onMessage('{"command":"update"}');
    server.onMessage('{"command":"update"}');
    server.onMessage('{"command":"update"}');
    expect(client.sent).toEqual([]);
    server.onMessage('{"command":"getVehicles"}');
    server.onMessage('{"command":"getRoutes"}');
    expect(client.sent).toEqual([VEHICLES_STEP_3, ROUTES_STEP_3]);
  });

  it("S43 unknown commands are ignored; a one-element array names a command", () => {
    captureConsole();
    const { server, client } = open();
    for (const message of [
      '{"command":"registerVehicle","id":1000}',
      '{"command":"lineIssue","id":"10000"}',
      '{"command":"InitLines"}',
      '{"command":" initLines"}',
      '{"command":5}',
      '{"command":"toString"}',
      '{"command":"__proto__"}',
    ]) {
      expect(() => {
        server.onMessage(message);
      }).not.toThrow();
    }
    expect(client.sent).toEqual([]);
    server.onMessage('{"command":["initLines"]}');
    expect(client.sent).toEqual([INIT_LINES_REAL]);
  });

  it("S44 bad JSON, a non-object, a bad command field, or a failing command throw", () => {
    captureConsole();
    const { server, client } = open();
    for (const message of [
      "not json",
      '{"command":',
      '{"command":"initLines"} trailing',
      "",
      '"initLines"',
      "[]",
      "{}",
      '{"command":null}',
      '{"command":{}}',
      '{"command":"start"}',
      "{command:initLines}",
    ]) {
      expect(() => {
        server.onMessage(message);
      }, message).toThrow();
    }
    expect(client.sent).toEqual([]);
  });

  it("S45 start twice: the third update after the second start throws", () => {
    captureConsole();
    const { server } = open();
    const start = '{"command":"start","numTimeSteps":5,"timeBetweenVehicles":[3,3]}';
    server.onMessage(start);
    server.onMessage('{"command":"update"}');
    server.onMessage(start);
    server.onMessage('{"command":"update"}');
    server.onMessage('{"command":"update"}');
    expect(() => {
      server.onMessage('{"command":"update"}');
    }).toThrow("Index 4 out of bounds for length 4");
  });

  it("S46 the config file is read again at every connection open", () => {
    captureConsole();
    const file = writeConfig(smallConfig("L1"));
    const a = open(file);
    a.server.onMessage('{"command":"initLines"}');
    writeFileSync(file, smallConfig("L2"));
    const b = open(file);
    b.server.onMessage('{"command":"initLines"}');
    a.server.onMessage('{"command":"initLines"}');
    const l1 =
      '{"command":"initLines","numLines":1,"lines":[{"id":10000,"name":"L1","type":"BUS_LINE"}]}';
    expect(a.client.sent).toEqual([l1, l1]);
    expect(b.client.sent).toEqual([l1.replace("L1", "L2")]);
  });

  it("S47 a missing config file gives an empty simulation, onOpen does not throw", () => {
    captureConsole();
    const { server, client } = open(MISSING_CONFIG);
    server.onMessage('{"command":"initLines"}');
    expect(client.sent).toEqual(['{"command":"initLines","numLines":0,"lines":[]}']);
  });
});
