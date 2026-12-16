import { describe, expect, it } from "vitest";
import { Passenger } from "../../../src/model/Passenger.js";
import { PassengerUnloader } from "../../../src/model/PassengerUnloader.js";
import { Position } from "../../../src/model/Position.js";
import { Stop } from "../../../src/model/Stop.js";
import { useDeterministicMode } from "./support/deterministic.js";

describe("PassengerUnloader", () => {
  useDeterministicMode();

  it("M17 drops passengers for this stop id and keeps the rest in order, in the same array", () => {
    const stop = new Stop(101, "Coffman", new Position(0, 0));
    const toA = new Passenger(101, "Goldy");
    const toB = new Passenger(102, "President");
    const toA2 = new Passenger(101, "Coach");
    const toC = new Passenger(103, "Goldy");
    const passengers = [toA, toB, toA2, toC];

    expect(new PassengerUnloader().unloadPassengers(passengers, stop)).toBe(2);
    expect(passengers).toEqual([toB, toC]);
    expect(passengers[0]).toBe(toB);
    expect(passengers[1]).toBe(toC);
  });
});
