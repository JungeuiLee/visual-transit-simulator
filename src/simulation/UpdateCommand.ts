import { SimulatorCommand } from "./SimulatorCommand.js";
import type { VisualTransitSimulator } from "./VisualTransitSimulator.js";

export class UpdateCommand extends SimulatorCommand {
  private simulator: VisualTransitSimulator;

  public constructor(simulator: VisualTransitSimulator) {
    super();
    this.simulator = simulator;
  }

  /**
   * Updates the state of the simulation.
   *
   * The session and the command content (Java's parameters) are not used, so they are left out.
   */
  public execute(): void {
    this.simulator.update();
  }
}
