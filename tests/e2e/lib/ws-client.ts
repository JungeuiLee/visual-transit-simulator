import { test } from '@playwright/test';
import WebSocket from 'ws';

/** The server of the running test's project (`baseURL` in playwright.config.ts). */
export function baseUrl(): string {
  const url = test.info().project.use.baseURL ?? process.env.VTS_BASE_URL ?? 'http://localhost:7777';
  return url.replace(/\/$/, '');
}
export const wsUrl = () => baseUrl().replace(/^http/, 'ws') + '/project/simulator';
export const pageUrl = () => baseUrl() + '/project/web_graphics/project.html';

export interface Position {
  longitude: number;
  latitude: number;
}
export interface StopMsg {
  id: number;
  numPeople: number;
  position: Position;
}
export interface RouteMsg {
  id: number;
  stops: StopMsg[];
}
export interface VehicleMsg {
  id: number;
  numPassengers: number;
  capacity: number;
  type: 'BUS_VEHICLE' | 'TRAIN_VEHICLE' | string;
  co2: number;
  position: Position;
}
export interface LineMsg {
  id: number;
  name: string;
  type: 'BUS_LINE' | 'TRAIN_LINE' | string;
}
export interface InitLinesMsg {
  command: 'initLines';
  numLines: number;
  lines: LineMsg[];
}

const DEFAULT_TIMEOUT = 5000;

/** A thin promise-based client for the simulator WebSocket. */
export class VtsClient {
  private queue: any[] = [];
  private waiters: Array<(m: any) => void> = [];
  private closeInfo: { code: number; reason: string } | null = null;
  private closeWaiters: Array<(c: { code: number; reason: string }) => void> = [];

  private constructor(readonly ws: WebSocket) {
    ws.on('message', (data) => {
      const text = data.toString();
      let parsed: any;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { __unparseable: text };
      }
      const w = this.waiters.shift();
      if (w) w(parsed);
      else this.queue.push(parsed);
    });
    ws.on('close', (code, reason) => {
      this.closeInfo = { code, reason: reason.toString() };
      for (const w of this.closeWaiters.splice(0)) w(this.closeInfo);
    });
    ws.on('error', () => {
      /* surfaced through close */
    });
  }

  /** Opens a connection. `protocols === null` offers no subprotocol at all. */
  static connect(protocols: string[] | null = ['web_server'], timeoutMs = DEFAULT_TIMEOUT): Promise<VtsClient> {
    const url = wsUrl();
    return new Promise((resolve, reject) => {
      const ws = protocols === null ? new WebSocket(url) : new WebSocket(url, protocols);
      const timer = setTimeout(() => {
        ws.terminate();
        reject(new Error(`timed out connecting to ${url}`));
      }, timeoutMs);
      ws.once('open', () => {
        clearTimeout(timer);
        resolve(new VtsClient(ws));
      });
      ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  /**
   * Tries to connect and reports whether the connection opened.
   * A refused connection is any outcome other than 'open' (HTTP error,
   * missing subprotocol in the handshake, immediate close...).
   */
  static tryConnect(protocols: string[] | null, timeoutMs = DEFAULT_TIMEOUT): Promise<{ opened: boolean; protocol?: string; error?: string }> {
    const url = wsUrl();
    return new Promise((resolve) => {
      const ws = protocols === null ? new WebSocket(url) : new WebSocket(url, protocols);
      const done = (r: { opened: boolean; protocol?: string; error?: string }) => {
        clearTimeout(timer);
        ws.removeAllListeners();
        ws.on('error', () => {});
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.terminate();
        resolve(r);
      };
      const timer = setTimeout(() => done({ opened: false, error: 'timeout' }), timeoutMs);
      ws.once('open', () => done({ opened: true, protocol: ws.protocol }));
      ws.once('error', (e) => done({ opened: false, error: e.message }));
      ws.once('close', (code) => done({ opened: false, error: `closed ${code}` }));
    });
  }

  get protocol(): string {
    return this.ws.protocol;
  }

  get isOpen(): boolean {
    return this.ws.readyState === WebSocket.OPEN;
  }

  sendRaw(text: string): void {
    this.ws.send(text);
  }

  send(obj: unknown): void {
    this.ws.send(JSON.stringify(obj));
  }

  next(timeoutMs = DEFAULT_TIMEOUT): Promise<any> {
    if (this.queue.length) return Promise.resolve(this.queue.shift());
    return new Promise((resolve, reject) => {
      const waiter = (m: any) => {
        clearTimeout(timer);
        resolve(m);
      };
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== waiter);
        reject(new Error(`no message within ${timeoutMs}ms`));
      }, timeoutMs);
      this.waiters.push(waiter);
    });
  }

  /** Resolves with the messages that arrived (unsolicited) during `ms`. */
  async collect(ms: number): Promise<any[]> {
    await new Promise((r) => setTimeout(r, ms));
    return this.queue.splice(0);
  }

  async request<T = any>(command: string, expectReply: string, extra: object = {}): Promise<T> {
    this.send({ command, ...extra });
    const msg = await this.next();
    if (msg?.command !== expectReply) {
      throw new Error(`expected a '${expectReply}' reply to '${command}', got ${JSON.stringify(msg).slice(0, 200)}`);
    }
    return msg as T;
  }

  initLines(): Promise<InitLinesMsg> {
    return this.request('initLines', 'initLines');
  }

  async getRoutes(): Promise<RouteMsg[]> {
    return (await this.request<{ routes: RouteMsg[] }>('getRoutes', 'updateRoutes')).routes;
  }

  async getVehicles(): Promise<VehicleMsg[]> {
    return (await this.request<{ vehicles: VehicleMsg[] }>('getVehicles', 'updateVehicles')).vehicles;
  }

  start(numTimeSteps: number, timeBetweenVehicles: number[]): void {
    this.send({ command: 'start', numTimeSteps, timeBetweenVehicles });
  }

  update(): void {
    this.send({ command: 'update' });
  }

  pause(): void {
    this.send({ command: 'pause' });
  }

  /** Creates an issue on a line. The server sends no reply. */
  lineIssue(id: string | number): void {
    this.send({ command: 'lineIssue', id });
  }

  /** Asks for the text of a vehicle. The server answers with `observedVehicle`, or not at all. */
  registerVehicle(id: unknown): void {
    this.send({ command: 'registerVehicle', id });
  }

  /** The text of the next message, which must be an `observedVehicle`. */
  async observed(): Promise<string> {
    const msg = await this.next();
    if (msg?.command !== 'observedVehicle') {
      throw new Error(`expected an 'observedVehicle' message, got ${JSON.stringify(msg).slice(0, 200)}`);
    }
    return msg.text;
  }

  waitClose(timeoutMs = DEFAULT_TIMEOUT): Promise<{ code: number; reason: string }> {
    if (this.closeInfo) return Promise.resolve(this.closeInfo);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`connection still open after ${timeoutMs}ms`)), timeoutMs);
      this.closeWaiters.push((c) => {
        clearTimeout(timer);
        resolve(c);
      });
    });
  }

  close(): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.close(1000);
  }

  /** Drops the TCP connection without a closing handshake. */
  terminate(): void {
    this.ws.terminate();
  }
}

export function vehicleIds(vehicles: VehicleMsg[]): number[] {
  return vehicles.map((v) => v.id).sort((a, b) => a - b);
}

export function byId<T extends { id: number }>(items: T[], id: number): T {
  const found = items.find((i) => i.id === id);
  if (!found) throw new Error(`no item with id ${id} in [${items.map((i) => i.id).join(', ')}]`);
  return found;
}
