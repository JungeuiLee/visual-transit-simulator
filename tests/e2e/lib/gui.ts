// Helpers for the GUI cases (28–36, 50 and 58–67). They only rely on what a user can see or
// what goes over the wire: DOM controls, canvas pixels, text drawn on the
// canvas, and WebSocket frames. Nothing reads the page's JavaScript globals.
//
// To keep pixel checks stable and the run offline-friendly:
//  * the Mapbox static map image is replaced by a plain grey 900×600 PNG
//    (the request URL is still recorded for case 29),
//  * mappa.js is served from node_modules instead of unpkg,
//  * mapbox.js / mapbox.css (not used by the sketch) are stubbed.

import { expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pageUrl, type RouteMsg, type VehicleMsg } from './ws-client';

export const MAP_BG: [number, number, number] = [128, 128, 128];
export const IMAGE_X = 250;
export const IMAGE_Y = 1;
export const MAP = { lat: 44.9765, lng: -93.215, zoom: 13, width: 900, height: 600 };

// ---------------------------------------------------------------- map maths
// Same projection as Mappa's StaticMap.latLngToPixel (scale 1, 256 px tiles).
const PIXELS = 256;
const lngToPoint = (l: number) => (PIXELS / Math.PI) * 2 ** MAP.zoom * ((l * Math.PI) / 180 + Math.PI);
const latToPoint = (l: number) =>
  (PIXELS / Math.PI) * 2 ** MAP.zoom * (Math.PI - Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 180 / 2)));

/** Canvas coordinates of a lat/lng, as drawn by the sketch (map image at IMAGE_X, IMAGE_Y). */
export function toCanvas(lat: number, lng: number): { x: number; y: number } {
  return {
    x: lngToPoint(lng) - lngToPoint(MAP.lng) + MAP.width / 2 + IMAGE_X,
    y: latToPoint(lat) - latToPoint(MAP.lat) + MAP.height / 2 + IMAGE_Y,
  };
}

