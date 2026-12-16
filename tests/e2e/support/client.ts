import { WebSocket } from "ws";

/** The endpoint of the server started by playwright.config.ts (README "The contract"). */
export const SIMULATOR_URL = "ws://localhost:7777/project/simulator";

/** Close frame sent by Tomcat (and the port) after a message that throws (R§4.2). */
export const MESSAGE_ERROR_REASON =
  "An unrecoverable IOException occurred so the connection was closed";

/** How long a test waits for an expected event before it fails. */
const EVENT_TIMEOUT_MS = 5000;

export interface CloseInfo {
  code: number;
  reason: string;
}

export interface Client {
  /** The subprotocol the server selected (`""` if none). */
  readonly protocol: string;
  /** Sends one text frame, exactly as given (it does not have to be JSON). */
  send(text: string): void;
  /** The next text message from the server; rejects after 5 s without one. */
  nextMessage(): Promise<string>;
  /** Resolves if no message arrives within `ms`; rejects with the message otherwise. */
  noMessageWithin(ms: number): Promise<void>;
  /** The close code and reason; rejects if the connection is not closed within 5 s. */
  closed(): Promise<CloseInfo>;
  /** Closes the connection from the client side (code 1000). */
  close(): void;
}

function withTimeout<T>(promise: Promise<T>, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`no ${what} within ${String(EVENT_TIMEOUT_MS)} ms`));
    }, EVENT_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/** Opens a `ws` client on the simulator endpoint, with the given subprotocol(s) or none. */
export async function connect(protocols?: string | string[]): Promise<Client> {
  const ws = new WebSocket(SIMULATOR_URL, protocols);
  const queue: string[] = [];
  const waiting: ((message: string) => void)[] = [];

  ws.on("message", (data: Buffer, isBinary: boolean) => {
    if (isBinary) {
      return;
    }
    const text = data.toString("utf8");
    const waiter = waiting.shift();
    if (waiter === undefined) {
      queue.push(text);
    } else {
      waiter(text);
    }
  });

  const closedPromise = new Promise<CloseInfo>((resolve) => {
    ws.on("close", (code: number, reason: Buffer) => {
      resolve({ code, reason: reason.toString("utf8") });
    });
  });

  await withTimeout(
    new Promise<void>((resolve, reject) => {
      ws.once("open", () => {
        resolve();
      });
      ws.once("error", reject);
    }),
    "open",
  );

  return {
    protocol: ws.protocol,
    send(text: string): void {
      ws.send(text);
    },
    nextMessage(): Promise<string> {
      const queued = queue.shift();
      if (queued !== undefined) {
        return Promise.resolve(queued);
      }
      return withTimeout(
        new Promise<string>((resolve) => {
          waiting.push(resolve);
        }),
        "message",
      );
    },
    noMessageWithin(ms: number): Promise<void> {
      return new Promise<void>((resolve, reject) => {
        setTimeout(() => {
          if (queue.length === 0) {
            resolve();
          } else {
            reject(new Error(`unexpected message: ${queue.join(" | ")}`));
          }
        }, ms);
      });
    },
    closed(): Promise<CloseInfo> {
      return withTimeout(closedPromise, "close");
    },
    close(): void {
      ws.close(1000);
    },
  };
}
