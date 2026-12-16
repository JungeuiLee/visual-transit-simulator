import { describe, expect, it } from "vitest";
import {
  JsonArray,
  JsonObject,
  getAsInt,
  getAsJsonArray,
  getAsJsonObject,
  getMemberAsInt,
  getMemberAsString,
} from "../../../src/simulation/GsonCompat.js";
import { useDeterministicMode } from "../model/support/deterministic.js";

// Expected strings were observed by running Gson 2.8.6 (docs/rpi/02-simulation/research.md §5).

describe("GsonCompat output (JsonElement.toString)", () => {
  useDeterministicMode();

  it("S6 prints Java ints without and doubles with Double.toString", () => {
    const o = new JsonObject();
    o.addIntProperty("i", 1);
    o.addDoubleProperty("d1", 1);
    o.addDoubleProperty("dhalf", 0.5);
    o.addDoubleProperty("lon", -93.243774);
    o.addDoubleProperty("small", 0.0001);
    o.addDoubleProperty("big", 1.0e7);
    o.addDoubleProperty("bigm", 9999999);
    o.addDoubleProperty("neg0", -0);
    o.addDoubleProperty("third", 1 / 3);
    o.addDoubleProperty("interp", 44.972392 * 0.3 + 44.97358 * 0.7);
    o.addDoubleProperty("nan", NaN);
    o.addDoubleProperty("inf", Infinity);
    o.addIntProperty("max", 2147483647);
    expect(o.toString()).toBe(
      '{"i":1,"d1":1.0,"dhalf":0.5,"lon":-93.243774,"small":1.0E-4,"big":1.0E7,' +
        '"bigm":9999999.0,"neg0":-0.0,"third":0.3333333333333333,"interp":44.9732236,' +
        '"nan":NaN,"inf":Infinity,"max":2147483647}',
    );
  });

  it("S7 escapes strings like Gson's JsonWriter (htmlSafe off)", () => {
    const o = new JsonObject();
    o.addProperty(
      "s",
      "q\" b\\ n\n t\t r\r b\b f\f c1\u0001 c1f\u001f del\u007f < > & ' = \u00e9 \u00fc \u00a0 \uD83D\uDE00 \u2028 \u2029 /",
    );
    expect(o.toString()).toBe(
      '{"s":"q\\" b\\\\ n\\n t\\t r\\r b\\b f\\f c1\\u0001 c1f\\u001f del\u007f < > & \' = ' +
        '\u00e9 \u00fc \u00a0 \uD83D\uDE00 \\u2028 \\u2029 /"}',
    );
  });

  it("S7b escapes keys with the same rules", () => {
    const o = new JsonObject();
    o.addProperty('k"\n', "v");
    expect(o.toString()).toBe('{"k\\"\\n":"v"}');
  });

  it("S8 keeps insertion order, nests, and prints without spaces", () => {
    const o = new JsonObject();
    o.addIntProperty("i", 1);
    o.addProperty("s", "x");
    o.addIntProperty("i", 2); // existing key: new value, first position
    const inner = new JsonObject();
    const arr = new JsonArray();
    arr.add(inner);
    o.add("arr", arr);
    o.add("empty", new JsonArray());
    o.add("obj", new JsonObject());
    // Added after inner was put into arr: Gson keeps references, so it is printed.
    inner.addIntProperty("late", 3);
    expect(o.toString()).toBe('{"i":2,"s":"x","arr":[{"late":3}],"empty":[],"obj":{}}');
  });
});

