// The totals of the stats panel: how many vehicles are active, how many passengers they carry and
// how much CO2 they emitted in the current time unit, summed over the latest vehicle list.
// Pure: nothing here uses the browser or p5, so the unit tests can import it.

/** What the totals read from each active vehicle of the `updateVehicles` reply. */
export interface VehicleSample {
  readonly numPassengers: number;
  readonly co2: number;
}

/** The three numbers of the panel, for one time unit. */
export interface SimulationTotals {
  readonly activeVehicles: number;
  readonly passengers: number;
  readonly co2: number;
}

/** The totals of a list of active vehicles: its length, Σ passengers and Σ CO2. Empty: all 0. */
export function simulationTotals(vehicles: readonly VehicleSample[]): SimulationTotals {
  let passengers = 0;
  let co2 = 0;
  for (const vehicle of vehicles) {
    passengers += vehicle.numPassengers;
    co2 += vehicle.co2;
  }
  return { activeVehicles: vehicles.length, passengers, co2 };
}

/** The three lines the panel draws, top to bottom. */
export function statsPanelLines(totals: SimulationTotals): [string, string, string] {
  return [
    `Active vehicles: ${String(totals.activeVehicles)}`,
    `Passengers on board: ${String(totals.passengers)}`,
    `CO2 this time unit: ${String(totals.co2)}`,
  ];
}