// ------------------------------------------------------------------ stubs
function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function solidPng(w: number, h: number, [r, g, b]: [number, number, number]): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) row.set([r, g, b], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const MAP_PNG = solidPng(MAP.width, MAP.height, MAP_BG);
const MAPPA_JS = fs.readFileSync(path.resolve(__dirname, '..', 'node_modules', 'mappa-mundi', 'dist', 'mappa.js'));

// Records every fillText call; a full-canvas clearRect starts a new frame.
const INIT_SCRIPT = `
(() => {
  const proto = CanvasRenderingContext2D.prototype;
  let current = [];
  window.__vtsFrameTexts = [];
  window.__vtsFrames = 0;
  const clearRect = proto.clearRect;
  proto.clearRect = function (x, y, w, h) {
    if (w >= this.canvas.width && h >= this.canvas.height) {
      window.__vtsFrameTexts = current;
      current = [];
      window.__vtsFrames++;
    }
    return clearRect.apply(this, arguments);
  };
  const fillText = proto.fillText;
  proto.fillText = function (text, x, y) {
    const t = this.getTransform();
    current.push({ text: String(text), x: t.a * x + t.c * y + t.e, y: t.b * x + t.d * y + t.f, fill: String(this.fillStyle) });
    return fillText.apply(this, arguments);
  };
})();
`;

// ------------------------------------------------------------- page handle
export interface Frame {
  t: number;
  data: any;
}

export class VtsPage {
  sent: Frame[] = [];
  received: Frame[] = [];
  mapRequests: string[] = [];
  canvasOrigin = { x: 0, y: 0 };

  constructor(readonly page: Page) {}

  /** Opens the page and waits for initLines and the sliders: one for the time steps, one per line (two in the default config). */
  static async open(page: Page, sliders = 3): Promise<VtsPage> {
    const vp = new VtsPage(page);
    await page.addInitScript(INIT_SCRIPT);
    await page.route('**/styles/v1/**', (route) => {
      vp.mapRequests.push(route.request().url());
      return route.fulfill({
        status: 200,
        contentType: 'image/png',
        headers: { 'access-control-allow-origin': '*' },
        body: MAP_PNG,
      });
    });
    await page.route(/unpkg\.com\/mappa-mundi/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: MAPPA_JS }),
    );
    await page.route(/api\.mapbox\.com\/mapbox\.js\/.*\.js/, (route) =>
      route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }),
    );
    await page.route(/api\.mapbox\.com\/mapbox\.js\/.*\.css/, (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
    );
    page.on('websocket', (ws) => {
      if (!ws.url().endsWith('/project/simulator')) return;
      const parse = (p: string | Buffer) => {
        try {
          return JSON.parse(String(p));
        } catch {
          return { __raw: String(p) };
        }
      };
      ws.on('framesent', (f) => vp.sent.push({ t: Date.now(), data: parse(f.payload) }));
      ws.on('framereceived', (f) => vp.received.push({ t: Date.now(), data: parse(f.payload) }));
    });
    await page.goto(pageUrl());
    await expect.poll(() => vp.received.some((f) => f.data.command === 'initLines'), { timeout: 10_000 }).toBe(true);
    await expect.poll(() => page.locator('input[type=range]').count()).toBe(sliders);
    const box = await page.locator('canvas').first().boundingBox();
    if (!box) throw new Error('no canvas on the page');
    vp.canvasOrigin = { x: box.x, y: box.y };
    return vp;
  }

  sentCommands(since = 0): any[] {
    return this.sent.filter((f) => f.t >= since).map((f) => f.data);
  }

  sentOf(command: string, since = 0): Frame[] {
    return this.sent.filter((f) => f.t >= since && f.data.command === command);
  }

  latestVehicles(): VehicleMsg[] {
    for (let i = this.received.length - 1; i >= 0; i--) {
      if (this.received[i].data.command === 'updateVehicles') return this.received[i].data.vehicles;
    }
    return [];
  }

  latestRoutes(): RouteMsg[] {
    for (let i = this.received.length - 1; i >= 0; i--) {
      if (this.received[i].data.command === 'updateRoutes') return this.received[i].data.routes;
    }
    return [];
  }

  // DOM controls --------------------------------------------------------
  sliders() {
    return this.page.locator('input[type=range]');
  }
  startButton() {
    return this.page.locator('button', { hasText: /^\s*Start\s*$/ });
  }
  pauseButton() {
    return this.page.locator('button', { hasText: /^\s*(Pause|Resume)\s*$/ });
  }
  dropdown() {
    return this.page.locator('select');
  }
  /** The "Show buses" checkbox (p5 draws it as a div holding the input and its label). */
  showBusesBox() {
    return this.page.getByLabel('Show buses', { exact: true });
  }
  /** The "Show trains" checkbox. */
  showTrainsBox() {
    return this.page.getByLabel('Show trains', { exact: true });
  }

  /** The texts drawn during the last complete frame, without their positions. */
  async textsDrawn(): Promise<string[]> {
    return (await this.frameTexts()).map((t) => t.text);
  }

  async setSlider(index: number, value: number) {
    await this.sliders()
      .nth(index)
      .evaluate((el: HTMLInputElement, v) => {
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, value);
  }

  // canvas --------------------------------------------------------------
  async pixel(x: number, y: number): Promise<[number, number, number]> {
    return this.page.evaluate(
      ([cx, cy]) => {
        const c = document.querySelector('canvas') as HTMLCanvasElement;
        const scale = c.width / c.getBoundingClientRect().width;
        const d = c.getContext('2d')!.getImageData(Math.round(cx * scale), Math.round(cy * scale), 1, 1).data;
        return [d[0], d[1], d[2]] as [number, number, number];
      },
      [x, y],
    );
  }

  /** Texts drawn during the last complete frame. */
  async frameTexts(): Promise<Array<{ text: string; x: number; y: number; fill: string }>> {
    return this.page.evaluate(() => (window as any).__vtsFrameTexts);
  }

  /** Waits until a few new frames have been drawn. */
  async nextFrames(n = 3) {
    const start: number = await this.page.evaluate(() => (window as any).__vtsFrames);
    await expect.poll(() => this.page.evaluate(() => (window as any).__vtsFrames), { timeout: 5000 }).toBeGreaterThanOrEqual(start + n);
  }

  async mouseMove(x: number, y: number) {
    await this.page.mouse.move(this.canvasOrigin.x + x, this.canvasOrigin.y + y);
  }

  /** Clicks the page at the canvas coordinates (x, y). */
  async mouseClick(x: number, y: number) {
    await this.page.mouse.click(this.canvasOrigin.x + x, this.canvasOrigin.y + y);
  }

  // The page sends `update` once a second and the server ignores it while paused. Which step the
  // server is at depends on the ORDER of the frames the page sent (pause, update, pause...), not on
  // when the test saw them: on a busy machine a frame can be reported late. So these helpers work
  // on positions in `sent`, which is in send order.

  /** Position in `sent` of the first `command` frame after position `after`, or -1. */
  sentIndex(command: string, after: number): number {
    for (let i = after + 1; i < this.sent.length; i++) if (this.sent[i].data.command === command) return i;
    return -1;
  }

  /** Waits until the page has sent `command` after position `after`; returns its position. */
  async waitForSent(command: string, after: number): Promise<number> {
    await expect
      .poll(() => this.sentIndex(command, after), { timeout: 5000, intervals: [25], message: `no ${command} sent` })
      .toBeGreaterThan(-1);
    return this.sentIndex(command, after);
  }

  /** Clicks Pause/Resume; returns the position in `sent` of the `pause` frame it sent. */
  async clickPause(): Promise<number> {
    const from = this.sent.length - 1;
    await this.pauseButton().click();
    return this.waitForSent('pause', from);
  }

  /** While paused: resume, let the next `update` through, pause again (one simulation step). Returns the position in `sent` of that `update`. */
  async stepOnce(): Promise<number> {
    const resumed = await this.clickPause();
    const update = await this.waitForSent('update', resumed);
    await this.clickPause();
    await expect(this.pauseButton()).toHaveText('Resume');
    return update;
  }

  /** Clicks Start (defaults 50 / 5 / 5 unless sliders were changed) and pauses at step 1, where bus 1000 and train 2000 are shown. */
  async startAndPauseOnFirstVehicles() {
    const from = this.sent.length - 1;
    await this.startButton().click();
    const started = await this.waitForSent('start', from);
    // pause right after the first update has gone out, before the next one a second later
    await this.waitForSent('update', started);
    await this.clickPause();
    await expect(this.pauseButton()).toHaveText('Resume');
    await expect
      .poll(() => this.latestVehicles().map((v) => v.id).sort(), { timeout: 15_000 })
      .toEqual([1000, 2000]);
    // let in-flight replies arrive and a few frames render with the final state
    await this.page.waitForTimeout(500);
    await this.nextFrames();
  }
}

