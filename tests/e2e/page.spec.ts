import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

// HTTP and GUI tests (plan 03-server, E11–E14) against the server started by
// playwright.config.ts. The page has no Mapbox key (D1), so no map image is drawn; everything
// else works (R§7). Positions, texts and messages come from R§6 and sketch.js.

const PAGE = "/project/web_graphics/project.html";

// SHA-256 of ../vts/app/src/main/webapp/web_graphics/{p5.js,d3.v4.min.js} (R§2.1 lengths).
const JAVA_LIBRARIES = {
  "p5.js": {
    length: 4292636,
    sha256: "d3a04c2f3133fc7e573e2152c8fd8c8dd348ac357d678c284933bf2b4b2a2a2d",
  },
  "d3.v4.min.js": {
    length: 218926,
    sha256: "8c996c54f952c10c86a24622d09826ac546285cec82c4dc877c001d1da6bd090",
  },
};

interface Frame {
  payload: string;
  time: number;
}

/** Opens the page, records every frame its WebSocket sends, and waits for the initLines reply. */
async function openPage(page: Page): Promise<{ frames: Frame[]; protocol: Promise<string> }> {
  const frames: Frame[] = [];
  page.on("websocket", (ws) => {
    ws.on("framesent", (event) => {
      frames.push({ payload: String(event.payload), time: Date.now() });
    });
  });
  const response = await page.goto(PAGE);
  expect(response?.status()).toBe(200);
  // One option per line is added when the initLines reply arrives (sketch.js:98-103).
  await expect(page.locator("select option")).toHaveCount(3);
  const protocol = page.evaluate<string>("socket.protocol");
  return { frames, protocol };
}

function payloads(frames: Frame[]): string[] {
  return frames.map((f) => f.payload);
}

function count(frames: Frame[], payload: string): number {
  return frames.filter((f) => f.payload === payload).length;
}

const UPDATE = '{"command":"update"}';
const PAUSE = '{"command":"pause"}';
const GET_ROUTES = '{"command":"getRoutes"}';
const GET_VEHICLES = '{"command":"getVehicles"}';

test("E11 HTTP: page and libraries are served; p5.min.js and /project/simulator are not", async ({
  request,
  page,
}) => {
  for (const file of ["project.html", "sketch.js", "p5.js", "d3.v4.min.js"]) {
    const response = await request.get(`/project/web_graphics/${file}`);
    expect(response.status(), file).toBe(200);
  }
  for (const [file, expected] of Object.entries(JAVA_LIBRARIES)) {
    const body = await (await request.get(`/project/web_graphics/${file}`)).body();
    expect(body.length, file).toBe(expected.length);
    expect(createHash("sha256").update(body).digest("hex"), file).toBe(expected.sha256);
  }
  expect((await request.get("/project/web_graphics/p5.min.js")).status()).toBe(404);
  expect((await request.get("/project/simulator")).status()).toBe(404);

  await page.goto(PAGE);
  const resources = await page.evaluate<string[]>(
    "[...document.querySelectorAll('head script[src], head link[href]')]" +
      ".map((e) => e.getAttribute(e.tagName === 'LINK' ? 'href' : 'src'))",
  );
  expect(resources).toEqual([
    "d3.v4.min.js",
    "p5.js",
    "https://unpkg.com/mappa-mundi/dist/mappa.js",
    "https://api.mapbox.com/mapbox.js/v3.2.1/mapbox.js",
    "https://api.mapbox.com/mapbox.js/v3.2.1/mapbox.css",
    "sketch.js",
  ]);
});

