// Case 97: the page with another configuration file. Runs in the project of that file
// (`config-<name>`, `pageCase` in fixtures/configs/index.json), on its fresh deterministic server.
// It never clicks Start, so it does not move the server's passenger counters: the file's own case
// in configs.spec.ts, which runs after it, still starts from zero.

import { expect, test } from '@playwright/test';
import { VtsPage } from '../lib/gui';

test('case 97: three-lines.txt, three line sliders, and the Run and Filters groups move down so that nothing overlaps', async ({ page }) => {
  // one slider for the time steps, one per line
  const gui = await VtsPage.open(page, 4);

  expect(await gui.dropdown().locator('option').allTextContents()).toEqual([
    '',
    '10000 Blue Bus (Bus)',
    '10001 Green Bus (Bus)',
    '10002 Gold Train (Train)',
  ]);
  // the line labels, in the order of the lines
  await expect(page.locator('.field-label .name')).toHaveText(['Time steps', 'Blue Bus (bus)', 'Green Bus (bus)', 'Gold Train (train)']);

  // a third line row, 56 px below the second, and everything below it 56 px lower than with two lines
  const top = (loc: ReturnType<typeof page.locator>) => loc.evaluate((el) => getComputedStyle(el).top);
  const sliderTops = [];
  for (let i = 0; i < 4; i++) sliderTops.push(await top(gui.sliders().nth(i)));
  expect(sliderTops).toEqual(['130px', '216px', '272px', '328px']);
  expect(await top(gui.startButton())).toBe('394px');
  expect(await top(gui.pauseButton())).toBe('438px');
  expect(await top(gui.dropdown())).toBe('502px');
  expect(await top(gui.showBusesBox().locator('..'))).toBe('580px');
  expect(await top(gui.showTrainsBox().locator('..'))).toBe('606px');

  // no two parts of the sidebar overlap: headings, labels and controls, top to bottom
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll('.app-title, .status, .group-heading, .field-label, input[type=range], button, select, .checkbox')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { what: el.className || el.tagName, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
      })
      .sort((a, b) => a.top - b.top),
  );
  expect(boxes.length).toBe(2 + 4 + 5 + 4 + 2 + 1 + 2); // title, status, 4 headings, 5 labels, 4 sliders, 2 buttons, dropdown, 2 boxes
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i].top, `${boxes[i].what} starts below ${boxes[i - 1].what}`).toBeGreaterThanOrEqual(boxes[i - 1].bottom);
  }
  // every part is left of the map, and the sidebar still fits in the 720 px window
  for (const b of boxes) expect(b.right, b.what).toBeLessThanOrEqual(250);
  expect(boxes[boxes.length - 1].bottom).toBeLessThanOrEqual(720);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);

  // the server was never started
  expect(gui.sentCommands()).toEqual([{ command: 'initLines' }]);
});
