// Per-step snapshots of the simulation: what the tests read after each `update`.

import type { RouteMsg, VehicleMsg, VtsClient } from './ws-client';

export interface StepSnapshot {
  label: string;
  routes?: Array<{ id: number; stops: Array<{ id: number; numPeople?: number; position: { latitude: number; longitude: number } }> }>;
  vehicles: Array<Partial<VehicleMsg> & { id: number }>;
}

/** Normalises server replies into a comparable snapshot (vehicles sorted by id). */
export function snapshot(
  label: string,
  vehicles: VehicleMsg[],
  routes: RouteMsg[] | null,
  opts: { passengers: boolean },
): StepSnapshot {
  const snap: StepSnapshot = {
    label,
    vehicles: [...vehicles]
      .sort((a, b) => a.id - b.id)
      .map((v) => {
        const out: any = {
          id: v.id,
          type: v.type,
          capacity: v.capacity,
          position: { latitude: v.position.latitude, longitude: v.position.longitude },
        };
        if (opts.passengers) {
          out.numPassengers = v.numPassengers;
          out.co2 = v.co2;
        }
        return out;
      }),
  };
  if (routes) {
    snap.routes = routes.map((r) => ({
      id: r.id,
      stops: r.stops.map((s) => {
        const st: any = { id: s.id, position: { latitude: s.position.latitude, longitude: s.position.longitude } };
        if (opts.passengers) st.numPeople = s.numPeople;
        return st;
      }),
    }));
  }
  return snap;
}

/**
 * Sends `update` `count` times. After each update it asks for the vehicles
 * (and the routes when `routes` is true) and records a snapshot.
 */
export async function runUpdates(
  client: VtsClient,
  count: number,
  opts: { routes: boolean; passengers: boolean; labelPrefix?: string; firstStep?: number },
): Promise<StepSnapshot[]> {
  const trace: StepSnapshot[] = [];
  const first = opts.firstStep ?? 1;
  for (let i = 0; i < count; i++) {
    trace.push(await updateAndSnapshot(client, `${opts.labelPrefix ?? 'update'} ${first + i}`, opts));
  }
  return trace;
}

export async function updateAndSnapshot(
  client: VtsClient,
  label: string,
  opts: { routes: boolean; passengers: boolean },
): Promise<StepSnapshot> {
  client.update();
  return takeSnapshot(client, label, opts);
}

export async function takeSnapshot(
  client: VtsClient,
  label: string,
  opts: { routes: boolean; passengers: boolean },
): Promise<StepSnapshot> {
  const routes = opts.routes ? await client.getRoutes() : null;
  const vehicles = await client.getVehicles();
  return snapshot(label, vehicles, routes, opts);
}

export function findVehicle(snap: StepSnapshot, id: number) {
  return snap.vehicles.find((v) => v.id === id);
}

export function stopPeople(snap: StepSnapshot, stopId: number): number | undefined {
  for (const r of snap.routes ?? []) for (const s of r.stops) if (s.id === stopId) return s.numPeople;
  return undefined;
}
