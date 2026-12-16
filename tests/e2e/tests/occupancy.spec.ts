// Cases 61–64: the body of a vehicle is drawn more see-through the fewer passengers it carries.
// These cases open the page and read canvas pixels, like the GUI cases.
//
// Server: deterministic mode, default config (VTS_DETERMINISTIC=1). These cases run after
// cases 1–5 on the same server, so the counters that pick passenger names and destinations have
// already counted. A fixed number of passengers is expected only where it does not depend on them:
//  * time unit 1: bus 1000 and train 2000 are empty, because nobody is waiting yet;
//  * time unit 2: bus 1000 is between its first two stops, still empty;
//  * time unit 6: bus 1001 and train 2001 appear at their first stops, where one passenger per
//    time unit has waited for 5 units (5); train 2000 starts its way back from a stop where two
//    per time unit have waited (10);
//  * time unit 10: train 2000 has completed its trip;
//  * bus 1000 arrives empty at the end of its way out (time unit 20), takes the 40 who wait
//    there (21) and lets 5 of them off at each of the next two stops (30 at time unit 24): the
//    deterministic destinations spread the 40 evenly over the 8 stops that follow;
//  * a bus that is stopped at its first stop by a line issue stays empty;
//  * a run of 3 time units: after the third, the page sends no more `update`.
// Every other expected colour is computed from the passengers and the capacity of the latest
// `updateVehicles` that the same page received (`expectBody`).
//
// Nothing here waits for a fixed time. Time advances one unit at a time (`step`), pixels are
// read while the page is paused, and a body is sampled only at its clear points, where nothing
// but the grey map (128, 128, 128) lies under it.

import { expect, test } from '@playwright/test';
import { MAP_BG, VtsPage, clearBodyPoints, expectBody, near, toCanvas } from '../lib/gui';
import { type VehicleMsg } from '../lib/ws-client';

type Rgb = [number, number, number];
// A body over the grey map: round(colour × alpha ÷ 255 + 128 × (1 − alpha ÷ 255)) per channel.
const EMPTY_BUS: Rgb = [127, 103, 108]; // maroon (122, 0, 25), alpha 50
const EMPTY_TRAIN: Rgb = [153, 143, 113]; // gold (255, 204, 51), alpha 50
const SOLID_BUS: Rgb = [122, 0, 25];
const SOLID_TRAIN: Rgb = [255, 204, 51];
const TEXT_X = 268; // where the text of the observed vehicle is drawn, in its panel on the map

const px = (v: VehicleMsg) => toCanvas(v.position.latitude, v.position.longitude);
const vehicle = (gui: VtsPage, id: number) => {
  const v = gui.latestVehicles().find((x) => x.id === id);
  if (!v) throw new Error(`vehicle ${id} not in the latest updateVehicles message`);
  return v;
};
const ids = (gui: VtsPage) => gui.latestVehicles().map((v) => v.id);
const load = (v: VehicleMsg) => ({ numPassengers: v.numPassengers, capacity: v.capacity });

/** The pixels at the clear points of a vehicle's body. */
async function bodyPixels(gui: VtsPage, id: number): Promise<Rgb[]> {
  const pixels: Rgb[] = [];
  for (const p of clearBodyPoints(vehicle(gui, id), gui.latestVehicles(), gui.latestRoutes())) pixels.push(await gui.pixel(p.x, p.y));
  return pixels;
}

/** While paused: runs one time unit and waits until the page has received and drawn its result. */
async function step(gui: VtsPage) {
  const before = JSON.stringify(gui.latestVehicles());
  await gui.stepOnce();
  // the reply with the new time unit can arrive a few frames after the pause
  await expect.poll(() => JSON.stringify(gui.latestVehicles()) !== before, { message: 'no new updateVehicles after the step' }).toBe(true);
  await gui.nextFrames();
}

test('case 61: an empty vehicle is see-through but still visible', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  expect(load(vehicle(gui, 1000))).toEqual({ numPassengers: 0, capacity: 60 });
  expect(load(vehicle(gui, 2000))).toEqual({ numPassengers: 0, capacity: 120 });

  await expectBody(gui, 1000, 'bus 1000', 2, EMPTY_BUS);
  await expectBody(gui, 2000, 'train 2000', 2, EMPTY_TRAIN);
  // faint, but there: neither the bare map nor the solid colour
  for (const p of await bodyPixels(gui, 1000)) {
    expect(near(p, MAP_BG), `bus 1000: body pixel ${p} is the bare map`).toBe(false);
    expect(near(p, SOLID_BUS), `bus 1000: body pixel ${p} is solid maroon`).toBe(false);
  }
  for (const p of await bodyPixels(gui, 2000)) {
    expect(near(p, MAP_BG), `train 2000: body pixel ${p} is the bare map`).toBe(false);
    expect(near(p, SOLID_TRAIN), `train 2000: body pixel ${p} is solid gold`).toBe(false);
  }

  // The circle of the stop shows through the train: below the id, inside the circle, gold with
  // alpha 50 over the stop's crowding colour. At time unit 1 both stops at Stadium Village (117
  // East Bound Train, and 122 West Bound Train drawn on top of it) have at most 4 waiting, so the
  // circle is green (76, 175, 80).
  const waiting = gui.latestRoutes().flatMap((r) => r.stops).filter((s) => s.id === 117 || s.id === 122);
  expect(waiting.map((s) => s.id).sort()).toEqual([117, 122]);
  for (const s of waiting) expect(s.numPeople, `stop ${s.id}: people waiting at time unit 1`).toBeLessThanOrEqual(4);
  const c = px(vehicle(gui, 2000));
  const overStop = await gui.pixel(c.x, c.y + 7);
  expect(near(overStop, [111, 181, 74]), `train 2000 over its stop: pixel ${overStop}, expected 111,181,74`).toBe(true);
});

