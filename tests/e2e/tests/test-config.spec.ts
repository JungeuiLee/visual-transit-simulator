// Cases 22–23: the server started with fixtures/test-config.txt
//   VTS_CONFIG=<abs path to fixtures/test-config.txt>

import { expect, test } from '@playwright/test';
import { TEST_CONFIG } from '../lib/config';
import { VtsClient, vehicleIds } from '../lib/ws-client';

let client: VtsClient | undefined;
test.afterEach(() => client?.close());

test('case 22: initLines and getRoutes with the small test configuration', async () => {
  client = await VtsClient.connect();
  expect(await client.initLines()).toEqual({
    command: 'initLines',
    numLines: 1,
    lines: [{ id: 10000, name: 'Test Line', type: 'BUS_LINE' }],
  });

  const routes = await client.getRoutes();
  expect(routes).toHaveLength(2);
  expect(routes.map((r) => r.stops.length)).toEqual([3, 3]);
  expect(routes.map((r) => r.id)).toEqual(TEST_CONFIG.routes.map((r) => r.id));
  const stops = routes.flatMap((r) => r.stops);
  expect(stops.map((s) => s.id)).toEqual([100, 101, 102, 103, 104, 105]);
  expect(stops.every((s) => s.numPeople === 0)).toBe(true);
  expect(stops.map((s) => s.position)).toEqual(
    TEST_CONFIG.stops.map((s) => ({ longitude: s.longitude, latitude: s.latitude })),
  );
});

test('case 23: the storage facility limits the run to 3 buses and no trains', async () => {
  client = await VtsClient.connect();
  client.start(5, [1]);
  const seen: number[][] = [];
  for (let i = 0; i < 5; i++) {
    client.update();
    const vehicles = await client.getVehicles();
    expect(vehicles.every((v) => v.type === 'BUS_VEHICLE' && v.capacity === 60)).toBe(true);
    seen.push(vehicleIds(vehicles));
  }
  expect(seen).toEqual([
    [1000],
    [1000, 1001],
    [1000, 1001, 1002],
    [1000, 1001, 1002],
    [1000, 1001, 1002],
  ]);
});