test("E12 GUI start-up: subprotocol, first frame, controls", async ({ page }) => {
  const { frames, protocol } = await openPage(page);
  expect(await protocol).toBe("web_server");
  expect(payloads(frames)).toEqual(['{"command":"initLines"}']);

  expect(await page.locator("select option").allTextContents()).toEqual([
    "",
    "10000 Campus Connector (Bus)",
    "10001 Express Train (Train)",
  ]);

  expect(
    await page.evaluate<number[][]>(
      "[...document.querySelectorAll('input[type=range]')]" +
        ".map((e) => [Number(e.min), Number(e.max), Number(e.value), Number(e.step)])",
    ),
  ).toEqual([
    [1, 100, 50, 1],
    [1, 10, 5, 1],
    [1, 10, 5, 1],
  ]);
  expect(await page.locator("button").allTextContents()).toEqual(["Start", "Pause"]);

  // p5's position(x, y) writes style.left/top (p5.js 0.10.0); sketch.js:211-232, 434-436.
  const placement = await page.evaluate<string[][]>(
    "[...document.querySelectorAll('body > input[type=range], body > button, body > select')]" +
      ".map((e) => [e.tagName, e.style.position, e.style.left, e.style.top, e.style.width])",
  );
  expect(placement).toEqual([
    ["INPUT", "absolute", "10px", "65px", "200px"],
    ["BUTTON", "absolute", "10px", "550px", "200px"],
    ["BUTTON", "absolute", "10px", "580px", "200px"],
    ["SELECT", "absolute", "10px", "610px", "200px"],
    ["INPUT", "absolute", "10px", "170px", "200px"],
    ["INPUT", "absolute", "10px", "270px", "200px"],
  ]);
});

test("E13 GUI run: start, getRoutes/getVehicles every frame, 3 counted updates", async ({
  page,
}) => {
  const { frames } = await openPage(page);
  await page.evaluate("numTimeStepsSlider.value(3)");
  await page.getByRole("button", { name: "Start" }).click();

  await expect.poll(() => count(frames, UPDATE), { timeout: 10_000 }).toBe(3);
  // No 4th update: totalUpdates has reached numTimeSteps (sketch.js:279-287).
  await page.waitForTimeout(1500);
  expect(count(frames, UPDATE)).toBe(3);
  expect(await page.evaluate<number>("totalUpdates")).toBe(3);

  const startIndex = frames.findIndex((f) => f.payload.startsWith('{"command":"start"'));
  expect(payloads(frames.slice(0, startIndex + 1))).toEqual([
    '{"command":"initLines"}',
    '{"command":"start","numTimeSteps":3,"timeBetweenVehicles":[5,5]}',
  ]);
  const after = frames.slice(startIndex + 1);
  const pairs = after.filter((f) => f.payload !== UPDATE);
  pairs.forEach((f, i) => {
    expect(f.payload).toBe(i % 2 === 0 ? GET_ROUTES : GET_VEHICLES);
  });
  after.forEach((f, i) => {
    if (f.payload === UPDATE) {
      expect(after[i - 1]?.payload).toBe(GET_VEHICLES);
    }
  });
  const firstUpdate = after.find((f) => f.payload === UPDATE);
  expect(firstUpdate).toBeDefined();
  expect((firstUpdate?.time ?? 0) - frames[startIndex].time).toBeGreaterThan(900);

  expect(
    await page.evaluate<[string, number][]>(
      "vehicles.map((v) => [v instanceof Bus ? 'Bus' : v instanceof Train ? 'Train' : '?', v.id])",
    ),
  ).toEqual([
    ["Bus", 1000],
    ["Train", 2000],
  ]);

  // The first press replaced the handler with doNothing (sketch.js:409).
  await page.getByRole("button", { name: "Start" }).click();
  await page.waitForTimeout(500);
  expect(frames.filter((f) => f.payload.startsWith('{"command":"start"'))).toHaveLength(1);
});

test("E14 GUI pause: Pause/Resume, uncounted updates, lineIssue", async ({ page }) => {
  const { frames } = await openPage(page);
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  await expect.poll(() => count(frames, PAUSE)).toBe(1);
  await expect(page.locator("button").nth(1)).toHaveText("Resume");

  const counted = await page.evaluate<number>("totalUpdates");
  const updatesAtPause = count(frames, UPDATE);
  await expect
    .poll(() => count(frames, UPDATE), { timeout: 10_000 })
    .toBeGreaterThanOrEqual(updatesAtPause + 2);
  // Updates sent while paused are not counted (sketch.js:283-286).
  expect(await page.evaluate<number>("totalUpdates")).toBe(counted);

  await page.getByRole("button", { name: "Resume" }).click();
  await expect.poll(() => count(frames, PAUSE)).toBe(2);
  await expect(page.locator("button").nth(1)).toHaveText("Pause");

  await page.locator("select").selectOption("10000 Campus Connector (Bus)");
  await expect.poll(() => count(frames, '{"command":"lineIssue","id":"10000"}')).toBe(1);
});
