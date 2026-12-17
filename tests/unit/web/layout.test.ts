// sidebarLayout: where the sidebar puts its parts, for any number of lines; cssColor.
import { describe, expect, it } from "vitest";
import {
  CONTROL_LEFT,
  CONTROL_WIDTH,
  LEGEND,
  LINE_ROW_HEIGHT,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAP_X,
  MAP_Y,
  SIDEBAR_WIDTH,
  STOP_ID_BOX,
  VEHICLE_ID_BOX,
  cssColor,
  fitTextSize,
  sidebarLayout,
} from "../../../src/web/layout.js";

/** Every top of a layout, in the order the parts are drawn from top to bottom. */
function tops(numLines: number): number[] {
  const l = sidebarLayout(numLines);
  const lines = l.lineLabels.flatMap((label, i) => [label, l.lineSliders[i] ?? NaN]);
  return [
    l.title,
    l.status,
    l.simulationHeading,
    l.timeStepsLabel,
    l.timeStepsSlider,
    l.linesHeading,
    ...lines,
    l.runHeading,
    l.start,
    l.pause,
    l.dropdownLabel,
    l.dropdown,
    l.filtersHeading,
    l.showBuses,
    l.showTrains,
    l.bottom,
  ];
}

describe("sidebarLayout", () => {
  it("two lines: the base layout", () => {
    expect(sidebarLayout(2)).toEqual({
      title: 16,
      status: 46,
      simulationHeading: 80,
      timeStepsLabel: 110,
      timeStepsSlider: 130,
      linesHeading: 166,
      lineLabels: [196, 252],
      lineSliders: [216, 272],
      runHeading: 308,
      start: 338,
      pause: 382,
      dropdownLabel: 426,
      dropdown: 446,
      filtersHeading: 494,
      showBuses: 524,
      showTrains: 550,
      bottom: 588,
    });
  });

  it("three lines: a third row, and the Run and Filters groups 56 px lower", () => {
    const two = sidebarLayout(2);
    const three = sidebarLayout(3);
    expect(three.lineLabels).toEqual([196, 252, 308]);
    expect(three.lineSliders).toEqual([216, 272, 328]);
    expect(three.runHeading).toBe(two.runHeading + LINE_ROW_HEIGHT);
    expect(three.start).toBe(two.start + LINE_ROW_HEIGHT);
    expect(three.dropdown).toBe(two.dropdown + LINE_ROW_HEIGHT);
    expect(three.showTrains).toBe(two.showTrains + LINE_ROW_HEIGHT);
    expect(three.bottom).toBe(two.bottom + LINE_ROW_HEIGHT);
    // the top part does not move
    expect(three.timeStepsSlider).toBe(two.timeStepsSlider);
  });

  it("one line: the groups below move up by one row", () => {
    const one = sidebarLayout(1);
    expect(one.lineSliders).toEqual([216]);
    expect(one.runHeading).toBe(308 - LINE_ROW_HEIGHT);
  });

  it("no line: one empty row is kept, so the layout is the one of one line", () => {
    const none = sidebarLayout(0);
    expect(none.lineLabels).toEqual([]);
    expect(none.lineSliders).toEqual([]);
    expect(none.runHeading).toBe(sidebarLayout(1).runHeading);
  });

  it("not a whole number ≥ 0 (NaN before initLines): counted as two lines", () => {
    for (const n of [NaN, -1, 2.5, Infinity]) {
      expect(sidebarLayout(n), String(n)).toEqual(sidebarLayout(2));
    }
  });

  it("nothing overlaps: every part is below the one before it, for 0 to 8 lines", () => {
    for (let n = 0; n <= 8; n++) {
      const t = tops(n);
      for (let i = 1; i < t.length; i++) {
        expect(t[i], `${String(n)} lines, part ${String(i)}`).toBeGreaterThan(t[i - 1] ?? Infinity);
      }
    }
  });

  it("the Start button (36 px) and the Pause button (32 px) leave a gap below them", () => {
    const l = sidebarLayout(2);
    expect(l.pause).toBeGreaterThanOrEqual(l.start + 36 + 4);
    expect(l.dropdownLabel).toBeGreaterThanOrEqual(l.pause + 32 + 4);
  });

  it("two lines fit in a 720 px window", () => {
    expect(sidebarLayout(2).bottom).toBeLessThanOrEqual(720);
    expect(sidebarLayout(3).bottom).toBeLessThanOrEqual(720);
  });
});

