import { describe, expect, it } from "vitest";
import { Counter } from "../../../src/model/Counter.js";
import { listGet } from "../../../src/model/JavaCompat.js";
import { ConfigManager } from "../../../src/simulation/ConfigManager.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { MISSING_CONFIG, REAL_CONFIG, SMALL_LINE, writeConfig } from "./support/config.js";
import { captureConsole } from "./support/console.js";

// Expected summaries were observed by running Java's ConfigManager on the same files
// (docs/rpi/02-simulation/research.md §2.4, §2.5). Format of the Java probe:
//   lines=<n> routes=<n> storage=<buses>/<trains>|null
//   route <id> '<name>' stops <id><name> ...
//   line <id> '<name>' type='<type>' out=<id> in=<id>

function summary(cm: ConfigManager): string[] {
  const storage = cm.getStorageFacility();
  const out = [
    "lines=" +
      String(cm.getLines().length) +
      " routes=" +
      String(cm.getRoutes().length) +
      " storage=" +
      (storage === null
        ? "null"
        : String(storage.getBusesNum()) + "/" + String(storage.getTrainsNum())),
  ];
  for (const r of cm.getRoutes()) {
    out.push(
      "route " +
        String(r.getId()) +
        " '" +
        r.getName() +
        "' stops" +
        r
          .getStops()
          .map((s) => " " + String(s.getId()) + s.getName())
          .join(""),
    );
  }
  for (const l of cm.getLines()) {
    out.push(
      "line " +
        String(l.getId()) +
        " '" +
        l.getName() +
        "' type='" +
        l.getType() +
        "' out=" +
        String(l.getOutboundRoute().getId()) +
        " in=" +
        String(l.getInboundRoute().getId()),
    );
  }
  return out;
}

function read(file: string): { cm: ConfigManager; counter: Counter } {
  const counter = new Counter();
  const cm = new ConfigManager();
  cm.readConfig(counter, file);
  return { cm, counter };
}

const BASE_SUMMARY = [
  "lines=1 routes=2 storage=null",
  "route 10 'R1' stops 100A 101B",
  "route 11 'R2' stops 102C 103D",
  "line 10000 'L1' type='BUS_LINE' out=10 in=11",
];

function errorMessages(errors: unknown[]): string[] {
  return errors.map((e) => (e instanceof Error ? e.message : String(e)));
}

