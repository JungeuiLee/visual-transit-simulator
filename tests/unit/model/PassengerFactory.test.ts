import { describe, expect, it } from "vitest";
import type { Passenger } from "../../../src/model/Passenger.js";
import { PassengerFactory } from "../../../src/model/PassengerFactory.js";
import { capturePrintStream } from "./support/capture.js";
import { useDeterministicMode } from "./support/deterministic.js";

/** Passenger has no name getter in Java; read the name from its report. */
function nameOf(passenger: Passenger): string | undefined {
  const { out, lines } = capturePrintStream();
  passenger.report(out);
  return lines[1];
}

describe("PassengerFactory (deterministic)", () => {
  useDeterministicMode();

  it("M9 cycles the names Goldy, President, Coach", () => {
    expect(PassengerFactory.nameGeneration()).toBe("Goldy");
    expect(PassengerFactory.nameGeneration()).toBe("President");
    expect(PassengerFactory.nameGeneration()).toBe("Coach");
    expect(PassengerFactory.nameGeneration()).toBe("Goldy");
    expect(PassengerFactory.DETERMINISTIC_NAMES_COUNT).toBe(4);
  });

  it("M10 computes ((count + 1) % (last - curr)) + curr + 1", () => {
    expect(PassengerFactory.generate(100, 102).getDestination()).toBe(102);
    expect(PassengerFactory.generate(100, 102).getDestination()).toBe(101);
    expect(PassengerFactory.generate(100, 102).getDestination()).toBe(102);
    expect(PassengerFactory.generate(101, 102).getDestination()).toBe(102);
    expect(PassengerFactory.DETERMINISTIC_DESTINATION_COUNT).toBe(4);
  });

  it("M11 keeps two static counters; the name is generated before the destination", () => {
    PassengerFactory.nameGeneration();
    PassengerFactory.nameGeneration();
    expect(PassengerFactory.DETERMINISTIC_NAMES_COUNT).toBe(2);
    expect(PassengerFactory.DETERMINISTIC_DESTINATION_COUNT).toBe(0);

    const passenger = PassengerFactory.generate(100, 102);
    expect(nameOf(passenger)).toBe("Name: Coach");
    expect(passenger.getDestination()).toBe(102); // ((0 + 1) % 2) + 101
    expect(PassengerFactory.DETERMINISTIC_NAMES_COUNT).toBe(3);
    expect(PassengerFactory.DETERMINISTIC_DESTINATION_COUNT).toBe(1);

    const next = PassengerFactory.generate(100, 102);
    expect(nameOf(next)).toBe("Name: Goldy");
    expect(next.getDestination()).toBe(101); // ((1 + 1) % 2) + 101
  });
});
