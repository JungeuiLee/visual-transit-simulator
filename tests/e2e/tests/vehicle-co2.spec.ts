// Cases 51–57: the text of the observed vehicle (`registerVehicle`,
// `observedVehicle`), over the WebSocket only.
//
// Server: deterministic mode, default config (VTS_DETERMINISTIC=1). These
// cases run after cases 1–5 and 43–49 on the same server, so the counters
// that pick passenger names and destinations have already counted. The
// checks do not depend on them:
//  * time advances only when a case sends `update`;
//  * at time unit 1 nobody waits at a stop yet, so bus 1000 and train 2000
//    are empty, and a bus that is stopped at its first stop by a line issue
//    stays empty: these texts are fixed and written out in full;
//  * every other expected text is built here (`textOf`) from the
//    `updateVehicles` replies of the same connection: the vehicle as the
//    latest reply reports it, and its `co2` after each time unit, newest first;
//  * "no message was sent" is never checked by waiting: the case sends
//    `getVehicles`, and the messages that arrive before its reply are the
//    ones the server sent (`vehiclesAfter`).
//
// With a vehicle every 5 time units, bus 1000 and train 2000 enter service
// at time unit 1, bus 1001 and train 2001 at 6. Train 2000 completes its trip
// in time unit 10.

import { expect as baseExpect, test } from '@playwright/test';
import { byId, VtsClient, type VehicleMsg } from '../lib/ws-client';

// Soft assertions: every check of a case is reported, not just the first.
const expect = baseExpect.soft;

const PROTOCOL_ERROR = 1002;
const BUS_LINE = '10000';
const DASHES = '-----------------------------'; // 29
const BUS_AT_STOP_100 = '* Position: (-93.243774,44.972392)';
const BUS_1000_AT_1 = `1000\n${DASHES}\n* Type: BUS\n${BUS_AT_STOP_100}\n* Passengers: 0\n* CO2: 4`;
const TRAIN_2000_AT_1 = `2000\n${DASHES}\n* Type: TRAIN\n* Position: (-93.22277,44.974769)\n* Passengers: 0\n* CO2: 6`;

const clients: VtsClient[] = [];
async function connect() {
  const c = await VtsClient.connect();
  clients.push(c);
  return c;
}
test.afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});

/** The six lines of a vehicle as `updateVehicles` reports it; `co2` is newest first. */
function textOf(v: VehicleMsg, co2: number[]): string {
  const type = { BUS_VEHICLE: 'BUS', TRAIN_VEHICLE: 'TRAIN' }[v.type];
  return [
    `${v.id}`,
    DASHES,
    `* Type: ${type}`,
    `* Position: (${v.position.longitude},${v.position.latitude})`,
    `* Passengers: ${v.numPassengers}`,
    `* CO2: ${co2.join(', ')}`,
  ].join('\n');
}

const observed = (text: string) => ({ command: 'observedVehicle', text });
const line = (text: string, n: number) => text.split('\n')[n - 1];

/**
 * Sends `getVehicles` and reads up to its reply. `sent` holds the messages
 * that arrived before the reply: what the server sent since the last read.
 */
async function vehiclesAfter(c: VtsClient): Promise<{ sent: any[]; vehicles: VehicleMsg[] }> {
  c.send({ command: 'getVehicles' });
  const sent: any[] = [];
  for (;;) {
    const msg = await c.next();
    if (msg?.command === 'updateVehicles') return { sent, vehicles: msg.vehicles };
    sent.push(msg);
  }
}

/** Runs one time unit; see `vehiclesAfter`. */
function update(c: VtsClient) {
  c.update();
  return vehiclesAfter(c);
}

/** The CO2 values of one vehicle that a case collected, newest first, at most five. */
class Co2 {
  values: number[] = [];
  constructor(readonly id: number) {}
  /** Puts the `co2` of the vehicle in this reply at the front; returns the vehicle. */
  add(vehicles: VehicleMsg[]): VehicleMsg {
    const v = byId(vehicles, this.id);
    this.values = [v.co2, ...this.values].slice(0, 5);
    return v;
  }
}

test('case 51: registerVehicle is answered with the six lines of the vehicle', async () => {
  const c = await connect();
  c.start(60, [5, 5]);
  c.update();

  // every request is answered at once: no update is sent in between
  c.registerVehicle(1000);
  const reply = await c.next();
  expect(reply).toEqual({
    command: 'observedVehicle',
    text: '1000\n-----------------------------\n* Type: BUS\n* Position: (-93.243774,44.972392)\n* Passengers: 0\n* CO2: 4',
  });
  expect(Object.keys(reply)).toEqual(['command', 'text']);

  c.registerVehicle(2000);
  expect((await c.observed()).split('\n')).toEqual([
    '2000',
    '-----------------------------',
    '* Type: TRAIN',
    '* Position: (-93.22277,44.974769)',
    '* Passengers: 0',
    '* CO2: 6',
  ]);

  c.registerVehicle('1000'); // the id as text
  expect(await c.observed()).toBe(BUS_1000_AT_1);

  // the texts describe the vehicles as getVehicles reports them
  const { sent, vehicles } = await vehiclesAfter(c);
  expect(sent).toEqual([]);
  expect(textOf(byId(vehicles, 1000), [byId(vehicles, 1000).co2])).toBe(BUS_1000_AT_1);
  expect(textOf(byId(vehicles, 2000), [byId(vehicles, 2000).co2])).toBe(TRAIN_2000_AT_1);
});

