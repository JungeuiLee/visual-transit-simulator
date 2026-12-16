import { expect, test } from "@playwright/test";
import {
  INIT_LINES_REAL,
  ROUTES_BEFORE_START,
  ROUTES_STEP_3,
  VEHICLES_BEFORE_START,
  VEHICLES_STEP_1,
  VEHICLES_STEP_3,
} from "../unit/simulation/support/observed.js";
import { connect, MESSAGE_ERROR_REASON } from "./support/client.js";

// WebSocket tests (plan 03-server, E1–E10): JSON messages only, against the server that
// playwright.config.ts starts with VTS_DETERMINISTIC=1 and the real config.txt.
// Expected strings are the Java output in observed.ts. The passenger counters are shared by the
// whole server process, so earlier tests advance them; the S13 strings were checked to be the
// same for every counter offset from 0 to 30 (plan Step 10, Deviations).

const INIT_LINES = '{"command":"initLines"}';
const GET_ROUTES = '{"command":"getRoutes"}';
const GET_VEHICLES = '{"command":"getVehicles"}';
const UPDATE = '{"command":"update"}';
const PAUSE = '{"command":"pause"}';
const START_S13 = '{"command":"start","numTimeSteps":3,"timeBetweenVehicles":[2,3]}';

interface VehicleJson {
  id: number;
  position: { longitude: number; latitude: number };
}

function vehiclesOf(message: string): VehicleJson[] {
  return (JSON.parse(message) as { vehicles: VehicleJson[] }).vehicles;
}

test("E1 handshake: web_server is echoed; a client without subprotocol is accepted", async () => {
  const withProtocol = await connect("web_server");
  expect(withProtocol.protocol).toBe("web_server");
  withProtocol.send(INIT_LINES);
  expect(await withProtocol.nextMessage()).toBe(INIT_LINES_REAL);
  withProtocol.close();

  const without = await connect();
  expect(without.protocol).toBe("");
  without.send(INIT_LINES);
  expect(await without.nextMessage()).toBe(INIT_LINES_REAL);
  without.close();
});

test("E2 initLines answers the observed Java string", async () => {
  const client = await connect("web_server");
  client.send(INIT_LINES);
  expect(await client.nextMessage()).toBe(INIT_LINES_REAL);
  client.close();
});

test("E3 before start: getRoutes and getVehicles", async () => {
  const client = await connect("web_server");
  client.send(GET_ROUTES);
  expect(await client.nextMessage()).toBe(ROUTES_BEFORE_START);
  client.send(GET_VEHICLES);
  expect(await client.nextMessage()).toBe(VEHICLES_BEFORE_START);
  expect(VEHICLES_BEFORE_START).toBe('{"command":"updateVehicles","vehicles":[]}');
  client.close();
});

test("E4 start, update and pause send nothing; getVehicles then answers", async () => {
  const client = await connect("web_server");
  client.send(START_S13);
  client.send(UPDATE);
  client.send(PAUSE);
  await client.noMessageWithin(500);
  client.send(GET_VEHICLES);
  expect(await client.nextMessage()).toBe(VEHICLES_STEP_1);
  client.close();
});

test("E5 deterministic S13 run: getVehicles and getRoutes after 3 updates", async () => {
  const client = await connect("web_server");
  client.send(START_S13);
  client.send(UPDATE);
  client.send(UPDATE);
  client.send(UPDATE);
  client.send(GET_VEHICLES);
  expect(await client.nextMessage()).toBe(VEHICLES_STEP_3);
  client.send(GET_ROUTES);
  expect(await client.nextMessage()).toBe(ROUTES_STEP_3);
  client.close();
});

test("E6 pause: updates while paused do nothing; after resume the run goes on", async () => {
  const client = await connect("web_server");
  client.send(START_S13);
  client.send(PAUSE);
  client.send(UPDATE);
  client.send(UPDATE);
  client.send(GET_VEHICLES);
  expect(await client.nextMessage()).toBe(VEHICLES_BEFORE_START);
  client.send(PAUSE);
  client.send(UPDATE);
  client.send(GET_VEHICLES);
  const message = await client.nextMessage();
  expect(message).toBe(VEHICLES_STEP_1);
  expect(vehiclesOf(message).map((v) => v.id)).toEqual([1000, 2000]);
  client.close();
});

test("E7 unknown commands are ignored and the connection stays open", async () => {
  const client = await connect("web_server");
  client.send('{"command":"registerVehicle","id":1000}');
  client.send('{"command":"lineIssue","id":"10000"}');
  client.send('{"command":5}');
  await client.noMessageWithin(500);
  client.send(INIT_LINES);
  expect(await client.nextMessage()).toBe(INIT_LINES_REAL);
  client.close();
});

// {command:initLines} is handled by Java's lenient Gson; the port rejects it (Known difference 5).
for (const bad of ["not json", "{}", '{"command":null}', '"x"', "{command:initLines}"]) {
  test(`E8 bad message ${bad} closes the connection with 1002`, async () => {
    const client = await connect("web_server");
    client.send(bad);
    client.send(INIT_LINES);
    expect(await client.closed()).toEqual({ code: 1002, reason: MESSAGE_ERROR_REASON });
    await client.noMessageWithin(0);
  });
}

test("E9 a command that throws (start twice, third update) closes with 1002", async () => {
  const client = await connect("web_server");
  const start = '{"command":"start","numTimeSteps":3,"timeBetweenVehicles":[3,3]}';
  client.send(start);
  client.send(UPDATE);
  client.send(start);
  client.send(UPDATE);
  client.send(UPDATE);
  client.send(GET_VEHICLES);
  expect(await client.nextMessage()).toContain('"command":"updateVehicles"');
  client.send(UPDATE);
  client.send(GET_VEHICLES);
  expect(await client.closed()).toEqual({ code: 1002, reason: MESSAGE_ERROR_REASON });
  await client.noMessageWithin(0);
});

test("E10 two connections have their own simulations", async () => {
  const start = '{"command":"start","numTimeSteps":5,"timeBetweenVehicles":[1,1]}';
  const a = await connect("web_server");
  const b = await connect("web_server");
  a.send(start);
  b.send(start);
  a.send(UPDATE);
  a.send(UPDATE);
  b.send(UPDATE);
  a.send(GET_VEHICLES);
  b.send(GET_VEHICLES);
  const busA = vehiclesOf(await a.nextMessage()).find((v) => v.id === 1000);
  const busB = vehiclesOf(await b.nextMessage()).find((v) => v.id === 1000);
  expect(busA).toBeDefined();
  expect(busB).toBeDefined();
  expect(busA?.position).not.toEqual(busB?.position);

  a.close();
  expect((await a.closed()).code).toBe(1000);
  b.send(INIT_LINES);
  expect(await b.nextMessage()).toBe(INIT_LINES_REAL);
  b.close();
});
