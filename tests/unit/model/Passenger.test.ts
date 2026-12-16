import { describe, expect, it } from "vitest";
import { Passenger } from "../../../src/model/Passenger.js";
import { capturePrintStream } from "./support/capture.js";
import { useDeterministicMode } from "./support/deterministic.js";

describe("Passenger", () => {
  useDeterministicMode();

  it("M6 starts waiting at a stop; pasUpdate() counts the wait", () => {
    const passenger = new Passenger(105, "Goldy");
    expect(passenger.getDestination()).toBe(105);
    expect(passenger.getWaitAtStop()).toBe(0);
    expect(passenger.getTimeOnVehicle()).toBe(0);
    expect(passenger.isOnVehicle()).toBe(false);
    passenger.pasUpdate();
    passenger.pasUpdate();
    expect(passenger.getWaitAtStop()).toBe(2);
    expect(passenger.getTimeOnVehicle()).toBe(0);
  });

  it("M7 setOnVehicle() sets the time to 1; later updates count time on the vehicle", () => {
    const passenger = new Passenger(105, "Goldy");
    passenger.pasUpdate();
    passenger.pasUpdate();
    passenger.setOnVehicle();
    expect(passenger.getTimeOnVehicle()).toBe(1);
    expect(passenger.getWaitAtStop()).toBe(2);
    expect(passenger.isOnVehicle()).toBe(true);
    passenger.pasUpdate();
    expect(passenger.getTimeOnVehicle()).toBe(2);
    expect(passenger.getWaitAtStop()).toBe(2);
  });

  it("M8 report() prints the six Java lines", () => {
    const passenger = new Passenger(105, "Goldy");
    passenger.pasUpdate();
    const { out, lines } = capturePrintStream();
    passenger.report(out);
    expect(lines).toEqual([
      "####Passenger Info Start####",
      "Name: Goldy",
      "Destination: 105",
      "Wait at stop: 1",
      "Time on vehicle: 0",
      "####Passenger Info End####",
    ]);
  });
});
