// Cases 37–42: other configuration files (fixtures/configs/<name>.txt, listed in
// fixtures/configs/index.json).
//
// Server: deterministic mode, one FRESH server per file (playwright.config.ts gives each file its
// own project and server, and runs only that file's case there), so the passenger counters start
// from zero and passengers, CO2 and people waiting can be checked exactly.
//   VTS_CONFIG=<file> VTS_DETERMINISTIC=1

import { expect as baseExpect, test } from '@playwright/test';
import { runUpdates, type StepSnapshot } from '../lib/steps';
import { VtsClient } from '../lib/ws-client';

// Soft assertions: every check of a case is reported, not just the first.
const expect = baseExpect.soft;
const FULL = { routes: true, passengers: true };

let client: VtsClient | undefined;
test.afterEach(() => client?.close());

/** Every vehicle id seen during the run, in order. */
const idsSeen = (trace: StepSnapshot[]) =>
  [...new Set(trace.flatMap((s) => s.vehicles.map((v) => v.id)))].sort((a, b) => a - b);
/** The most vehicles on the road at the same step. */
const mostOnRoad = (trace: StepSnapshot[], type?: string) =>
  Math.max(0, ...trace.map((s) => s.vehicles.filter((v) => !type || v.type === type).length));
const allVehicles = (trace: StepSnapshot[]) => trace.flatMap((s) => s.vehicles);
const peopleAt = (snap: StepSnapshot, stopId: number) =>
  snap.routes?.flatMap((r) => r.stops).find((s) => s.id === stopId)?.numPeople;

test('case 37: bus-only.txt, one bus line and 2 buses in storage, 40 steps', async () => {
  client = await VtsClient.connect();
  expect(await client.initLines()).toEqual({
    command: 'initLines',
    numLines: 1,
    lines: [{ id: 10000, name: 'North Loop', type: 'BUS_LINE' }],
  });
  client.start(40, [2]);
  const trace = await runUpdates(client, 40, FULL);

  expect(allVehicles(trace).every((v) => v.type === 'BUS_VEHICLE' && v.capacity === 60)).toBe(true);
  // the storage facility holds 2 buses: never more on the road at once; buses that finish
  // their trip go back to storage and new ones leave, so six buses run in 40 steps
  expect(mostOnRoad(trace)).toBe(2);
  expect(idsSeen(trace)).toEqual([1000, 1001, 1002, 1003, 1004, 1005]);
  expect(trace[39].vehicles).toMatchObject([
    { id: 1004, numPassengers: 4, co2: 12 },
    { id: 1005, numPassengers: 1, co2: 6 },
  ]);
});

test('case 38: train-only.txt, one train line and 2 trains in storage, 20 steps', async () => {
  client = await VtsClient.connect();
  expect(await client.initLines()).toEqual({
    command: 'initLines',
    numLines: 1,
    lines: [{ id: 10000, name: 'River Rail', type: 'TRAIN_LINE' }],
  });
  client.start(20, [3]);
  const trace = await runUpdates(client, 20, FULL);

  expect(allVehicles(trace).every((v) => v.type === 'TRAIN_VEHICLE' && v.capacity === 120)).toBe(true);
  expect(idsSeen(trace).every((id) => id >= 2000)).toBe(true);
  expect(mostOnRoad(trace)).toBe(2);
  expect(idsSeen(trace)).toEqual([2000, 2001, 2002, 2003]);
  expect(trace[19].vehicles).toMatchObject([
    { id: 2002, numPassengers: 24, co2: 78 },
    { id: 2003, numPassengers: 3, co2: 15 },
  ]);
});

test('case 39: three-lines.txt, two bus lines and a train line, three timeBetweenVehicles values', async () => {
  client = await VtsClient.connect();
  expect(await client.initLines()).toEqual({
    command: 'initLines',
    numLines: 3,
    lines: [
      { id: 10000, name: 'Blue Bus', type: 'BUS_LINE' },
      { id: 10001, name: 'Green Bus', type: 'BUS_LINE' },
      { id: 10002, name: 'Gold Train', type: 'TRAIN_LINE' },
    ],
  });
  const routes = await client.getRoutes();
  expect(routes.map((r) => r.stops.length)).toEqual([3, 3, 4, 4, 2, 2]);

  client.start(15, [2, 3, 4]);
  const trace = await runUpdates(client, 15, FULL);

  // the storage facility holds 3 buses and 2 trains
  expect(mostOnRoad(trace, 'BUS_VEHICLE')).toBeLessThanOrEqual(3);
  expect(mostOnRoad(trace, 'TRAIN_VEHICLE')).toBeLessThanOrEqual(2);
  // bus ids are shared by the two bus lines
  expect(idsSeen(trace)).toEqual([1000, 1001, 1002, 1003, 1004, 1005, 2000, 2001, 2002, 2003]);
  expect(mostOnRoad(trace)).toBe(5);
});

test('case 40: empty-storage.txt, no buses and no trains in storage, 10 steps', async () => {
  client = await VtsClient.connect();
  client.start(10, [1, 1]);
  const trace = await runUpdates(client, 10, FULL);

  // nothing ever leaves the empty storage facility, while people keep arriving at the stops
  expect(trace.every((s) => s.vehicles.length === 0)).toBe(true);
  const waiting = trace.map((s) => peopleAt(s, 100) ?? -1);
  expect(waiting[0]).toBeGreaterThan(0);
  expect(waiting.every((n, i) => i === 0 || n >= waiting[i - 1])).toBe(true);
  const total = (snap: StepSnapshot) => snap.routes!.flatMap((r) => r.stops).reduce((n, st) => n + (st.numPeople ?? 0), 0);
  expect([total(trace[0]), total(trace[9])]).toEqual([8, 80]);
});

test('case 41: full-bus.txt, busy stops fill the one bus to its capacity', async () => {
  client = await VtsClient.connect();
  client.start(25, [25]);
  const trace = await runUpdates(client, 25, FULL);

  const buses = allVehicles(trace);
  expect(buses.length).toBeGreaterThan(0);
  expect(buses.every((v) => (v.numPassengers ?? 0) <= 60)).toBe(true);
  expect(buses.some((v) => v.numPassengers === 60)).toBe(true);
  // bus 1000 finishes its trip after step 17; the one-bus storage facility sends no other
  expect(trace.map((s) => s.vehicles.length)).toEqual([...Array(17).fill(1), ...Array(8).fill(0)]);
});

test('case 42: odd-format.txt, spaces, unknown and blank lines, number suffixes and signs', async () => {
  client = await VtsClient.connect();
  expect(await client.initLines()).toEqual({
    command: 'initLines',
    numLines: 1,
    lines: [{ id: 10000, name: 'Odd Format Line', type: 'BUS_LINE' }],
  });
  const routes = await client.getRoutes();
  expect(routes.map((r) => r.stops.length)).toEqual([4, 4]);
  // "44.974, -93.23" and " 44.970000 " are parsed like any other number
  expect(routes[0].stops[2].position).toEqual({ latitude: 44.974, longitude: -93.23 });
  expect(routes[0].stops[0].position).toEqual({ latitude: 44.97, longitude: -93.24 });

  client.start(15, [2]);
  const trace = await runUpdates(client, 15, FULL);
  // the storage facility says 2 buses and 1 train; only the bus line runs
  expect(idsSeen(trace)).toEqual([1000, 1001, 1002]);
  expect(trace[14].vehicles).toMatchObject([
    { id: 1001, numPassengers: 4, co2: 12 },
    { id: 1002, numPassengers: 12, co2: 28 },
  ]);
});
