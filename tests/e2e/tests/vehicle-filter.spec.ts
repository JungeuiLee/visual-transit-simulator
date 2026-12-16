// Cases 70–74: the vehicle type filter. Two checkboxes, "Show buses" and "Show trains", both
// checked when the page loads; unchecking one hides that type of vehicle on the map. The filter
// only changes what the page draws and what the pointer can reach: the page sends nothing new
// and the simulation runs the same way.
//
// Server: normal (random) mode, default config, like the other GUI cases (project gui). Nothing
// here depends on random passengers: the cases check which ids and bodies are drawn, which hover
// texts appear and which frames the page sends. At time unit 1 bus 1000 and train 2000 are at
// the first stops of their lines (`startAndPauseOnFirstVehicles`).
//
// "Drawn" is read from the canvas: the id of a vehicle is drawn as text in its body
// (`frameTexts`), and the body pixels at its clear points (`clearBodyPoints`) are the vehicle's
// colour (`expectBody`) when it is drawn, the bare grey map when it is not.

import { expect, test } from '@playwright/test';
import { MAP_BG, VtsPage, clearBodyPoints, expectBody, near, toCanvas } from '../lib/gui';
import { type VehicleMsg } from '../lib/ws-client';

const px = (o: { position: { latitude: number; longitude: number } }) => toCanvas(o.position.latitude, o.position.longitude);
const vehicle = (gui: VtsPage, id: number) => {
  const v = gui.latestVehicles().find((x) => x.id === id);
  if (!v) throw new Error(`vehicle ${id} not in the latest updateVehicles message`);
  return v;
};
const stopIds = (gui: VtsPage) => [...new Set(gui.latestRoutes().flatMap((r) => r.stops.map((s) => String(s.id))))];

/** Unchecks or checks a box and waits until a few frames have been drawn with it. */
async function setBox(gui: VtsPage, box: 'buses' | 'trains', checked: boolean) {
  const loc = box === 'buses' ? gui.showBusesBox() : gui.showTrainsBox();
  await loc.setChecked(checked);
  await gui.nextFrames();
}

/** The vehicle is drawn: its id is among the drawn texts and its body has its colour. */
async function expectDrawn(gui: VtsPage, id: number, what: string) {
  expect(await gui.textsDrawn(), `${what}: id ${id} drawn`).toContain(String(id));
  await expectBody(gui, id, what, 2);
}

/** The vehicle is not drawn: no id, and the bare map where its body would be. */
async function expectHidden(gui: VtsPage, id: number, what: string) {
  expect(await gui.textsDrawn(), `${what}: id ${id} drawn`).not.toContain(String(id));
  const v: VehicleMsg = vehicle(gui, id);
  const points = clearBodyPoints(v, gui.latestVehicles(), gui.latestRoutes());
  expect(points.length, `${what}: clear points of vehicle ${id}`).toBeGreaterThanOrEqual(2);
  for (const p of points) {
    const pixel = await gui.pixel(p.x, p.y);
    expect(near(pixel, MAP_BG), `${what}: pixel ${pixel} at (${Math.round(p.x)}, ${Math.round(p.y)}) is not the bare map`).toBe(true);
  }
}

/** Every stop id is still drawn. */
async function expectStopsDrawn(gui: VtsPage, what: string) {
  const ids = stopIds(gui);
  expect(ids.length).toBeGreaterThan(0);
  expect(await gui.textsDrawn(), `${what}: stop ids`).toEqual(expect.arrayContaining(ids));
}

test('case 70: two checkboxes below the dropdown, both checked', async ({ page }) => {
  const gui = await VtsPage.open(page);

  const boxes = [
    { label: 'Show buses', loc: gui.showBusesBox(), top: '640px' },
    { label: 'Show trains', loc: gui.showTrainsBox(), top: '665px' },
  ];
  for (const b of boxes) {
    await expect(b.loc, b.label).toHaveCount(1);
    await expect(b.loc, b.label).toBeChecked();
    await expect(b.loc, b.label).toHaveAttribute('type', 'checkbox');
    // p5 positions the div that holds the input and its label
    const style = await b.loc.locator('..').evaluate((el) => ({
      tag: el.tagName,
      text: el.textContent,
      left: getComputedStyle(el).left,
      top: getComputedStyle(el).top,
      width: getComputedStyle(el).width,
    }));
    expect(style, b.label).toEqual({ tag: 'DIV', text: b.label, left: '10px', top: b.top, width: '200px' });
  }

  // the other controls keep their places (case 28)
  const controls = [
    { name: 'Start', loc: gui.startButton(), top: '550px' },
    { name: 'Pause', loc: gui.pauseButton(), top: '580px' },
    { name: 'dropdown', loc: gui.dropdown(), top: '610px' },
  ];
  for (const c of controls) {
    const top = await c.loc.evaluate((el) => getComputedStyle(el).top);
    expect(top, c.name).toBe(c.top);
  }
  await expect(gui.sliders()).toHaveCount(3);

  // both boxes are inside the 1280×720 window
  for (const b of boxes) {
    const box = await b.loc.boundingBox();
    expect(box, b.label).not.toBeNull();
    expect(box!.y + box!.height, `${b.label}: bottom`).toBeLessThanOrEqual(720);
  }
});

