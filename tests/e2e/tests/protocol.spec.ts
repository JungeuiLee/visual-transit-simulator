// Cases 7–21: connections and messages (server in normal/random mode with the
// default config).

import { expect, test } from '@playwright/test';
import { DEFAULT_CONFIG } from '../lib/config';
import { VtsClient, vehicleIds, type VehicleMsg } from '../lib/ws-client';

const PROTOCOL_ERROR = 1002;

const clients: VtsClient[] = [];
async function connect(protocols: string[] | null = ['web_server']) {
  const c = await VtsClient.connect(protocols);
  clients.push(c);
  return c;
}
test.afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});

/** The connection is still usable: initLines gets its normal reply. */
async function expectStillOpen(c: VtsClient) {
  expect(c.isOpen).toBe(true);
  const reply = await c.initLines();
  expect(reply.numLines).toBe(2);
}

async function updateAndGetVehicles(c: VtsClient): Promise<VehicleMsg[]> {
  c.update();
  return c.getVehicles();
}

test('case 07: web_server, a list containing web_server, and no subprotocol are accepted', async () => {
  const only = await connect(['web_server']);
  expect(only.protocol).toBe('web_server');
  await expectStillOpen(only);

  const several = await connect(['chat', 'web_server', 'superchat']);
  expect(several.protocol).toBe('web_server');
  await expectStillOpen(several);

  const none = await connect(null);
  expect(none.protocol).toBe('');
  await expectStillOpen(none);
});

test('case 08: a connection offering only an unknown subprotocol is refused', async () => {
  const result = await VtsClient.tryConnect(['not_a_vts_protocol']);
  expect(result.opened, `connection should be refused (${result.error ?? 'opened'})`).toBe(false);
});

test('case 09: initLines returns the bus and the train line', async () => {
  const c = await connect();
  const reply = await c.initLines();
  expect(reply).toEqual({
    command: 'initLines',
    numLines: 2,
    lines: [
      { id: 10000, name: 'Campus Connector', type: 'BUS_LINE' },
      { id: 10001, name: 'Express Train', type: 'TRAIN_LINE' },
    ],
  });
});

test('case 10: getRoutes before start returns 4 routes, 23 stops from id 100, nobody waiting', async () => {
  const c = await connect();
  const routes = await c.getRoutes();
  expect(routes.map((r) => r.id)).toEqual(DEFAULT_CONFIG.routes.map((r) => r.id));
  expect(routes).toHaveLength(4);
  const stops = routes.flatMap((r) => r.stops);
  expect(stops).toHaveLength(23);
  expect(stops.map((s) => s.id)).toEqual(Array.from({ length: 23 }, (_, i) => 100 + i));
  expect(stops.every((s) => s.numPeople === 0)).toBe(true);
  expect(stops.map((s) => s.position)).toEqual(
    DEFAULT_CONFIG.stops.map((s) => ({ longitude: s.longitude, latitude: s.latitude })),
  );
  expect(routes.map((r) => r.stops.length)).toEqual([8, 9, 3, 3]);
});

test('case 11: getVehicles and update before start', async () => {
  const c = await connect();
  expect(await c.getVehicles()).toEqual([]);
  const before = await c.getRoutes();
  c.update();
  expect(await c.getVehicles()).toEqual([]);
  expect(await c.getRoutes()).toEqual(before);
});

test('case 12: a number as the command name is ignored', async () => {
  const c = await connect();
  c.sendRaw('{"command": 42}');
  await expectStillOpen(c);
});

test('case 13: text that is not JSON closes the connection with 1002', async () => {
  const c = await connect();
  c.sendRaw('this is not json');
  expect((await c.waitClose()).code).toBe(PROTOCOL_ERROR);
});

test('case 14: no command, or a null command, closes the connection with 1002', async () => {
  const a = await connect();
  a.sendRaw('{"numTimeSteps": 5}');
  expect((await a.waitClose()).code).toBe(PROTOCOL_ERROR);

  const b = await connect();
  b.sendRaw('{"command": null}');
  expect((await b.waitClose()).code).toBe(PROTOCOL_ERROR);
});

