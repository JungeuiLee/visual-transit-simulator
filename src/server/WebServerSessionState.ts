import type { SimulatorCommand } from "../simulation/SimulatorCommand.js";

export class WebServerSessionState {
  private commands: Map<string, SimulatorCommand>;

  public constructor() {
    this.commands = new Map<string, SimulatorCommand>();
  }

  public getCommands(): Map<string, SimulatorCommand> {
    return this.commands;
  }
}