test('case 62: the body follows the passengers from time unit to time unit', async ({ page }) => {
  test.setTimeout(90_000);
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();

  /** Every vehicle on the map that has a clear point has the colour of its passengers and capacity. */
  const checkAll = async (timeUnit: number) => {
    const vehicles = gui.latestVehicles();
    const routes = gui.latestRoutes();
    const visible = vehicles.filter((v) => clearBodyPoints(v, vehicles, routes).length > 0);
    expect(visible.length, `time unit ${timeUnit}: vehicles with a clear point`).toBeGreaterThan(0);
    for (const v of visible) await expectBody(gui, v.id, `time unit ${timeUnit}, vehicle ${v.id}`);
  };
  let timeUnit = 1;
  const stepTo = async (n: number) => {
    expect(n, 'one time unit at a time').toBe(timeUnit + 1);
    await step(gui);
    timeUnit = n;
    await checkAll(n);
  };

  // time unit 1: both vehicles are empty
  await checkAll(1);
  const busAtFirstStop = vehicle(gui, 1000).position;
  const emptyGreen = (await bodyPixels(gui, 1000))[0][1];

  // time unit 2: bus 1000 has moved and is still empty: the same colour at another place
  await stepTo(2);
  expect(vehicle(gui, 1000).position).not.toEqual(busAtFirstStop);
  expect(vehicle(gui, 1000).numPassengers).toBe(0);
  await expectBody(gui, 1000, 'bus 1000 at time unit 2', 2, EMPTY_BUS);

  for (let n = 3; n <= 6; n++) await stepTo(n);

  // time unit 6: bus 1001 appears with 5 of 60 (alpha 67), less grey than an empty bus
  expect(load(vehicle(gui, 1001))).toEqual({ numPassengers: 5, capacity: 60 });
  await expectBody(gui, 1001, 'bus 1001 at time unit 6', 2, [126, 94, 101]);
  expect((await bodyPixels(gui, 1001))[0][1], 'green of bus 1001 with 5 passengers').toBeLessThanOrEqual(emptyGreen - 6);
  // train 2000 has 10 of 120: the same share and the same alpha 67 as bus 1001
  expect(load(vehicle(gui, 2000))).toEqual({ numPassengers: 10, capacity: 120 });
  await expectBody(gui, 2000, 'train 2000 at time unit 6', 2, [161, 148, 108]);
  // train 2001 appears with 5 of 120 (alpha 59)
  expect(load(vehicle(gui, 2001))).toEqual({ numPassengers: 5, capacity: 120 });
  await expectBody(gui, 2001, 'train 2001 at time unit 6', 1, [157, 146, 110]);

  // The box at the pointer and the text in the panel on the map show the number of passengers that
  // the body of train 2000 was just checked against.
  const train = px(vehicle(gui, 2000));
  const observed = () => gui.received.filter((f) => f.data.command === 'observedVehicle').length;
  const observedBefore = observed();
  await gui.mouseClick(train.x, train.y);
  await expect.poll(observed, { message: 'no observedVehicle received' }).toBe(observedBefore + 1);
  await gui.nextFrames();
  const texts = await gui.frameTexts();
  expect(texts.map((t) => t.text)).toEqual(expect.arrayContaining(['Num passengers: 10', 'Capacity: 120']));
  expect(texts.filter((t) => t.x === TEXT_X).map((t) => t.text)).toContain('* Passengers: 10');
  // off the map, so that the box at the pointer covers no vehicle later
  await gui.mouseMove(10, 590);
  await gui.nextFrames();

  for (let n = 7; n <= 9; n++) await stepTo(n);
  expect(ids(gui)).toContain(2000);

  // time unit 10: train 2000 has completed its trip and is gone in one step
  await stepTo(10);
  expect(ids(gui)).not.toContain(2000);
  expect((await gui.frameTexts()).filter((t) => t.text === '2000')).toEqual([]);

  for (let n = 11; n <= 20; n++) await stepTo(n);

  // time unit 20: bus 1000 is at the end of its way out; everybody got off
  const busAtEnd = vehicle(gui, 1000).position;
  expect(load(vehicle(gui, 1000))).toEqual({ numPassengers: 0, capacity: 60 });
  await expectBody(gui, 1000, 'bus 1000 at time unit 20', 2, EMPTY_BUS);

  // time unit 21, at the same place: 40 got on (alpha 187), close to solid maroon
  await stepTo(21);
  expect(vehicle(gui, 1000).position).toEqual(busAtEnd);
  expect(load(vehicle(gui, 1000))).toEqual({ numPassengers: 40, capacity: 60 });
  await expectBody(gui, 1000, 'bus 1000 at time unit 21', 2, [124, 34, 52]);
  const green40 = (await bodyPixels(gui, 1000))[0][1];

  for (let n = 22; n <= 24; n++) await stepTo(n);

  // time unit 24, two stops later: 10 got off, 30 of 60 (alpha 153, from 152.5): more see-through again
  expect(load(vehicle(gui, 1000))).toEqual({ numPassengers: 30, capacity: 60 });
  await expectBody(gui, 1000, 'bus 1000 at time unit 24', 2, [124, 51, 66]);
  expect((await bodyPixels(gui, 1000))[0][1], 'green of bus 1000 with 30 passengers').toBeGreaterThanOrEqual(green40 + 11);
});

