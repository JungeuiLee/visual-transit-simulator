import { Bus } from "../model/Bus.js";
import { Train } from "../model/Train.js";
import type { Vehicle } from "../model/Vehicle.js";

const SEPARATOR = "-----------------------------"; // 29 dashes

/**
 * The text that the page shows for the observed vehicle (PI3, no Java class): six lines with the
 * id, the type, the position, the passengers and the CO2 history, newest first.
 *
 * @param vehicle observed vehicle
 * @return the six lines, joined by "\n"
 */
export function vehicleText(vehicle: Vehicle): string {
  let vehicleType = "";
  if (vehicle instanceof Bus) {
    vehicleType = "BUS";
  } else if (vehicle instanceof Train) {
    vehicleType = "TRAIN";
  }
  const longitude = vehicle.getPosition().getLongitude();
  const latitude = vehicle.getPosition().getLatitude();
  return [
    String(vehicle.getId()),
    SEPARATOR,
    "* Type: " + vehicleType,
    "* Position: (" + String(longitude) + "," + String(latitude) + ")",
    "* Passengers: " + String(vehicle.getPassengers().length),
    "* CO2: " + vehicle.getCO2History().join(", "),
  ].join("\n");
}