describe("the places on the page", () => {
  it("the map stays at (250, 1), 900×600", () => {
    expect([MAP_X, MAP_Y, MAP_WIDTH, MAP_HEIGHT]).toEqual([250, 1, 900, 600]);
  });

  it("every control ends left of the map", () => {
    expect(SIDEBAR_WIDTH).toBe(MAP_X);
    expect(CONTROL_LEFT + CONTROL_WIDTH).toBeLessThanOrEqual(SIDEBAR_WIDTH);
  });

  it("the legend is under the map, as wide as it, inside a 720 px window", () => {
    expect(LEGEND.x).toBe(MAP_X);
    expect(LEGEND.width).toBe(MAP_WIDTH);
    expect(LEGEND.y).toBeGreaterThan(MAP_Y + MAP_HEIGHT);
    expect(LEGEND.y + LEGEND.height).toBeLessThanOrEqual(720);
  });
});

describe("cssColor", () => {
  it("rgb without an alpha", () => {
    expect(cssColor([76, 175, 80])).toBe("rgb(76, 175, 80)");
  });

  it("rgba with the alpha 0–255 as 0–1, three decimals", () => {
    expect(cssColor([122, 0, 25], 255)).toBe("rgba(122, 0, 25, 1)");
    expect(cssColor([122, 0, 25], 50)).toBe("rgba(122, 0, 25, 0.196)");
    expect(cssColor([122, 0, 25], 0)).toBe("rgba(122, 0, 25, 0)");
  });
});

describe("fitTextSize", () => {
  const box = { halfWidth: 14, halfHeight: 7 };

  it("a text that fits keeps its size", () => {
    expect(fitTextSize(14, { left: 14, right: 14, ascent: 7, descent: 7 }, box)).toBe(14);
    expect(fitTextSize(14, { left: 10, right: 10, ascent: 5, descent: 4 }, box)).toBe(14);
  });

  it("too wide: smaller in proportion, so the ink reaches exactly the edge of the box", () => {
    // "1000" at 14 px in DejaVu Sans: 35.6 px wide, ±17.8 around its centre
    const size = fitTextSize(14, { left: 17.8, right: 17.8, ascent: 5, descent: 5 }, box);
    expect(size).toBeCloseTo((14 * 14) / 17.8, 10);
    expect((17.8 * size) / 14).toBeCloseTo(14, 10);
  });

  it("too tall: smaller in proportion", () => {
    expect(fitTextSize(14, { left: 5, right: 5, ascent: 10, descent: 3 }, box)).toBeCloseTo(
      9.8,
      10,
    );
  });

  it("the side that reaches farthest decides, on each axis", () => {
    // left 16 is past 14; right 4 is not
    expect(fitTextSize(14, { left: 16, right: 4, ascent: 1, descent: 1 }, box)).toBeCloseTo(
      12.25,
      10,
    );
    // too wide and too tall: the smaller of the two sizes
    expect(fitTextSize(14, { left: 28, right: 28, ascent: 8, descent: 8 }, box)).toBeCloseTo(7, 10);
  });

  it("never larger than the given size", () => {
    expect(fitTextSize(14, { left: 1, right: 1, ascent: 1, descent: 1 }, box)).toBe(14);
  });

  it("nothing to measure (0, negative or not finite): the given size", () => {
    expect(fitTextSize(14, { left: 0, right: 0, ascent: 0, descent: 0 }, box)).toBe(14);
    expect(fitTextSize(14, { left: NaN, right: -1, ascent: Infinity, descent: NaN }, box)).toBe(14);
  });

  it("the id boxes stay inside their shapes with the 1 px outline", () => {
    // a vehicle body is 45×30; the e2e body samples nearest to the id are at (±17, ±6)
    expect(VEHICLE_ID_BOX.halfWidth + 1).toBeLessThan(17);
    expect(VEHICLE_ID_BOX.halfHeight + 1).toBeLessThan(11);
    // a stop circle is 25 px across; its fill is sampled at (0, ±9)
    expect(STOP_ID_BOX.halfWidth).toBeLessThan(12.5);
    expect(STOP_ID_BOX.halfHeight).toBeLessThan(9);
  });
});
