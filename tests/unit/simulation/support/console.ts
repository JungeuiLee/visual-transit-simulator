import { vi } from "vitest";

/**
 * Replaces console.log and console.error for the current test and records their arguments.
 * `log` holds each console.log line (System.out.println); `errors` holds each console.error
 * call's first argument (printStackTrace). useDeterministicMode()'s afterEach restores them.
 */
export function captureConsole(): { log: string[]; errors: unknown[] } {
  const log: string[] = [];
  const errors: unknown[] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    log.push(args.map(String).join(" "));
  });
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    errors.push(args[0]);
  });
  return { log, errors };
}
