// Cases 90–96: the design of the page (docs/rpi/04-page-design/plan.md). A dark sidebar left of the
// map with the title, the status ("Running", "Step 12 / 50") and the controls in four groups; a
// legend under the map; nothing over the map. Server: normal (random) mode, default config, like
// the other GUI cases (project gui).
//
// These cases read the DOM only: the canvas checks (map, stops, routes, vehicles, panels) are in
// gui.spec.ts, stop-colors.spec.ts, occupancy.spec.ts and stats-panel.spec.ts.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { BUS_RGB, IMAGE_X, IMAGE_Y, MAP, STOP_GREEN, STOP_RED, STOP_YELLOW, TRAIN_RGB, VtsPage } from '../lib/gui';

const rgb = ([r, g, b]: [number, number, number]) => `rgb(${r}, ${g}, ${b})`;
const status = (page: Page) => page.locator('.status');
const stepText = (page: Page) => page.locator('.status-step');
const stateText = (page: Page) => page.locator('.status-state');

/** Every control of the sidebar: 3 sliders, Start, Pause, the dropdown and the two checkboxes. */
async function controls(gui: VtsPage): Promise<Array<{ name: string; loc: Locator }>> {
  const list = [
    { name: 'Start', loc: gui.startButton() },
    { name: 'Pause', loc: gui.pauseButton() },
    { name: 'dropdown', loc: gui.dropdown() },
    { name: 'Show buses', loc: gui.showBusesBox() },
    { name: 'Show trains', loc: gui.showTrainsBox() },
  ];
  const sliders = await gui.sliders().count();
  for (let i = 0; i < sliders; i++) list.push({ name: `slider ${i + 1}`, loc: gui.sliders().nth(i) });
  return list;
}

test('case 90: at 1280×720 everything fits: no scrolling, every control in the window left of the map', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await gui.nextFrames();

  const size = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
  }));
  expect(size, 'the page does not scroll').toEqual({ scrollWidth: 1280, scrollHeight: 720 });

  for (const { name, loc } of await controls(gui)) {
    const box = await loc.boundingBox();
    expect(box, name).not.toBeNull();
    expect(box!.x, `${name}: left`).toBeGreaterThanOrEqual(0);
    expect(box!.y, `${name}: top`).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width, `${name}: right edge`).toBeLessThanOrEqual(IMAGE_X);
    expect(box!.y + box!.height, `${name}: bottom`).toBeLessThanOrEqual(720);
  }

  // the legend is in the window, under the map
  const legend = await page.locator('#legend').boundingBox();
  expect(legend).not.toBeNull();
  expect(legend!.x).toBe(IMAGE_X);
  expect(legend!.y).toBeGreaterThanOrEqual(IMAGE_Y + MAP.height);
  expect(legend!.y + legend!.height).toBeLessThanOrEqual(720);
});

test('case 91: the title, and the status before Start: Ready, step 0 of the slider value', async ({ page }) => {
  const gui = await VtsPage.open(page);
  await expect(page.locator('.app-title')).toHaveText('VTS · Campus Transit');
  await expect(status(page)).toHaveAttribute('data-state', 'ready');
  await expect(stateText(page)).toHaveText('Ready');
  await expect(stepText(page)).toHaveText('Step 0 / 50');

  // the total follows the slider until Start
  await gui.setSlider(0, 7);
  await expect(stepText(page)).toHaveText('Step 0 / 7');
  // so does the label of the slider
  await expect(page.locator('.field-label', { hasText: 'Time steps' }).locator('.value')).toHaveText('7');
});

test('case 92: Start and Pause: the status and the step follow the run, Pause looks different while paused', async ({ page }) => {
  const gui = await VtsPage.open(page);
  const start = gui.startButton();
  const pause = gui.pauseButton();

  // before Start: Start is the main button, Pause is muted and not pressed
  await expect(start).toHaveClass(/\bbtn-primary\b/);
  await expect(start).not.toHaveClass(/\bis-started\b/);
  await expect(pause).toHaveClass(/\bis-idle\b/);
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
  // (the button colours change with a short CSS transition: read them with expect.poll)
  const background = () => pause.evaluate((el) => getComputedStyle(el).backgroundColor);

  const from = gui.sent.length - 1;
  await start.click();
  const started = await gui.waitForSent('start', from);
  await gui.waitForSent('update', started);
  await expect(status(page)).toHaveAttribute('data-state', 'running');
  await expect(stateText(page)).toHaveText('Running');
  await expect(start).toHaveClass(/\bis-started\b/);
  await expect(pause).not.toHaveClass(/\bis-idle\b/);
  await expect.poll(background, 'Pause while running').toBe('rgb(35, 39, 45)');
  // the step is the number of update messages the page has sent
  await expect.poll(async () => (await stepText(page).textContent()) === `Step ${gui.sentOf('update').length} / 50`).toBe(true);

  // paused: amber, pressed, labelled Resume; the step does not move
  await gui.clickPause();
  await expect(pause).toHaveText('Resume');
  await expect(pause).toHaveClass(/\bis-paused\b/);
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(status(page)).toHaveAttribute('data-state', 'paused');
  await expect(stateText(page)).toHaveText('Paused');
  await expect.poll(background, 'the paused Pause button is amber').toBe('rgb(255, 176, 32)');
  const pausedStep = await stepText(page).textContent();
  await page.waitForTimeout(2500); // two update messages go out while paused, and do not count
  await expect(stepText(page)).toHaveText(pausedStep!);

  // resumed: running again, the button back to Pause
  await gui.clickPause();
  await expect(pause).toHaveText('Pause');
  await expect(pause).not.toHaveClass(/\bis-paused\b/);
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
  await expect(status(page)).toHaveAttribute('data-state', 'running');
  await expect.poll(background, 'Pause while running again').toBe('rgb(35, 39, 45)');
});

