import { describe, expect, it } from "vitest";
import { Passenger } from "../../../src/model/Passenger.js";
import { Position } from "../../../src/model/Position.js";
import { Stop } from "../../../src/model/Stop.js";
import { capturePrintStream } from "./support/capture.js";
import { useDeterministicMode } from "./support/deterministic.js";

function makeStop(): Stop {
  return new Stop(100, "Coffman", new Position(-93.2, 44.9));
}

describe("Stop", () => {
  useDeterministicMode();

  it("M13 addPassengers() always returns 1 and appends in order", () => {
    const stop = makeStop();
    const a = new Passenger(101, "Goldy");
    const b = new Passenger(102, "President");
    expect(stop.addPassengers(a)).toBe(1);
    expect(stop.addPassengers(b)).toBe(1);
    expect(stop.getPassengers()).toEqual([a, b]);
  });

  it("M14 loadPassengers() is FIFO and stops at the first refusal", () => {
    const stop = makeStop();
    const a = new Passenger(101, "Goldy");
    const b = new Passenger(102, "President");
    const c = new Passenger(102, "Coach");
    stop.addPassengers(a);
    stop.addPassengers(b);
    stop.addPassengers(c);
    const waiting = stop.getPassengers();

    const offered: Passenger[] = [];
    const vehicle = {
      loadPassenger(newPassenger: Passenger): number {
        offered.push(newPassenger);
        return offered.length <= 2 ? 1 : 0;
      },
    };

    expect(stop.loadPassengers(vehicle)).toBe(2);
    expect(offered).toEqual([a, b, c]); // c was offered and refused, then the loop stopped
    expect(stop.getPassengers()).toBe(waiting); // same internal array
    expect(waiting).toEqual([c]);
  });

  it("M15 update() adds one wait step to every waiting passenger", () => {
    const stop = makeStop();
    const a = new Passenger(101, "Goldy");
    const b = new Passenger(102, "President");
    stop.addPassengers(a);
    stop.addPassengers(b);
    stop.update();
    stop.update();
    expect(a.getWaitAtStop()).toBe(2);
    expect(b.getWaitAtStop()).toBe(2);
    expect(a.getTimeOnVehicle()).toBe(0);
  });

  it("M16 report() prints latitude first and nests the passenger reports", () => {
    const stop = makeStop();
    stop.addPassengers(new Passenger(101, "Goldy"));
    const { out, lines } = capturePrintStream();
    stop.report(out);
    expect(lines).toEqual([
      "####Stop Info Start####",
      "ID: 100",
      "Name: Coffman",
      "Position: 44.9,-93.2",
      "****Passengers Info Start****",
      "Num passengers waiting: 1",
      "####Passenger Info Start####",
      "Name: Goldy",
      "Destination: 101",
      "Wait at stop: 0",
      "Time on vehicle: 0",
      "####Passenger Info End####",
      "****Passengers Info End****",
      "####Stop Info End####",
    ]);
  });

  it("M16 report() prints whole-number coordinates the Java way", () => {
    const { out, lines } = capturePrintStream();
    new Stop(7, "Origin", new Position(0, 2)).report(out);
    expect(lines[3]).toBe("Position: 2.0,0.0");
  });
});
