// Cases 28–36, 50 and 58–60: GUI tests (server in normal/random mode with the default config).
// The page must be served at /project/web_graphics/project.html. Case 29 checks the
// Mapbox map request, so it needs a Mapbox key in sketch.js and is skipped without
// one; the map image itself is replaced with a grey placeholder by lib/gui.ts.

import { expect, test } from '@playwright/test';
import { DEFAULT_CONFIG } from '../lib/config';
import { IMAGE_X, IMAGE_Y, MAP, MAP_BG, ROUTE_RGB, VtsPage, blend, expectBody, isRoute, near, stopRgb, toCanvas } from '../lib/gui';
import { baseUrl, type VehicleMsg } from '../lib/ws-client';

const px = (v: { position: { latitude: number; longitude: number } }) => toCanvas(v.position.latitude, v.position.longitude);
const stopPx = (s: { latitude: number; longitude: number }) => toCanvas(s.latitude, s.longitude);
const vehicle = (vs: VehicleMsg[], id: number) => {
  const v = vs.find((x) => x.id === id);
  if (!v) throw new Error(`vehicle ${id} not in the latest updateVehicles message`);
  return v;
};

/** True when (x, y) is under (or right next to) one of the vehicle boxes. */
function nearVehicle(vs: VehicleMsg[], x: number, y: number, margin: number) {
  return vs.some((v) => {
    const p = px(v);
    return Math.abs(p.x - x) < 22.5 + margin && Math.abs(p.y - y) < 15 + margin;
  });
}

test('case 28: page layout, sliders, buttons and line dropdown', async ({ page }) => {
  const gui = await VtsPage.open(page);

  const sliders = gui.sliders();
  await expect(sliders).toHaveCount(3);
  const expectedSliders = [
    { top: '130px', min: '1', max: '100', value: '50' },
    { top: '216px', min: '1', max: '10', value: '5' },
    { top: '272px', min: '1', max: '10', value: '5' },
  ];
  for (let i = 0; i < 3; i++) {
    const info = await sliders.nth(i).evaluate((el: HTMLInputElement) => ({
      top: getComputedStyle(el).top,
      width: getComputedStyle(el).width,
      min: el.min,
      max: el.max,
      value: el.value,
    }));
    expect(info, `slider ${i + 1}`).toEqual({ ...expectedSliders[i], width: '218px' });
  }

  const controls = [
    { name: 'Start', loc: gui.startButton(), top: '338px' },
    { name: 'Pause', loc: gui.pauseButton(), top: '382px' },
    { name: 'dropdown', loc: gui.dropdown(), top: '446px' },
  ];
  for (const c of controls) {
    await expect(c.loc, c.name).toHaveCount(1);
    const style = await c.loc.evaluate((el) => ({ top: getComputedStyle(el).top, width: getComputedStyle(el).width }));
    expect(style, c.name).toEqual({ top: c.top, width: '218px' });
  }
  await expect(gui.pauseButton()).toHaveText('Pause');

  const options = await gui.dropdown().locator('option').allTextContents();
  expect(options).toEqual(['', '10000 Campus Connector (Bus)', '10001 Express Train (Train)']);
});

