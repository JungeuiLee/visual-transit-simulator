import type { PrintStream } from "../../../../src/model/JavaCompat.js";

/** A PrintStream that records every println() call, for checking report() output. */
export function capturePrintStream(): { out: PrintStream; lines: string[] } {
  const lines: string[] = [];
  const out: PrintStream = {
    println(x: string): void {
      lines.push(x);
    },
  };
  return { out, lines };
}
