import type { JsonObject } from "./GsonCompat.js";

/**
 * The part of Java's WebServerSession that the simulation package uses: the commands call
 * session.sendJson(data) and nothing else (docs/rpi/02-simulation/plan.md Q1).
 * src/simulation cannot import src/server; the server's session class has this method.
 */
export interface JsonSession {
  sendJson(message: JsonObject): void;
}
