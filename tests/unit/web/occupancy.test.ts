// vehicleAlpha: how solid the page draws the body of a vehicle, from its passengers and capacity.
// crowdingLevel and stopColor: the colour of a stop circle, from its number of waiting people.
import { describe, expect, it } from "vitest";
import {
  MAX_ALPHA,
  MIN_ALPHA,
  STOP_GREEN,
  STOP_RED,
  STOP_YELLOW,
  crowdingLevel,
  stopColor,
  vehicleAlpha,
} from "../../../src/web/occupancy.js";

/** 0, 1, …, last */
const upTo = (last: number): number[] => Array.from({ length: last + 1 }, (_, n) => n);

describe("vehicleAlpha", () => {
  it("the constants: 50 for an empty vehicle, 255 for a full one", () => {
    expect(MIN_ALPHA).toBe(50);
    expect(MAX_ALPHA).toBe(255);
  });

  it("an empty vehicle is faint, a full one is solid", () => {
    expect(vehicleAlpha(0, 60)).toBe(50);
    expect(vehicleAlpha(60, 60)).toBe(255);
    expect(vehicleAlpha(120, 120)).toBe(255);
  });

  it("15 of 60 places taken: 50 + 205 × 15 ÷ 60 = 101.25, so 101", () => {
    expect(vehicleAlpha(15, 60)).toBe(101);
  });

  it("a bus with 30 of 60 and a train with 60 of 120 are equally solid", () => {
    expect(vehicleAlpha(30, 60)).toBe(153);
    expect(vehicleAlpha(60, 120)).toBe(153);
  });

  it("the result is rounded to the nearest whole number, a half up", () => {
    expect(vehicleAlpha(30, 60)).toBe(153); // 152.5
    expect(vehicleAlpha(1, 60)).toBe(53); // 53.42
    expect(vehicleAlpha(59, 60)).toBe(252); // 251.58
    expect(vehicleAlpha(45, 60)).toBe(204); // 203.75
    expect(vehicleAlpha(1, 120)).toBe(52); // 51.71
    expect(vehicleAlpha(40, 60)).toBe(187); // 186.67
  });

  it("the same share of the places gives the same result for a bus and a train", () => {
    for (const n of upTo(60)) {
      expect(vehicleAlpha(2 * n, 120), `${String(n)} of 60 and ${String(2 * n)} of 120`).toBe(
        vehicleAlpha(n, 60),
      );
    }
  });

  it.each([60, 120])("capacity %i: every passenger more makes the body more solid", (capacity) => {
    expect(vehicleAlpha(0, capacity)).toBe(50);
    for (let n = 1; n <= capacity; n++) {
      const step = vehicleAlpha(n, capacity) - vehicleAlpha(n - 1, capacity);
      expect(step, `from ${String(n - 1)} to ${String(n)} passengers`).toBeGreaterThanOrEqual(1);
    }
    expect(vehicleAlpha(capacity, capacity)).toBe(255);
  });

  it.each([60, 120])("capacity %i: the result is a whole number from 50 to 255", (capacity) => {
    for (const n of upTo(capacity)) {
      const alpha = vehicleAlpha(n, capacity);
      expect(Number.isInteger(alpha), `${String(n)} passengers: ${String(alpha)}`).toBe(true);
      expect(alpha).toBeGreaterThanOrEqual(50);
      expect(alpha).toBeLessThanOrEqual(255);
    }
  });

  it("more passengers than the capacity: solid, like a full vehicle", () => {
    expect(vehicleAlpha(61, 60)).toBe(255);
    expect(vehicleAlpha(200, 120)).toBe(255);
  });

  it("a capacity of zero or less: solid, also when the vehicle is empty", () => {
    expect(vehicleAlpha(0, 0)).toBe(255);
    expect(vehicleAlpha(5, 0)).toBe(255);
    expect(vehicleAlpha(0, -1)).toBe(255);
    expect(vehicleAlpha(3, -1)).toBe(255);
  });
});

describe("crowdingLevel", () => {
  it("the boundaries: 0 and 4 are few, 5 and 9 are more, 10 and 1000 are many", () => {
    expect(crowdingLevel(0)).toBe("few");
    expect(crowdingLevel(4)).toBe("few");
    expect(crowdingLevel(5)).toBe("more");
    expect(crowdingLevel(9)).toBe("more");
    expect(crowdingLevel(10)).toBe("many");
    expect(crowdingLevel(1000)).toBe("many");
  });

  it("every count from 0 to 30 is in exactly the level of its range", () => {
    for (const n of upTo(30)) {
      const expected = n <= 4 ? "few" : n <= 9 ? "more" : "many";
      expect(crowdingLevel(n), `${String(n)} people waiting`).toBe(expected);
    }
  });

  it("a negative count is few", () => {
    expect(crowdingLevel(-1)).toBe("few");
  });

  it("a fractional count follows the same comparisons: 4.5 is more, 9.5 is many", () => {
    expect(crowdingLevel(4.5)).toBe("more");
    expect(crowdingLevel(9.5)).toBe("many");
  });

  it("a count that is not a valid number (missing, null or NaN) counts as 0: few", () => {
    expect(crowdingLevel(NaN)).toBe("few");
    expect(crowdingLevel(undefined)).toBe("few");
    expect(crowdingLevel(null)).toBe("few");
  });

  it("never throws", () => {
    for (const n of [-1000, -1, 0, 4.5, 9.5, 1e9, Number.MAX_SAFE_INTEGER, NaN, undefined, null]) {
      expect(() => crowdingLevel(n), String(n)).not.toThrow();
    }
  });
});

describe("stopColor", () => {
  it("the constants: green, yellow and red", () => {
    expect(STOP_GREEN).toEqual([76, 175, 80]);
    expect(STOP_YELLOW).toEqual([255, 235, 59]);
    expect(STOP_RED).toEqual([244, 67, 54]);
  });

  it("the colour of every count from 0 to 30 is the colour of its level", () => {
    const colourOf = { few: STOP_GREEN, more: STOP_YELLOW, many: STOP_RED };
    for (const n of upTo(30)) {
      expect(stopColor(n), `${String(n)} people waiting`).toEqual(colourOf[crowdingLevel(n)]);
    }
  });

  it("a stop whose count is not a valid number (missing, null or NaN) is green", () => {
    expect(stopColor(NaN)).toEqual(STOP_GREEN);
    expect(stopColor(undefined)).toEqual(STOP_GREEN);
    expect(stopColor(null)).toEqual(STOP_GREEN);
  });

  it("the three colours are different from each other", () => {
    expect(STOP_GREEN).not.toEqual(STOP_YELLOW);
    expect(STOP_GREEN).not.toEqual(STOP_RED);
    expect(STOP_YELLOW).not.toEqual(STOP_RED);
  });

  it("no stop colour is the train body (255, 204, 51) or the bus body (122, 0, 25)", () => {
    for (const colour of [STOP_GREEN, STOP_YELLOW, STOP_RED]) {
      expect(colour).not.toEqual([255, 204, 51]);
      expect(colour).not.toEqual([122, 0, 25]);
    }
  });
});
