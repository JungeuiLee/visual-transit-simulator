import type { JsonSession } from "./JsonSession.js";

export abstract class SimulatorCommand {
  public abstract execute(session: JsonSession, command: Record<string, unknown>): void;
}
