import { connect } from 'node:net';
import type { IncomingMessage } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { ServerMsg } from '@spidi-ski/shared';
import { createApp } from './app';
import { clientIp, LIMITS } from './hub';

let app: ReturnType<typeof createApp>;
let port = 0;
const open: WebSocket[] = [];

beforeAll(async () => {
  app = createApp({ staticDir: '/nirgends', dataDir: '/nirgends', trustProxy: ['127.0.0.1'] });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  port = (app.server.address() as { port: number }).port;
});
afterAll(async () => {
  app.hub.close();
  await new Promise((r) => app.server.close(r));
});

/** Connects as if from the given address; resolves with null when refused. */
function join(ip: string, headers: Record<string, string> = {}) {
  return new Promise<{ ws: WebSocket; got: ServerMsg[]; closed: Promise<number> } | null>((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { 'x-forwarded-for': ip, ...headers } });
    const got: ServerMsg[] = [];
    const closed = new Promise<number>((r) => ws.on('close', r));
    ws.on('message', (d) => got.push(JSON.parse(String(d))));
    ws.on('open', () => {
      open.push(ws);
      resolve({ ws, got, closed });
    });
    ws.on('error', () => resolve(null));
  });
}
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const until = async (fn: () => boolean) => {
  for (let i = 0; i < 100 && !fn(); i++) await wait(20);
  expect(fn()).toBe(true);
};
const JOIN = JSON.stringify({ type: 'join', room: null, players: [{ name: 'Mia', help: false }] });

describe('connections and rooms', () => {
  it('opens a room, others see and join it; the empty room disappears', async () => {
    const a = (await join('10.0.0.1'))!, b = (await join('10.0.0.2'))!;
    a.ws.send(JOIN);
    await until(() => b.got.some((m) => m.type === 'rooms' && m.rooms.length === 1));
    const room = a.got.find((m) => m.type === 'room')!;
    b.ws.send(JSON.stringify({ type: 'join', room: room.type === 'room' ? room.id : '', players: [{ name: 'Leo' }] }));
    await until(() => a.got.some((m) => m.type === 'room' && m.clients.length === 2));
    a.ws.close();
    b.ws.close();
    await until(() => app.hub.size.rooms === 0);
  });

  it('refuses foreign web pages and other paths', async () => {
    expect(await join('10.0.1.1', { origin: 'https://example.com' })).toBeNull();
    expect(await join('10.0.1.1', { origin: 'null' })).toBeNull();
    const own = await join('10.0.1.1', { origin: `http://127.0.0.1:${port}` });
    expect(own).not.toBeNull();
    own!.ws.close();
  });

  it('survives garbage, oversized and broken messages', async () => {
    const a = (await join('10.0.2.1'))!;
    a.ws.send(JOIN);
    for (const g of ['', 'null', '{', '[]', '{"type":"input","k":0,"from":1,"data":"??"}', '{"type":"start","x":{}}']) a.ws.send(g);
    a.ws.send(Buffer.from([1, 2, 3]));
    await wait();
    expect(a.ws.readyState).toBe(WebSocket.OPEN);
    a.ws.send('x'.repeat(LIMITS.messageBytes + 1));
    expect(await a.closed).toBe(1009);
    // bytes that are no WebSocket frame
    const s = connect(port, '127.0.0.1', () => s.write('GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n\xff\xff\xff\xff'));
    s.on('error', () => {});
    await wait();
    s.destroy();
    expect((await fetch(`http://127.0.0.1:${port}/health`)).status).toBe(200);
  });

  it('closes a connection that floods', async () => {
    const a = (await join('10.0.3.1'))!;
    for (let i = 0; i < LIMITS.burst + 200; i++) a.ws.send('{"type":"ping","t":1}');
    expect(await a.closed).toBe(1008);
  });

  it('limits connections per address and rooms', async () => {
    const same = await Promise.all(Array.from({ length: LIMITS.perIp + 4 }, () => join('10.0.4.1')));
    expect(same.filter(Boolean)).toHaveLength(LIMITS.perIp);
    const more = await Promise.all(Array.from({ length: 8 }, (_, i) => join(`10.0.5.${i}`)));
    const all = [...same, ...more].filter((x) => x !== null);
    for (const c of all) c.ws.send(JOIN);
    await until(() => all.filter((c) => c.got.some((m) => m.type === 'room')).length === LIMITS.rooms);
    await until(() => all.filter((c) => c.got.some((m) => m.type === 'error')).length === all.length - LIMITS.rooms);
    for (const c of all) c.ws.close();
    await until(() => app.hub.size.clients === 0 && app.hub.size.rooms === 0);
  });

  it('believes X-Forwarded-For only from the own proxy', () => {
    const req = (remote: string) => ({ socket: { remoteAddress: remote }, headers: { 'x-forwarded-for': '1.1.1.1, 2.2.2.2' } }) as unknown as IncomingMessage;
    expect(clientIp(req('::ffff:10.1.1.1'), [])).toBe('10.1.1.1');
    expect(clientIp(req('::ffff:10.1.1.1'), ['10.1.1.1'])).toBe('2.2.2.2');
  });
});
