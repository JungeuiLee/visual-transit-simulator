import { Bus } from "../model/Bus.js";
import { listGet } from "../model/JavaCompat.js";
import { Train } from "../model/Train.js";
import { JsonArray, JsonObject } from "./GsonCompat.js";
import type { JsonSession } from "./JsonSession.js";
import { SimulatorCommand } from "./SimulatorCommand.js";
import type { VisualTransitSimulator } from "./VisualTransitSimulator.js";

export class GetVehiclesCommand extends SimulatorCommand {
  private simulator: VisualTransitSimulator;

  public constructor(simulator: VisualTransitSimulator) {
    super();
    this.simulator = simulator;
  }

  /**
   * Retrieves vehicles information from the simulation.
   *
   * @param session current simulation session
   * The command content (Java's second parameter) is not used, so it is left out.
   */
  public execute(session: JsonSession): void {
    const vehicles = this.simulator.getActiveVehicles();
    const data = new JsonObject();
    data.addProperty("command", "updateVehicles");
    const vehiclesArray = new JsonArray();
    for (let i = 0; i < vehicles.length; i++) {
      const currVehicle = listGet(vehicles, i);
      const s = new JsonObject();
      s.addIntProperty("id", currVehicle.getId());
      s.addIntProperty("numPassengers", currVehicle.getPassengers().length);
      s.addIntProperty("capacity", currVehicle.getCapacity());
      let vehicleType = "";
      if (currVehicle instanceof Bus) {
        vehicleType = Bus.BUS_VEHICLE;
      } else if (currVehicle instanceof Train) {
        vehicleType = Train.TRAIN_VEHICLE;
      }
      s.addProperty("type", vehicleType);
      s.addIntProperty("co2", currVehicle.getCurrentCO2Emission());
      const jsonObject = new JsonObject();
      jsonObject.addDoubleProperty("longitude", currVehicle.getPosition().getLongitude());
      jsonObject.addDoubleProperty("latitude", currVehicle.getPosition().getLatitude());
      s.add("position", jsonObject);
      vehiclesArray.add(s);
    }
    data.add("vehicles", vehiclesArray);
    session.sendJson(data);
  }
}
