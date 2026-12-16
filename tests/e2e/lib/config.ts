// Expected static data derived from the default config.txt (and the test config).
// Stop ids are assigned in file order starting at 100, route ids from 10,
// line ids from 10000, bus ids from 1000 and train ids from 2000.

export interface ConfigStop {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
}
export interface ConfigRoute {
  id: number;
  name: string;
  stops: ConfigStop[];
}
export interface ConfigLine {
  id: number;
  name: string;
  type: 'BUS_LINE' | 'TRAIN_LINE';
  outbound: ConfigRoute;
  inbound: ConfigRoute;
}

function build(
  lines: Array<{ name: string; type: 'BUS_LINE' | 'TRAIN_LINE'; routes: Array<[string, Array<[string, number, number]>]> }>,
): { lines: ConfigLine[]; routes: ConfigRoute[]; stops: ConfigStop[] } {
  let stopId = 100;
  let routeId = 10;
  let lineId = 10000;
  const allRoutes: ConfigRoute[] = [];
  const allStops: ConfigStop[] = [];
  const out: ConfigLine[] = [];
  for (const l of lines) {
    const rs = l.routes.map(([name, stops]) => {
      const r: ConfigRoute = {
        id: routeId++,
        name,
        stops: stops.map(([n, lat, lng]) => ({ id: stopId++, name: n, latitude: lat, longitude: lng })),
      };
      allRoutes.push(r);
      allStops.push(...r.stops);
      return r;
    });
    out.push({ id: lineId++, name: l.name, type: l.type, outbound: rs[0], inbound: rs[1] });
  }
  return { lines: out, routes: allRoutes, stops: allStops };
}

export const DEFAULT_CONFIG = build([
  {
    name: 'Campus Connector',
    type: 'BUS_LINE',
    routes: [
      [
        'East Bound',
        [
          ['Blegen Hall', 44.972392, -93.243774],
          ['Coffman', 44.97358, -93.235071],
          ['Oak Street at University Avenue', 44.975392, -93.226632],
          ['Transitway at 23rd Avenue SE', 44.975837, -93.222174],
          ['Transitway at Commonwealth Avenue', 44.980753, -93.180669],
          ['State Fairgrounds Lot S-108', 44.983375, -93.17881],
          ['Buford at Gortner Avenue', 44.98454, -93.181692],
          ['St. Paul Student Center', 44.98463, -93.186352],
        ],
      ],
      [
        'West Bound',
        [
          ['St. Paul Student Center', 44.98463, -93.186352],
          ['Buford at Gortner Avenue', 44.984482, -93.181657],
          ['State Fairgrounds Lot S-108', 44.983703, -93.178846],
          ['Transitway at Commonwealth Avenue', 44.980663, -93.180808],
          ['Thompson Center & 23rd Avenue SE', 44.976397, -93.221801],
          ['Ridder Arena', 44.978058, -93.229176],
          ['Pleasant Street at Jones-Eddy Circle', 44.978366, -93.236038],
          ['Bruininks Hall', 44.974549, -93.236927],
          ['Blegen Hall', 44.972638, -93.243591],
        ],
      ],
    ],
  },
  {
    name: 'Express Train',
    type: 'TRAIN_LINE',
    routes: [
      [
        'East Bound Train',
        [
          ['Stadium Village', 44.974769, -93.22277],
          ['Water Tower', 44.969139, -93.210371],
          ['Raymond', 44.963552, -93.195403],
        ],
      ],
      [
        'West Bound Train',
        [
          ['Raymond', 44.963552, -93.195403],
          ['Water Tower', 44.968721, -93.209862],
          ['Stadium Village', 44.974769, -93.22277],
        ],
      ],
    ],
  },
]);

/** Mirrors fixtures/test-config.txt */
export const TEST_CONFIG = build([
  {
    name: 'Test Line',
    type: 'BUS_LINE',
    routes: [
      [
        'Test Out',
        [
          ['A', 44.97, -93.24],
          ['B', 44.97, -93.23],
          ['C', 44.97, -93.22],
        ],
      ],
      [
        'Test Back',
        [
          ['C', 44.97, -93.22],
          ['B', 44.97, -93.23],
          ['A', 44.97, -93.24],
        ],
      ],
    ],
  },
]);

export const BUS_CAPACITY = 60;
export const TRAIN_CAPACITY = 120;
export const STORAGE_BUSES = 5;
export const STORAGE_TRAINS = 2;

export const stopName = (id: number) => DEFAULT_CONFIG.stops.find((s) => s.id === id)?.name;
