/**
 * The two environment variables of the contract (README "The contract", points 5 and 6),
 * read once when the server starts (docs/rpi/03-server/plan.md D9, D10).
 *
 * In Java the configuration file comes from the classpath (WebServerSession.java:40) and the
 * DETERMINISTIC flags are set from code; there is no Java class for this module.
 */
export interface ServerEnv {
  /** Path of the configuration file, read again at every connection open. */
  configFile: string;
  /** True only for VTS_DETERMINISTIC=1. */
  deterministic: boolean;
}

/**
 * VTS_CONFIG: used when set and not empty, else defaultConfig. A relative path is kept as
 * given (it is resolved against the server's working directory when the file is read).
 * VTS_DETERMINISTIC: exactly "1" turns deterministic mode on.
 */
export function readServerEnv(
  env: Record<string, string | undefined>,
  defaultConfig: string,
): ServerEnv {
  const config = env.VTS_CONFIG;
  return {
    configFile: config === undefined || config === "" ? defaultConfig : config,
    deterministic: env.VTS_DETERMINISTIC === "1",
  };
}