test('case 71: an unchecked type is not drawn, a checked one is', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();

  // both checked: as before the feature
  await expectDrawn(gui, 1000, 'both checked, bus 1000');
  await expectDrawn(gui, 2000, 'both checked, train 2000');
  await expectStopsDrawn(gui, 'both checked');

  // buses hidden: no bus, the train and every stop are still drawn
  await setBox(gui, 'buses', false);
  await expectHidden(gui, 1000, 'buses hidden, bus 1000');
  await expectDrawn(gui, 2000, 'buses hidden, train 2000');
  await expectStopsDrawn(gui, 'buses hidden');

  // checked again: the bus is back at once, drawn where the latest updateVehicles puts it (still
  // paused, no new time unit)
  await setBox(gui, 'buses', true);
  await expectDrawn(gui, 1000, 'buses shown again, bus 1000');
  const at = px(vehicle(gui, 1000));
  const idText = (await gui.frameTexts()).filter((t) => t.text === '1000');
  expect(idText, 'bus 1000: id drawn once').toHaveLength(1);
  expect(Math.abs(idText[0].x - at.x), `bus 1000: id drawn at x ${idText[0].x}, expected ${at.x}`).toBeLessThanOrEqual(1);
  expect(Math.abs(idText[0].y - at.y), `bus 1000: id drawn at y ${idText[0].y}, expected ${at.y}`).toBeLessThanOrEqual(1);

  // trains hidden: no train, the bus and every stop are still drawn
  await setBox(gui, 'trains', false);
  await expectHidden(gui, 2000, 'trains hidden, train 2000');
  await expectDrawn(gui, 1000, 'trains hidden, bus 1000');
  await expectStopsDrawn(gui, 'trains hidden');

  // both hidden: no vehicle, every stop
  await setBox(gui, 'buses', false);
  await expectHidden(gui, 1000, 'both hidden, bus 1000');
  await expectHidden(gui, 2000, 'both hidden, train 2000');
  await expectStopsDrawn(gui, 'both hidden');

  // both checked again: as before the feature
  await setBox(gui, 'buses', true);
  await setBox(gui, 'trains', true);
  await expectDrawn(gui, 1000, 'both checked again, bus 1000');
  await expectDrawn(gui, 2000, 'both checked again, train 2000');

  // trains hidden over 10 time units (SC-001): after every step, no train id is drawn and the id
  // of every bus of the latest updateVehicles is
  await setBox(gui, 'trains', false);
  for (let unit = 2; unit <= 11; unit++) {
    const before = JSON.stringify(gui.latestVehicles());
    await gui.stepOnce();
    await expect.poll(() => JSON.stringify(gui.latestVehicles()) !== before, { message: `time unit ${unit}: no new updateVehicles` }).toBe(true);
    // a reply can arrive a few frames after the pause: read the vehicles, then the texts, and
    // repeat until both are from the same list
    await expect(async () => {
      const vehicles = gui.latestVehicles();
      await gui.nextFrames();
      const texts = await gui.textsDrawn();
      expect(gui.latestVehicles(), 'a newer updateVehicles arrived').toEqual(vehicles);
      const buses = vehicles.filter((v) => v.type === 'BUS_VEHICLE').map((v) => String(v.id));
      const trains = vehicles.filter((v) => v.type === 'TRAIN_VEHICLE').map((v) => String(v.id));
      expect(buses.length, `time unit ${unit}: buses on the map`).toBeGreaterThan(0);
      expect(texts, `time unit ${unit}: every bus id drawn`).toEqual(expect.arrayContaining(buses));
      for (const id of trains) expect(texts, `time unit ${unit}: train ${id} drawn`).not.toContain(id);
    }).toPass({ timeout: 5000 });
  }
});

