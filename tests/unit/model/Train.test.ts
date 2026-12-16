import { describe, expect, it } from "vitest";
import { Line } from "../../../src/model/Line.js";
import { Train } from "../../../src/model/Train.js";
import { Vehicle } from "../../../src/model/Vehicle.js";
import { useDeterministicMode } from "./support/deterministic.js";
import { makeLine } from "./support/fixtures.js";
import { lonLat, reportLines, runTicks } from "./support/vehicles.js";

/** A train on a shallow copy of the line, as VisualTransitSimulator creates it. */
function makeTrain(fixture: ReturnType<typeof makeLine>): Train {
  return new Train(
    fixture.counter.getTrainIdCounterAndIncrement(),
    fixture.line.shallowCopy(),
    Train.CAPACITY,
    Train.SPEED,
  );
}

describe("Train", () => {
  useDeterministicMode();

  it("M36 constants, name, a 6-tick trip with the jump, and CO2 3n + 6", () => {
    const fixture = makeLine({ type: Line.TRAIN_LINE });
    const train = makeTrain(fixture);

    expect(train).toBeInstanceOf(Vehicle);
    expect(Train.TRAIN_VEHICLE).toBe("TRAIN_VEHICLE");
    expect(Train.SPEED).toBe(1);
    expect(Train.CAPACITY).toBe(120);
    expect(train.getName()).toBe("Outbound2000");

    expect(runTicks(train, 5)).toEqual([
      [0, 0], // 1: arrives at A0
      [0, 1], // 2: arrives at A1
      [1, 2], // 3: arrives at A2 -> placed at inbound B0
      [1, 2], // 4: arrives at B0
      [1, 1], // 5: arrives at B1
    ]);
    expect(train.isTripComplete()).toBe(false);
    train.update(); // 6: arrives at B2 -> trip complete, position not updated
    expect(lonLat(train)).toEqual([1, 1]);
    expect(train.isTripComplete()).toBe(true);
    expect(train.getNextStop()).toBeNull();

    const loaded = makeLine({ outbound: { probabilities: [0.5, 0.5, 0.5] } });
    loaded.outbound.update();
    const loadedTrain = makeTrain(loaded);
    expect(loadedTrain.getCurrentCO2Emission()).toBe(6);
    loadedTrain.update(); // 1: three passengers board at A0
    expect(loadedTrain.getPassengers()).toHaveLength(3);
    expect(loadedTrain.getCurrentCO2Emission()).toBe(15);
  });

  it("M37 report() uses the Train header and prints SPEED 1 as 1.0", () => {
    const train = makeTrain(makeLine({ type: Line.TRAIN_LINE }));
    expect(reportLines(train)).toEqual([
      "####Train Info Start####",
      "ID: 2000",
      "Name: Outbound2000",
      "Speed: 1.0",
      "Capacity: 120",
      "Position: 0.0,0.0",
      "Distance to next stop: 0.0",
      "****Passengers Info Start****",
      "Num of passengers: 0",
      "****Passengers Info End****",
      "####Train Info End####",
    ]);
  });
});