test('case 52: after every time unit the text shows the vehicle as updateVehicles reports it', async () => {
  const c = await connect();
  const co2 = new Co2(1000);
  c.start(60, [5, 5]);
  co2.add((await update(c)).vehicles);
  c.registerVehicle(1000);
  const texts = [await c.observed()];
  expect(texts[0]).toBe(BUS_1000_AT_1);

  for (let t = 2; t <= 9; t++) {
    const { sent, vehicles } = await update(c);
    const bus = co2.add(vehicles);
    expect(sent, `after time unit ${t}`).toEqual([observed(textOf(bus, co2.values))]);
    expect(co2.values[0], `CO2 of time unit ${t}`).toBe(2 * bus.numPassengers + 4);
    expect(co2.values, `CO2 values after time unit ${t}`).toHaveLength(Math.min(t, 5));
    texts.push(sent[0]?.text ?? '');
  }
  expect(line(texts[1], 4), 'the bus moved in time unit 2').not.toBe(line(texts[0], 4));
  const passengers = texts.map((text) => line(text, 5));
  expect(new Set(passengers).size, `passengers lines ${passengers.join(' | ')}`).toBeGreaterThan(1);
});

test('case 53: a vehicle that is stopped by a line issue gets one more CO2 value in every time unit', async () => {
  const c = await connect();
  const standing = (id: number, co2: string) => observed(`${id}\n${DASHES}\n* Type: BUS\n${BUS_AT_STOP_100}\n* Passengers: 0\n* CO2: ${co2}`);
  c.start(60, [5, 5]);
  c.lineIssue(BUS_LINE);
  c.update();
  c.registerVehicle(1000);
  const sent = [await c.next()];
  for (let t = 2; t <= 6; t++) sent.push(...(await update(c)).sent);
  expect(sent).toEqual([
    standing(1000, '4'),
    standing(1000, '4, 4'),
    standing(1000, '4, 4, 4'),
    standing(1000, '4, 4, 4, 4'),
    standing(1000, '4, 4, 4, 4, 4'),
    standing(1000, '4, 4, 4, 4, 4'),
  ]);

  // bus 1001 entered service in time unit 6, during the issue
  c.registerVehicle(1001);
  expect(await c.next()).toEqual(standing(1001, '4'));
  expect((await update(c)).sent).toEqual([standing(1001, '4, 4')]);
});

test('case 54: no text while paused or after the last time unit, but a request is still answered', async () => {
  const c = await connect();
  const bus = new Co2(1000);
  const train = new Co2(2000);
  c.start(3, [5, 5]);
  let { vehicles } = await update(c);
  bus.add(vehicles);
  train.add(vehicles);
  c.registerVehicle(1000);
  expect(await c.observed()).toBe(BUS_1000_AT_1);

  // paused: two updates send nothing, and a request is answered at once with the same text
  c.pause();
  c.update();
  c.update();
  expect((await vehiclesAfter(c)).sent).toEqual([]);
  c.registerVehicle(1000);
  expect(await c.observed()).toBe(BUS_1000_AT_1);

  // resumed: time units 2 and 3
  c.pause();
  for (let t = 2; t <= 3; t++) {
    let sent: any[];
    ({ sent, vehicles } = await update(c));
    train.add(vehicles);
    expect(sent, `after time unit ${t}`).toEqual([observed(textOf(bus.add(vehicles), bus.values))]);
  }

  // 3 was the last time unit: more updates send nothing, and the bus is still there
  for (let t = 4; t <= 5; t++) {
    let sent: any[];
    ({ sent, vehicles } = await update(c));
    expect(sent, `after update ${t}`).toEqual([]);
    expect(vehicles.map((v) => v.id)).toContain(1000);
  }

  // a request after the last time unit is answered, and the text no longer changes
  c.registerVehicle(2000);
  expect(await c.observed()).toBe(textOf(byId(vehicles, 2000), train.values));
  expect(train.values).toHaveLength(3);
  expect((await update(c)).sent).toEqual([]);
});

