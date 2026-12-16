import { getMemberAsString } from "./GsonCompat.js";
import type { JsonSession } from "./JsonSession.js";
import { SimulatorCommand } from "./SimulatorCommand.js";
import type { VisualTransitSimulator } from "./VisualTransitSimulator.js";

/**
 * `registerVehicle` (PI3, no Java class): observes the vehicle with the given id.
 * The simulator sends the reply, `observedVehicle`.
 */
export class RegisterVehicleCommand extends SimulatorCommand {
  private simulator: VisualTransitSimulator;

  public constructor(simulator: VisualTransitSimulator) {
    super();
    this.simulator = simulator;
  }

  /**
   * Tells the simulator which vehicle to observe.
   *
   * @param session object representing the socket session (not used)
   * @param command content of the command: the vehicle id in "id"
   */
  public execute(session: JsonSession, command: Record<string, unknown>): void {
    const id = getMemberAsString(command, "id");
    this.simulator.registerVehicle(id);
  }
}
