import { listGet } from "../model/JavaCompat.js";
import { getAsInt, getAsJsonArray, getMemberAsInt } from "./GsonCompat.js";
import type { JsonSession } from "./JsonSession.js";
import { SimulatorCommand } from "./SimulatorCommand.js";
import type { VisualTransitSimulator } from "./VisualTransitSimulator.js";

export class StartCommand extends SimulatorCommand {
  private simulator: VisualTransitSimulator;

  /**
   * Start simulation constructor functionality.
   *
   * @param simulator simulation object
   */
  public constructor(simulator: VisualTransitSimulator) {
    super();
    this.simulator = simulator;
  }

  /**
   * This method starts the simulation.
   *
   * @param session current simulation session
   * @param command the content of the start simulations content
   */
  public execute(session: JsonSession, command: Record<string, unknown>): void {
    const timeBetweenVehicles: number[] = [];
    const numTimeSteps = getMemberAsInt(command, "numTimeSteps");
    const arr = getAsJsonArray(command, "timeBetweenVehicles");
    for (let i = 0; i < arr.length; i++) {
      timeBetweenVehicles.push(getAsInt(listGet(arr, i)));
    }
    for (let i = 0; i < timeBetweenVehicles.length; i++) {
      console.log(
        "Time between vehicles for route  " +
          String(i) +
          ": " +
          String(listGet(timeBetweenVehicles, i)),
      );
    }
    console.log("Number of time steps for simulation is: " + String(numTimeSteps));
    console.log("Starting simulation");
    this.simulator.start(timeBetweenVehicles, numTimeSteps);
  }
}
