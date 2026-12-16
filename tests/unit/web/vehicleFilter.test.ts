// isVehicleShown: which vehicles the page draws, from the "Show buses" and "Show trains" boxes.
import { describe, expect, it } from "vitest";
import {
  SHOW_ALL,
  isVehicleShown,
  type VehicleFilter,
  type VehicleKind,
} from "../../../src/web/vehicleFilter.js";

const filters: VehicleFilter[] = [
  { showBuses: true, showTrains: true },
  { showBuses: true, showTrains: false },
  { showBuses: false, showTrains: true },
  { showBuses: false, showTrains: false },
];

describe("isVehicleShown", () => {
  it("SHOW_ALL: both boxes checked, as when the page loads", () => {
    expect(SHOW_ALL).toEqual({ showBuses: true, showTrains: true });
    expect(isVehicleShown("bus", SHOW_ALL)).toBe(true);
    expect(isVehicleShown("train", SHOW_ALL)).toBe(true);
  });

  it.each([
    ["bus", true, true, true],
    ["bus", true, false, true],
    ["bus", false, true, false],
    ["bus", false, false, false],
    ["train", true, true, true],
    ["train", true, false, false],
    ["train", false, true, true],
    ["train", false, false, false],
  ] as [VehicleKind, boolean, boolean, boolean][])(
    "%s with showBuses %s and showTrains %s: shown %s",
    (kind, showBuses, showTrains, shown) => {
      expect(isVehicleShown(kind, { showBuses, showTrains })).toBe(shown);
    },
  );

  it("a bus depends only on showBuses, a train only on showTrains", () => {
    for (const filter of filters) {
      expect(isVehicleShown("bus", filter), JSON.stringify(filter)).toBe(filter.showBuses);
      expect(isVehicleShown("train", filter), JSON.stringify(filter)).toBe(filter.showTrains);
    }
  });

  it("the filter is not modified", () => {
    for (const filter of filters) {
      const frozen = Object.freeze({ ...filter });
      expect(() => isVehicleShown("bus", frozen)).not.toThrow();
      expect(() => isVehicleShown("train", frozen)).not.toThrow();
      expect(frozen).toEqual(filter);
    }
    expect(SHOW_ALL).toEqual({ showBuses: true, showTrains: true });
  });
});