test('case 72: the filter sends nothing and works before Start, while running and while paused', async ({ page }) => {
  const gui = await VtsPage.open(page);
  const from = gui.sent.length;

  // before Start the page sends nothing frame by frame, so every frame sent now would come from a
  // box: toggling both boxes must send no frame at all
  for (const checked of [false, true, false, true]) {
    await setBox(gui, 'buses', checked);
    await setBox(gui, 'trains', checked);
  }
  expect(gui.sent.slice(from).map((f) => f.data), 'frames sent while toggling before Start').toEqual([]);

  // before Start: hide the trains; when the first vehicles appear, the train is not drawn
  await setBox(gui, 'trains', false);
  await gui.startAndPauseOnFirstVehicles();
  await expectHidden(gui, 2000, 'trains hidden before Start, train 2000');
  await expectDrawn(gui, 1000, 'trains hidden before Start, bus 1000');

  // while paused: the boxes still work
  await setBox(gui, 'buses', false);
  await expectHidden(gui, 1000, 'paused, buses hidden, bus 1000');
  await setBox(gui, 'buses', true);
  await setBox(gui, 'trains', true);
  await expectDrawn(gui, 2000, 'paused, trains shown, train 2000');

  // while running: toggle both boxes; the simulation goes on to new time units
  const before = JSON.stringify(gui.latestVehicles());
  await gui.clickPause();
  await expect(gui.pauseButton()).toHaveText('Pause');
  for (const checked of [false, true, false, true]) {
    await setBox(gui, 'buses', checked);
    await setBox(gui, 'trains', !checked);
  }
  await expect
    .poll(() => JSON.stringify(gui.latestVehicles()) !== before, { timeout: 10_000, message: 'no new time unit while running' })
    .toBe(true);
  // the boxes now: buses shown, trains hidden
  await expect(gui.showBusesBox()).toBeChecked();
  await expect(gui.showTrainsBox()).not.toBeChecked();
  // read the vehicles, then the texts, and repeat until both are from the same list
  await expect(async () => {
    const vehicles = gui.latestVehicles();
    await gui.nextFrames();
    const texts = await gui.textsDrawn();
    expect(gui.latestVehicles(), 'a newer updateVehicles arrived').toEqual(vehicles);
    const buses = vehicles.filter((v) => v.type === 'BUS_VEHICLE').map((v) => String(v.id));
    expect(buses.length, 'running: buses on the map').toBeGreaterThan(0);
    expect(texts, 'running: every bus id drawn').toEqual(expect.arrayContaining(buses));
    for (const v of vehicles) {
      if (v.type === 'TRAIN_VEHICLE') expect(texts, `running, train ${v.id}`).not.toContain(String(v.id));
    }
  }).toPass({ timeout: 10_000 });
  await gui.clickPause();
  await expect(gui.pauseButton()).toHaveText('Resume');

  // nothing was sent because of the boxes: only the traffic of the page as it was before
  const commands = new Set(gui.sent.slice(from).map((f) => f.data.command));
  expect([...commands].sort()).toEqual(['getRoutes', 'getVehicles', 'pause', 'start', 'update']);
  expect(gui.sent.slice(from).filter((f) => f.data.command === 'start')).toHaveLength(1);
});

const VEHICLE_HOVER = /^(Num passengers|Capacity|CO2):/;
const TEXT_X = 268; // where the text of the observed vehicle is drawn, in its panel on the map (case 58)

/** Moves the pointer to (x, y) and returns the texts drawn a few frames later. */
async function hover(gui: VtsPage, at: { x: number; y: number }) {
  await gui.mouseMove(at.x, at.y);
  await gui.nextFrames();
  return gui.textsDrawn();
}

/** Clicks at (x, y) and returns the `registerVehicle` frames sent before the next `getVehicles`. */
async function click(gui: VtsPage, at: { x: number; y: number }) {
  const before = gui.sent.length;
  await gui.mouseClick(at.x, at.y);
  await gui.nextFrames();
  const next = await gui.waitForSent('getVehicles', gui.sent.length - 1);
  return gui.sent.slice(before, next).filter((f) => f.data.command === 'registerVehicle').map((f) => f.data);
}