describe("GsonCompat input (getAsInt / getAsJsonArray)", () => {
  useDeterministicMode();

  it("S9a getAsInt converts like Gson", () => {
    expect(getAsInt(5)).toBe(5);
    expect(getAsInt(5.0)).toBe(5);
    expect(getAsInt(5.7)).toBe(5);
    expect(getAsInt(-5.7)).toBe(-5);
    expect(getAsInt(1e2)).toBe(100);
    expect(getAsInt(3000000000)).toBe(-1294967296);
    expect(getAsInt("5")).toBe(5);
    expect(getAsInt([7])).toBe(7);
    expect(getAsInt([[7]])).toBe(7);
  });

  it("S9b getAsInt throws where Gson throws", () => {
    expect(() => getAsInt("5.0")).toThrow('For input string: "5.0"');
    expect(() => getAsInt("abc")).toThrow('For input string: "abc"');
    expect(() => getAsInt(true)).toThrow('For input string: "true"');
    expect(() => getAsInt(null)).toThrow("JsonNull");
    expect(() => getAsInt([7, 8])).toThrow("IllegalStateException");
    expect(() => getAsInt([])).toThrow("IllegalStateException");
    expect(() => getAsInt({})).toThrow("JsonObject");
    expect(() => getAsInt(undefined)).toThrow("NullPointerException");
  });

  it("S9c getMemberAsInt and getAsJsonArray read keys of a message", () => {
    const message: Record<string, unknown> = { n: "7", t: [1, 2], five: 5, nul: null };
    expect(getMemberAsInt(message, "n")).toBe(7);
    expect(() => getMemberAsInt(message, "missing")).toThrow("NullPointerException");
    expect(() => getMemberAsInt(message, "toString")).toThrow("NullPointerException");
    expect(getAsJsonArray(message, "t")).toEqual([1, 2]);
    expect(() => getAsJsonArray(message, "missing")).toThrow("NullPointerException");
    expect(() => getAsJsonArray(message, "five")).toThrow("ClassCastException");
    expect(() => getAsJsonArray(message, "nul")).toThrow("ClassCastException");
  });
});

// Reading the command of a message (WebServerSession.java:57-58); Gson behaviour from
// docs/rpi/03-server/research.md §4.1 and docs/rpi/02-simulation/research.md §5.6.
describe("GsonCompat getAsJsonObject / getMemberAsString", () => {
  useDeterministicMode();

  it("S36 getAsJsonObject accepts only a JSON object", () => {
    expect(getAsJsonObject(JSON.parse("{}"))).toEqual({});
    expect(getAsJsonObject(JSON.parse('{"a":1}'))).toEqual({ a: 1 });
    expect(() => getAsJsonObject(JSON.parse("[]"))).toThrow("Not a JSON Object: []");
    expect(() => getAsJsonObject(JSON.parse("5"))).toThrow("Not a JSON Object: 5");
    expect(() => getAsJsonObject(JSON.parse('"x"'))).toThrow('Not a JSON Object: "x"');
    expect(() => getAsJsonObject(JSON.parse("null"))).toThrow("Not a JSON Object: null");
  });

  it("S37 getMemberAsString follows Gson's getAsString", () => {
    const m = (json: string): Record<string, unknown> => getAsJsonObject(JSON.parse(json));
    expect(getMemberAsString(m('{"command":"initLines"}'), "command")).toBe("initLines");
    expect(getMemberAsString(m('{"command":5}'), "command")).toBe("5");
    expect(getMemberAsString(m('{"command":true}'), "command")).toBe("true");
    expect(getMemberAsString(m('{"command":["initLines"]}'), "command")).toBe("initLines");
    expect(getMemberAsString(m('{"command":[["a"]]}'), "command")).toBe("a");
    expect(() => getMemberAsString(m("{}"), "command")).toThrow("java.lang.NullPointerException");
    expect(() => getMemberAsString(m("{}"), "toString")).toThrow("java.lang.NullPointerException");
    expect(() => getMemberAsString(m('{"command":null}'), "command")).toThrow("JsonNull");
    expect(() => getMemberAsString(m('{"command":{}}'), "command")).toThrow("JsonObject");
    expect(() => getMemberAsString(m('{"command":[]}'), "command")).toThrow(
      "java.lang.IllegalStateException",
    );
    expect(() => getMemberAsString(m('{"command":["a","b"]}'), "command")).toThrow(
      "java.lang.IllegalStateException",
    );
  });
});
