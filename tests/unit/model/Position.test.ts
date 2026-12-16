import { describe, expect, it } from "vitest";
import { Position } from "../../../src/model/Position.js";
import { useDeterministicMode } from "./support/deterministic.js";

describe("Position", () => {
  useDeterministicMode();

  it("M5 takes longitude first, then latitude", () => {
    const position = new Position(-93.2, 44.9);
    expect(position.getLongitude()).toBe(-93.2);
    expect(position.getLatitude()).toBe(44.9);
  });
});