export function near(a: [number, number, number], b: [number, number, number], tol = 3): boolean {
  return a.every((v, i) => Math.abs(v - b[i]) <= tol);
}
export const isWhite = (p: [number, number, number]) => p.every((v) => v >= 235);
export const isDark = (p: [number, number, number]) => p.every((v) => v <= 60);

// ------------------------------------------------------- the route lines
// The lines between the stops of a route: light grey, 4 px wide.
export const ROUTE_RGB: [number, number, number] = [160, 168, 180];
/** A pixel that is more line than map: closer to the route colour than to the grey map (anti-aliased edges count when over half covered). */
export function isRoute(p: [number, number, number]): boolean {
  const dist = (c: [number, number, number]) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
  return dist(ROUTE_RGB) < dist(MAP_BG);
}

// ------------------------------------------------------- the body of a vehicle
// The body is drawn see-through: the fewer passengers, the more of the map shows through it.
export const BUS_RGB: [number, number, number] = [122, 0, 25];
export const TRAIN_RGB: [number, number, number] = [255, 204, 51];

/** The alpha (0–255) of a vehicle's body. The rule of the page, written out again: nothing here imports from src/. */
export function bodyAlpha(numPassengers: number, capacity: number): number {
  if (capacity <= 0) return 255;
  if (numPassengers >= capacity) return 255;
  return Math.round(50 + (205 * numPassengers) / capacity);
}

