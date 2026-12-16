import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The repo's copy of the Java config.txt. */
export const REAL_CONFIG = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../resources/config.txt",
);

/** A path that does not exist. */
export const MISSING_CONFIG = path.join(tmpdir(), "vts-no-such-dir", "config.txt");

/** Writes `content` (UTF-8 text or raw bytes) to a new temporary file and returns its path. */
export function writeConfig(content: string | Uint8Array): string {
  const dir = mkdtempSync(path.join(tmpdir(), "vts-config-"));
  const file = path.join(dir, "config.txt");
  writeFileSync(file, content);
  return file;
}

/**
 * A minimal valid config: one bus line with two routes of two stops each.
 * Stops are written "STOP, name, latitude, longitude, probability" like config.txt.
 */
export const SMALL_LINE = [
  "LINE_START, BUS_LINE, L1",
  "ROUTE_START, R1",
  "STOP, A, 1, 2, 0",
  "STOP, B, 1, 3, 0",
  "ROUTE_END",
  "ROUTE_START, R2",
  "STOP, C, 1, 3, 0",
  "STOP, D, 1, 2, 0",
  "ROUTE_END",
  "LINE_END",
].join("\n");
