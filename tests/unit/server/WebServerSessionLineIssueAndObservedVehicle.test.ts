import { describe, expect, it } from "vitest";
import type { Session } from "../../../src/server/Session.js";
import { WebServerSession } from "../../../src/server/WebServerSession.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG } from "../simulation/support/config.js";
import { captureConsole } from "../simulation/support/console.js";

/** A WebServerSession on the real config after onOpen, with a Session that records the texts. */
function open(): { server: WebServerSession; sent: string[] } {
  captureConsole();
  const sent: string[] = [];
  const client: Session = {
    sendText(text: string): void {
      sent.push(text);
    },
  };
  const server = new WebServerSession(REAL_CONFIG);
  server.onOpen(client);
  return { server, sent };
}

describe("WebServerSession line issue and observed vehicle commands", () => {
  useDeterministicMode();

  it("dispatches lineIssue: bus 1000 keeps its position in the next update", () => {
    const { server, sent } = open();
    server.onMessage('{"command":"start","numTimeSteps":60,"timeBetweenVehicles":[5,5]}');
    server.onMessage('{"command":"update"}');
    server.onMessage('{"command":"update"}');
    server.onMessage('{"command":"getVehicles"}');
    server.onMessage('{"command":"lineIssue","id":"10000"}');
    server.onMessage('{"command":"update"}');
    server.onMessage('{"command":"getVehicles"}');
    expect(sent).toHaveLength(2); // lineIssue has no reply
    const bus1000 = (text: string): unknown =>
      (JSON.parse(text) as { vehicles: { id: number; position: unknown }[] }).vehicles.find(
        (v) => v.id === 1000,
      )?.position;
    expect(bus1000(sent[1])).toEqual(bus1000(sent[0]));
    expect(bus1000(sent[0])).toBeDefined();
  });

  it("lineIssue before start does nothing: no reply, the bus moves as usual", () => {
    const { server, sent } = open();
    const twin = open();
    server.onMessage('{"command":"lineIssue","id":"10000"}');
    for (const each of [server, twin.server]) {
      each.onMessage('{"command":"start","numTimeSteps":60,"timeBetweenVehicles":[5,5]}');
      each.onMessage('{"command":"update"}');
      each.onMessage('{"command":"update"}');
      each.onMessage('{"command":"update"}');
      each.onMessage('{"command":"getVehicles"}');
    }
    expect(sent).toHaveLength(1);
    expect(sent).toEqual(twin.sent);
  });

  it("dispatches registerVehicle: the session sends one observedVehicle", () => {
    const { server, sent } = open();
    server.onMessage('{"command":"start","numTimeSteps":60,"timeBetweenVehicles":[5,5]}');
    server.onMessage('{"command":"update"}');
    server.onMessage('{"command":"registerVehicle","id":1000}');
    expect(sent).toEqual([
      '{"command":"observedVehicle","text":"1000\\n-----------------------------\\n* Type: BUS\\n* Position: (-93.243774,44.972392)\\n* Passengers: 0\\n* CO2: 4"}',
    ]);
  });
});
