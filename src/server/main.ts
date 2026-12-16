import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PassengerFactory } from "../model/PassengerFactory.js";
import { RandomPassengerGenerator } from "../model/RandomPassengerGenerator.js";
import { readServerEnv } from "./ServerEnv.js";
import { attach } from "./SimulatorEndpoint.js";
import { contentTypeFor, requestPathname, resolveStaticPath } from "./static.js";

const PORT = 7777;
const URL_PREFIX = "/project/";
// Same relative locations from src/server (tsx) and dist/server (node).
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(HERE, "../../public");
const DEFAULT_CONFIG = path.resolve(HERE, "../../resources/config.txt");

// Read once, when the server starts (README "The contract", points 5 and 6).
const env = readServerEnv(process.env, DEFAULT_CONFIG);
if (env.deterministic) {
  PassengerFactory.DETERMINISTIC = true;
  RandomPassengerGenerator.DETERMINISTIC = true;
}

const server = createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const pathname = requestPathname(req.url);
  const file = pathname === null ? null : resolveStaticPath(PUBLIC_DIR, URL_PREFIX, pathname);
  if (file === null) {
    res.writeHead(404).end("Not found");
    return;
  }
  readFile(file).then(
    (body) => {
      res.writeHead(200, { "Content-Type": contentTypeFor(file) });
      res.end(req.method === "HEAD" ? undefined : body);
    },
    () => {
      res.writeHead(404).end("Not found");
    },
  );
});

// The WebSocket endpoint; the config file is read again at every connection open.
attach(server, env.configFile);

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `VTS listening on http://localhost:${String(PORT)}/project/web_graphics/project.html`,
  );
});
