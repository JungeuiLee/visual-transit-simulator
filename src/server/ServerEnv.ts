/**
 * The environment variables of the contract (`docs/DEVELOPMENT.md`, "Environment variables"), and
 * PORT for the e2e suite, which runs several servers side by side. Read once when the server starts
 * (docs/rpi/03-server/plan.md D9, D10).
 *
 * In Java the configuration file comes from the classpath (WebServerSession.java:40) and the
 * DETERMINISTIC flags are set from code; there is no Java class for this module.
 */
export interface ServerEnv {
  /** Path of the configuration file, read again at every connection open. */
  configFile: string;
  /** True only for VTS_DETERMINISTIC=1. */
  deterministic: boolean;
  /** The HTTP and WebSocket port. */
  port: number;
}

/** The port when PORT is unset or empty. */
export const DEFAULT_PORT = 7777;

/**
 * VTS_CONFIG: used when set and not empty, else defaultConfig. A relative path is kept as
 * given (it is resolved against the server's working directory when the file is read).
 * VTS_DETERMINISTIC: exactly "1" turns deterministic mode on.
 * PORT: used when set and not empty, else DEFAULT_PORT; anything but a decimal number from 0 to
 * 65535 throws, so a wrong value stops the server at startup.
 */
export function readServerEnv(
  env: Record<string, string | undefined>,
  defaultConfig: string,
): ServerEnv {
  const config = env.VTS_CONFIG;
  return {
    configFile: config === undefined || config === "" ? defaultConfig : config,
    deterministic: env.VTS_DETERMINISTIC === "1",
    port: readPort(env.PORT),
  };
}

function readPort(value: string | undefined): number {
  if (value === undefined || value === "") {
    return DEFAULT_PORT;
  }
  const port = Number(value);
  if (!/^[0-9]+$/.test(value) || port > 65535) {
    throw new Error("PORT must be a number from 0 to 65535, not " + JSON.stringify(value));
  }
  return port;
}
