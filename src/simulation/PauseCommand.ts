import { SimulatorCommand } from "./SimulatorCommand.js";
import type { VisualTransitSimulator } from "./VisualTransitSimulator.js";

export class PauseCommand extends SimulatorCommand {
  private visSim: VisualTransitSimulator;

  public constructor(visSim: VisualTransitSimulator) {
    super();
    this.visSim = visSim;
  }

  /**
   * Tells the simulator to pause the simulation.
   *
   * The session and the command content (Java's parameters) are not used, so they are left out.
   */
  public execute(): void {
    this.visSim.togglePause();
  }
}
