// simulationTotals and statsPanelLines: the three numbers of the stats panel and the lines it draws.
import { describe, expect, it } from "vitest";
import {
  simulationTotals,
  statsPanelLines,
  type VehicleSample,
} from "../../../src/web/simStats.js";

describe("simulationTotals", () => {
  it("no vehicle: all zeros (before Start, and after every vehicle has exited)", () => {
    expect(simulationTotals([])).toEqual({ activeVehicles: 0, passengers: 0, co2: 0 });
  });

  it("one vehicle: its own passengers and CO2", () => {
    expect(simulationTotals([{ numPassengers: 3, co2: 10 }])).toEqual({
      activeVehicles: 1,
      passengers: 3,
      co2: 10,
    });
  });

  it("buses and trains together: counted and summed", () => {
    const vehicles: VehicleSample[] = [
      { numPassengers: 0, co2: 4 }, // empty bus
      { numPassengers: 5, co2: 21 }, // train with 5 passengers
      { numPassengers: 2, co2: 8 }, // bus with 2 passengers
    ];
    expect(simulationTotals(vehicles)).toEqual({ activeVehicles: 3, passengers: 7, co2: 33 });
  });

  it("an empty vehicle is still active", () => {
    const vehicles: VehicleSample[] = [
      { numPassengers: 0, co2: 4 },
      { numPassengers: 0, co2: 6 },
    ];
    expect(simulationTotals(vehicles)).toEqual({ activeVehicles: 2, passengers: 0, co2: 10 });
  });

  it("large values are summed exactly", () => {
    const vehicles: VehicleSample[] = Array.from({ length: 1000 }, () => ({
      numPassengers: 99,
      co2: 303,
    }));
    expect(simulationTotals(vehicles)).toEqual({
      activeVehicles: 1000,
      passengers: 99_000,
      co2: 303_000,
    });
  });

  it("does not modify its argument", () => {
    const vehicles = Object.freeze([
      Object.freeze({ numPassengers: 1, co2: 6 }),
      Object.freeze({ numPassengers: 2, co2: 12 }),
    ]);
    expect(simulationTotals(vehicles)).toEqual({ activeVehicles: 2, passengers: 3, co2: 18 });
    expect(vehicles).toEqual([
      { numPassengers: 1, co2: 6 },
      { numPassengers: 2, co2: 12 },
    ]);
  });
});

describe("statsPanelLines", () => {
  it("the three labels, in order", () => {
    expect(statsPanelLines({ activeVehicles: 3, passengers: 7, co2: 33 })).toEqual([
      "Active vehicles: 3",
      "Passengers on board: 7",
      "CO2 this time unit: 33",
    ]);
  });

  it("zeros", () => {
    expect(statsPanelLines(simulationTotals([]))).toEqual([
      "Active vehicles: 0",
      "Passengers on board: 0",
      "CO2 this time unit: 0",
    ]);
  });

  it("large values in full", () => {
    expect(statsPanelLines({ activeVehicles: 1000, passengers: 99000, co2: 303000 })).toEqual([
      "Active vehicles: 1000",
      "Passengers on board: 99000",
      "CO2 this time unit: 303000",
    ]);
  });
});
