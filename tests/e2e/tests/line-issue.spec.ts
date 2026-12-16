// Cases 43–49: line issues (`lineIssue`), over the WebSocket only.
//
// Server: deterministic mode, default config (VTS_DETERMINISTIC=1). These
// cases run after cases 1–5 on the same server, so the counters that pick
// passenger names and destinations have already counted. The checks do not
// depend on them:
//  * time advances only when a case sends `update`;
//  * positions do not depend on passengers, so "not affected by the issue" is
//    checked against a second connection that runs the same steps without it;
//  * a waiting vehicle takes everybody at its first stop, and every busy stop
//    gets exactly one new person per time unit, so those numbers are fixed;
//  * no fixed passenger count is expected on a vehicle that has left its
//    first stop.
//
// With a vehicle every 5 time units, buses 1000–1004 are in service after
// time unit 23 (the storage facility has 5 buses), and so are trains 2003 and
// 2004. Bus 1002 is then between two stops.

import { expect as baseExpect, test } from '@playwright/test';
import { DEFAULT_CONFIG } from '../lib/config';
import { findVehicle, runUpdates, stopPeople, takeSnapshot, updateAndSnapshot, type StepSnapshot } from '../lib/steps';
import { VtsClient } from '../lib/ws-client';

// Soft assertions: every check of a case is reported, not just the first.
const expect = baseExpect.soft;

const PROTOCOL_ERROR = 1002;
const POSITIONS = { routes: false, passengers: false };
const FULL = { routes: true, passengers: true };
const BUS_LINE = '10000';
const TRAIN_LINE = '10001';
const STOP_100 = DEFAULT_CONFIG.stops.find((s) => s.id === 100)!; // first stop of the bus line
const AT_STOP_100 = { latitude: STOP_100.latitude, longitude: STOP_100.longitude };

const clients: VtsClient[] = [];
async function connect() {
  const c = await VtsClient.connect();
  clients.push(c);
  return c;
}
test.afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});

const buses = (snap: StepSnapshot) => snap.vehicles.filter((v) => v.type === 'BUS_VEHICLE');
const trains = (snap: StepSnapshot) => snap.vehicles.filter((v) => v.type === 'TRAIN_VEHICLE');
const ids = (vehicles: Array<{ id: number }>) => vehicles.map((v) => v.id);
const positionOf = (snap: StepSnapshot, id: number) => findVehicle(snap, id)?.position;
const sameState = (snap: StepSnapshot) => ({ ...snap, label: '' });
/** The number of people waiting at every stop, route by route (bus line: routes 0 and 1; train line: 2 and 3). */
const waiting = (snap: StepSnapshot) => (snap.routes ?? []).map((r) => r.stops.map((s) => s.numPeople ?? NaN));

/** Starts a simulation and runs `updates` time units; returns the snapshot after the last one. */
async function startAndRun(c: VtsClient, numTimeSteps: number, timeBetweenVehicles: number[], updates: number, opts = POSITIONS) {
  c.start(numTimeSteps, timeBetweenVehicles);
  const trace = await runUpdates(c, updates, opts);
  return trace[trace.length - 1];
}

/**
 * Runs the time units `first`..`last`. After each one, the vehicles that `pick` took from
 * `before` must be reported exactly as in `before` (same id and position).
 */
async function expectStanding(
  c: VtsClient,
  pick: (snap: StepSnapshot) => StepSnapshot['vehicles'],
  before: StepSnapshot,
  first: number,
  last: number,
) {
  const standing = pick(before);
  for (let t = first; t <= last; t++) {
    const snap = await updateAndSnapshot(c, `update ${t}`, POSITIONS);
    expect(pick(snap).slice(0, standing.length), `after time unit ${t}`).toEqual(standing);
  }
}

/** No reply is waiting: the next message is the reply to initLines, and the connection is open. */
async function expectNoReply(c: VtsClient) {
  expect((await c.initLines()).numLines).toBe(2);
  expect(c.isOpen).toBe(true);
}

