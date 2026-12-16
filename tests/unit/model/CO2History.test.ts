import { beforeEach, describe, expect, it } from "vitest";
import { Bus } from "../../../src/model/Bus.js";
import { Line } from "../../../src/model/Line.js";
import { Passenger } from "../../../src/model/Passenger.js";
import { Train } from "../../../src/model/Train.js";
import { Vehicle } from "../../../src/model/Vehicle.js";
import { useDeterministicMode } from "./support/deterministic.js";
import { BLEGEN, COFFMAN, between, twoStopLine, type TwoStopLine } from "./support/twoStopLine.js";
import { lonLat } from "./support/vehicles.js";

// The bus has room for 10. A passenger for stop 1 gets off in the third update, at stop 2.
describe("Bus CO2 history", () => {
  useDeterministicMode();
  let t: TwoStopLine;
  let bus: Bus;
  beforeEach(() => {
    t = twoStopLine(Line.BUS_LINE);
    bus = new Bus(1, t.line, 10, 0.5);
  });

  it("the history keeps 5 values", () => {
    expect(Vehicle.CO2_HISTORY_SIZE).toBe(5);
  });

  it("a new bus has no value; one update of an empty bus records 4", () => {
    expect(bus.getCO2History()).toEqual([]);
    bus.update();
    expect(bus.getCO2History()).toEqual([4]);
  });

  it("1, 3 and 0 passengers in three updates give [4, 10, 6]: newest first", () => {
    bus.loadPassenger(new Passenger(1, "a"));
    bus.update(); // at stop 1
    expect(bus.getCO2History()).toEqual([6]);
    bus.loadPassenger(new Passenger(1, "b"));
    bus.loadPassenger(new Passenger(1, "c"));
    bus.update(); // halfway
    expect(bus.getCO2History()).toEqual([10, 6]);
    bus.update(); // at stop 2: all three get off
    expect(bus.getCO2History()).toEqual([4, 10, 6]);
  });

  it("after seven updates it has the latest five values", () => {
    for (let i = 1; i <= 7; i++) {
      bus.loadPassenger(new Passenger(99, `rider ${String(i)}`)); // never gets off
      bus.update();
    }
    // 1 to 7 passengers: 6, 8, 10, 12, 14, 16, 18
    expect(bus.getCO2History()).toEqual([18, 16, 14, 12, 10]);
  });

  it("the value is taken after loading: the people of the first stop are aboard", () => {
    t.stop1.addPassengers(new Passenger(1, "a"));
    t.stop1.addPassengers(new Passenger(1, "b"));
    bus.update();
    expect(bus.getPassengers()).toHaveLength(2);
    expect(bus.getCO2History()).toEqual([8]); // 2 * 2 + 4
  });

  it("on a line with an issue every update still records a value", () => {
    t.stop1.addPassengers(new Passenger(0, "round trip"));
    bus.update(); // boards at stop 1
    bus.update(); // halfway
    t.line.createIssue();
    for (let i = 1; i <= 3; i++) {
      bus.update();
      expect(bus.getCO2History(), `update ${String(i)}`).toEqual(Array(2 + i).fill(6));
      expect(lonLat(bus)).toEqual(between(BLEGEN, COFFMAN, 0.5));
      expect(bus.getPassengers()).toHaveLength(1);
    }
  });

  it("getCO2History returns a copy", () => {
    bus.update();
    const history = bus.getCO2History();
    history.push(99);
    history[0] = 0;
    expect(bus.getCO2History()).toEqual([4]);
  });
});

// The train has room for 120. A passenger for stop 1 gets off in the third update, at stop 2.
describe("Train CO2 history", () => {
  useDeterministicMode();
  let t: TwoStopLine;
  let train: Train;
  beforeEach(() => {
    t = twoStopLine(Line.TRAIN_LINE, 1.5);
    train = new Train(2000, t.line, 120, 1);
  });

  it("the history keeps 5 values", () => {
    expect(Vehicle.CO2_HISTORY_SIZE).toBe(5);
  });

  it("a new train has no value; one update of an empty train records 6", () => {
    expect(train.getCO2History()).toEqual([]);
    train.update();
    expect(train.getCO2History()).toEqual([6]);
  });

  it("1, 3 and 0 passengers in three updates give [6, 15, 9]: newest first", () => {
    train.loadPassenger(new Passenger(1, "a"));
    train.update(); // at stop 1
    expect(train.getCO2History()).toEqual([9]);
    train.loadPassenger(new Passenger(1, "b"));
    train.loadPassenger(new Passenger(1, "c"));
    train.update(); // a third of the way
    expect(train.getCO2History()).toEqual([15, 9]);
    train.update(); // at stop 2: all three get off
    expect(train.getCO2History()).toEqual([6, 15, 9]);
  });

  it("after seven updates it has the latest five values", () => {
    for (let i = 1; i <= 7; i++) {
      train.loadPassenger(new Passenger(99, `rider ${String(i)}`)); // never gets off
      train.update();
    }
    // 1 to 7 passengers: 9, 12, 15, 18, 21, 24, 27
    expect(train.getCO2History()).toEqual([27, 24, 21, 18, 15]);
  });

  it("the value is taken after loading: the people of the first stop are aboard", () => {
    t.stop1.addPassengers(new Passenger(1, "a"));
    t.stop1.addPassengers(new Passenger(1, "b"));
    train.update();
    expect(train.getPassengers()).toHaveLength(2);
    expect(train.getCO2History()).toEqual([12]); // 3 * 2 + 6
  });

  it("on a line with an issue every update still records a value", () => {
    t.stop1.addPassengers(new Passenger(0, "round trip"));
    train.update(); // boards at stop 1
    train.update(); // a third of the way
    t.line.createIssue();
    for (let i = 1; i <= 3; i++) {
      train.update();
      expect(train.getCO2History(), `update ${String(i)}`).toEqual(Array(2 + i).fill(9));
      expect(lonLat(train)).toEqual(between(BLEGEN, COFFMAN, 0.5 / 1.5));
      expect(train.getPassengers()).toHaveLength(1);
    }
  });

  it("getCO2History returns a copy", () => {
    train.update();
    const history = train.getCO2History();
    history.push(99);
    history[0] = 0;
    expect(train.getCO2History()).toEqual([6]);
  });
});
