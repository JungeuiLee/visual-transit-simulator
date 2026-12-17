// Where the page puts its parts: the sidebar left of the map, the legend under it, and the colours
// the canvas draws with that are not a crowding level or a load (those are in occupancy.ts).
// Pure: nothing here uses the browser or p5, so the unit tests can import it.

/** Top left corner of the map image on the canvas, and its size. The tests depend on them. */
export const MAP_X = 250;
export const MAP_Y = 1;
export const MAP_WIDTH = 900;
export const MAP_HEIGHT = 600;

/** The sidebar: x 0 to 249, left of the map. Every control is inside it. */
export const SIDEBAR_WIDTH = MAP_X;
/** Left edge and width of every control and label of the sidebar (16 + 218 = 234 ≤ 250). */
export const CONTROL_LEFT = 16;
export const CONTROL_WIDTH = 218;
/** One line of the Lines group: its label, then its slider 20 px lower. */
export const LINE_ROW_HEIGHT = 56;
/** The layout has room for two lines; each line more moves the Run and Filters groups down. */
export const LINES_IN_BASE_LAYOUT = 2;

/** Top (y, in px) of every part of the sidebar. */
export interface SidebarLayout {
  readonly title: number;
  readonly status: number;
  readonly simulationHeading: number;
  readonly timeStepsLabel: number;
  readonly timeStepsSlider: number;
  readonly linesHeading: number;
  /** One top per line, in the order of the lines. */
  readonly lineLabels: readonly number[];
  readonly lineSliders: readonly number[];
  readonly runHeading: number;
  readonly start: number;
  readonly pause: number;
  readonly dropdownLabel: number;
  readonly dropdown: number;
  readonly filtersHeading: number;
  readonly showBuses: number;
  readonly showTrains: number;
  /** Bottom of the last control, plus the sidebar's padding. */
  readonly bottom: number;
}

/**
 * The tops of the sidebar for a configuration with `numLines` lines. The Lines group has one row per
 * line, and at least one row, so that its heading is never directly on top of the Run group. With
 * two lines the Run group starts at 308; every other line moves it, and the Filters group, by 56 px.
 * A count that is not a whole number ≥ 0 (NaN, before initLines) counts as two lines.
 */
export function sidebarLayout(numLines: number): SidebarLayout {
  const lines = Number.isInteger(numLines) && numLines >= 0 ? numLines : LINES_IN_BASE_LAYOUT;
  const rows = Math.max(lines, 1);
  const shift = (rows - LINES_IN_BASE_LAYOUT) * LINE_ROW_HEIGHT;
  const lineLabels: number[] = [];
  const lineSliders: number[] = [];
  for (let i = 0; i < lines; i++) {
    lineLabels.push(196 + LINE_ROW_HEIGHT * i);
    lineSliders.push(216 + LINE_ROW_HEIGHT * i);
  }
  return {
    title: 16,
    status: 46,
    simulationHeading: 80,
    timeStepsLabel: 110,
    timeStepsSlider: 130,
    linesHeading: 166,
    lineLabels,
    lineSliders,
    runHeading: 308 + shift,
    start: 338 + shift,
    pause: 382 + shift,
    dropdownLabel: 426 + shift,
    dropdown: 446 + shift,
    filtersHeading: 494 + shift,
    showBuses: 524 + shift,
    showTrains: 550 + shift,
    bottom: 550 + shift + 22 + 16,
  };
}

/** The legend: a strip under the map, as wide as the map, 10 px below it. */
export const LEGEND = {
  x: MAP_X,
  y: MAP_Y + MAP_HEIGHT + 10,
  width: MAP_WIDTH,
  height: 96,
} as const;

/** A colour as red, green and blue, each 0–255. */
export type Rgb = readonly [number, number, number];

/** The body of a bus and of a train (the alpha comes from vehicleAlpha in occupancy.ts). */
export const BUS_RGB: Rgb = [122, 0, 25];
export const TRAIN_RGB: Rgb = [255, 204, 51];
/** The lines between the stops of a route: a light grey that stands out on the dark map. */
export const ROUTE_RGB: Rgb = [160, 168, 180];
/** The thin outline around the black id of a vehicle, so that it reads on a dark body. */
export const ID_OUTLINE_RGB: Rgb = [255, 255, 255];

/** CSS `rgb(r, g, b)` of a colour, or `rgba(r, g, b, a)` with `alpha` 0–255. */
export function cssColor(rgb: Rgb, alpha?: number): string {
  const [r, g, b] = rgb;
  if (alpha === undefined) return `rgb(${String(r)}, ${String(g)}, ${String(b)})`;
  return `rgba(${String(r)}, ${String(g)}, ${String(b)}, ${String(Math.round((alpha / 255) * 1000) / 1000)})`;
}

/** How far the ink of a text reaches from its anchor point, in px (Canvas `measureText`). */
export interface TextExtents {
  readonly left: number;
  readonly right: number;
  readonly ascent: number;
  readonly descent: number;
}

/** The box a label must stay inside: how far its ink may reach from the anchor on each axis. */
export interface LabelBox {
  readonly halfWidth: number;
  readonly halfHeight: number;
}

/**
 * The ink of the id of a vehicle, centred on its 45×30 body: at most ±14 px across and ±7 px up and
 * down. Its 1 px outline adds 1 px on each side (±15 by ±8), so it stays well inside the body
 * (±22.5 by ±15) with any font.
 */
export const VEHICLE_ID_BOX: LabelBox = { halfWidth: 14, halfHeight: 7 };
/** The id of a stop, centred on a 25 px circle: at most ±11 px across and ±6 px up and down. */
export const STOP_ID_BOX: LabelBox = { halfWidth: 11, halfHeight: 6 };
/** The size the ids are drawn at when they fit. */
export const ID_TEXT_SIZE = 14;

/**
 * The text size at which a label measured at `size` fits in `box`: `size` when it fits, otherwise
 * smaller, in proportion (text extents grow linearly with the size). Never larger than `size`.
 * Extents that are not finite or ≤ 0 on every side (nothing to measure) keep `size`.
 */
export function fitTextSize(size: number, extents: TextExtents, box: LabelBox): number {
  const across = Math.max(extents.left, extents.right);
  const upDown = Math.max(extents.ascent, extents.descent);
  let scale = 1;
  if (Number.isFinite(across) && across > 0) scale = Math.min(scale, box.halfWidth / across);
  if (Number.isFinite(upDown) && upDown > 0) scale = Math.min(scale, box.halfHeight / upDown);
  return size * scale;
}