for (const [caseNo, lineId, name, stopped, others, tracked] of [
  ['43', BUS_LINE, 'bus', buses, trains, 1002],
  ['44', TRAIN_LINE, 'train', trains, buses, 2004],
] as const) {
  test(`case ${caseNo}: an issue on the ${name} line at time unit 23 stops its vehicles in 24–33; they move again at 34`, async () => {
    const withIssue = await connect();
    const without = await connect();
    const at23 = await startAndRun(withIssue, 60, [5, 5], 23);
    await startAndRun(without, 60, [5, 5], 23);
    expect(ids(buses(at23))).toEqual([1000, 1001, 1002, 1003, 1004]);
    expect(ids(trains(at23))).toEqual([2003, 2004]);

    withIssue.lineIssue(lineId);
    let twinAt24: StepSnapshot | undefined;
    for (let t = 24; t <= 33; t++) {
      const snap = await updateAndSnapshot(withIssue, `update ${t}`, POSITIONS);
      const twin = await updateAndSnapshot(without, `update ${t}`, POSITIONS);
      twinAt24 ??= twin;
      expect(stopped(snap), `the ${name} line after time unit ${t}`).toEqual(stopped(at23));
      expect(others(snap), `the other line after time unit ${t}`).toEqual(others(twin));
    }

    // 34: the vehicles go on from where they stood, as the twin did at 24
    const at34 = await updateAndSnapshot(withIssue, 'update 34', POSITIONS);
    const twinAt34 = await updateAndSnapshot(without, 'update 34', POSITIONS);
    expect(positionOf(at34, tracked)).not.toEqual(positionOf(at23, tracked));
    expect(stopped(at34)).toEqual(stopped(twinAt24!));
    expect(others(at34)).toEqual(others(twinAt34));
  });
}

test('case 45: during an issue the stops fill up, the other line runs, and a new bus waits empty at its first stop', async () => {
  // a bus every 10 time units: 1000, 1001 and 1002 are in service at 23, 1003 enters at 31
  const withIssue = await connect();
  const without = await connect();
  let before = await startAndRun(withIssue, 60, [10, 10], 23, FULL);
  await startAndRun(without, 60, [10, 10], 23, FULL);
  const passengersAt23 = buses(before).map((b) => [b.id, b.numPassengers]);
  expect(ids(buses(before))).toEqual([1000, 1001, 1002]);
  expect(stopPeople(before, 100)).toBe(3); // bus 1002 took everybody at 21

  withIssue.lineIssue(BUS_LINE);
  for (let t = 24; t <= 33; t++) {
    const snap = await updateAndSnapshot(withIssue, `update ${t}`, FULL);
    const twin = await updateAndSnapshot(without, `update ${t}`, FULL);
    expect(
      buses(snap).slice(0, 3).map((b) => [b.id, b.numPassengers]),
      `passengers of the stopped buses after time unit ${t}`,
    ).toEqual(passengersAt23);
    expect(stopPeople(snap, 100), `people at stop 100 after time unit ${t}`).toBe(stopPeople(before, 100)! + 1);
    // every stop keeps getting its people: no bus loads, so a stop of the bus line gains what
    // deterministic mode gives it; at the stops of the train line the same people wait as without the issue
    const was = waiting(before);
    expect(
      waiting(snap).slice(0, 2).map((route, i) => route.map((n, j) => n - was[i][j])),
      `people gained at the stops of the bus line in time unit ${t}`,
    ).toEqual([
      [1, 1, 0, 0, 0, 0, 0, 0],
      [2, 0, 0, 0, 0, 0, 0, 1, 0],
    ]);
    expect(waiting(snap).slice(2), `people at the stops of the train line after time unit ${t}`).toEqual(waiting(twin).slice(2));
    expect(waiting(snap).slice(2).map((route) => route.length)).toEqual([3, 3]);
    expect(trains(snap).map((v) => [v.id, v.position]), `trains after time unit ${t}`).toEqual(
      trains(twin).map((v) => [v.id, v.position]),
    );
    if (t <= 30) expect(findVehicle(snap, 1003), `bus 1003 after time unit ${t}`).toBeUndefined();
    else expect(findVehicle(snap, 1003), `bus 1003 after time unit ${t}`).toMatchObject({ position: AT_STOP_100, numPassengers: 0 });
    before = snap;
  }
  expect(stopPeople(before, 100)).toBe(13);

  // 34: the line moves again; bus 1003 serves its first stop and takes the 13 people
  const at34 = await updateAndSnapshot(withIssue, 'update 34', FULL);
  expect(findVehicle(at34, 1003)).toMatchObject({ position: AT_STOP_100, numPassengers: 13 });
  expect(stopPeople(at34, 100)).toBe(1);
});

test('case 46: selecting the line again at 28 restarts the 10 time units; selecting it after the issue starts a new one', async () => {
  const c = await connect();
  const at23 = await startAndRun(c, 60, [5, 5], 23);
  c.lineIssue(BUS_LINE);
  await expectStanding(c, buses, at23, 24, 28);
  c.lineIssue(BUS_LINE);
  await expectStanding(c, buses, at23, 29, 38);
  const at39 = await updateAndSnapshot(c, 'update 39', POSITIONS);
  expect(positionOf(at39, 1002)).not.toEqual(positionOf(at23, 1002));

  // the issue is over; bus 1002 is between two stops again after time unit 40
  const at40 = await updateAndSnapshot(c, 'update 40', POSITIONS);
  expect(positionOf(at40, 1002)).not.toEqual(positionOf(at39, 1002));
  c.lineIssue(BUS_LINE);
  await expectStanding(c, buses, at40, 41, 50);
  const at51 = await updateAndSnapshot(c, 'update 51', POSITIONS);
  expect(positionOf(at51, 1002)).not.toEqual(positionOf(at40, 1002));
});

