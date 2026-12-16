import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WebSocket, type WebSocketServer } from "ws";
import {
  attach,
  MESSAGE_ERROR_REASON,
  type SessionFactory,
} from "../../../src/server/SimulatorEndpoint.js";
import type { Session } from "../../../src/server/Session.js";
import { WebServerSession } from "../../../src/server/WebServerSession.js";
import { useDeterministicMode } from "../model/support/deterministic.js";
import { REAL_CONFIG } from "../simulation/support/config.js";
import { captureConsole } from "../simulation/support/console.js";
import { INIT_LINES_REAL } from "../simulation/support/observed.js";

const INIT_LINES = '{"command":"initLines"}';

let http: Server;
let wss: WebSocketServer;
let port: number;

/** Starts a real HTTP server on a free port with the endpoint attached. */
async function startServer(createSession?: SessionFactory): Promise<void> {
  http = createServer((_req, res) => res.writeHead(404).end());
  wss = attach(http, REAL_CONFIG, createSession);
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
  port = (http.address() as AddressInfo).port;
}

function url(path = "/project/simulator"): string {
  return `ws://127.0.0.1:${String(port)}${path}`;
}

/** Opens a client and records its messages and its close code and reason. */
async function connect(protocols?: string | string[]): Promise<{
  ws: WebSocket;
  messages: string[];
  closed: Promise<{ code: number; reason: string }>;
}> {
  const ws = new WebSocket(url(), protocols);
  const messages: string[] = [];
  ws.on("message", (data: Buffer) => {
    messages.push(data.toString("utf8"));
  });
  const closed = new Promise<{ code: number; reason: string }>((resolve) => {
    ws.on("close", (code, reason) => {
      resolve({ code, reason: reason.toString("utf8") });
    });
  });
  await new Promise<void>((resolve, reject) => {
    ws.on("open", () => {
      resolve();
    });
    ws.on("error", reject);
  });
  return { ws, messages, closed };
}

/** Sends a raw WebSocket upgrade request; returns the status and the subprotocol header. */
function rawUpgrade(
  path: string,
  protocol: string,
): Promise<{ status: number; protocol: unknown }> {
  return new Promise((resolve) => {
    const req = request({
      host: "127.0.0.1",
      port,
      path,
      headers: {
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
        "Sec-WebSocket-Protocol": protocol,
      },
    });
    req.on("upgrade", (res, socket) => {
      socket.destroy();
      resolve({ status: res.statusCode ?? 0, protocol: res.headers["sec-websocket-protocol"] });
    });
    req.on("response", (res) => {
      res.resume();
      resolve({ status: res.statusCode ?? 0, protocol: res.headers["sec-websocket-protocol"] });
    });
    req.end();
  });
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Waits until `messages` has `n` entries (fails the test after 2 s). */
async function waitFor(messages: string[], n: number): Promise<void> {
  for (let i = 0; i < 200 && messages.length < n; i++) {
    await wait(10);
  }
  expect(messages.length).toBe(n);
}

describe("SimulatorEndpoint", () => {
  useDeterministicMode();

  beforeEach(() => {
    captureConsole();
  });

  afterEach(async () => {
    for (const client of wss.clients) {
      client.terminate();
    }
    await new Promise<void>((resolve) => {
      wss.close(() => {
        resolve();
      });
    });
    await new Promise<void>((resolve) => {
      http.close(() => {
        resolve();
      });
    });
  });

  it("S48 answers web_server only when offered, and accepts clients without it", async () => {
    await startServer();
    const withProtocol = await connect("web_server");
    expect(withProtocol.ws.protocol).toBe("web_server");
    const without = await connect();
    expect(without.ws.protocol).toBe("");
    for (const c of [withProtocol, without]) {
      c.ws.send(INIT_LINES);
      await waitFor(c.messages, 1);
      expect(c.messages).toEqual([INIT_LINES_REAL]);
    }

    // A client offering only another subprotocol: 101 without Sec-WebSocket-Protocol
    // (ws and browser clients would reject that answer, so this uses a raw request).
    expect(await rawUpgrade("/project/simulator", "other")).toEqual({
      status: 101,
      protocol: undefined,
    });
  });

  it("S49 a message that throws closes the connection with 1002 and Tomcat's reason", async () => {
    await startServer();
    const c = await connect("web_server");
    c.ws.send("not json");
    expect(await c.closed).toEqual({ code: 1002, reason: MESSAGE_ERROR_REASON });
    expect(MESSAGE_ERROR_REASON).toBe(
      "An unrecoverable IOException occurred so the connection was closed",
    );
  });

  it("S50 a message right after a failing one is not processed", async () => {
    await startServer();
    const c = await connect("web_server");
    c.ws.send("not json");
    c.ws.send(INIT_LINES);
    expect((await c.closed).code).toBe(1002);
    expect(c.messages).toEqual([]);
  });

  it("S51 binary frames are ignored and the connection stays open", async () => {
    await startServer();
    const c = await connect("web_server");
    c.ws.send(Buffer.from(INIT_LINES), { binary: true });
    c.ws.send(INIT_LINES);
    await waitFor(c.messages, 1);
    expect(c.messages).toEqual([INIT_LINES_REAL]);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
  });

  it("S52 other paths get 404; a failing onOpen closes with 1000 and no reason", async () => {
    class FailingOpen extends WebServerSession {
      public override onOpen(session: Session): void {
        super.onOpen(session);
        throw new Error("open failed");
      }
    }
    await startServer((configFile) => new FailingOpen(configFile));
    for (const path of ["/project/other", "/simulator"]) {
      const status = await new Promise<number>((resolve) => {
        const ws = new WebSocket(url(path), "web_server");
        ws.on("unexpected-response", (_req, res) => {
          resolve(res.statusCode ?? 0);
        });
        ws.on("error", () => {
          // reported through unexpected-response
        });
      });
      expect(status, path).toBe(404);
    }
    // A target that is not a valid URL path gets a 404 too, and the server keeps running.
    expect(await rawUpgrade("//", "web_server")).toEqual({ status: 404, protocol: undefined });

    const c = await connect("web_server");
    c.ws.send(INIT_LINES);
    expect(await c.closed).toEqual({ code: 1000, reason: "" });
    expect(c.messages).toEqual([]);
  });
});