test('case 29: the static map is requested centred on campus, zoom 13, 900x600, dark style', async ({ page, request }) => {
  // Without a Mapbox key Mappa never requests the map: nothing to check.
  const sketch = await (await request.get(`${baseUrl()}/project/web_graphics/sketch.js`)).text();
  test.skip(!/["'](pk|sk)\.[\w-]+\.[\w-]+["']/.test(sketch), 'no Mapbox key in sketch.js');
  const gui = await VtsPage.open(page);
  await expect
    .poll(() => gui.mapRequests.length, { message: 'no Mapbox static map request (is the Mapbox key set in sketch.js?)' })
    .toBeGreaterThan(0);
  const url = new URL(gui.mapRequests[0]);
  const m = url.pathname.match(/\/styles\/v1\/([^/]+)\/([^/]+)\/static\/(-?[\d.]+),(-?[\d.]+),([\d.]+)(?:,[^/]*)?\/(\d+)x(\d+)/);
  expect(m, `unexpected map URL ${url.pathname}`).not.toBeNull();
  const [, , style, lng, lat, zoom, width, height] = m!;
  expect({ style, lng: Number(lng), lat: Number(lat), zoom: Number(zoom), width: Number(width), height: Number(height) }).toEqual({
    style: 'dark-v9',
    lng: MAP.lng,
    lat: MAP.lat,
    zoom: MAP.zoom,
    width: MAP.width,
    height: MAP.height,
  });
});

test('case 30: messages sent on open, on Start, and on a second Start', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await page.waitForTimeout(1500);
  expect(gui.sentCommands()).toEqual([{ command: 'initLines' }]);

  await gui.setSlider(0, 7);
  await gui.setSlider(1, 3);
  const startedAt = Date.now();
  await gui.startButton().click();
  await page.waitForTimeout(3500);
  const secondClickAt = Date.now();
  await gui.startButton().click();
  await page.waitForTimeout(1500);

  const starts = gui.sentOf('start');
  expect(starts.map((f) => f.data)).toEqual([{ command: 'start', numTimeSteps: 7, timeBetweenVehicles: [3, 5] }]);
  expect(gui.sentCommands()[1], 'start is sent right after initLines').toEqual(starts[0].data);
  expect(starts[0].t).toBeLessThan(secondClickAt);

  const after = gui.sentCommands(startedAt).filter((c) => c.command !== 'start');
  expect(new Set(after.map((c) => c.command))).toEqual(new Set(['getRoutes', 'getVehicles', 'update']));

  const updates = gui.sentOf('update').map((f) => f.t);
  expect(updates.length, 'about one update per second for ~5 s').toBeGreaterThanOrEqual(3);
  expect(updates.length).toBeLessThanOrEqual(6);
  for (let i = 1; i < updates.length; i++) {
    expect(updates[i] - updates[i - 1], 'updates are about a second apart').toBeGreaterThanOrEqual(900);
  }
});

test('case 31: Pause does nothing before Start, then toggles Pause/Resume', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.pauseButton().click();
  await page.waitForTimeout(500);
  await expect(gui.pauseButton()).toHaveText('Pause');
  expect(gui.sentCommands()).toEqual([{ command: 'initLines' }]);

  await gui.startButton().click();
  await expect.poll(() => gui.sentOf('start').map((f) => f.data)).toEqual([{ command: 'start', numTimeSteps: 50, timeBetweenVehicles: [5, 5] }]);

  await gui.pauseButton().click();
  await expect(gui.pauseButton()).toHaveText('Resume');
  await expect.poll(() => gui.sentOf('pause').length).toBe(1);

  await gui.pauseButton().click();
  await expect(gui.pauseButton()).toHaveText('Pause');
  await expect.poll(() => gui.sentOf('pause').length).toBe(2);
  expect(gui.sentOf('pause').map((f) => f.data)).toEqual([{ command: 'pause' }, { command: 'pause' }]);
});

test('case 32: vehicles are drawn in their colours and move after one more step', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();

  const blegen = DEFAULT_CONFIG.stops.find((s) => s.id === 100)!;
  const coffman = DEFAULT_CONFIG.stops.find((s) => s.id === 101)!;
  let vs = gui.latestVehicles();
  const bus = vehicle(vs, 1000);
  expect(bus.position).toEqual({ latitude: blegen.latitude, longitude: blegen.longitude });
  // Both are empty at time unit 1 (nobody is waiting yet), so their bodies are see-through:
  // maroon and gold with alpha 50 over the grey map.
  expect(bus.numPassengers).toBe(0);
  expect(vehicle(vs, 2000).numPassengers).toBe(0);
  await expectBody(gui, 1000, 'bus 1000', 2, [127, 103, 108]);
  await expectBody(gui, 2000, 'train 2000', 2, [153, 143, 113]);

  // Resume, let one more update through, pause again. The reply that shows the step can arrive
  // a few frames after the pause on a busy machine: wait for it instead of a fixed delay.
  await gui.stepOnce();
  await expect
    .poll(() => gui.latestVehicles().find((v) => v.id === 1000)?.position.longitude, { timeout: 5000 })
    .toBeGreaterThan(blegen.longitude);
  await gui.nextFrames();

  vs = gui.latestVehicles();
  const moved = vehicle(vs, 1000);
  // part of the way from Blegen Hall to Coffman (strictly between them)
  expect(moved.position.longitude).toBeGreaterThan(blegen.longitude);
  expect(moved.position.longitude).toBeLessThan(coffman.longitude);
  const t = (moved.position.longitude - blegen.longitude) / (coffman.longitude - blegen.longitude);
  expect(moved.position.latitude).toBeCloseTo(blegen.latitude + t * (coffman.latitude - blegen.latitude), 9);
  // between its first two stops nobody got on: still empty, the same colour at its new place
  expect(moved.numPassengers).toBe(0);
  await expectBody(gui, 1000, 'bus 1000 after one step', 2, [127, 103, 108]);

  // the old spot shows only the stop circle of Blegen Hall (stop 100), filled in the colour of its
  // count in the latest updateRoutes (sampled below the stop's id label; the point lies outside the
  // circle of Blegen Hall West Bound, 116). Read again if a newer reply arrived meanwhile.
  const old = stopPx(blegen);
  await expect(async () => {
    const routes = gui.latestRoutes();
    const n = routes.flatMap((r) => r.stops).find((s) => s.id === 100)!.numPeople;
    const p = await gui.pixel(old.x - 4, old.y + 9);
    expect(gui.latestRoutes(), 'a newer updateRoutes arrived while the pixel was read').toEqual(routes);
    expect(near(p, stopRgb(n)), `old bus spot pixel ${p} should be the stop circle in its crowding colour ${stopRgb(n)} (${n} waiting)`).toBe(true);
  }).toPass({ timeout: 5000 });
});