test('case 47: a paused simulation does not count an issue down', async () => {
  // paused during the issue: 3 of the 10 time units before the pause, 7 after it
  const a = await connect();
  const at23 = await startAndRun(a, 60, [5, 5], 23);
  a.lineIssue(BUS_LINE);
  await expectStanding(a, buses, at23, 24, 26);
  a.pause();
  for (let i = 1; i <= 5; i++) {
    const snap = await updateAndSnapshot(a, `paused update ${i}`, POSITIONS);
    expect(buses(snap), `paused update ${i}`).toEqual(buses(at23));
  }
  a.pause();
  await expectStanding(a, buses, at23, 27, 33);
  expect(positionOf(await updateAndSnapshot(a, 'update 34', POSITIONS), 1002)).not.toEqual(positionOf(at23, 1002));

  // issue created during a pause: the 10 time units begin after the resume
  const b = await connect();
  const bAt23 = await startAndRun(b, 60, [5, 5], 23);
  b.pause();
  b.lineIssue(BUS_LINE);
  await runUpdates(b, 3, { ...POSITIONS, labelPrefix: 'paused update' });
  b.pause();
  await expectStanding(b, buses, bAt23, 24, 33);
  expect(positionOf(await updateAndSnapshot(b, 'update 34', POSITIONS), 1002)).not.toEqual(positionOf(bAt23, 1002));
});

test('case 48: lineIssue before start or for an unknown line is ignored; without id it closes the connection', async () => {
  const c = await connect();
  const without = await connect();
  c.lineIssue(BUS_LINE); // before start
  c.start(60, [5, 5]);
  without.start(60, [5, 5]);
  c.lineIssue(99999);
  c.lineIssue('99999');
  c.lineIssue('abc');
  c.lineIssue('');
  await expectNoReply(c);

  for (let t = 1; t <= 12; t++) {
    const snap = await updateAndSnapshot(c, `update ${t}`, POSITIONS);
    const twin = await updateAndSnapshot(without, `update ${t}`, POSITIONS);
    expect(snap.vehicles, `vehicles after time unit ${t}`).toEqual(twin.vehicles);
  }

  const malformed = await connect();
  malformed.sendRaw('{"command":"lineIssue"}');
  expect((await malformed.waitClose()).code).toBe(PROTOCOL_ERROR);
});

test('case 49: an issue before the first time unit, at the end of the simulation, and after it', async () => {
  // (1) selected after start, before the first update. A bus every 20 time units: bus 1000
  // waits alone at stop 100 in time units 1–10 and takes the 10 people who wait there at 11.
  const early = await connect();
  early.start(60, [20, 20]);
  early.lineIssue(BUS_LINE);
  const trace = await runUpdates(early, 11, FULL);
  for (let t = 1; t <= 10; t++) {
    expect(findVehicle(trace[t - 1], 1000), `bus 1000 after time unit ${t}`).toMatchObject({ position: AT_STOP_100, numPassengers: 0 });
    expect(stopPeople(trace[t - 1], 100), `people at stop 100 after time unit ${t}`).toBe(t);
  }
  expect(findVehicle(trace[10], 1000)).toMatchObject({ position: AT_STOP_100, numPassengers: 10 });
  expect(positionOf(trace[1], 2000), 'train 2000 moves').not.toEqual(positionOf(trace[0], 2000));

  // (2) the simulation ends at time unit 30 during an issue: the issue adds no time unit
  const withIssue = await connect();
  const without = await connect();
  const at23 = await startAndRun(withIssue, 30, [5, 5], 23);
  await startAndRun(without, 30, [5, 5], 23);
  withIssue.lineIssue(BUS_LINE);
  await expectStanding(withIssue, buses, at23, 24, 29);
  await runUpdates(without, 6, { ...POSITIONS, firstStep: 24 });
  for (const c of [withIssue, without]) {
    const at30 = await updateAndSnapshot(c, 'update 30', FULL);
    if (c === withIssue) expect(buses(at30).map((b) => [b.id, b.position])).toEqual(buses(at23).map((b) => [b.id, b.position]));
    for (let t = 31; t <= 35; t++) {
      expect(sameState(await updateAndSnapshot(c, `update ${t}`, FULL)), `after update ${t}`).toEqual(sameState(at30));
    }
  }

  // (3) selected after the last time unit: no reply, nothing changes
  const atEnd = await takeSnapshot(without, 'end', FULL);
  without.lineIssue(BUS_LINE);
  await expectNoReply(without);
  expect(sameState(await updateAndSnapshot(without, 'update 36', FULL))).toEqual(sameState(atEnd));
});
