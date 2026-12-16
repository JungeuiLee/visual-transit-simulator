import { getMemberAsString } from "./GsonCompat.js";
import type { JsonSession } from "./JsonSession.js";
import { SimulatorCommand } from "./SimulatorCommand.js";
import type { VisualTransitSimulator } from "./VisualTransitSimulator.js";

/** `lineIssue` (PI3, no Java class): creates an issue on the line with the given id. No reply. */
export class LineIssueCommand extends SimulatorCommand {
  private simulator: VisualTransitSimulator;

  public constructor(simulator: VisualTransitSimulator) {
    super();
    this.simulator = simulator;
  }

  /**
   * Tells the simulator to create an issue on a line.
   *
   * @param session object representing the socket session (not used)
   * @param command content of the command: the line id in "id"
   */
  public execute(session: JsonSession, command: Record<string, unknown>): void {
    const id = getMemberAsString(command, "id");
    this.simulator.createLineIssue(id);
  }
}
