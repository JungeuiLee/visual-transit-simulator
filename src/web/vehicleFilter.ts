// Which vehicles the page draws, from the "Show buses" and "Show trains" checkboxes.
// Pure: nothing here uses the browser or p5, so the unit tests can import it.

/** The two kinds of vehicle the page draws. */
export type VehicleKind = "bus" | "train";

/** The state of the two checkboxes: true = the box is checked and that kind is drawn. */
export interface VehicleFilter {
  readonly showBuses: boolean;
  readonly showTrains: boolean;
}

/** Both boxes checked: every vehicle is drawn, as when the page loads. */
export const SHOW_ALL: VehicleFilter = { showBuses: true, showTrains: true };

/** Whether the page draws (and lets the pointer reach) a vehicle of this kind. */
export function isVehicleShown(kind: VehicleKind, filter: VehicleFilter): boolean {
  return kind === "bus" ? filter.showBuses : filter.showTrains;
}
