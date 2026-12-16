import { afterEach, beforeEach, vi } from "vitest";
import { PassengerFactory } from "../../../../src/model/PassengerFactory.js";
import { RandomPassengerGenerator } from "../../../../src/model/RandomPassengerGenerator.js";

/**
 * Turns on the deterministic branches (Java's DETERMINISTIC flags) for every test in the
 * calling file, and starts each test with the static counters at 0.
 *
 * Production code never resets these statics; only tests do. Math.random is replaced by a
 * function that throws, which proves that the deterministic branches never draw.
 */
export function useDeterministicMode(): void {
  beforeEach(() => {
    PassengerFactory.DETERMINISTIC = true;
    RandomPassengerGenerator.DETERMINISTIC = true;
    PassengerFactory.DETERMINISTIC_NAMES_COUNT = 0;
    PassengerFactory.DETERMINISTIC_DESTINATION_COUNT = 0;
    vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random() called in deterministic mode");
    });
  });

  afterEach(() => {
    PassengerFactory.DETERMINISTIC = false;
    RandomPassengerGenerator.DETERMINISTIC = false;
    vi.restoreAllMocks();
  });
}