test('case 63: the outline and the id of an empty vehicle stay solid', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  const texts = await gui.frameTexts();

  for (const id of [1000, 2000]) {
    const v = vehicle(gui, id);
    expect(v.numPassengers, `vehicle ${id}`).toBe(0);
    const c = px(v);

    // the id is written in solid black; a see-through fill would be reported as rgba(...)
    const label = texts.find((t) => t.text === String(id) && Math.abs(t.x - c.x) <= 3);
    expect(label, `vehicle ${id}: its id should be written at its centre`).toBeTruthy();
    expect(label!.fill, `vehicle ${id}: id colour`).toBe('#000000');

    // The outline crosses the row of the centre at the left end of the shape. An outline with
    // alpha 50 on the grey map could not be darker than 103.
    let darkest = 255;
    for (let dx = -26; dx <= -19; dx++) darkest = Math.min(darkest, Math.max(...(await gui.pixel(c.x + dx, c.y))));
    expect(darkest, `vehicle ${id}: darkest pixel across the left outline`).toBeLessThanOrEqual(80);
  }
});

test('case 64: the look stays while the passengers do not change', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.setSlider(0, 3); // a run of 3 time units
  await gui.startAndPauseOnFirstVehicles();
  expect(gui.sentOf('start')[0].data.numTimeSteps).toBe(3);

  // paused at time unit 1: 30 frames later nothing has changed
  await expectBody(gui, 1000, 'bus 1000', 2, EMPTY_BUS);
  await expectBody(gui, 2000, 'train 2000', 2, EMPTY_TRAIN);
  const atOne = gui.latestVehicles();
  const pixelsAtOne = [await bodyPixels(gui, 1000), await bodyPixels(gui, 2000)];
  await gui.nextFrames(30);
  expect(gui.latestVehicles()).toEqual(atOne);
  expect([await bodyPixels(gui, 1000), await bodyPixels(gui, 2000)]).toEqual(pixelsAtOne);

  // a line issue stops bus 1000 at its first stop: it keeps its passengers and its look
  const busAtOne = vehicle(gui, 1000).position;
  await gui.dropdown().selectOption({ label: '10000 Campus Connector (Bus)' });
  await expect.poll(() => gui.sentOf('lineIssue').map((f) => f.data)).toEqual([{ command: 'lineIssue', id: '10000' }]);
  for (const timeUnit of [2, 3]) {
    const trainBefore = vehicle(gui, 2000).position;
    await step(gui);
    expect(vehicle(gui, 2000).position, `time unit ${timeUnit}: the train moves`).not.toEqual(trainBefore);
    expect(vehicle(gui, 1000).position, `time unit ${timeUnit}: the bus stands`).toEqual(busAtOne);
    expect(vehicle(gui, 1000).numPassengers).toBe(0);
    await expectBody(gui, 1000, `bus 1000 at time unit ${timeUnit}`, 2, EMPTY_BUS);
  }

  // After the last time unit the page sends no more `update`, so nothing can change: resumed,
  // 90 frames later (about 1.5 s; during a run the page sends `update` once a second).
  const atThree = gui.latestVehicles();
  const resumed = await gui.clickPause();
  await gui.nextFrames(90);
  expect(gui.sentIndex('update', resumed), 'an update was sent after the last time unit').toBe(-1);
  expect(gui.latestVehicles()).toEqual(atThree);
  await expectBody(gui, 1000, 'bus 1000 after the last time unit', 2, EMPTY_BUS);
  await expectBody(gui, 2000, 'train 2000 after the last time unit', 1);
});