test('case 73: a hidden vehicle shows no hover text and cannot be clicked', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  const bus = px(vehicle(gui, 1000));
  const train = px(vehicle(gui, 2000));

  // buses hidden: over bus 1000 there is no vehicle text; the stop under it shows its own
  await setBox(gui, 'buses', false);
  let texts = await hover(gui, bus);
  expect(texts.filter((t) => VEHICLE_HOVER.test(t)), 'hover over hidden bus 1000').toEqual([]);
  const stop = gui
    .latestRoutes()
    .flatMap((r) => r.stops)
    .find((s) => {
      const c = px(s);
      return Math.abs(c.x - bus.x) < 13 && Math.abs(c.y - bus.y) < 13;
    });
  expect(stop, 'bus 1000 is at its first stop at time unit 1').toBeDefined();
  expect(texts, `hover over hidden bus 1000 at stop ${stop!.id}`).toContain(`People waiting: ${stop!.numPeople}`);

  // a click on hidden bus 1000 selects nothing
  expect(await click(gui, bus), 'click on hidden bus 1000').toEqual([]);

  // the shown train still has its hover text
  texts = await hover(gui, train);
  const t = vehicle(gui, 2000);
  expect(texts, 'hover over train 2000').toEqual(
    expect.arrayContaining([`Num passengers: ${t.numPassengers}`, 'Capacity: 120', `CO2: ${t.co2}`]),
  );

  // trains hidden too: no vehicle text anywhere, and a click on the train selects nothing
  await setBox(gui, 'trains', false);
  texts = await hover(gui, train);
  expect(texts.filter((x) => VEHICLE_HOVER.test(x)), 'hover over hidden train 2000').toEqual([]);
  expect(await click(gui, train), 'click on hidden train 2000').toEqual([]);

  // buses shown again: bus 1000 has its hover text again
  await setBox(gui, 'buses', true);
  texts = await hover(gui, bus);
  const b = vehicle(gui, 1000);
  expect(texts, 'hover over bus 1000 shown again').toEqual(
    expect.arrayContaining([`Num passengers: ${b.numPassengers}`, 'Capacity: 60', `CO2: ${b.co2}`]),
  );
});

test('case 74: the panel keeps following a vehicle that becomes hidden', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  const observed = () => gui.received.filter((f) => f.data.command === 'observedVehicle').length;
  const panelLines = async () => (await gui.frameTexts()).filter((t) => t.x === TEXT_X).sort((a, b) => a.y - b.y).map((t) => t.text);
  // the text of the latest observedVehicle, as the server sent it: the panel draws it line by line
  const sentText = () => {
    const last = [...gui.received].reverse().find((f) => f.data.command === 'observedVehicle');
    return last ? String(last.data.text).split('\n') : [];
  };
  const expectPanel = async (what: string) =>
    expect(async () => {
      const expected = sentText();
      await gui.nextFrames();
      expect(expected[0], `${what}: the server's text is about bus 1000`).toBe('1000');
      expect(await panelLines(), what).toEqual(expected);
    }).toPass({ timeout: 5000 });

  // a click on bus 1000 (shown): the panel shows it
  const n = observed();
  await gui.mouseClick(px(vehicle(gui, 1000)).x, px(vehicle(gui, 1000)).y);
  await expect.poll(observed, { message: 'no observedVehicle received' }).toBe(n + 1);
  await gui.nextFrames();
  expect(gui.sentOf('registerVehicle').map((f) => f.data)).toEqual([{ command: 'registerVehicle', id: 1000 }]);
  await expectPanel('panel');

  // buses hidden: the bus is no longer drawn on the map, the panel stays
  await gui.mouseMove(1, 1);
  await setBox(gui, 'buses', false);
  const drawn = (await gui.frameTexts()).filter((t) => t.text === '1000');
  expect(drawn.map((t) => t.x), 'the only "1000" drawn is the first line of the panel').toEqual([TEXT_X]);
  await expectPanel('panel while bus 1000 is hidden');

  // one more time unit: the server sends the text again and the panel still follows bus 1000
  const m = observed();
  await gui.stepOnce();
  await expect.poll(observed, { message: 'no observedVehicle after the time unit' }).toBeGreaterThan(m);
  await gui.nextFrames();
  await expectPanel('panel after a time unit');
  expect(gui.sentOf('registerVehicle')).toHaveLength(1);
});
