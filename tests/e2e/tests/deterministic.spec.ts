// Cases 1–5: passengers in deterministic mode.
//
// Server: deterministic mode, default config, FRESH server (the passenger
// counters that pick names and destinations are global to the server process
// and keep counting across connections, so these cases must be the first
// thing that runs on the server and must run in this order).
//   VTS_DETERMINISTIC=1

import { expect as baseExpect, test } from '@playwright/test';
import { findVehicle, runUpdates, stopPeople, takeSnapshot, updateAndSnapshot, type StepSnapshot } from '../lib/steps';
import { VtsClient, vehicleIds } from '../lib/ws-client';

// One worker, in file order (see playwright.config.ts). Not 'serial' mode on
// purpose: a failure in one case must not skip the others.
// Soft assertions: every check of a case is reported, not just the first.
const expect = baseExpect.soft;

const FULL = { routes: true, passengers: true };

let client: VtsClient | undefined;
test.afterEach(() => client?.close());

let case2Trace: StepSnapshot[] | undefined;

test('case 01: 30-step run, bus every 3 / train every 4, 32 updates', async () => {
  client = await VtsClient.connect();
  client.start(30, [3, 4]);
  const trace = await runUpdates(client, 32, FULL);

  // After the first step: Blegen Hall (100) and Coffman (101) have 1 person
  // waiting, St. Paul Student Center on the West Bound route (108) has 2.
  expect(stopPeople(trace[0], 100)).toBe(1);
  expect(stopPeople(trace[0], 101)).toBe(1);
  expect(stopPeople(trace[0], 108)).toBe(2);

  const last = trace[trace.length - 1];
  expect(findVehicle(last, 1000)).toMatchObject({ type: 'BUS_VEHICLE', numPassengers: 25, co2: 54 });
  expect(findVehicle(last, 2004)).toMatchObject({ type: 'TRAIN_VEHICLE', numPassengers: 16, co2: 54 });
});

test('case 02: 12-step run, a vehicle every step, 12 updates', async () => {
  client = await VtsClient.connect();
  client.start(12, [1, 1]);
  const trace = await runUpdates(client, 12, FULL);
  case2Trace = trace;

  const last = trace[trace.length - 1];
  expect(vehicleIds(last.vehicles as any)).toEqual([1000, 1001, 1002, 1003, 1004, 2002, 2003]);
  expect(findVehicle(last, 2002)).toMatchObject({ type: 'TRAIN_VEHICLE', numPassengers: 9, co2: 33 });
});

test('case 03: case 2 again on a new connection; passenger counters keep counting', async () => {
  client = await VtsClient.connect();
  client.start(12, [1, 1]);
  const trace = await runUpdates(client, 12, FULL);

  const last = trace[trace.length - 1];
  expect(findVehicle(last, 1003)).toMatchObject({ numPassengers: 0, co2: 4 });
  expect(findVehicle(last, 1004)).toMatchObject({ numPassengers: 2, co2: 8 });

  // The counters were not reset, so passengers got different destinations
  // and the run is not a copy of case 2.
  if (case2Trace) {
    const passengers = (t: StepSnapshot[]) => t.map((s) => s.vehicles.map((v) => [v.id, v.numPassengers]));
    expect(passengers(trace)).not.toEqual(passengers(case2Trace));
  }
});

test('case 04: 100-step run, a vehicle every 10 steps, 100 updates', async () => {
  test.setTimeout(120_000);
  client = await VtsClient.connect();
  client.start(100, [10, 10]);
  const trace = await runUpdates(client, 100, FULL);

  const last = trace[trace.length - 1];
  const buses = last.vehicles.filter((v) => v.type === 'BUS_VEHICLE');
  expect(buses.map((b) => b.id)).toEqual([1006, 1007, 1008, 1009]);
  expect(buses.map((b) => b.numPassengers)).toEqual([5, 11, 0, 12]);
});

test('case 05: pause and resume, 10-step run, a vehicle every 2 steps', async () => {
  client = await VtsClient.connect();
  client.start(10, [2, 2]);
  const trace: StepSnapshot[] = [];
  trace.push(await updateAndSnapshot(client, 'update 1', FULL));
  client.pause();
  trace.push(await takeSnapshot(client, 'after pause', FULL));
  trace.push(await updateAndSnapshot(client, 'paused update 1', FULL));
  trace.push(await updateAndSnapshot(client, 'paused update 2', FULL));
  client.pause();
  trace.push(await takeSnapshot(client, 'after resume', FULL));
  trace.push(await updateAndSnapshot(client, 'update 2', FULL));

  // nothing changes while paused
  for (const i of [1, 2, 3, 4]) expect({ ...trace[i], label: '' }).toEqual({ ...trace[0], label: '' });

  const last = trace[trace.length - 1];
  expect(vehicleIds(last.vehicles as any)).toEqual([1000, 2000]);
  expect(findVehicle(last, 1000)).toMatchObject({ numPassengers: 0, co2: 4 });
  expect(findVehicle(last, 2000)).toMatchObject({ numPassengers: 0, co2: 6 });
});
