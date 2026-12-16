import { beforeEach, describe, expect, it } from "vitest";
import { Bus } from "../../../src/model/Bus.js";
import { Line } from "../../../src/model/Line.js";
import { Passenger } from "../../../src/model/Passenger.js";
import { Train } from "../../../src/model/Train.js";
import { useDeterministicMode } from "./support/deterministic.js";
import { BLEGEN, COFFMAN, between, twoStopLine, type TwoStopLine } from "./support/twoStopLine.js";
import { lonLat, nameOf } from "./support/vehicles.js";

describe("Line issue", () => {
  useDeterministicMode();

  it("a shallow copy shares the issue of the line", () => {
    const { line } = twoStopLine();
    const copy = line.shallowCopy();
    expect(copy.isIssueExist()).toBe(false);
    line.createIssue();
    expect(copy.isIssueExist()).toBe(true);
    for (let i = 0; i < 10; i++) copy.update();
    expect(line.isIssueExist()).toBe(false);
  });
});

// The bus is halfway from stop 1 to stop 2, with one passenger aboard and one person waiting
// at stop 2, when its line gets an issue.
describe("Bus on a line with an issue", () => {
  useDeterministicMode();
  let t: TwoStopLine;
  let bus: Bus;
  const build = (): { t: TwoStopLine; bus: Bus } => {
    const two = twoStopLine(Line.BUS_LINE);
    const vehicle = new Bus(1, two.line, 3, 0.5);
    two.stop1.addPassengers(new Passenger(0, "round trip"));
    vehicle.update(); // boards at stop 1
    vehicle.update(); // on the way to stop 2
    two.stop2.addPassengers(new Passenger(0, "waiting"));
    return { t: two, bus: vehicle };
  };
  beforeEach(() => {
    ({ t, bus } = build());
    t.line.createIssue();
  });

  it("for 10 updates it keeps its position, next stop and passengers; the passengers age", () => {
    for (let i = 1; i <= 10; i++) {
      bus.update();
      t.line.update();
      expect(lonLat(bus), `update ${String(i)}`).toEqual(between(BLEGEN, COFFMAN, 0.5));
      expect(bus.getNextStop()).toBe(t.stop2);
      expect(bus.getPassengers().map(nameOf)).toEqual(["round trip"]);
      expect(t.stop2.getPassengers().map(nameOf)).toEqual(["waiting"]);
      // 2 when the issue began: 1 for boarding, 1 for the update on the way
      expect(bus.getPassengers()[0]?.getTimeOnVehicle(), `update ${String(i)}`).toBe(2 + i);
    }
  });

  it("the bus does not count the issue down: it stands until the line does", () => {
    for (let i = 0; i < 12; i++) bus.update();
    expect(lonLat(bus)).toEqual(between(BLEGEN, COFFMAN, 0.5));
    expect(bus.getNextStop()).toBe(t.stop2);
  });

  it("after the issue it goes on from where it stood, like a twin without an issue", () => {
    for (let i = 0; i < 10; i++) {
      bus.update();
      t.line.update();
    }
    bus.update(); // arrives at stop 2
    const twin = build().bus;
    twin.update();
    expect(lonLat(bus)).toEqual([COFFMAN.getLongitude(), COFFMAN.getLatitude()]);
    expect(lonLat(bus)).toEqual(lonLat(twin));
    expect(bus.getPassengers().map(nameOf)).toEqual(["round trip", "waiting"]);
    expect(t.stop2.getPassengers()).toEqual([]);
  });
});

// The train is a third of the way from stop 1 to stop 2, with one passenger aboard and one
// person waiting at stop 2, when its line gets an issue.
describe("Train on a line with an issue", () => {
  useDeterministicMode();
  let t: TwoStopLine;
  let train: Train;
  const build = (): { t: TwoStopLine; train: Train } => {
    const two = twoStopLine(Line.TRAIN_LINE, 1.5);
    const vehicle = new Train(2000, two.line, 120, 1);
    two.stop1.addPassengers(new Passenger(0, "round trip"));
    vehicle.update(); // boards at stop 1
    vehicle.update(); // on the way to stop 2
    two.stop2.addPassengers(new Passenger(0, "waiting"));
    return { t: two, train: vehicle };
  };
  beforeEach(() => {
    ({ t, train } = build());
    t.line.createIssue();
  });

  it("for 10 updates it keeps its position, next stop and passengers; the passengers age", () => {
    for (let i = 1; i <= 10; i++) {
      train.update();
      t.line.update();
      expect(lonLat(train), `update ${String(i)}`).toEqual(between(BLEGEN, COFFMAN, 0.5 / 1.5));
      expect(train.getNextStop()).toBe(t.stop2);
      expect(train.getPassengers().map(nameOf)).toEqual(["round trip"]);
      expect(t.stop2.getPassengers().map(nameOf)).toEqual(["waiting"]);
      // 2 when the issue began: 1 for boarding, 1 for the update on the way
      expect(train.getPassengers()[0]?.getTimeOnVehicle(), `update ${String(i)}`).toBe(2 + i);
    }
  });

  it("the train does not count the issue down: it stands until the line does", () => {
    for (let i = 0; i < 12; i++) train.update();
    expect(lonLat(train)).toEqual(between(BLEGEN, COFFMAN, 0.5 / 1.5));
    expect(train.getNextStop()).toBe(t.stop2);
  });

  it("after the issue it goes on from where it stood, like a twin without an issue", () => {
    for (let i = 0; i < 10; i++) {
      train.update();
      t.line.update();
    }
    train.update(); // arrives at stop 2
    const twin = build().train;
    twin.update();
    expect(lonLat(train)).toEqual([COFFMAN.getLongitude(), COFFMAN.getLatitude()]);
    expect(lonLat(train)).toEqual(lonLat(twin));
    expect(train.getPassengers().map(nameOf)).toEqual(["round trip", "waiting"]);
    expect(t.stop2.getPassengers()).toEqual([]);
  });
});
