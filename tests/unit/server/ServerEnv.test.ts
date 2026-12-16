import { describe, expect, it } from "vitest";
import { readServerEnv } from "../../../src/server/ServerEnv.js";
import { useDeterministicMode } from "../model/support/deterministic.js";

const DEFAULT = "/repo/resources/config.txt";

describe("readServerEnv", () => {
  useDeterministicMode();

  it("S38 VTS_CONFIG: the given path, or the default when unset or empty", () => {
    expect(readServerEnv({}, DEFAULT).configFile).toBe(DEFAULT);
    expect(readServerEnv({ VTS_CONFIG: "/x/c.txt" }, DEFAULT).configFile).toBe("/x/c.txt");
    expect(readServerEnv({ VTS_CONFIG: "" }, DEFAULT).configFile).toBe(DEFAULT);
    expect(readServerEnv({ VTS_CONFIG: "configs/small.txt" }, DEFAULT).configFile).toBe(
      "configs/small.txt",
    );
  });

  it("S39 VTS_DETERMINISTIC: only exactly 1 turns it on", () => {
    expect(readServerEnv({ VTS_DETERMINISTIC: "1" }, DEFAULT).deterministic).toBe(true);
    for (const value of [undefined, "", "0", "true", " 1", "1 ", "yes"]) {
      expect(readServerEnv({ VTS_DETERMINISTIC: value }, DEFAULT).deterministic).toBe(false);
    }
  });
});
