import { describe, expect, it } from "vitest";
import { Line } from "../../../src/model/Line.js";
import { capturePrintStream } from "./support/capture.js";
import { useDeterministicMode } from "./support/deterministic.js";
import { makeLine } from "./support/fixtures.js";

describe("Line", () => {
  useDeterministicMode();

  it("M27 shallowCopy() makes new Route objects that share the original Stop objects", () => {
    const { line, outbound, inbound, outboundStops, inboundStops } = makeLine();
    const copy = line.shallowCopy();

    expect(copy).not.toBe(line);
    expect(copy.getId()).toBe(10000);
    expect(copy.getName()).toBe("Campus Connector");
    expect(copy.getType()).toBe(Line.BUS_LINE);

    expect(copy.getOutboundRoute()).not.toBe(outbound);
    expect(copy.getInboundRoute()).not.toBe(inbound);
    expect(copy.getOutboundRoute().getId()).toBe(outbound.getId());
    expect(copy.getInboundRoute().getId()).toBe(inbound.getId());
    copy
      .getOutboundRoute()
      .getStops()
      .forEach((stop, i) => {
        expect(stop).toBe(outboundStops[i]);
      });
    copy
      .getInboundRoute()
      .getStops()
      .forEach((stop, i) => {
        expect(stop).toBe(inboundStops[i]);
      });
  });

  it("M28 report() prints the line header, the outbound route, then the inbound route", () => {
    const { line, outbound, inbound } = makeLine({ type: Line.TRAIN_LINE });
    const outboundLines = capturePrintStream();
    outbound.report(outboundLines.out);
    const inboundLines = capturePrintStream();
    inbound.report(inboundLines.out);

    const { out, lines } = capturePrintStream();
    line.report(out);
    expect(lines).toEqual([
      "====Line Info Start====",
      "ID: 10000",
      "Name: Campus Connector",
      "Type: TRAIN_LINE",
      ...outboundLines.lines,
      ...inboundLines.lines,
      "====Line Info End====",
    ]);
    expect(outboundLines.lines[1]).toBe("ID: 10");
    expect(inboundLines.lines[1]).toBe("ID: 11");
  });
});
