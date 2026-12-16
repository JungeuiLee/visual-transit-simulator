// Cases 65–67: every stop circle is filled by how many people wait there: green 0–4, yellow 5–9,
// red 10 or more. These cases open the page and read canvas pixels, like the GUI cases.
//
// Server: deterministic mode, default config (VTS_DETERMINISTIC=1), shared with the specs that run
// before this one. The counts per stop can depend on the passenger factory's destination counter
// (PassengerFactory.DETERMINISTIC_DESTINATION_COUNT), which is global to the server process and
// which earlier cases move: a passenger's destination decides where it gets off, so how many
// places are free on a vehicle and how many waiting people can board. So the fixed counts below
// hold for the current test order; adding, removing or reordering cases that run earlier on the
// same server can change them.
//
// The fixed values come from a probe run through the page (time unit 1 is the first one, where
// bus 1000 and train 2000 appear):
//  * St. Paul Student Center West Bound (108) and Raymond West Bound Train (120) gain two people
//    per time unit: 4 (green) at time unit 2, 6 (yellow) at 3, the first yellow; 108 has 8 at 4
//    and 10 (red) at 5, the first red;
//  * Coffman (101) has 5 (yellow) at time unit 7; Bruininks Hall (115) has 10 (red) at 10. Both
//    are hover targets: no stop before them is under the mouse at their centre. At 108 and 120 the
//    hover text shows the East Bound stop drawn underneath them, so they are not hovered.
//
// A stop's fill is read at (x, y ± 9) from its centre, above and below its id, only for a
// *sampled* stop (`sampledStops`): no stop drawn after it lies within 25 px, and no vehicle body
// is near it. Pixels are read while the page is paused, between two reads of the latest
// `updateRoutes`, and read again when a newer one arrived in between.

import { expect, test } from '@playwright/test';
import {
  BUS_RGB,
  STOP_GREEN,
  STOP_RED,
  STOP_YELLOW,
  TRAIN_RGB,
  VtsPage,
  hoverTarget,
  near,
  sampledStops,
  stopRgb,
  toCanvas,
} from '../lib/gui';
import { type StopMsg, type VehicleMsg } from '../lib/ws-client';

type Rgb = [number, number, number];

const at = (o: { position: { latitude: number; longitude: number } }) => toCanvas(o.position.latitude, o.position.longitude);

interface Sample {
  stop: StopMsg;
  pixels: [Rgb, Rgb];
}

/** The stops and vehicles of the latest replies, and the pixels of every sampled stop. */
async function readStops(gui: VtsPage): Promise<{ stops: StopMsg[]; vehicles: VehicleMsg[]; samples: Sample[] }> {
  let seen: { stops: StopMsg[]; vehicles: VehicleMsg[]; samples: Sample[] } | undefined;
  await expect(async () => {
    const routes = gui.latestRoutes();
    const vehicles = gui.latestVehicles();
    const stops = routes.flatMap((r) => r.stops);
    const samples: Sample[] = [];
    for (const stop of sampledStops(stops, vehicles)) {
      const c = at(stop);
      samples.push({ stop, pixels: [await gui.pixel(c.x, c.y - 9), await gui.pixel(c.x, c.y + 9)] });
    }
    expect(gui.latestRoutes(), 'a newer updateRoutes arrived while the pixels were read').toEqual(routes);
    expect(gui.latestVehicles(), 'a newer updateVehicles arrived while the pixels were read').toEqual(vehicles);
    seen = { stops, vehicles, samples };
  }).toPass({ timeout: 5000 });
  return seen!;
}

/** Every sampled stop is drawn in the colour of its count. */
function expectColours(samples: Sample[], what: string) {
  for (const { stop, pixels } of samples) {
    const expected = stopRgb(stop.numPeople);
    for (const [i, p] of pixels.entries()) {
      const dy = i === 0 ? -9 : 9;
      expect(near(p, expected), `${what}: stop ${stop.id} (${stop.numPeople} waiting) at (0,${dy}) is ${p}, expected ${expected}`).toBe(true);
    }
  }
}