test('case 33: stops are circles colored by crowding, 25 px across, with their id in black', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  const vs = gui.latestVehicles();
  const routes = gui.latestRoutes();
  const stops = routes.flatMap((r) => r.stops);
  expect(stops).toHaveLength(23);

  const texts = await gui.frameTexts();
  for (const s of stops) {
    const c = px(s);
    const label = texts.find((t) => t.text === String(s.id) && Math.abs(t.x - c.x) < 1 && Math.abs(t.y - c.y) < 1);
    expect(label, `stop ${s.id}: its id should be written at the stop's position`).toBeTruthy();
    expect(label!.fill, `stop ${s.id}: id colour`).toBe('#000000');
  }

  // The id label is drawn centred on the stop, so the fill is sampled above and below it, and the
  // size is measured along the vertical axis. The fill is the crowding colour of the stop's count in
  // the latest updateRoutes.
  const fillRun = async (fillRgb: [number, number, number], x: number, y: number, dy: number) => {
    let n = 0;
    while (n < 20 && near(await gui.pixel(x, y + dy * (n + 1)), fillRgb)) n++;
    return n;
  };
  const isolated = stops.filter((s) => {
    const c = px(s);
    const others = stops.filter((o) => o.id !== s.id).map(px);
    return others.every((o) => Math.hypot(o.x - c.x, o.y - c.y) > 30) && !nearVehicle(vs, c.x, c.y, 20);
  });
  expect(isolated.length, 'enough isolated stops to measure').toBeGreaterThanOrEqual(3);
  for (const s of isolated) {
    const c = px(s);
    const x = Math.round(c.x);
    const y = Math.round(c.y);
    // the stop's count, read again if a newer updateRoutes arrived while its inside pixels were read
    let fillRgb: [number, number, number] = [0, 0, 0];
    await expect(async () => {
      const routes = gui.latestRoutes();
      const numPeople = routes.flatMap((r) => r.stops).find((o) => o.id === s.id)!.numPeople;
      fillRgb = stopRgb(numPeople);
      const inside = [await gui.pixel(x, y - 9), await gui.pixel(x, y + 9)];
      expect(gui.latestRoutes(), 'a newer updateRoutes arrived while the pixels were read').toEqual(routes);
      for (const [i, p] of inside.entries()) {
        expect(near(p, fillRgb), `stop ${s.id}: pixel inside the circle at (0,${i === 0 ? -9 : 9}) is ${p}, expected ${fillRgb}`).toBe(true);
      }
    }).toPass({ timeout: 5000 });
    // vertical diameter: the fill from the label's edge (±7) out to the circle's edge
    const diameter = 7 + (await fillRun(fillRgb, x, y - 7, -1)) + 7 + (await fillRun(fillRgb, x, y + 7, 1)) + 1;
    expect(diameter, `stop ${s.id}: circle diameter`).toBeGreaterThanOrEqual(22);
    expect(diameter, `stop ${s.id}: circle diameter`).toBeLessThanOrEqual(26);
    // horizontal chord 8 px below the centre: 2*sqrt(12.5^2 - 8^2) ≈ 19 px
    let left = 0;
    while (left < 20 && near(await gui.pixel(x - left - 1, y + 8), fillRgb)) left++;
    let right = 0;
    while (right < 20 && near(await gui.pixel(x + right + 1, y + 8), fillRgb)) right++;
    const chord = left + right + 1;
    expect(chord, `stop ${s.id}: chord 8 px below the centre`).toBeGreaterThanOrEqual(16);
    expect(chord, `stop ${s.id}: chord 8 px below the centre`).toBeLessThanOrEqual(22);
    for (const [dx, dy] of [[-17, 0], [17, 0], [0, 17], [0, -17]]) {
      const outside = await gui.pixel(c.x + dx, c.y + dy);
      expect(near(outside, fillRgb), `stop ${s.id}: pixel outside the circle at (${dx},${dy}) is ${outside}`).toBe(false);
    }
  }
});

