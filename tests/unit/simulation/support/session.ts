import type { JsonObject } from "../../../../src/simulation/GsonCompat.js";
import type { JsonSession } from "../../../../src/simulation/JsonSession.js";

/** A JsonSession that records the text of every message, as the client would receive it. */
export function fakeSession(): JsonSession & { sent: string[] } {
  const sent: string[] = [];
  return {
    sent,
    sendJson(message: JsonObject): void {
      sent.push(message.toString());
    },
  };
}