test('case 65: at the first time unit every stop is drawn in the colour of its count, with its id in black', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();

  const { stops, samples } = await readStops(gui);
  expect(stops).toHaveLength(23);
  expect(samples.length, 'sampled stops').toBeGreaterThan(0);
  // nobody has had time to gather yet: every stop is green
  for (const { stop } of samples) expect(stop.numPeople, `stop ${stop.id}: people waiting`).toBeLessThanOrEqual(4);
  for (const { stop } of samples) expect(stopRgb(stop.numPeople)).toEqual(STOP_GREEN);
  expectColours(samples, 'time unit 1');

  // the id of every stop is written in black at its centre
  const texts = await gui.frameTexts();
  for (const s of stops) {
    const c = at(s);
    const label = texts.find((t) => t.text === String(s.id) && Math.abs(t.x - c.x) < 1 && Math.abs(t.y - c.y) < 1);
    expect(label, `stop ${s.id}: its id should be written at the stop's position`).toBeTruthy();
    expect(label!.fill, `stop ${s.id}: id colour`).toBe('#000000');
  }
});

/** While paused: runs one time unit and waits until the page has received and drawn its result. */
async function step(gui: VtsPage) {
  const update = await gui.stepOnce();
  // The server answers every getRoutes and getVehicles, in the order the page sent them. The page
  // asks for both every frame, so the first reply to a request sent after the step's `update`
  // holds the new time unit: wait until there are more replies than requests sent up to `update`.
  // The replies can arrive a few frames after the pause.
  const sentUpTo = (command: string) => gui.sent.slice(0, update + 1).filter((f) => f.data.command === command).length;
  const received = (command: string) => gui.received.filter((f) => f.data.command === command).length;
  const routesAsked = sentUpTo('getRoutes');
  const vehiclesAsked = sentUpTo('getVehicles');
  await expect.poll(() => received('updateRoutes') > routesAsked, { message: 'no updateRoutes for the step' }).toBe(true);
  await expect.poll(() => received('updateVehicles') > vehiclesAsked, { message: 'no updateVehicles for the step' }).toBe(true);
  await gui.nextFrames();
}

/** The sample of stop `id`, which must be sampled at this time unit. */
function sampleOf(samples: Sample[], id: number, what: string): Sample {
  const s = samples.find((x) => x.stop.id === id);
  if (!s) throw new Error(`${what}: stop ${id} is not sampled (a later stop or a vehicle is near it)`);
  return s;
}

const levelName = (rgb: Rgb) => (rgb === STOP_GREEN ? 'green' : rgb === STOP_YELLOW ? 'yellow' : 'red');

