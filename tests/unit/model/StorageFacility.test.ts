import { describe, expect, it } from "vitest";
import { StorageFacility } from "../../../src/model/StorageFacility.js";
import { useDeterministicMode } from "./support/deterministic.js";

describe("StorageFacility", () => {
  useDeterministicMode();

  it("M29 has both constructors, plain setters, and no bounds checks", () => {
    const empty = new StorageFacility();
    expect(empty.getBusesNum()).toBe(0);
    expect(empty.getTrainsNum()).toBe(0);

    const facility = new StorageFacility(2, 3);
    expect(facility.getBusesNum()).toBe(2);
    expect(facility.getTrainsNum()).toBe(3);

    facility.setBusesNum(1);
    facility.setTrainsNum(0);
    facility.decrementBusesNum();
    facility.decrementBusesNum();
    facility.decrementTrainsNum();
    expect(facility.getBusesNum()).toBe(-1);
    expect(facility.getTrainsNum()).toBe(-1);

    facility.incrementBusesNum();
    facility.incrementTrainsNum();
    facility.incrementTrainsNum();
    expect(facility.getBusesNum()).toBe(0);
    expect(facility.getTrainsNum()).toBe(1);
  });
});