// ------------------------------------------------------- the colour of a stop
// A stop circle is filled by how many people wait there: green 0–4, yellow 5–9, red 10 or more.
export const STOP_GREEN: [number, number, number] = [76, 175, 80];
export const STOP_YELLOW: [number, number, number] = [255, 235, 59];
export const STOP_RED: [number, number, number] = [244, 67, 54];

/** The fill of a stop circle. The rule of the page, written out again: nothing here imports from src/. */
export function stopRgb(numPeople: number | null | undefined): [number, number, number] {
  // not a valid number (missing, null or NaN): counted as 0, so green. Comes first: NaN and
  // undefined fail every comparison below and would otherwise be red.
  if (typeof numPeople !== 'number' || Number.isNaN(numPeople)) return STOP_GREEN;
  if (numPeople <= 4) return STOP_GREEN;
  if (numPeople <= 9) return STOP_YELLOW;
  return STOP_RED;
}

/**
 * The stops whose fill can be read at (x, y ± 9) from their centre: no stop drawn after them (later
 * in `stops`, the order of `updateRoutes`) has its centre within 25 px, and every vehicle's
 * 45×30 px body is at least 20 px clear on one axis.
 */
export function sampledStops<S extends { position: { latitude: number; longitude: number } }>(
  stops: S[],
  vehicles: VehicleMsg[],
): S[] {
  const at = (o: { position: { latitude: number; longitude: number } }) => toCanvas(o.position.latitude, o.position.longitude);
  return stops.filter((s, i) => {
    const c = at(s);
    return (
      stops.slice(i + 1).every((o) => {
        const p = at(o);
        return Math.hypot(p.x - c.x, p.y - c.y) >= 25;
      }) &&
      vehicles.every((v) => {
        const p = at(v);
        return Math.abs(p.x - c.x) >= 22.5 + 20 || Math.abs(p.y - c.y) >= 15 + 20;
      })
    );
  });
}

/** True when the hover text at the centre of `stop` shows this stop: no stop before it is within 13 px on both axes. */
export function hoverTarget<S extends { id: number; position: { latitude: number; longitude: number } }>(stop: S, stops: S[]): boolean {
  const at = (o: { position: { latitude: number; longitude: number } }) => toCanvas(o.position.latitude, o.position.longitude);
  const c = at(stop);
  const i = stops.findIndex((s) => s.id === stop.id);
  return stops.slice(0, i).every((o) => {
    const p = at(o);
    return Math.abs(p.x - c.x) >= 13 || Math.abs(p.y - c.y) >= 13;
  });
}

/** The colour of a pixel where `colour` is drawn with `alpha` (0–255) over a solid `background`. */
export function blend(
  colour: [number, number, number],
  alpha: number,
  background: [number, number, number] = MAP_BG,
): [number, number, number] {
  const mix = (i: number) => Math.round((colour[i] * alpha) / 255 + background[i] * (1 - alpha / 255));
  return [mix(0), mix(1), mix(2)];
}

type Point = { x: number; y: number };

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

// Twelve points inside the 45×30 px body, away from the id text in its middle.
const BODY_POINTS: Array<[number, number]> = [
  [-19, 0], [19, 0],
  [-17, -6], [17, -6], [-17, 6], [17, 6],
  [-10, -11], [10, -11], [-10, 11], [10, 11],
  [0, -11], [0, 11],
];