test('case 34: neighbouring stops are joined by a light grey 4 px line', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  const vs = gui.latestVehicles();
  const routes = gui.latestRoutes();
  const stopPoints = routes.flatMap((r) => r.stops).map(px);

  const segments = routes.flatMap((r) => r.stops.slice(1).map((s, i) => [px(r.stops[i]), px(s)] as const));
  const distToSeg = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  };

  // segment midpoints with nothing else drawn nearby
  const candidates = segments.filter(([a, b], i) => {
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (Math.hypot(b.x - a.x, b.y - a.y) < 40) return false;
    if (stopPoints.some((s) => Math.hypot(s.x - mid.x, s.y - mid.y) < 20)) return false;
    if (nearVehicle(vs, mid.x, mid.y, 15)) return false;
    return segments.every(([c, d], j) => j === i || distToSeg(mid, c, d) > 10);
  });
  expect(candidates.length, 'enough clear segments to check').toBeGreaterThanOrEqual(3);

  for (const [a, b] of candidates) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const where = `segment (${a.x.toFixed(0)},${a.y.toFixed(0)})→(${b.x.toFixed(0)},${b.y.toFixed(0)})`;
    const midPixel = await gui.pixel(mid.x, mid.y);
    expect(near(midPixel, ROUTE_RGB), `${where}: midpoint is ${midPixel}, expected the route colour ${ROUTE_RGB}`).toBe(true);
    let onLine = 0;
    for (let k = -8; k <= 8; k++) if (isRoute(await gui.pixel(mid.x + nx * k, mid.y + ny * k))) onLine++;
    expect(onLine, `${where}: line thickness in px`).toBeGreaterThanOrEqual(3);
    expect(onLine, `${where}: line thickness in px`).toBeLessThanOrEqual(6);
    for (const k of [-8, 8]) {
      const p = await gui.pixel(mid.x + nx * k, mid.y + ny * k);
      expect(near(p, MAP_BG, 10), `${where}: background next to the line is ${p}`).toBe(true);
    }
  }
});

test('case 35: hovering a vehicle shows its passengers, capacity and CO2', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();

  for (const [id, capacity] of [
    [1000, 60],
    [2000, 120],
  ] as const) {
    const v = vehicle(gui.latestVehicles(), id);
    const c = px(v);
    await gui.mouseMove(c.x, c.y);
    await gui.nextFrames();
    const latest = vehicle(gui.latestVehicles(), id);
    const texts = (await gui.frameTexts()).map((t) => t.text);
    expect(texts, `hover box for vehicle ${id}`).toEqual(
      expect.arrayContaining([`Num passengers: ${latest.numPassengers}`, `Capacity: ${capacity}`, `CO2: ${latest.co2}`]),
    );
    expect(latest.capacity).toBe(capacity);
  }

  await page.mouse.move(1, 1);
  await gui.nextFrames();
  const texts = (await gui.frameTexts()).map((t) => t.text);
  expect(texts.filter((t) => /^(Num passengers|Capacity|CO2|People waiting):/.test(t))).toEqual([]);
});

