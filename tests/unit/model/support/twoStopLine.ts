import { Line } from "../../../../src/model/Line.js";
import { Position } from "../../../../src/model/Position.js";
import { RandomPassengerGenerator } from "../../../../src/model/RandomPassengerGenerator.js";
import { Route } from "../../../../src/model/Route.js";
import { Stop } from "../../../../src/model/Stop.js";
import type { LonLat } from "./fixtures.js";

/** The first two stops of the Campus Connector. */
export const BLEGEN = new Position(-93.243774, 44.972392);
export const COFFMAN = new Position(-93.235071, 44.97358);

export interface TwoStopLine {
  stop1: Stop;
  stop2: Stop;
  outbound: Route;
  inbound: Route;
  line: Line;
}

/**
 * A two-stop line in both directions (Blegen, Coffman), `distance` apart, for the line issue and
 * CO2 history tests.
 */
export function twoStopLine(type = Line.BUS_LINE, distance = 1.0): TwoStopLine {
  const stop1 = new Stop(0, "test stop 1", BLEGEN);
  const stop2 = new Stop(1, "test stop 2", COFFMAN);
  const outbound = new Route(
    0,
    "testRouteOut",
    [stop1, stop2],
    [distance],
    new RandomPassengerGenerator([stop1, stop2], [0.025, 0.3]),
  );
  const inbound = new Route(
    1,
    "testRouteIn",
    [stop2, stop1],
    [distance],
    new RandomPassengerGenerator([stop2, stop1], [0.3, 0.025]),
  );
  const line = new Line(10000, "testLine", type, outbound, inbound);
  return { stop1, stop2, outbound, inbound, line };
}

/** The position formula: next * (1 - ratio) + prev * ratio, longitude then latitude. */
export function between(prev: Position, next: Position, ratio: number): LonLat {
  return [
    next.getLongitude() * (1 - ratio) + prev.getLongitude() * ratio,
    next.getLatitude() * (1 - ratio) + prev.getLatitude() * ratio,
  ];
}
