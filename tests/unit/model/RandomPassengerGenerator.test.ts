import { describe, expect, it } from "vitest";
import { Counter } from "../../../src/model/Counter.js";
import { PassengerFactory } from "../../../src/model/PassengerFactory.js";
import { Position } from "../../../src/model/Position.js";
import { RandomPassengerGenerator } from "../../../src/model/RandomPassengerGenerator.js";
import { Stop } from "../../../src/model/Stop.js";
import { capturePrintStream } from "./support/capture.js";
import { useDeterministicMode } from "./support/deterministic.js";

/** Three stops with consecutive ids from the counter (as ConfigManager creates them). */
function makeStops(counter: Counter): Stop[] {
  return [0, 1, 2].map(
    (i) =>
      new Stop(counter.getStopIdCounterAndIncrement(), "Stop " + String(i), new Position(0, i)),
  );
}

/** [name, destination] of each passenger waiting at the stop (Passenger has no name getter). */
function waiting(stop: Stop): [string, number][] {
  return stop.getPassengers().map((p) => {
    const { out, lines } = capturePrintStream();
    p.report(out);
    return [(lines[1] ?? "").replace("Name: ", ""), p.getDestination()];
  });
}

describe("RandomPassengerGenerator (deterministic)", () => {
  useDeterministicMode();

  it("M18 multiplies the probability each attempt and uses stop ids for destinations", () => {
    const stops = makeStops(new Counter()); // ids 100, 101, 102
    const generator = new RandomPassengerGenerator(stops, [0.5, 0.5, 0.5]);

    // 0.5, 0.25, 0.125 are > 0.1 -> three passengers per stop; the last stop gets none.
    expect(generator.generatePassengers()).toBe(6);
    expect(waiting(stops[0])).toEqual([
      ["Goldy", 102],
      ["President", 101],
      ["Coach", 102],
    ]);
    expect(waiting(stops[1])).toEqual([
      ["Goldy", 102],
      ["President", 102],
      ["Coach", 102],
    ]);
    expect(waiting(stops[2])).toEqual([]);
  });

  it("M19 compares strictly with 0.1 and stops attempting at 0.0001", () => {
    const quarter = makeStops(new Counter());
    expect(new RandomPassengerGenerator(quarter, [0.25, 0.25, 0.25]).generatePassengers()).toBe(2);
    expect(quarter.map((s) => s.getPassengers().length)).toEqual([1, 1, 0]);

    PassengerFactory.DETERMINISTIC_DESTINATION_COUNT = 0;
    const tenth = makeStops(new Counter());
    expect(new RandomPassengerGenerator(tenth, [0.1, 0.1, 0.1]).generatePassengers()).toBe(0);
    expect(PassengerFactory.DETERMINISTIC_DESTINATION_COUNT).toBe(0);

    const tiny = makeStops(new Counter());
    expect(new RandomPassengerGenerator(tiny, [0.0001, 0.0001, 0.0001]).generatePassengers()).toBe(
      0,
    );
    expect(PassengerFactory.DETERMINISTIC_DESTINATION_COUNT).toBe(0);
  });

  it("M20 works from stop ids, copies the lists, and shares the Stop objects", () => {
    const counter = new Counter();
    counter.stopIdCounter = 500;
    const stops = makeStops(counter); // ids 500, 501, 502
    const probabilities = [0.5, 0.5, 0];
    const generator = new RandomPassengerGenerator(stops, probabilities);

    stops.push(new Stop(999, "Extra", new Position(0, 9)));
    probabilities.push(0.9);
    expect(generator.getStops()).toHaveLength(3);
    expect(generator.getProbabilities()).toEqual([0.5, 0.5, 0]);
    expect(generator.getStops()[0]).toBe(stops[0]);

    expect(generator.generatePassengers()).toBe(6);
    const destinations = stops.flatMap((s) => s.getPassengers().map((p) => p.getDestination()));
    expect(destinations).toEqual([502, 501, 502, 502, 502, 502]);

    // The factory counters are static: a second generator continues the sequence.
    const more = makeStops(new Counter()); // ids 100, 101, 102
    new RandomPassengerGenerator(more, [0.25, 0, 0]).generatePassengers();
    expect(waiting(more[0])).toEqual([["Goldy", 102]]); // name #7; ((6 + 1) % 2) + 100 + 1
    expect(PassengerFactory.DETERMINISTIC_NAMES_COUNT).toBe(7);
    expect(PassengerFactory.DETERMINISTIC_DESTINATION_COUNT).toBe(7);
  });

  it("M21 never generates at the last stop", () => {
    const stops = makeStops(new Counter());
    expect(new RandomPassengerGenerator(stops, [0, 0, 0.9]).generatePassengers()).toBe(0);
    expect(stops[2].getPassengers()).toHaveLength(0);
  });
});
