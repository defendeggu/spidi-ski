import { randomInt } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { WebSocket } from 'ws';
import { parseClientMsg, type ServerMsg } from '@spidi-ski/shared';
import { Room, type Peer } from './room';

/** Limits against abuse (concept 11, M5 acceptance). */
export const LIMITS = {
  connections: 100,
  /** a family behind one router or proxy shares its address */
  perIp: 16,
  rooms: 20,
  /** largest message (bytes) */
  messageBytes: 16 * 1024,
  /** messages per second on average, and how many may come at once; more closes the connection */
  messagesPerSecond: 100,
  burst: 300,
  /** a silent connection is closed after two missed pings (ms) */
  heartbeatMs: 15_000,
  /** a client that does not read its messages is dropped at this backlog (bytes) */
  backlogBytes: 1024 * 1024,
};
/** letters and digits that cannot be mixed up when read out loud */
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class Client implements Peer {
  room: Room | null = null;
  alive = 2;
  private tokens = LIMITS.burst;
  private last = performance.now();

  constructor(
    readonly id: string,
    readonly ip: string,
    readonly ws: WebSocket,
  ) {}

  /** token bucket: false = too many messages */
  allow() {
    const now = performance.now();
    this.tokens = Math.min(LIMITS.burst, this.tokens + ((now - this.last) / 1000) * LIMITS.messagesPerSecond);
    this.last = now;
    return --this.tokens >= 0;
  }

  send(msg: ServerMsg) {
    if (this.ws.readyState !== this.ws.OPEN) return;
    if (this.ws.bufferedAmount > LIMITS.backlogBytes) {
      this.ws.terminate();
      return;
    }
    this.ws.send(JSON.stringify(msg));
  }
}

/** All connections and rooms of the server. */
export class Hub {
  private clients = new Map<string, Client>();
  private rooms = new Map<string, Room>();
  private nextId = 1;
  private heartbeat: NodeJS.Timeout;

  constructor(private readonly onRace: ConstructorParameters<typeof Room>[1] = () => {}) {
    this.heartbeat = setInterval(() => this.beat(), LIMITS.heartbeatMs);
    this.heartbeat.unref();
  }

  get size() {
    return { clients: this.clients.size, rooms: this.rooms.size };
  }

  /** May this address open another connection? */
  accepts(ip: string) {
    if (this.clients.size >= LIMITS.connections) return false;
    let n = 0;
    for (const c of this.clients.values()) if (c.ip === ip) n++;
    return n < LIMITS.perIp;
  }

  add(ws: WebSocket, ip: string) {
    const c = new Client(`c${this.nextId++}`, ip, ws);
    this.clients.set(c.id, c);
    ws.on('pong', () => (c.alive = 2));
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      this.clients.delete(c.id);
      this.guard(c, () => this.leave(c));
    });
    ws.on('message', (data, binary) => {
      if (!c.allow()) {
        ws.close(1008, 'zu viele Nachrichten');
        return;
      }
      const msg = binary ? null : parseClientMsg(String(data));
      if (msg) this.guard(c, () => this.handle(c, msg));
    });
    c.send({ type: 'welcome', id: c.id });
    c.send(this.roomList());
  }

  /** An error while handling one client never ends the process. */
  private guard(c: Client, fn: () => void) {
    try {
      fn();
    } catch (e) {
      console.error(`[netz] Fehler bei ${c.id}:`, e);
    }
  }

  private handle(c: Client, msg: NonNullable<ReturnType<typeof parseClientMsg>>) {
    if (msg.type === 'ping') c.send({ type: 'pong', t: msg.t, now: performance.now() });
    else if (msg.type === 'leave') {
      this.leave(c);
      c.send({ type: 'left' });
      c.send(this.roomList());
    } else if (msg.type === 'join') {
      if (c.room) return;
      let room = msg.room === null ? null : this.rooms.get(msg.room);
      if (msg.room === null) {
        if (this.rooms.size >= LIMITS.rooms) return c.send({ type: 'error', text: 'Zu viele offene Räume. Bitte einem bestehenden beitreten.' });
        room = this.open();
      }
      if (!room) return c.send({ type: 'error', text: `Raum ${msg.room} gibt es nicht.` });
      const error = room.add(c, msg.players);
      if (error) return c.send({ type: 'error', text: error });
      c.room = room;
      this.sendRooms();
    } else {
      c.room?.handle(c.id, msg);
      if (msg.type === 'settings' || msg.type === 'start') this.sendRooms();
    }
  }

  private open() {
    let id: string;
    do id = Array.from({ length: 4 }, () => ROOM_CHARS[randomInt(ROOM_CHARS.length)]).join('');
    while (this.rooms.has(id));
    const room = new Room(id, this.onRace);
    this.rooms.set(id, room);
    return room;
  }

  private leave(c: Client) {
    const room = c.room;
    if (!room) return;
    c.room = null;
    room.remove(c.id);
    if (room.empty) {
      room.close();
      this.rooms.delete(room.id);
    }
    this.sendRooms();
  }

  private roomList(): ServerMsg {
    return { type: 'rooms', rooms: [...this.rooms.values()].map((r) => r.info()) };
  }

  /** The list of open rooms goes to everybody who is still choosing. */
  private sendRooms() {
    const list = this.roomList();
    for (const c of this.clients.values()) if (!c.room) c.send(list);
  }

  private beat() {
    for (const c of this.clients.values()) {
      if (c.alive-- <= 0) c.ws.terminate();
      else if (c.ws.readyState === c.ws.OPEN) c.ws.ping();
    }
  }

  close() {
    clearInterval(this.heartbeat);
    for (const r of this.rooms.values()) r.close();
    for (const c of this.clients.values()) c.ws.terminate();
  }
}

/**
 * Address of the client. Behind a reverse proxy it is in X-Forwarded-For, but only the own proxy is
 * believed (TRUST_PROXY = its address): anybody else could write anything in there.
 */
export function clientIp(req: IncomingMessage, trusted: readonly string[]) {
  const plain = (ip: string) => ip.trim().replace(/^::ffff:/, '');
  const direct = plain(req.socket.remoteAddress ?? '');
  if (!trusted.includes(direct)) return direct;
  const chain = String(req.headers['x-forwarded-for'] ?? '').split(',').map(plain).filter(Boolean);
  return chain.pop() ?? direct;
}

/** Only pages of this server may connect (no foreign web page in a player's browser). */
export function sameOrigin(req: IncomingMessage) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}