test('case 36: hovering a stop shows how many people are waiting', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  const vs = gui.latestVehicles();
  const stops = gui.latestRoutes().flatMap((r) => r.stops);

  const isolated = stops.filter((s) => {
    const c = px(s);
    return stops.every((o) => o.id === s.id || Math.hypot(px(o).x - c.x, px(o).y - c.y) > 30) && !nearVehicle(vs, c.x, c.y, 30);
  });
  expect(isolated.length).toBeGreaterThan(0);
  const target = [...isolated].sort((a, b) => b.numPeople - a.numPeople)[0];
  const c = px(target);
  await gui.mouseMove(c.x, c.y);
  await gui.nextFrames();
  const latest = gui.latestRoutes().flatMap((r) => r.stops).find((s) => s.id === target.id)!;
  const texts = (await gui.frameTexts()).map((t) => t.text);
  expect(texts, `hover box for stop ${target.id}`).toContain(`People waiting: ${latest.numPeople}`);
  expect(texts.filter((t) => t.startsWith('Num passengers'))).toEqual([]);
});

test('case 50: the dropdown menu sends lineIssue only after Start', async ({ page }) => {
  const gui = await VtsPage.open(page);
  const lineIssues = () => gui.sentOf('lineIssue').map((f) => f.data);

  // before Start: nothing is sent
  await gui.dropdown().selectOption({ label: '10000 Campus Connector (Bus)' });
  await gui.nextFrames();
  expect(gui.sentCommands()).toEqual([{ command: 'initLines' }]);

  await gui.startButton().click();
  await expect.poll(() => gui.sentOf('start').length).toBe(1);

  await gui.dropdown().selectOption({ label: '10001 Express Train (Train)' });
  await expect.poll(lineIssues).toEqual([{ command: 'lineIssue', id: '10001' }]);

  // the empty entry sends nothing; the same line again sends the message a second time
  await gui.dropdown().selectOption({ index: 0 });
  await gui.nextFrames();
  expect(lineIssues()).toHaveLength(1);
  await gui.dropdown().selectOption({ label: '10001 Express Train (Train)' });
  await expect.poll(lineIssues).toEqual([
    { command: 'lineIssue', id: '10001' },
    { command: 'lineIssue', id: '10001' },
  ]);

  // the server keeps answering
  const from = gui.received.length;
  await expect
    .poll(() => gui.received.slice(from).filter((f) => f.data.command === 'updateVehicles').length, { timeout: 5000 })
    .toBeGreaterThan(3);
});

// ---------------------------------------------------------------- cases 58–60
// The text of the observed vehicle. The server sends it as one `observedVehicle` message and the
// page draws it on a dark panel in the top left corner of the map: the panel starts 10 px inside
// the map, at (260, 11), and is 340 px wide; one fillText per line, in white, at x 268.
// Nothing here waits for a fixed time:
//  * "the click sent nothing" is read from the order of the frames the page sent;
//  * a text is read from the canvas only after the page has received the message that carries it;
//  * the page sends `getVehicles` before `update` in the same frame, so a text is compared with
//    an `updateVehicles` that was received after its `observedVehicle`.
const PANEL = { x: IMAGE_X + 10, y: IMAGE_Y + 10, width: 340 }; // its height is 15 px per line + 10
const TEXT_X = PANEL.x + 8; // 268
const TEXT_Y = PANEL.y + 5; // top of the first line: 16
const LINE_HEIGHT = 15;
const PANEL_POINT = { x: PANEL.x + 325, y: PANEL.y + 18 }; // in the panel, between two lines and right of every text
const PANEL_COLOUR = blend([0, 0, 0], 180); // black with alpha 180 over the grey map
const NO_VEHICLE = { x: 700, y: 550 }; // a point of the map far from the first stops of both lines

const registered = (gui: VtsPage) => gui.sentOf('registerVehicle').map((f) => f.data);
const observedCount = (gui: VtsPage) => gui.received.filter((f) => f.data.command === 'observedVehicle').length;

/** The six lines of a vehicle as `updateVehicles` reports it; `co2` is newest first. */
function linesOf(v: VehicleMsg, co2: number[]): string[] {
  const type = { BUS_VEHICLE: 'BUS', TRAIN_VEHICLE: 'TRAIN' }[v.type];
  return [
    `${v.id}`,
    '-----------------------------',
    `* Type: ${type}`,
    `* Position: (${v.position.longitude},${v.position.latitude})`,
    `* Passengers: ${v.numPassengers}`,
    `* CO2: ${co2.join(', ')}`,
  ];
}

/** What the last frame wrote in the place of the panel, top to bottom. An empty text draws nothing. */
async function drawnInPanel(gui: VtsPage) {
  return (await gui.frameTexts())
    .filter((t) => t.x === TEXT_X && t.y >= PANEL.y && t.y < PANEL.y + 6 * LINE_HEIGHT + 10)
    .sort((a, b) => a.y - b.y);
}

