import { describe, expect, it } from "vitest";
import { Passenger } from "../../../src/model/Passenger.js";
import { PassengerLoader } from "../../../src/model/PassengerLoader.js";
import { useDeterministicMode } from "./support/deterministic.js";

describe("PassengerLoader", () => {
  useDeterministicMode();

  it("M12 loads while size < max and marks the passenger on the vehicle; refuses when full", () => {
    const loader = new PassengerLoader();
    const passengers: Passenger[] = [];
    const first = new Passenger(101, "Goldy");
    const second = new Passenger(102, "President");

    expect(loader.loadPassenger(first, 1, passengers)).toBe(1);
    expect(passengers).toEqual([first]);
    expect(first.getTimeOnVehicle()).toBe(1);
    expect(first.isOnVehicle()).toBe(true);

    expect(loader.loadPassenger(second, 1, passengers)).toBe(0);
    expect(passengers).toHaveLength(1);
    expect(second.isOnVehicle()).toBe(false);
    expect(second.getTimeOnVehicle()).toBe(0);
  });
});
