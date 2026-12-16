import { listGet } from "../model/JavaCompat.js";
import { JsonArray, JsonObject } from "./GsonCompat.js";
import type { JsonSession } from "./JsonSession.js";
import { SimulatorCommand } from "./SimulatorCommand.js";
import type { VisualTransitSimulator } from "./VisualTransitSimulator.js";

export class GetRoutesCommand extends SimulatorCommand {
  private simulator: VisualTransitSimulator;

  public constructor(simulator: VisualTransitSimulator) {
    super();
    this.simulator = simulator;
  }

  /**
   * Retrieves routes information from the simulation.
   *
   * @param session current simulation session
   * The command content (Java's second parameter) is not used, so it is left out.
   */
  public execute(session: JsonSession): void {
    const routes = this.simulator.getRoutes();
    const data = new JsonObject();
    data.addProperty("command", "updateRoutes");
    const routesArray = new JsonArray();
    for (let i = 0; i < routes.length; i++) {
      const r = new JsonObject();
      r.addIntProperty("id", listGet(routes, i).getId());
      const stopArray = new JsonArray();
      for (let j = 0; j < listGet(routes, i).getStops().length; j++) {
        const stopStruct = new JsonObject();
        stopStruct.addIntProperty("id", listGet(listGet(routes, i).getStops(), j).getId());
        stopStruct.addIntProperty(
          "numPeople",
          listGet(listGet(routes, i).getStops(), j).getPassengers().length,
        );
        const jsonObj = new JsonObject();
        jsonObj.addDoubleProperty(
          "longitude",
          listGet(listGet(routes, i).getStops(), j).getPosition().getLongitude(),
        );
        jsonObj.addDoubleProperty(
          "latitude",
          listGet(listGet(routes, i).getStops(), j).getPosition().getLatitude(),
        );
        stopStruct.add("position", jsonObj);
        stopArray.add(stopStruct);
      }
      r.add("stops", stopArray);
      routesArray.add(r);
    }
    data.add("routes", routesArray);
    session.sendJson(data);
  }
}
