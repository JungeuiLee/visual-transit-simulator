// Case 6: random mode (the normal setting: no VTS_DETERMINISTIC).

import { expect, test } from '@playwright/test';
import { VtsClient } from '../lib/ws-client';

async function waitingCounts(): Promise<number[][]> {
  const client = await VtsClient.connect();
  try {
    client.start(30, [3, 4]);
    const counts: number[][] = [];
    for (let i = 0; i < 10; i++) {
      client.update();
      const routes = await client.getRoutes();
      counts.push(routes.flatMap((r) => r.stops.map((s) => s.numPeople)));
    }
    return counts;
  } finally {
    client.close();
  }
}

test('case 06: random mode gives different waiting counts on two connections', async () => {
  const first = await waitingCounts();
  const second = await waitingCounts();

  for (const counts of [first, second]) {
    const total = counts.flat().reduce((a, b) => a + b, 0);
    expect(total, 'people are waiting at some stops').toBeGreaterThan(0);
  }
  const differs = first.some((step, i) => step.some((n, j) => n !== second[i][j]));
  expect(differs, 'waiting counts differ at least once in the 10 steps').toBe(true);
});