test('case 66: every time unit, each stop\'s colour matches its count', async ({ page }) => {
  test.setTimeout(120_000);
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();

  /** Hovers the centre of stop `id`: the hover text shows its count, which is in `level`. */
  const hover = async (samples: Sample[], stops: StopMsg[], id: number, level: Rgb, what: string) => {
    const { stop } = sampleOf(samples, id, what);
    expect(hoverTarget(stop, stops), `${what}: stop ${id} is a hover target`).toBe(true);
    expect(stopRgb(stop.numPeople), `${what}: stop ${id} with ${stop.numPeople} waiting is ${levelName(level)}`).toBe(level);
    const c = at(stop);
    await gui.mouseMove(c.x, c.y);
    await gui.nextFrames();
    const texts = (await gui.frameTexts()).map((t) => t.text);
    expect(texts, `${what}: hover text of stop ${id}`).toContain(`People waiting: ${stop.numPeople}`);
    // off the map again, so that the hover panel covers no stop at the next time unit
    await gui.mouseMove(5, 5);
    await gui.nextFrames();
  };

  const seen = new Set<Rgb>();
  let firstYellow = 0;
  let firstRed = 0;
  for (let unit = 1; unit <= 22; unit++) {
    if (unit > 1) await step(gui);
    const what = `time unit ${unit}`;
    const { stops, samples } = await readStops(gui);
    expect(samples.length, `${what}: sampled stops`).toBeGreaterThan(0);
    // 0 mismatches: every sampled stop has the colour of the count the page received
    expectColours(samples, what);

    const levels = samples.map((s) => stopRgb(s.stop.numPeople));
    for (const l of levels) seen.add(l);
    if (!firstYellow && levels.includes(STOP_YELLOW)) firstYellow = unit;
    if (!firstRed && levels.includes(STOP_RED)) firstRed = unit;

    // St. Paul Student Center West Bound (108) crosses both boundaries, and the colour changes in
    // the very time unit the count does: 4 → 6 from time unit 2 to 3, 8 → 10 from 4 to 5.
    const expected108: Record<number, [number, Rgb]> = { 2: [4, STOP_GREEN], 3: [6, STOP_YELLOW], 4: [8, STOP_YELLOW], 5: [10, STOP_RED] };
    if (expected108[unit]) {
      const [n, rgb] = expected108[unit];
      const s = sampleOf(samples, 108, what);
      expect(s.stop.numPeople, `${what}: people waiting at stop 108`).toBe(n);
      for (const p of s.pixels) expect(near(p, rgb), `${what}: stop 108 is ${p}, expected ${levelName(rgb)} ${rgb}`).toBe(true);
    }
    // Raymond West Bound Train (120) turns yellow at the same time unit as 108
    if (unit === 2 || unit === 3) {
      const s = sampleOf(samples, 120, what);
      expect(s.stop.numPeople, `${what}: people waiting at stop 120`).toBe(unit === 2 ? 4 : 6);
    }

    // the hover text shows the same count as the colour, at a yellow and at a red stop
    if (unit === 7) await hover(samples, stops, 101, STOP_YELLOW, what);
    if (unit === 10) await hover(samples, stops, 115, STOP_RED, what);
  }

  expect(firstYellow, 'the first time unit with a yellow stop').toBe(3);
  expect(firstRed, 'the first time unit with a red stop').toBe(5);
  expect([...seen].map(levelName).sort(), 'colours seen during the run').toEqual(['green', 'red', 'yellow']);
});

test('case 67: while paused no stop changes colour, and stop colours are not vehicle colours', async ({ page }) => {
  test.setTimeout(90_000);
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  // time unit 5: stop 108 is red, Bruininks Hall (115) and stop 121 are yellow
  for (let unit = 2; unit <= 5; unit++) await step(gui);

  const before = await readStops(gui);
  const levels = before.samples.map((s) => stopRgb(s.stop.numPeople));
  expect(levels, 'a yellow stop at time unit 5').toContain(STOP_YELLOW);
  expect(levels, 'a red stop at time unit 5').toContain(STOP_RED);
  expectColours(before.samples, 'time unit 5');
  const counts = (stops: StopMsg[]) => stops.map((s) => [s.id, s.numPeople]);

  // More than one update period goes by while paused: the page still sends `update` (the paused
  // server ignores it) and asks for the routes every frame.
  const receivedFrom = gui.received.length;
  const sentFrom = gui.sent.length - 1;
  const first = await gui.waitForSent('update', sentFrom);
  await gui.waitForSent('update', first);
  await gui.nextFrames();

  const routesWhilePaused = gui.received.slice(receivedFrom).filter((f) => f.data.command === 'updateRoutes');
  expect(routesWhilePaused.length, 'updateRoutes received while paused').toBeGreaterThan(0);
  for (const f of routesWhilePaused) {
    expect(counts(f.data.routes.flatMap((r: { stops: StopMsg[] }) => r.stops)), 'people waiting while paused').toEqual(counts(before.stops));
  }
  // the same stops are sampled, with the very same pixels
  const after = await readStops(gui);
  expect(after.samples.map((s) => s.stop.id)).toEqual(before.samples.map((s) => s.stop.id));
  after.samples.forEach((s, i) => {
    expect(s.pixels, `stop ${s.stop.id}: pixels while paused`).toEqual(before.samples[i].pixels);
  });

  // a yellow stop is not a train body, a red stop is not a bus body
  for (const { stop, pixels } of after.samples) {
    const rgb = stopRgb(stop.numPeople);
    for (const p of pixels) {
      if (rgb === STOP_YELLOW) expect(near(p, TRAIN_RGB), `yellow stop ${stop.id}: pixel ${p} is the train colour`).toBe(false);
      if (rgb === STOP_RED) expect(near(p, BUS_RGB), `red stop ${stop.id}: pixel ${p} is the bus colour`).toBe(false);
    }
  }
});