describe("ConfigManager with the real config.txt", () => {
  useDeterministicMode();

  it("S10a reads ids, names, types and storage in Java's order", () => {
    const con = captureConsole();
    const { cm, counter } = read(REAL_CONFIG);
    expect(con.errors).toEqual([]);
    expect(con.log).toEqual([]);
    const s = summary(cm);
    expect(s[0]).toBe("lines=2 routes=4 storage=5/2");
    expect(s.slice(1).map((line) => line.replace(/' stops.*/, "'"))).toEqual([
      "route 10 'East Bound'",
      "route 11 'West Bound'",
      "route 12 'East Bound Train'",
      "route 13 'West Bound Train'",
      "line 10000 'Campus Connector' type='BUS_LINE' out=10 in=11",
      "line 10001 'Express Train' type='TRAIN_LINE' out=12 in=13",
    ]);
    const stopIds = cm.getRoutes().map((r) => r.getStops().map((st) => st.getId()));
    expect(stopIds).toEqual([
      [100, 101, 102, 103, 104, 105, 106, 107],
      [108, 109, 110, 111, 112, 113, 114, 115, 116],
      [117, 118, 119],
      [120, 121, 122],
    ]);
    expect(counter.stopIdCounter).toBe(123);
    expect(counter.routeIdCounter).toBe(14);
    expect(counter.lineIdCounter).toBe(10002);
  });

  it("S10b stop position is (longitude, latitude) from 'name, lat, lon, prob'", () => {
    const { cm } = read(REAL_CONFIG);
    const first = listGet(listGet(cm.getRoutes(), 0).getStops(), 0);
    expect(first.getName()).toBe("Blegen Hall");
    expect(first.getPosition().getLongitude()).toBe(-93.243774);
    expect(first.getPosition().getLatitude()).toBe(44.972392);
  });

  it("S10c distances use sqrt((dLat*69*2)^2 + (dLon*55*2)^2)", () => {
    const { cm } = read(REAL_CONFIG);
    const copy = listGet(cm.getRoutes(), 0).shallowCopy();
    copy.nextStop();
    const prevLatitude = 44.972392 * 69 * 2;
    const prevLongitude = -93.243774 * 55 * 2;
    const currLatitude = 44.97358 * 69 * 2;
    const currLongitude = -93.235071 * 55 * 2;
    const expected = Math.sqrt(
      (currLatitude - prevLatitude) * (currLatitude - prevLatitude) +
        (currLongitude - prevLongitude) * (currLongitude - prevLongitude),
    );
    expect(copy.getNextStopDistance()).toBe(expected);
  });

  it("S10d probabilities reach the route's generator", () => {
    const { cm } = read(REAL_CONFIG);
    // Deterministic value 0.1: East Bound .15 and .3 give one passenger each;
    // West Bound .35 gives two (.35, .1225) and .3 gives one.
    expect(listGet(cm.getRoutes(), 0).generateNewPassengers()).toBe(2);
    expect(listGet(cm.getRoutes(), 1).generateNewPassengers()).toBe(3);
  });
});

describe("ConfigManager stops reading at a bad line (observed in Java)", () => {
  useDeterministicMode();

  const cases: { name: string; text: string; summary: string[]; error: string }[] = [
    {
      name: "a ',,,' line (split gives an empty array)",
      text: SMALL_LINE + "\n,,,\nLINE_START, TRAIN_LINE, AFTER\n",
      summary: BASE_SUMMARY,
      error: "Index 0 out of bounds for length 0",
    },
    {
      name: "a STOP with a bad number",
      text: SMALL_LINE + "\nSTOP, X, notanumber, 2, 0\nLINE_START, TRAIN_LINE, AFTER\n",
      summary: BASE_SUMMARY,
      error: 'For input string: "notanumber"',
    },
    {
      name: "BUSES before STORAGE_FACILITY_START",
      text: "BUSES, 3\n" + SMALL_LINE,
      summary: ["lines=0 routes=0 storage=null"],
      error: "java.lang.NullPointerException: storageFacility is null",
    },
    {
      name: "LINE_END after a single route",
      text: "LINE_START, BUS_LINE, L1\nROUTE_START, R1\nSTOP, A, 1, 2, 0\nROUTE_END\nLINE_END\n",
      summary: ["lines=0 routes=1 storage=null", "route 10 'R1' stops 100A"],
      error: "Index -1 out of bounds for length 1",
    },
    {
      name: "LINE_START without a type",
      text: "LINE_START\n",
      summary: ["lines=0 routes=0 storage=null"],
      error: "Index 1 out of bounds for length 1",
    },
    {
      name: "lowercase stop lines (ignored) with CRLF endings",
      text:
        SMALL_LINE.split("\n")
          .map((l, i) => (i !== 2 && l.startsWith("STOP") ? "  stop" + l.slice(4) : l))
          .join("\r\n") + "\r\n",
      summary: ["lines=0 routes=1 storage=null", "route 10 'R1' stops 100A"],
      error: "Index -1 out of bounds for length 1",
    },
  ];

  for (const c of cases) {
    it("S11 " + c.name, () => {
      const con = captureConsole();
      const { cm } = read(writeConfig(c.text));
      expect(summary(cm)).toEqual(c.summary);
      expect(errorMessages(con.errors)).toEqual([c.error]);
      expect(con.log).toEqual([]);
    });
  }

  it("S11 the line id is taken before LINE_END fails; a bad STOP uses no stop id", () => {
    captureConsole();
    const one = read(
      writeConfig(
        "LINE_START, BUS_LINE, L1\nROUTE_START, R1\nSTOP, A, 1, 2, 0\nROUTE_END\nLINE_END\n",
      ),
    );
    expect(one.counter.lineIdCounter).toBe(10001);
    const bad = read(writeConfig(SMALL_LINE + "\nSTOP, X, notanumber, 2, 0\n"));
    expect(bad.counter.stopIdCounter).toBe(104);
  });

  it("S11 a missing file: nothing read, one error", () => {
    const con = captureConsole();
    const { cm } = read(MISSING_CONFIG);
    expect(summary(cm)).toEqual(["lines=0 routes=0 storage=null"]);
    expect(con.errors).toHaveLength(1);
    expect(con.log).toEqual([]);
  });
});

describe("ConfigManager lines that do not stop reading", () => {
  useDeterministicMode();

  it("S12a unknown line type gives type ''", () => {
    const { cm } = read(writeConfig(SMALL_LINE.replace("BUS_LINE", "TRAM_LINE")));
    expect(summary(cm)).toEqual([
      "lines=1 routes=2 storage=null",
      "route 10 'R1' stops 100A 101B",
      "route 11 'R2' stops 102C 103D",
      "line 10000 'L1' type='' out=10 in=11",
    ]);
  });

  it("S12b an empty route block keeps its name; stray stops go into the next route", () => {
    const text = [
      "LINE_START, BUS_LINE, L1",
      "ROUTE_START, R1",
      "ROUTE_END",
      "STOP, A, 1, 2, 0",
      "STOP, B, 1, 3, 0",
      "ROUTE_START, R1b",
      "ROUTE_END",
      "ROUTE_START, R2",
      "STOP, C, 1, 3, 0",
      "STOP, D, 1, 2, 0",
      "ROUTE_END",
      "LINE_END",
    ].join("\n");
    const { cm } = read(writeConfig(text));
    expect(summary(cm)).toEqual([
      "lines=1 routes=2 storage=null",
      "route 10 'R1b' stops 100A 101B",
      "route 11 'R2' stops 102C 103D",
      "line 10000 'L1' type='BUS_LINE' out=10 in=11",
    ]);
  });

  it("S12c an odd number of routes is read without error", () => {
    const con = captureConsole();
    const text = SMALL_LINE + "\nROUTE_START, R3\nSTOP, E, 1, 2, 0\nSTOP, F, 1, 3, 0\nROUTE_END\n";
    const { cm } = read(writeConfig(text));
    // Observed in Java: lines=1 routes=3; the third route belongs to no line.
    expect(summary(cm)).toEqual([
      "lines=1 routes=3 storage=null",
      "route 10 'R1' stops 100A 101B",
      "route 11 'R2' stops 102C 103D",
      "route 12 'R3' stops 104E 105F",
      "line 10000 'L1' type='BUS_LINE' out=10 in=11",
    ]);
    expect(con.errors).toEqual([]);
  });

  it("S12d storage: END line ignored, a second START resets to 0/0, extra fields ignored", () => {
    const con = captureConsole();
    const text = [
      SMALL_LINE,
      "STORAGE_FACILITY_START",
      "BUSES, 5, extra",
      "TRAINS, 2",
      "STORAGE_FACILITY_END",
    ].join("\n");
    expect(summary(read(writeConfig(text)).cm)[0]).toBe("lines=1 routes=2 storage=5/2");
    const again = text + "\nSTORAGE_FACILITY_START\nTRAINS, 1\n";
    expect(summary(read(writeConfig(again)).cm)[0]).toBe("lines=1 routes=2 storage=0/1");
    expect(con.errors).toEqual([]);
  });

  it("S12e Windows line endings and surrounding spaces are trimmed", () => {
    const text = SMALL_LINE.split("\n")
      .map((l) => "  " + l.replaceAll(",", " ,\t") + "\t")
      .join("\r\n");
    expect(summary(read(writeConfig(text)).cm)).toEqual(BASE_SUMMARY);
  });

  it("S12f a BOM is kept, so the first LINE_START is not recognised", () => {
    const bytes = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(SMALL_LINE, "utf8")]);
    expect(summary(read(writeConfig(bytes)).cm)).toEqual([
      ...BASE_SUMMARY.slice(0, 3),
      "line 10000 '' type='' out=10 in=11",
    ]);
  });

  it("S12g invalid UTF-8 in a small file: nothing is read and nothing is printed", () => {
    const con = captureConsole();
    const bytes = Buffer.concat([
      Buffer.from(SMALL_LINE + "\nSTOP, bad", "utf8"),
      Buffer.from([0xff, 0xfe]),
      Buffer.from(", 1, 2, 0\n", "utf8"),
    ]);
    expect(summary(read(writeConfig(bytes)).cm)).toEqual(["lines=0 routes=0 storage=null"]);
    expect(con.errors).toEqual([]);
    expect(con.log).toEqual([]);
  });
});