test('case 55: when the observed vehicle completes its trip, one empty text is sent and nothing is observed', async () => {
  const c = await connect();
  const train = new Co2(2000);
  const bus = new Co2(1000);
  c.start(60, [5, 5]);
  let { sent, vehicles } = await update(c);
  train.add(vehicles);
  bus.add(vehicles);
  c.registerVehicle(2000);
  expect(await c.observed()).toBe(TRAIN_2000_AT_1);

  for (let t = 2; t <= 9; t++) {
    ({ sent, vehicles } = await update(c));
    bus.add(vehicles);
    expect(sent, `after time unit ${t}`).toEqual([observed(textOf(train.add(vehicles), train.values))]);
  }

  // time unit 10: the train leaves. Exactly one message, with the empty text
  ({ sent, vehicles } = await update(c));
  bus.add(vehicles);
  expect(JSON.stringify(sent)).toBe('[{"command":"observedVehicle","text":""}]');
  expect(vehicles.map((v) => v.id)).not.toContain(2000);
  ({ sent, vehicles } = await update(c));
  bus.add(vehicles);
  expect(sent, 'after time unit 11').toEqual([]);

  // a request for the train that has left is ignored; another vehicle can be observed
  c.registerVehicle(2000);
  expect((await vehiclesAfter(c)).sent).toEqual([]);
  c.registerVehicle(1000);
  expect(await c.observed()).toBe(textOf(byId(vehicles, 1000), bus.values));
  ({ sent, vehicles } = await update(c));
  expect(sent, 'after time unit 12').toEqual([observed(textOf(bus.add(vehicles), bus.values))]);
});

test('case 56: another vehicle replaces the observed one; a request that names no vehicle in service is ignored', async () => {
  const c = await connect();
  const train = new Co2(2000);
  c.start(60, [5, 5]);
  train.add((await update(c)).vehicles);
  c.registerVehicle(1000);
  expect(await c.observed()).toBe(BUS_1000_AT_1);
  c.registerVehicle(2000);
  expect(await c.observed()).toBe(TRAIN_2000_AT_1);

  // only the train is followed
  let { sent, vehicles } = await update(c);
  const at2 = textOf(train.add(vehicles), train.values);
  expect(sent, 'after time unit 2').toEqual([observed(at2)]);

  // the vehicle that is already observed: the same text again, and still one text per time unit
  c.registerVehicle(2000);
  expect(await c.observed()).toBe(at2);
  ({ sent, vehicles } = await update(c));
  expect(sent, 'after time unit 3').toEqual([observed(textOf(train.add(vehicles), train.values))]);

  // ids of no vehicle in service: no reply, the connection stays open, the train stays observed
  c.registerVehicle(99999);
  c.registerVehicle('abc');
  c.registerVehicle(1000.5);
  expect((await vehiclesAfter(c)).sent).toEqual([]);
  expect(c.isOpen).toBe(true);
  ({ sent, vehicles } = await update(c));
  expect(sent, 'after time unit 4').toEqual([observed(textOf(train.add(vehicles), train.values))]);

  // before start there is no vehicle: the next message is the reply to initLines
  const early = await connect();
  early.registerVehicle(1000);
  expect((await early.initLines()).numLines).toBe(2);

  // without id the message is malformed
  const malformed = await connect();
  malformed.sendRaw('{"command":"registerVehicle"}');
  expect((await malformed.waitClose()).code).toBe(PROTOCOL_ERROR);
});

test('case 57: each connection gets only the text of its own vehicle', async () => {
  const a = await connect();
  const b = await connect();
  const places = (vehicles: VehicleMsg[]) => vehicles.map((v) => [v.id, v.position]);
  for (const c of [a, b]) c.start(60, [5, 5]);
  expect(places((await update(a)).vehicles)).toEqual(places((await update(b)).vehicles));

  a.registerVehicle(1000);
  expect(await a.observed()).toBe(BUS_1000_AT_1);
  for (let t = 2; t <= 6; t++) {
    const first = await update(a);
    const second = await update(b);
    expect(first.sent.map((m) => line(m.text, 1)), `first connection after time unit ${t}`).toEqual(['1000']);
    expect(second.sent, `second connection after time unit ${t}`).toEqual([]);
    expect(places(first.vehicles), `vehicles after time unit ${t}`).toEqual(places(second.vehicles));
  }

  b.registerVehicle(2000);
  expect(line(await b.observed(), 1)).toBe('2000');
  for (let t = 7; t <= 8; t++) {
    const first = await update(a);
    const second = await update(b);
    expect(first.sent.map((m) => line(m.text, 1)), `first connection after time unit ${t}`).toEqual(['1000']);
    expect(second.sent.map((m) => line(m.text, 1)), `second connection after time unit ${t}`).toEqual(['2000']);
    expect(places(first.vehicles), `vehicles after time unit ${t}`).toEqual(places(second.vehicles));
  }
});
