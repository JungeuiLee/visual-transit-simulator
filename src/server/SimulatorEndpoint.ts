import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import type { Session } from "./Session.js";
import { requestPathname } from "./static.js";
import { WebServerSession } from "./WebServerSession.js";

/**
 * Plays Tomcat's role for WebServerSession (there is no Java class for this module):
 * the @ServerEndpoint("/simulator", subprotocols = {"web_server"}) under the /project context,
 * and what Tomcat 9.0.58 does around the endpoint's methods
 * (docs/rpi/03-server/research.md §2.2, §3.3, §4; plan.md D7, D14).
 */
export const ENDPOINT_PATH = "/project/simulator";
export const SUBPROTOCOL = "web_server";

/** Tomcat's wsFrame.ioeTriggeredClose text, sent with 1002 when onMessage throws. */
export const MESSAGE_ERROR_REASON =
  "An unrecoverable IOException occurred so the connection was closed";
const PROTOCOL_ERROR = 1002;
const NORMAL_CLOSURE = 1000;

/** Creates the endpoint object of one connection (Tomcat creates one per connection). */
export type SessionFactory = (configFile: string) => WebServerSession;

const newWebServerSession: SessionFactory = (configFile) => new WebServerSession(configFile);

/**
 * Accepts WebSocket upgrades on ENDPOINT_PATH of `httpServer`; every other upgrade gets a 404,
 * like Tomcat. Each connection gets its own WebServerSession on `configFile`.
 */
export function attach(
  httpServer: Server,
  configFile: string,
  createSession: SessionFactory = newWebServerSession,
): WebSocketServer {
  const wss = new WebSocketServer({
    noServer: true,
    // Tomcat answers with the subprotocol only when the client offered it, and never refuses
    // the upgrade because of it (research §2.2). false = no Sec-WebSocket-Protocol header.
    handleProtocols: (protocols: Set<string>) => (protocols.has(SUBPROTOCOL) ? SUBPROTOCOL : false),
  });
  httpServer.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (requestPathname(req.url) !== ENDPOINT_PATH) {
      socket.on("error", () => {
        socket.destroy();
      });
      socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      connect(ws, createSession(configFile));
    });
  });
  return wss;
}

/** Wires one ws connection to its WebServerSession, with Tomcat's error handling. */
function connect(ws: WebSocket, endpoint: WebServerSession): void {
  // After a failed onOpen or onMessage Tomcat stops reading frames (research §4.2).
  let failed = false;
  let closed = false;

  ws.on("close", () => {
    if (!closed) {
      closed = true;
      endpoint.onClose();
    }
  });
  ws.on("error", (err: Error) => {
    endpoint.onError(err);
  });
  ws.on("message", (data: RawData, isBinary: boolean) => {
    // No binary @OnMessage in WebServerSession: Tomcat drops binary frames (research §4.3).
    if (isBinary || failed) {
      return;
    }
    try {
      endpoint.onMessage(textOf(data));
    } catch (e) {
      failed = true;
      endpoint.onError(e);
      ws.close(PROTOCOL_ERROR, MESSAGE_ERROR_REASON);
    }
  });

  const session: Session = {
    sendText(text: string): void {
      ws.send(text, (err?: Error | null) => {
        // The place of WebServerSession.sendJson's caught IOException (WebServerSession.java:75-77).
        // ws calls back with null (or undefined) when the send succeeded.
        if (err !== undefined && err !== null) {
          console.error(err);
        }
      });
    },
  };
  try {
    endpoint.onOpen(session);
  } catch (e) {
    // Tomcat: onError, then session.close() = 1000 with no reason (research §3.3).
    failed = true;
    endpoint.onError(e);
    ws.close(NORMAL_CLOSURE);
  }
}

function textOf(data: RawData): string {
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString("utf8");
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString("utf8");
  }
  return data.toString("utf8");
}
