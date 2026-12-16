// Cases 80–86: the stats panel. Three lines drawn on the map canvas, in its top-right corner:
// "Active vehicles: N", "Passengers on board: N" and "CO2 this time unit: N", the totals of the
// vehicles of the latest `updateVehicles` reply.
//
// Server: normal (random) mode, default config, like the other GUI cases (project gui). Nothing
// here has a fixed expected value: every case compares the numbers drawn in the panel with the
// totals of the `updateVehicles` reply the page received (`expectedTotals`), read while the page
// is paused, when every reply repeats the same vehicles. At time unit 1 bus 1000 and train 2000
// are at the first stops of their lines (`startAndPauseOnFirstVehicles`).
//
// Not covered here: "every vehicle has exited, so 0 / 0 / 0" (spec US3-2). A full run of the
// default configuration is too long for the suite; the unit tests check that an empty vehicle
// list gives zeros (tests/unit/simStats.test.ts), and case 84 checks the zeros before Start.

import { expect, test } from '@playwright/test';
import { VtsPage, toCanvas } from '../lib/gui';
import { type VehicleMsg } from '../lib/ws-client';

interface Totals {
  active: number;
  passengers: number;
  co2: number;
}

const LABELS = { active: 'Active vehicles: ', passengers: 'Passengers on board: ', co2: 'CO2 this time unit: ' } as const;

// the panel's area (contract §2): on a canvas at least 1150 px wide: right edge at x = 1140, top at y = 11, three lines of 15 px
const PANEL = { minX: 920, maxX: 1140, minY: 11, maxY: 70 };

/** The three texts of the panel in the last frame, by label (undefined when one is missing). */
async function panelTexts(gui: VtsPage) {
  const texts = await gui.frameTexts();
  const find = (label: string) => texts.find((t) => t.text.startsWith(label));
  return { active: find(LABELS.active), passengers: find(LABELS.passengers), co2: find(LABELS.co2) };
}

/** The three numbers drawn in the panel in the last frame. */
async function panelValues(gui: VtsPage): Promise<Partial<Totals>> {
  const t = await panelTexts(gui);
  const value = (text: { text: string } | undefined, label: string) => (text ? Number(text.text.slice(label.length)) : undefined);
  return {
    active: value(t.active, LABELS.active),
    passengers: value(t.passengers, LABELS.passengers),
    co2: value(t.co2, LABELS.co2),
  };
}

/** The totals of a list of vehicles, as the panel should show them. */
function expectedTotals(vehicles: VehicleMsg[]): Totals {
  return {
    active: vehicles.length,
    passengers: vehicles.reduce((sum, v) => sum + v.numPassengers, 0),
    co2: vehicles.reduce((sum, v) => sum + v.co2, 0),
  };
}

/** Lets in-flight replies arrive and a few frames render with them, as `startAndPauseOnFirstVehicles` does. */
async function settle(gui: VtsPage) {
  await gui.page.waitForTimeout(500);
  await gui.nextFrames();
}

/** The panel shows the totals of the latest reply; returns them. */
async function expectPanelMatchesVehicles(gui: VtsPage, what: string): Promise<Totals> {
  let seen: Totals | undefined;
  await expect(async () => {
    const vehicles = gui.latestVehicles();
    const values = await panelValues(gui);
    expect(gui.latestVehicles(), 'a newer updateVehicles arrived while the panel was read').toEqual(vehicles);
    seen = expectedTotals(vehicles);
    expect(values, what).toEqual(seen);
  }).toPass({ timeout: 5000 });
  return seen!;
}

const observedCount = (gui: VtsPage) => gui.received.filter((f) => f.data.command === 'observedVehicle').length;

test('case 80: the panel shows the totals of the vehicles of the same time unit', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();

  const first = await expectPanelMatchesVehicles(gui, 'time unit 1');
  expect(first.active, 'bus 1000 and train 2000 are active').toBeGreaterThanOrEqual(2);

  // the three lines, top to bottom, left-aligned
  const t = await panelTexts(gui);
  expect(t.active && t.passengers && t.co2, 'the three lines are drawn').toBeTruthy();
  expect(t.passengers!.x).toBe(t.active!.x);
  expect(t.co2!.x).toBe(t.active!.x);
  expect(t.active!.y).toBeLessThan(t.passengers!.y);
  expect(t.passengers!.y).toBeLessThan(t.co2!.y);

  for (let unit = 2; unit <= 5; unit++) {
    await gui.stepOnce();
    await settle(gui);
    await expectPanelMatchesVehicles(gui, `time unit ${unit}`);
  }
});