test('case 15: start without timeBetweenVehicles or without numTimeSteps closes with 1002', async () => {
  const a = await connect();
  a.send({ command: 'start', numTimeSteps: 10 });
  expect((await a.waitClose()).code).toBe(PROTOCOL_ERROR);

  const b = await connect();
  b.send({ command: 'start', timeBetweenVehicles: [1, 1] });
  expect((await b.waitClose()).code).toBe(PROTOCOL_ERROR);
});

test('case 16: a 0-step run never creates a vehicle', async () => {
  const c = await connect();
  c.start(0, [1, 1]);
  for (let i = 0; i < 3; i++) expect(await updateAndGetVehicles(c)).toEqual([]);
  await expectStillOpen(c);
});

test('case 17: only one timeBetweenVehicles value runs only the bus line', async () => {
  const c = await connect();
  c.start(10, [2]);
  const seen: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const vehicles = await updateAndGetVehicles(c);
    expect(vehicles.every((v) => v.type === 'BUS_VEHICLE')).toBe(true);
    seen.push(vehicleIds(vehicles));
  }
  expect(seen).toEqual([[1000], [1000], [1000, 1001], [1000, 1001]]);
  await expectStillOpen(c);
});

test('case 18: three timeBetweenVehicles values; the first update closes with 1002', async () => {
  const c = await connect();
  c.start(10, [1, 1, 1]);
  expect(await c.getVehicles()).toEqual([]);
  c.update();
  expect((await c.waitClose()).code).toBe(PROTOCOL_ERROR);
});

test('case 19: a second start is accepted, then the next update closes with 1002', async () => {
  const c = await connect();
  c.start(10, [1, 1]);
  c.update();
  c.start(10, [1, 1]);
  const vehicles = await c.getVehicles();
  expect(vehicles.map((v) => [v.id, v.type])).toEqual([
    [1000, 'BUS_VEHICLE'],
    [2000, 'TRAIN_VEHICLE'],
  ]);
  c.update();
  expect((await c.waitClose()).code).toBe(PROTOCOL_ERROR);
});

test('case 20: each connection has its own simulation and vehicle numbering', async () => {
  const a = await connect();
  const b = await connect();
  a.start(5, [1, 1]);
  a.update();
  expect(vehicleIds(await a.getVehicles())).toEqual([1000, 2000]);
  expect(await b.getVehicles()).toEqual([]);

  b.start(5, [1, 1]);
  b.update();
  const bv = await b.getVehicles();
  expect(bv.map((v) => [v.id, v.type])).toEqual([
    [1000, 'BUS_VEHICLE'],
    [2000, 'TRAIN_VEHICLE'],
  ]);
});

test('case 21: an abruptly closed connection does not disturb the others', async () => {
  const a = await connect();
  const b = await connect();
  for (const c of [a, b]) c.start(20, [1, 1]);
  for (let i = 0; i < 3; i++) {
    a.update();
    b.update();
  }
  expect(vehicleIds(await a.getVehicles())).toEqual([1000, 1001, 1002, 2000, 2001]);
  expect(vehicleIds(await b.getVehicles())).toEqual([1000, 1001, 1002, 2000, 2001]);

  a.terminate();

  const counts: Array<[number, number]> = [];
  for (let i = 0; i < 3; i++) {
    const v = await updateAndGetVehicles(b);
    counts.push([v.filter((x) => x.type === 'BUS_VEHICLE').length, v.filter((x) => x.type === 'TRAIN_VEHICLE').length]);
  }
  expect(counts).toEqual([
    [4, 2],
    [5, 2],
    [5, 2],
  ]);
  expect(vehicleIds(await b.getVehicles())).toEqual([1000, 1001, 1002, 1003, 1004, 2000, 2001]);

  const c = await connect();
  const lines = await c.initLines();
  expect(lines.lines.map((l) => l.id)).toEqual([10000, 10001]);
  expect(await c.getVehicles()).toEqual([]);
});