/** No text and no panel: the place of the panel shows the bare map. */
async function expectNoPanel(gui: VtsPage) {
  expect(await drawnInPanel(gui)).toEqual([]);
  const pixel = await gui.pixel(PANEL_POINT.x, PANEL_POINT.y);
  expect(near(pixel, MAP_BG), `pixel ${pixel} in the place of the panel, expected the bare map`).toBe(true);
}

/** Clicks a point that is on no vehicle: the page sends no `registerVehicle`. */
async function clickOnNoVehicle(gui: VtsPage, at: { x: number; y: number }) {
  for (const v of gui.latestVehicles()) {
    const p = px(v);
    expect(Math.hypot(p.x - at.x, p.y - at.y), `distance to vehicle ${v.id}`).toBeGreaterThanOrEqual(40);
  }
  const before = gui.sent.length;
  await gui.mouseClick(at.x, at.y);
  // the page sends getVehicles in every frame; a registerVehicle of the click would come before the next one
  await gui.nextFrames();
  const next = await gui.waitForSent('getVehicles', gui.sent.length - 1);
  expect(gui.sent.slice(before, next).filter((f) => f.data.command === 'registerVehicle')).toEqual([]);
}

/** Clicks a point that is on a vehicle and waits until the page has received and drawn the text. */
async function clickOnVehicle(gui: VtsPage, at: { x: number; y: number }) {
  const before = observedCount(gui);
  await gui.mouseClick(at.x, at.y);
  await expect.poll(() => observedCount(gui), { message: 'no observedVehicle received' }).toBe(before + 1);
  await gui.nextFrames();
}

/** The vehicles of the first `updateVehicles` received after the latest `observedVehicle`. */
async function vehiclesAfterObserved(gui: VtsPage): Promise<VehicleMsg[]> {
  const commands = () => gui.received.map((f) => f.data.command);
  const index = () => commands().indexOf('updateVehicles', commands().lastIndexOf('observedVehicle'));
  await expect.poll(index, { message: 'no updateVehicles after the observedVehicle' }).toBeGreaterThan(-1);
  return gui.received[index()].data.vehicles;
}

/** The text is drawn as six lines in white at x 268, 15 px apart from y 16, on the dark panel. */
async function expectDrawnText(gui: VtsPage, lines: string[]) {
  const drawn = await drawnInPanel(gui);
  expect(drawn.map((t) => t.text)).toEqual(lines);
  expect(drawn.map((t) => [t.x, t.y, t.fill])).toEqual(lines.map((_, i) => [TEXT_X, TEXT_Y + i * LINE_HEIGHT, '#ffffff']));
  const pixel = await gui.pixel(PANEL_POINT.x, PANEL_POINT.y);
  expect(near(pixel, PANEL_COLOUR), `pixel ${pixel} of the panel, expected ${PANEL_COLOUR}`).toBe(true);
}