test('case 81: the panel sits in the top-right corner of the map and overlaps nothing', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();

  // observe bus 1000: the vehicle-information panel is drawn in the top-left corner of the map
  const bus = gui.latestVehicles().find((v) => v.id === 1000)!;
  const at = toCanvas(bus.position.latitude, bus.position.longitude);
  const before = observedCount(gui);
  await gui.mouseClick(at.x, at.y);
  await expect.poll(() => observedCount(gui), { message: 'no observedVehicle received' }).toBe(before + 1);
  await gui.mouseMove(5, 5); // away from every vehicle and stop: no hover box
  await settle(gui);

  const texts = await gui.frameTexts();
  const observed = texts.filter((x) => x.text === '1000' || x.text.startsWith('* '));
  expect(observed.length, 'the vehicle-information panel is drawn').toBeGreaterThan(0);
  for (const o of observed.filter((x) => x.text.startsWith('* '))) {
    expect(o.x, `vehicle-information text "${o.text}"`).toBeLessThan(600);
  }

  const t = await panelTexts(gui);
  for (const line of [t.active, t.passengers, t.co2]) {
    expect(line, 'panel line drawn').toBeDefined();
    expect(line!.x, `"${line!.text}" x`).toBeGreaterThanOrEqual(PANEL.minX);
    expect(line!.x, `"${line!.text}" x`).toBeLessThan(PANEL.maxX);
    expect(line!.y, `"${line!.text}" y`).toBeGreaterThanOrEqual(PANEL.minY);
    expect(line!.y, `"${line!.text}" y`).toBeLessThan(PANEL.maxY);
  }

  // every control ends left of the map, so left of the panel
  const controls = [gui.startButton(), gui.pauseButton(), gui.dropdown(), gui.showBusesBox(), gui.showTrainsBox()];
  const sliders = await gui.sliders().count();
  for (let i = 0; i < sliders; i++) controls.push(gui.sliders().nth(i));
  for (const control of controls) {
    const box = await control.boundingBox();
    expect(box, 'control on the page').not.toBeNull();
    expect(box!.x + box!.width, 'control right edge').toBeLessThanOrEqual(250);
  }

  await expectPanelMatchesVehicles(gui, 'with a vehicle observed');
});

test('case 82: hiding a vehicle type does not change the totals', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  const all = await expectPanelMatchesVehicles(gui, 'both types shown');

  await gui.showBusesBox().setChecked(false);
  await gui.showTrainsBox().setChecked(false);
  await gui.nextFrames();
  const hidden = await expectPanelMatchesVehicles(gui, 'both types hidden');
  expect(hidden).toEqual(all);
  expect(hidden.active).toBeGreaterThanOrEqual(2);
});

test('case 83: paused, the totals do not change; resumed, they follow the vehicles again', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.startAndPauseOnFirstVehicles();
  await gui.stepOnce();
  await gui.stepOnce();
  await settle(gui);
  const paused = await expectPanelMatchesVehicles(gui, 'paused');

  // 5 seconds, a sample every 500 ms
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(500);
    expect(await panelValues(gui), `sample ${i + 1} while paused`).toEqual(paused);
  }

  // resume until the next update has gone out, then pause again
  const resumed = await gui.clickPause();
  await gui.waitForSent('update', resumed);
  await gui.clickPause();
  await expect(gui.pauseButton()).toHaveText('Resume');
  await settle(gui);
  await expectPanelMatchesVehicles(gui, 'after resuming');
});

test('case 84: zeros before Start, the last totals kept after the last time unit', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.nextFrames();
  expect(await panelValues(gui), 'before Start').toEqual({ active: 0, passengers: 0, co2: 0 });
  expect(gui.sentOf('start')).toEqual([]);

  // three time steps
  await gui.setSlider(0, 3);
  const from = gui.sent.length - 1;
  await gui.startButton().click();
  let last = await gui.waitForSent('start', from);
  for (let i = 0; i < 3; i++) last = await gui.waitForSent('update', last);
  await page.waitForTimeout(2500);
  expect(gui.sentIndex('update', last), 'no 4th update').toBe(-1);
  await settle(gui);

  const kept = await expectPanelMatchesVehicles(gui, 'after the last time unit');
  expect(kept.active, 'vehicles still active').toBeGreaterThan(0);
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(500);
    expect(await panelValues(gui), `sample ${i + 1} after the last time unit`).toEqual(kept);
  }
});

// The canvas is as wide as the window at page load. The panel is 220 px wide and its text starts
// 8 px inside it, so the x of the text gives the place of the panel.
for (const { id, what, windowWidth, panelX } of [
  { id: 85, what: 'in a window narrower than the map the panel is fully visible', windowWidth: 1000, panelX: 770 },
  { id: 86, what: 'below the minimum width the panel stays clear of the vehicle-information panel', windowWidth: 800, panelX: 610 },
]) {
  test(`case ${id}: ${what}`, async ({ page }) => {
    await page.setViewportSize({ width: windowWidth, height: 720 });
    const gui = await VtsPage.open(page);
    await gui.nextFrames();
    const t = await panelTexts(gui);
    for (const line of [t.active, t.passengers, t.co2]) {
      expect(line, 'panel line drawn').toBeDefined();
      expect(line!.x, `"${line!.text}" x`).toBe(panelX + 8);
    }
  });
}
