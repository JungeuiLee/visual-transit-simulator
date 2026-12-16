import { Counter } from "../../../../src/model/Counter.js";
import { Line } from "../../../../src/model/Line.js";
import { Position } from "../../../../src/model/Position.js";
import { RandomPassengerGenerator } from "../../../../src/model/RandomPassengerGenerator.js";
import { Route } from "../../../../src/model/Route.js";
import { Stop } from "../../../../src/model/Stop.js";

/** [longitude, latitude], the same order as the Position constructor. */
export type LonLat = [number, number];

export interface RouteOptions {
  name: string;
  positions: LonLat[];
  distances: number[];
  probabilities: number[];
}

export interface LineOptions {
  name?: string;
  type?: string;
  outbound?: Partial<RouteOptions>;
  inbound?: Partial<RouteOptions>;
}

export interface LineFixture {
  counter: Counter;
  line: Line;
  outbound: Route;
  inbound: Route;
  outboundStops: Stop[];
  inboundStops: Stop[];
}

/** Outbound A0 (0,0), A1 (0,1), A2 (0,2); inbound B0 (1,2), B1 (1,1), B2 (1,0). */
export const DEFAULT_OUTBOUND: RouteOptions = {
  name: "Outbound",
  positions: [
    [0, 0],
    [0, 1],
    [0, 2],
  ],
  distances: [1, 1],
  probabilities: [0, 0, 0],
};

export const DEFAULT_INBOUND: RouteOptions = {
  name: "Inbound",
  positions: [
    [1, 2],
    [1, 1],
    [1, 0],
  ],
  distances: [1, 1],
  probabilities: [0, 0, 0],
};

/**
 * Builds one route the way ConfigManager does: stop ids from the counter, a
 * RandomPassengerGenerator over the same stops, then the route id from the counter.
 * Distances are given directly instead of being computed from coordinates.
 */
export function makeRoute(
  counter: Counter,
  options: RouteOptions,
): { route: Route; stops: Stop[] } {
  const stops = options.positions.map(
    ([longitude, latitude], i) =>
      new Stop(
        counter.getStopIdCounterAndIncrement(),
        options.name + " " + String(i),
        new Position(longitude, latitude),
      ),
  );
  const route = new Route(
    counter.getRouteIdCounterAndIncrement(),
    options.name,
    stops,
    options.distances,
    new RandomPassengerGenerator(stops, options.probabilities),
  );
  return { route, stops };
}

/** Builds an outbound and an inbound route and the line over them (ids from one Counter). */
export function makeLine(options: LineOptions = {}): LineFixture {
  const counter = new Counter();
  const outbound = makeRoute(counter, { ...DEFAULT_OUTBOUND, ...options.outbound });
  const inbound = makeRoute(counter, { ...DEFAULT_INBOUND, ...options.inbound });
  const line = new Line(
    counter.getLineIdCounterAndIncrement(),
    options.name ?? "Campus Connector",
    options.type ?? Line.BUS_LINE,
    outbound.route,
    inbound.route,
  );
  return {
    counter,
    line,
    outbound: outbound.route,
    inbound: inbound.route,
    outboundStops: outbound.stops,
    inboundStops: inbound.stops,
  };
}