test('case 58: a click on a vehicle shows its text in a panel on the map', async ({ page }) => {
  const gui = await VtsPage.open(page);

  // before Start there is no vehicle: the click sends nothing, and nothing is shown
  await gui.mouseClick(700, 300);
  await gui.nextFrames();
  await expectNoPanel(gui);
  await gui.startAndPauseOnFirstVehicles();
  expect(gui.sentCommands().slice(0, 2).map((c) => c.command)).toEqual(['initLines', 'start']);

  // time unit 1, paused. A click on no vehicle while nothing is observed
  await clickOnNoVehicle(gui, NO_VEHICLE);
  await expectNoPanel(gui);

  // a click on bus 1000
  const bus = vehicle(gui.latestVehicles(), 1000);
  const busLines = linesOf(bus, [bus.co2]);
  await clickOnVehicle(gui, px(bus));
  expect(registered(gui)).toEqual([{ command: 'registerVehicle', id: 1000 }]);
  await expectDrawnText(gui, busLines);
  expect(busLines[5]).toMatch(/^\* CO2: \d+$/); // one value

  // 24 px to the right: outside the drawn shape, inside the area of the box at the pointer
  await clickOnVehicle(gui, { x: px(bus).x + 24, y: px(bus).y });
  expect(registered(gui)).toEqual([
    { command: 'registerVehicle', id: 1000 },
    { command: 'registerVehicle', id: 1000 },
  ]);
  await expectDrawnText(gui, busLines);

  // a click on no vehicle: the text stays
  await clickOnNoVehicle(gui, NO_VEHICLE);
  await expectDrawnText(gui, busLines);

  // a click on train 2000 replaces the text
  const train = vehicle(gui.latestVehicles(), 2000);
  const trainLines = linesOf(train, [train.co2]);
  await clickOnVehicle(gui, px(train));
  expect(registered(gui).slice(2)).toEqual([{ command: 'registerVehicle', id: 2000 }]);
  await expectDrawnText(gui, trainLines);
  expect(trainLines[2]).toBe('* Type: TRAIN');

  // the pointer is still on the train: the box at the pointer shows the same passengers and CO2
  const texts = (await gui.frameTexts()).map((t) => t.text);
  expect(texts).toEqual(
    expect.arrayContaining([`Num passengers: ${train.numPassengers}`, 'Capacity: 120', `CO2: ${train.co2}`]),
  );

  // after a click on no vehicle the text keeps following the train: one more time unit
  await clickOnNoVehicle(gui, NO_VEHICLE);
  const before = observedCount(gui);
  await gui.stepOnce();
  await expect.poll(() => observedCount(gui), { message: 'no observedVehicle after the time unit' }).toBe(before + 1);
  const moved = vehicle(await vehiclesAfterObserved(gui), 2000);
  await gui.nextFrames();
  expect(moved.position).not.toEqual(train.position);
  await expectDrawnText(gui, linesOf(moved, [moved.co2, train.co2])); // two values, the new one first
});

test('case 59: the text disappears when the observed vehicle leaves', async ({ page }) => {
  test.setTimeout(90_000);
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  const train = vehicle(gui.latestVehicles(), 2000);
  await clickOnVehicle(gui, px(train));
  await expectDrawnText(gui, linesOf(train, [train.co2]));

  // resume: train 2000 completes its trip in time unit 10, and the server sends the empty text
  await gui.clickPause();
  const observedTexts = () => gui.received.filter((f) => f.data.command === 'observedVehicle').map((f) => f.data.text as string);
  await expect.poll(() => observedTexts().includes(''), { timeout: 30_000, message: 'no empty observedVehicle' }).toBe(true);
  const texts = observedTexts();
  expect(texts.indexOf('')).toBe(texts.length - 1);
  for (const text of texts.slice(0, -1)) {
    expect(text.split('\n')).toHaveLength(6);
    expect(text.split('\n')[0]).toBe('2000');
  }

  const vs = await vehiclesAfterObserved(gui);
  expect(vs.map((v) => v.id)).not.toContain(2000);
  await gui.nextFrames();
  await expectNoPanel(gui);

  // the server keeps answering
  const from = gui.received.length;
  await expect
    .poll(() => gui.received.slice(from).filter((f) => f.data.command === 'updateVehicles').length, { timeout: 5000 })
    .toBeGreaterThan(3);
});

test('case 60: a click on two vehicles at the same place chooses the one that entered service first', async ({ page }) => {
  const gui = await VtsPage.open(page);
  // a bus and a train every time unit
  await gui.setSlider(1, 1);
  await gui.setSlider(2, 1);
  await gui.startAndPauseOnFirstVehicles();

  // an issue on the bus line at time unit 1: bus 1000 stays at its first stop, where bus 1001 appears
  await gui.dropdown().selectOption({ label: '10000 Campus Connector (Bus)' });
  await expect.poll(() => gui.sentOf('lineIssue').map((f) => f.data)).toEqual([{ command: 'lineIssue', id: '10000' }]);
  await gui.stepOnce();
  const busIds = () => gui.latestVehicles().filter((v) => v.type === 'BUS_VEHICLE').map((v) => v.id);
  await expect.poll(busIds).toEqual([1000, 1001]);
  await gui.nextFrames();

  const vs = gui.latestVehicles();
  const firstStop = { longitude: -93.243774, latitude: 44.972392 };
  expect(vehicle(vs, 1000).position).toEqual(firstStop);
  expect(vehicle(vs, 1001).position).toEqual(firstStop);

  await clickOnVehicle(gui, px(vehicle(vs, 1000)));
  expect(registered(gui)).toEqual([{ command: 'registerVehicle', id: 1000 }]);
  expect((await drawnInPanel(gui))[0]).toMatchObject({ text: '1000', x: TEXT_X });
});
