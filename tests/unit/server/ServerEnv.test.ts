import { describe, expect, it } from "vitest";
import { DEFAULT_PORT, readServerEnv } from "../../../src/server/ServerEnv.js";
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

  it("PORT: the given port, or 7777 when unset or empty; a value that is not a port throws", () => {
    expect(DEFAULT_PORT).toBe(7777);
    expect(readServerEnv({}, DEFAULT).port).toBe(7777);
    expect(readServerEnv({ PORT: "" }, DEFAULT).port).toBe(7777);
    expect(readServerEnv({ PORT: "7780" }, DEFAULT).port).toBe(7780);
    expect(readServerEnv({ PORT: "0" }, DEFAULT).port).toBe(0);
    expect(readServerEnv({ PORT: "65535" }, DEFAULT).port).toBe(65535);
    for (const value of ["65536", "-1", "abc", " 7777", "7777 ", "77.7", "0x1e61", "1e3"]) {
      expect(() => readServerEnv({ PORT: value }, DEFAULT), value).toThrow(
        "PORT must be a number from 0 to 65535",
      );
    }
  });
});
