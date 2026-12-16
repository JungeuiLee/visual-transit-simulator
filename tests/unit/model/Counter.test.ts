import { describe, expect, it } from "vitest";
import { Counter } from "../../../src/model/Counter.js";
import { useDeterministicMode } from "./support/deterministic.js";

describe("Counter", () => {
  useDeterministicMode();

  it("M3 returns the current value, then increments (post-increment)", () => {
    const counter = new Counter();
    expect(counter.getRouteIdCounterAndIncrement()).toBe(10);
    expect(counter.getRouteIdCounterAndIncrement()).toBe(11);
    expect(counter.routeIdCounter).toBe(12);
    expect(counter.getStopIdCounterAndIncrement()).toBe(100);
    expect(counter.getStopIdCounterAndIncrement()).toBe(101);
    expect(counter.stopIdCounter).toBe(102);
    expect(counter.getBusIdCounterAndIncrement()).toBe(1000);
    expect(counter.getBusIdCounterAndIncrement()).toBe(1001);
    expect(counter.busIdCounter).toBe(1002);
    expect(counter.getTrainIdCounterAndIncrement()).toBe(2000);
    expect(counter.getTrainIdCounterAndIncrement()).toBe(2001);
    expect(counter.trainIdCounter).toBe(2002);
    expect(counter.getLineIdCounterAndIncrement()).toBe(10000);
    expect(counter.getLineIdCounterAndIncrement()).toBe(10001);
    expect(counter.lineIdCounter).toBe(10002);
  });

  it("M4 each new Counter starts again from the initial values", () => {
    const first = new Counter();
    first.getStopIdCounterAndIncrement();
    first.getBusIdCounterAndIncrement();
    const second = new Counter();
    expect(second.getStopIdCounterAndIncrement()).toBe(100);
    expect(second.getBusIdCounterAndIncrement()).toBe(1000);
    expect(second.routeIdCounter).toBe(10);
    expect(second.trainIdCounter).toBe(2000);
    expect(second.lineIdCounter).toBe(10000);
  });
});
