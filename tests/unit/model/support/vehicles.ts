import type { Passenger } from "../../../../src/model/Passenger.js";
import type { Vehicle } from "../../../../src/model/Vehicle.js";
import { capturePrintStream } from "./capture.js";
import type { LonLat } from "./fixtures.js";

/** The vehicle's position as [longitude, latitude]. */
export function lonLat(vehicle: Vehicle): LonLat {
  return [vehicle.getPosition().getLongitude(), vehicle.getPosition().getLatitude()];
}

/** Calls update() once per tick and records the position after each tick. */
export function runTicks(vehicle: Vehicle, ticks: number): LonLat[] {
  const positions: LonLat[] = [];
  for (let tick = 1; tick <= ticks; tick++) {
    vehicle.update();
    positions.push(lonLat(vehicle));
  }
  return positions;
}

/** The vehicle's report() output. */
export function reportLines(vehicle: Vehicle): string[] {
  const { out, lines } = capturePrintStream();
  vehicle.report(out);
  return lines;
}

/** The value printed on the report's "Distance to next stop: " line (distanceRemaining is private). */
export function distanceLine(vehicle: Vehicle): string | undefined {
  return reportLines(vehicle).find((line) => line.startsWith("Distance to next stop: "));
}

/** A passenger's name, read from its report (Passenger has no name getter). */
export function nameOf(passenger: Passenger): string {
  const { out, lines } = capturePrintStream();
  passenger.report(out);
  return (lines[1] ?? "").replace("Name: ", "");
}
