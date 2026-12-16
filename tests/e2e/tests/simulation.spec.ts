// Cases 24–27: full simulation runs in random mode. Passenger numbers are
// random and not checked; vehicle ids, types and capacities are checked, and after
// every step each vehicle must be on its route (movement does not depend on passengers).

import { expect as baseExpect, test } from '@playwright/test';
import { BUS_CAPACITY, DEFAULT_CONFIG, STORAGE_BUSES, STORAGE_TRAINS, TRAIN_CAPACITY } from '../lib/config';
import { findVehicle, runUpdates, takeSnapshot, updateAndSnapshot, type StepSnapshot } from '../lib/steps';
import { VtsClient } from '../lib/ws-client';

// Soft assertions: every check of a case is reported, not just the first.
const expect = baseExpect.soft;

const VEHICLES_ONLY = { routes: false, passengers: false };

const clients: VtsClient[] = [];
async function connect() {
  const c = await VtsClient.connect();
  clients.push(c);
  return c;
}
test.afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});

const ids = (s: StepSnapshot) => s.vehicles.map((v) => v.id);
const strip = (s: StepSnapshot) => ({ ...s, label: '' });

/** Distance from p to segment ab, in degrees (flat approximation is fine at this scale). */
function distToSegment(p: [number, number], a: [number, number], b: [number, number]): number {
  const [px, py] = p;
  const [ax, ay] = a;
  const [bx, by] = b;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Every vehicle is somewhere on a segment between two neighbouring stops of its line. */
function expectOnRoute(trace: StepSnapshot[]) {
  const off: string[] = [];
  for (const snap of trace) {
    for (const v of snap.vehicles) {
      const line = DEFAULT_CONFIG.lines.find((l) => (v.type === 'BUS_VEHICLE' ? l.type === 'BUS_LINE' : l.type === 'TRAIN_LINE'))!;
      const p: [number, number] = [v.position!.longitude, v.position!.latitude];
      let best = Infinity;
      for (const r of [line.outbound, line.inbound]) {
        for (let i = 0; i + 1 < r.stops.length; i++) {
          const a = r.stops[i];
          const b = r.stops[i + 1];
          best = Math.min(best, distToSegment(p, [a.longitude, a.latitude], [b.longitude, b.latitude]));
        }
      }
      if (best > 1e-9) off.push(`${snap.label}: vehicle ${v.id} at ${p[1]},${p[0]}`);
    }
  }
  expect(off.slice(0, 10), 'vehicles that are not on their route').toEqual([]);
}

function expectCapacities(trace: StepSnapshot[]) {
  const wrong: string[] = [];
  for (const snap of trace) {
    for (const v of snap.vehicles) {
      const ok = v.id >= 2000
        ? v.type === 'TRAIN_VEHICLE' && v.capacity === TRAIN_CAPACITY
        : v.type === 'BUS_VEHICLE' && v.capacity === BUS_CAPACITY;
      if (!ok) wrong.push(`${snap.label}: vehicle ${v.id} type ${v.type} capacity ${v.capacity}`);
    }
  }
  expect(wrong.slice(0, 10), 'vehicles with the wrong type or capacity').toEqual([]);
}

test('case 24: 30-step run, bus every 3 / train every 4, 32 updates', async () => {
  const c = await connect();
  c.start(30, [3, 4]);
  const trace = await runUpdates(c, 32, VEHICLES_ONLY);

  expect(ids(trace[0])).toEqual([1000, 2000]);
  expect(findVehicle(trace[0], 1000)).toMatchObject({
    type: 'BUS_VEHICLE',
    capacity: 60,
    position: { latitude: 44.972392, longitude: -93.243774 },
  });
  expect(findVehicle(trace[0], 2000)).toMatchObject({ type: 'TRAIN_VEHICLE', capacity: 120 });
  expect(ids(trace[2])).not.toContain(1001);
  expect(ids(trace[3])).toContain(1001); // step 4
  expect(ids(trace[3])).not.toContain(2001);
  expect(ids(trace[4])).toContain(2001); // step 5

  // after step 30 extra updates change nothing
  expect(strip(trace[30])).toEqual(strip(trace[29]));
  expect(strip(trace[31])).toEqual(strip(trace[29]));

  expectCapacities(trace);
  expectOnRoute(trace);
});

test('case 25: 12-step run, a vehicle every step; storage facility limits', async () => {
  const c = await connect();
  c.start(12, [1, 1]);
  const trace = await runUpdates(c, 12, VEHICLES_ONLY);

  for (const snap of trace) {
    expect(snap.vehicles.filter((v) => v.type === 'BUS_VEHICLE').length).toBeLessThanOrEqual(STORAGE_BUSES);
    expect(snap.vehicles.filter((v) => v.type === 'TRAIN_VEHICLE').length).toBeLessThanOrEqual(STORAGE_TRAINS);
  }
  const last = trace[trace.length - 1];
  expect(last.vehicles.filter((v) => v.type === 'TRAIN_VEHICLE')).toHaveLength(2);

  expectCapacities(trace);
  expectOnRoute(trace);
});

test('case 26: positions freeze while paused and continue after resume', async () => {
  const c = await connect();
  c.start(10, [2, 2]);
  const trace: StepSnapshot[] = [];
  trace.push(await updateAndSnapshot(c, 'update 1', VEHICLES_ONLY));
  c.pause();
  trace.push(await updateAndSnapshot(c, 'paused update 1', VEHICLES_ONLY));
  trace.push(await updateAndSnapshot(c, 'paused update 2', VEHICLES_ONLY));
  c.pause();
  trace.push(await takeSnapshot(c, 'after resume', VEHICLES_ONLY));
  trace.push(await updateAndSnapshot(c, 'update 2', VEHICLES_ONLY));

  expect(strip(trace[1])).toEqual(strip(trace[0]));
  expect(strip(trace[2])).toEqual(strip(trace[0]));
  expect(strip(trace[3])).toEqual(strip(trace[0]));
  expect(strip(trace[4])).not.toEqual(strip(trace[0]));

  // The step after resume is exactly the second step of an unpaused run.
  const ref = await connect();
  ref.start(10, [2, 2]);
  const unpaused = await runUpdates(ref, 2, VEHICLES_ONLY);
  expect(strip(trace[4])).toEqual(strip(unpaused[1]));

  expectOnRoute(trace);
});

test('case 27: 100-step run; vehicles finish their trips and the facility refills', async () => {
  test.setTimeout(120_000);
  const c = await connect();
  c.start(100, [10, 10]);
  const trace = await runUpdates(c, 100, VEHICLES_ONLY);

  expect(ids(trace[0])).toEqual([1000, 2000]);
  for (const id of [1000, 2000]) {
    const goneAt = trace.findIndex((s) => !ids(s).includes(id));
    expect(goneAt, `vehicle ${id} should finish its trip and leave`).toBeGreaterThan(0);
    expect(trace.slice(goneAt).every((s) => !ids(s).includes(id)), `vehicle ${id} never comes back`).toBe(true);
  }
  const trainIds = new Set(trace.flatMap((s) => s.vehicles.filter((v) => v.type === 'TRAIN_VEHICLE').map((v) => v.id)));
  expect([...trainIds].some((id) => id > 2001), 'trains above 2001 come out later').toBe(true);

  expectCapacities(trace);
  expectOnRoute(trace);
});
