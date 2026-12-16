import { describe, expect, it } from "vitest";
import {
  doubleToString,
  javaSplit,
  javaTrim,
  listGet,
  parseDouble,
  parseInt,
  readLines,
} from "../../../src/model/JavaCompat.js";
import { useDeterministicMode } from "./support/deterministic.js";

describe("doubleToString (Java Double.toString)", () => {
  useDeterministicMode();

  it("M1 keeps '.0' on whole numbers", () => {
    expect(doubleToString(1)).toBe("1.0");
    expect(doubleToString(999)).toBe("999.0");
    expect(doubleToString(0)).toBe("0.0");
    expect(doubleToString(-0)).toBe("-0.0");
    expect(doubleToString(0.5)).toBe("0.5");
  });

  it("M2 switches to E notation below 1e-3 and from 1e7", () => {
    expect(doubleToString(0.001)).toBe("0.001");
    expect(doubleToString(1e-4)).toBe("1.0E-4");
    expect(doubleToString(9999999)).toBe("9999999.0");
    expect(doubleToString(1e7)).toBe("1.0E7");
    expect(doubleToString(12345678.9)).toBe("1.23456789E7");
    expect(doubleToString(44.97)).toBe("44.97");
    expect(doubleToString(-93.23)).toBe("-93.23");
  });
});

// Expected values below were observed by running the Java calls (docs/rpi/02-simulation/research.md §2.6).

describe("listGet (Java List.get / array index)", () => {
  useDeterministicMode();

  it("S1 returns the element or throws Java's IndexOutOfBounds message", () => {
    expect(listGet([5], 0)).toBe(5);
    expect(() => listGet([5], -1)).toThrow("Index -1 out of bounds for length 1");
    expect(() => listGet([5], 1)).toThrow("Index 1 out of bounds for length 1");
    expect(() => listGet([], 0)).toThrow("Index 0 out of bounds for length 0");
  });
});

describe("javaSplit / javaTrim", () => {
  useDeterministicMode();

  it("S2 javaSplit removes trailing empty strings like String.split", () => {
    expect(javaSplit("", ",")).toEqual([""]);
    expect(javaSplit(",", ",")).toEqual([]);
    expect(javaSplit(",,,", ",")).toEqual([]);
    expect(javaSplit("STOP,,,", ",")).toEqual(["STOP"]);
    expect(javaSplit(" ,a", ",")).toEqual([" ", "a"]);
    expect(javaSplit("a,,b,,", ",")).toEqual(["a", "", "b"]);
    expect(javaSplit("LINE_END", ",")).toEqual(["LINE_END"]);
  });

  it("S3 javaTrim removes chars <= U+0020 only", () => {
    expect(javaTrim(" \t\rx y\r\n ")).toBe("x y");
    expect(javaTrim("\u0001x\u0001")).toBe("x");
    expect(javaTrim("\u00a0x\u00a0")).toBe("\u00a0x\u00a0");
    expect(javaTrim("\uFEFFx")).toBe("\uFEFFx");
  });
});

describe("parseDouble / parseInt", () => {
  useDeterministicMode();

  it("S4a parseDouble accepts what Double.valueOf accepts", () => {
    expect(parseDouble(".15")).toBe(0.15);
    expect(parseDouble("1e-3")).toBe(0.001);
    expect(parseDouble("+.5")).toBe(0.5);
    expect(Object.is(parseDouble("-0"), -0)).toBe(true);
    expect(parseDouble("1d")).toBe(1);
    expect(parseDouble("1f")).toBe(1);
    expect(parseDouble("1.e5")).toBe(100000);
    expect(parseDouble("1.5e+3d")).toBe(1500);
    expect(parseDouble("NaN")).toBeNaN();
    expect(parseDouble("-NaN")).toBeNaN();
    expect(parseDouble("Infinity")).toBe(Infinity);
    expect(parseDouble("-Infinity")).toBe(-Infinity);
    expect(parseDouble(" 2 ")).toBe(2);
    expect(parseDouble("\t2\r")).toBe(2);
    expect(parseDouble("1e400")).toBe(Infinity);
    expect(parseDouble("-93.243774")).toBe(-93.243774);
  });

  it("S4b parseDouble rejects with Java's message (untrimmed input)", () => {
    expect(() => parseDouble("")).toThrow("empty String");
    expect(() => parseDouble("  ")).toThrow("empty String");
    expect(() => parseDouble("1_000")).toThrow('For input string: "1_000"');
    expect(() => parseDouble(" 1_000 ")).toThrow('For input string: " 1_000 "');
    expect(() => parseDouble("1,5")).toThrow('For input string: "1,5"');
    expect(() => parseDouble("0.1 2")).toThrow('For input string: "0.1 2"');
    expect(() => parseDouble("abc")).toThrow('For input string: "abc"');
    for (const bad of ["NaNd", "Infinityf", "infinity", "1e", "e5", ".", "+", "1\u00a0"]) {
      expect(() => parseDouble(bad)).toThrow('For input string: "' + bad + '"');
    }
  });

  it("S4c parseInt accepts and rejects like Integer.parseInt", () => {
    expect(parseInt("5")).toBe(5);
    expect(parseInt("+5")).toBe(5);
    expect(Object.is(parseInt("-0"), 0)).toBe(true);
    expect(parseInt("05")).toBe(5);
    expect(parseInt("-2147483648")).toBe(-2147483648);
    expect(parseInt("2147483647")).toBe(2147483647);
    for (const bad of ["5.0", "", "0x5", "2147483648", "-2147483649", "+", "-", " 5", "5 "]) {
      expect(() => parseInt(bad)).toThrow('For input string: "' + bad + '"');
    }
  });
});

describe("readLines (Scanner.nextLine)", () => {
  useDeterministicMode();

  it("S5 splits on every Scanner line separator", () => {
    expect(readLines("a\rb\r\nc\u2028d\u0085e\nf")).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(readLines("a\u2029b")).toEqual(["a", "b"]);
    expect(readLines("x\n\n")).toEqual(["x", ""]);
    expect(readLines("x\n")).toEqual(["x"]);
    expect(readLines("\n")).toEqual([""]);
    expect(readLines("")).toEqual([]);
  });
});