/**
 * The points of the body of `v` where nothing but the grey map lies under it: on the map image,
 * away from every stop, every route line and every other vehicle.
 */
export function clearBodyPoints(v: VehicleMsg, vehicles: VehicleMsg[], routes: RouteMsg[]): Point[] {
  const at = (o: { position: { latitude: number; longitude: number } }) => toCanvas(o.position.latitude, o.position.longitude);
  const centre = at(v);
  const stops = routes.flatMap((r) => r.stops.map(at));
  const segments = routes.flatMap((r) => r.stops.slice(1).map((s, i) => [at(r.stops[i]), at(s)] as const));
  const others = vehicles.filter((o) => o.id !== v.id).map(at);
  return BODY_POINTS.map(([dx, dy]) => ({ x: centre.x + dx, y: centre.y + dy })).filter(
    (p) =>
      // on the map image: a stop near its edge can put part of a body outside it
      p.x >= IMAGE_X && p.x <= IMAGE_X + MAP.width - 1 && p.y >= IMAGE_Y && p.y <= IMAGE_Y + MAP.height - 1 &&
      // a stop is a circle of radius 12.5 with an outline; a route line is 4 px wide
      stops.every((s) => Math.hypot(s.x - p.x, s.y - p.y) >= 16) &&
      segments.every(([a, b]) => distanceToSegment(p, a, b) >= 5) &&
      others.every((o) => Math.abs(o.x - p.x) >= 22.5 + 3 || Math.abs(o.y - p.y) >= 15 + 3),
  );
}

/**
 * Checks the body of vehicle `id` while the page is paused: at every clear point (at least
 * `minPoints`) the pixel is the vehicle's colour mixed with the grey map, with the alpha of the
 * passengers and capacity that the latest `updateVehicles` reports. `written` is the same colour
 * written out by the case; the pixels must match it too. Returns the vehicle that was checked.
 */
export async function expectBody(
  gui: VtsPage,
  id: number,
  what: string,
  minPoints = 1,
  written?: [number, number, number],
): Promise<VehicleMsg> {
  // A reply can still arrive a few frames after the pause. So: read the vehicles, then the
  // pixels, then the vehicles again, and repeat when a newer list arrived in between.
  let seen: { v: VehicleMsg | undefined; points: Point[]; pixels: Array<[number, number, number]> } | undefined;
  await expect(async () => {
    const vehicles = gui.latestVehicles();
    const v = vehicles.find((x) => x.id === id);
    const points = v ? clearBodyPoints(v, vehicles, gui.latestRoutes()) : [];
    const pixels: Array<[number, number, number]> = [];
    for (const p of points) pixels.push(await gui.pixel(p.x, p.y));
    expect(gui.latestVehicles(), 'a newer updateVehicles arrived while the pixels were read').toEqual(vehicles);
    seen = { v, points, pixels };
  }).toPass({ timeout: 5000 });

  const { v, points, pixels } = seen!;
  if (!v) throw new Error(`${what}: vehicle ${id} is not in the latest updateVehicles message`);
  expect(points.length, `${what}: clear points of the body`).toBeGreaterThanOrEqual(minPoints);
  const alpha = bodyAlpha(v.numPassengers, v.capacity);
  const expected = blend(v.type === 'BUS_VEHICLE' ? BUS_RGB : TRAIN_RGB, alpha);
  points.forEach((p, i) => {
    const where = `${what} (${v.numPassengers} of ${v.capacity}, alpha ${alpha}): pixel at (${Math.round(p.x)}, ${Math.round(p.y)}) is ${pixels[i]}`;
    expect(near(pixels[i], expected), `${where}, expected ${expected}`).toBe(true);
    if (written) expect(near(pixels[i], written), `${where}, the case expects ${written}`).toBe(true);
  });
  return v;
}