test('case 93: the line dropdown has a label that says what it does', async ({ page }) => {
  const gui = await VtsPage.open(page);
  const byLabel = page.getByLabel('Stop a line for 10 time units', { exact: true });
  await expect(byLabel).toHaveCount(1);
  // the label belongs to the one dropdown of the page
  expect(await byLabel.evaluate((el) => el === document.querySelector('select'))).toBe(true);
  expect(await gui.dropdown().locator('option').allTextContents()).toEqual(['', '10000 Campus Connector (Bus)', '10001 Express Train (Train)']);
  // the label is just above the dropdown
  const label = await page.locator('label[for="line-issue"]').boundingBox();
  const select = await gui.dropdown().boundingBox();
  expect(label!.y + label!.height).toBeLessThanOrEqual(select!.y);
  expect(select!.y - (label!.y + label!.height)).toBeLessThan(12);
});

test('case 94: the legend shows the stop, bus and train colours of the map, and how solid means full', async ({ page }) => {
  await VtsPage.open(page);
  const legend = page.locator('#legend');
  const swatch = (key: string) => legend.locator(`[data-legend="${key}"]`);
  const background = (key: string) => swatch(key).evaluate((el) => getComputedStyle(el).backgroundColor);

  expect(await background('stop-few')).toBe(rgb(STOP_GREEN));
  expect(await background('stop-more')).toBe(rgb(STOP_YELLOW));
  expect(await background('stop-many')).toBe(rgb(STOP_RED));
  expect(await background('bus')).toBe(rgb(BUS_RGB));
  expect(await background('train')).toBe(rgb(TRAIN_RGB));
  // the load swatch goes from an empty bus (alpha 50) to a full one (alpha 255)
  const load = await swatch('load').evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(load).toBe(`linear-gradient(to right, rgba(122, 0, 25, 0.196), rgb(122, 0, 25))`);

  const text = await legend.textContent();
  for (const words of ['0–4', '5–9', '10+', 'Bus', 'Train', 'Empty', 'Full', 'More solid = more passengers']) {
    expect(text, `legend text "${words}"`).toContain(words);
  }
});

test('case 95: nothing covers the map: the pointer reaches the canvas everywhere on it', async ({ page }) => {
  await VtsPage.open(page);
  const points = [
    [IMAGE_X + 1, IMAGE_Y + 1],
    [IMAGE_X + MAP.width - 2, IMAGE_Y + 1],
    [IMAGE_X + 1, IMAGE_Y + MAP.height - 2],
    [IMAGE_X + MAP.width - 2, IMAGE_Y + MAP.height - 2],
    [IMAGE_X + MAP.width / 2, IMAGE_Y + MAP.height / 2],
  ];
  for (const [x, y] of points) {
    const tag = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.tagName, [x, y]);
    expect(tag, `element at (${x}, ${y})`).toBe('CANVAS');
  }
});

test('case 96: in a window smaller than 1280×720 the page scrolls to every control, and the controls work', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 450 });
  const gui = await VtsPage.open(page);

  const overflow = await page.evaluate(() => [getComputedStyle(document.documentElement).overflowY, getComputedStyle(document.body).overflowY]);
  expect(overflow, 'the page may scroll').not.toContain('hidden');
  const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(scrollHeight, 'taller than the window').toBeGreaterThan(450);

  for (const { name, loc } of await controls(gui)) {
    await loc.scrollIntoViewIfNeeded();
    const box = await loc.boundingBox();
    expect(box, name).not.toBeNull();
    // fully inside the window once scrolled to
    expect(box!.y, `${name}: top`).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height, `${name}: bottom`).toBeLessThanOrEqual(450);
    expect(box!.x + box!.width, `${name}: right edge`).toBeLessThanOrEqual(900);
  }

  // the last control, at the bottom of the sidebar, still answers a click
  await gui.showTrainsBox().scrollIntoViewIfNeeded();
  await gui.showTrainsBox().click();
  await expect(gui.showTrainsBox()).not.toBeChecked();
  // and Start, scrolled to again, starts the run
  const from = gui.sent.length - 1;
  await gui.startButton().click();
  await gui.waitForSent('start', from);
});
