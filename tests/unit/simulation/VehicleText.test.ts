import { describe, expect, it } from "vitest";
import { Bus } from "../../../src/model/Bus.js";
import { Line } from "../../../src/model/Line.js";
import { Passenger } from "../../../src/model/Passenger.js";
import { Position } from "../../../src/model/Position.js";
import { Train } from "../../../src/model/Train.js";
import type { Vehicle } from "../../../src/model/Vehicle.js";
import { vehicleText } from "../../../src/simulation/VehicleText.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { BLEGEN, twoStopLine } from "../model/support/twoStopLine.js";

const newBus = (): Bus => new Bus(1000, twoStopLine(Line.BUS_LINE).line, 60, 0.5);
const newTrain = (): Train => new Train(2000, twoStopLine(Line.TRAIN_LINE).line, 120, 1);

/** Runs `updates` updates; one more passenger, who never gets off, boards before each. */
function ride(vehicle: Vehicle, updates: number): void {
  for (let i = 1; i <= updates; i++) {
    vehicle.loadPassenger(new Passenger(99, `rider ${String(i)}`));
    vehicle.update();
  }
}

const lines = (vehicle: Vehicle): string[] => vehicleText(vehicle).split("\n");

/** A bus whose CO2 is what the test says. No bus of the simulation emits 3. */
class MeasuredBus extends Bus {
  public co2 = 0;
  public override getCurrentCO2Emission(): number {
    return this.co2;
  }
}

describe("vehicleText", () => {
  useDeterministicMode();

  it("a bus: id, 29 dashes, type, position, passengers, CO2 newest first", () => {
    const bus = newBus();
    ride(bus, 3); // 1, 2 and 3 passengers: CO2 6, 8, 10
    bus.setPosition(BLEGEN);
    expect(vehicleText(bus)).toBe(
      "1000\n-----------------------------\n* Type: BUS\n* Position: (-93.243774,44.972392)\n* Passengers: 3\n* CO2: 10, 8, 6",
    );
  });

  it("a train: the same six lines with its id and TRAIN", () => {
    const train = newTrain();
    ride(train, 3); // 1, 2 and 3 passengers: CO2 9, 12, 15
    train.setPosition(BLEGEN);
    expect(vehicleText(train)).toBe(
      "2000\n-----------------------------\n* Type: TRAIN\n* Position: (-93.243774,44.972392)\n* Passengers: 3\n* CO2: 15, 12, 9",
    );
  });

  it("six lines, the second is 29 dashes, no line feed at the end", () => {
    const bus = newBus();
    bus.update();
    expect(lines(bus)).toHaveLength(6);
    expect(lines(bus)[1]).toBe("-".repeat(29));
    expect(vehicleText(bus).endsWith("\n")).toBe(false);
  });

  it("the position is written as the plain numbers: all digits, no padding", () => {
    const bus = newBus();
    bus.update();
    bus.setPosition(new Position(-93.23929376663813, 44.973003572702964));
    expect(lines(bus)[3]).toBe("* Position: (-93.23929376663813,44.973003572702964)");
    bus.setPosition(new Position(-93.22277, 44.974769)); // -93.222770 in the configuration file
    expect(lines(bus)[3]).toBe("* Position: (-93.22277,44.974769)");
  });

  it("the passengers are a plain whole number", () => {
    const bus = newBus();
    bus.update();
    expect(lines(bus)[4]).toBe("* Passengers: 0");
    ride(bus, 12);
    expect(lines(bus)[4]).toBe("* Passengers: 12");
  });

  it("one update: one CO2 value, no comma", () => {
    const bus = newBus();
    bus.update();
    expect(lines(bus)[5]).toBe("* CO2: 4");
  });

  it("seven updates: five CO2 values", () => {
    const bus = newBus();
    ride(bus, 7); // 6, 8, 10, 12, 14, 16, 18
    expect(lines(bus)[5]).toBe("* CO2: 18, 16, 14, 12, 10");
  });

  it("CO2 3, 10, 5, 8, 9 gives 9, 8, 5, 10, 3; a sixth value of 7 gives 7, 9, 8, 5, 10", () => {
    const bus = new MeasuredBus(1000, twoStopLine(Line.BUS_LINE).line, 60, 0.5);
    for (const co2 of [3, 10, 5, 8, 9]) {
      bus.co2 = co2;
      bus.update();
    }
    expect(lines(bus)[5]).toBe("* CO2: 9, 8, 5, 10, 3");
    bus.co2 = 7;
    bus.update();
    expect(lines(bus)[5]).toBe("* CO2: 7, 9, 8, 5, 10");
  });
});
