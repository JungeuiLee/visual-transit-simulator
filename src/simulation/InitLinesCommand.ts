import { listGet } from "../model/JavaCompat.js";
import { JsonArray, JsonObject } from "./GsonCompat.js";
import type { JsonSession } from "./JsonSession.js";
import { SimulatorCommand } from "./SimulatorCommand.js";
import type { VisualTransitSimulator } from "./VisualTransitSimulator.js";

export class InitLinesCommand extends SimulatorCommand {
  private simulator: VisualTransitSimulator;

  public constructor(simulator: VisualTransitSimulator) {
    super();
    this.simulator = simulator;
  }

  /**
   * Initializes the lines information for the simulation.
   *
   * @param session current simulation session
   * The command content (Java's second parameter) is not used, so it is left out.
   */
  public execute(session: JsonSession): void {
    const numLines = Math.trunc(this.simulator.getRoutes().length / 2);
    const data = new JsonObject();
    data.addProperty("command", "initLines");
    data.addIntProperty("numLines", numLines);
    const linesArray = new JsonArray();
    for (let i = 0; i < this.simulator.getRoutes().length; i = i + 2) {
      const currRoute = listGet(this.simulator.getRoutes(), i);
      const s = new JsonObject();
      const line = this.simulator.findLineBasedOnRoute(currRoute);
      s.addIntProperty("id", line.getId());
      s.addProperty("name", line.getName());
      s.addProperty("type", line.getType());
      linesArray.add(s);
    }
    data.add("lines", linesArray);
    session.sendJson(data);
  }
}
