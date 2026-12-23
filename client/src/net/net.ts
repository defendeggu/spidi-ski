import { ClockSync, NET, type ClientMsg, type ServerMsg } from '@spidi-ski/shared';

type Handler = (msg: ServerMsg) => void;

/** give up connecting after this time (ms) */
const CONNECT_MS = 5000;

/** WebSocket connection to the game server (same host that served the page), with its clock. */
export class Net {
  id = '';
  readonly clock = new ClockSync();
  /** connection lost (not after close()) */
  onClose: (() => void) | null = null;
  private ws: WebSocket | null = null;
  private handlers = new Set<Handler>();
  private pinger = 0;

  connect(url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = (this.ws = new WebSocket(url));
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Der Server antwortet nicht.'));
      }, CONNECT_MS);
      ws.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data)) as ServerMsg;
        if (msg.type === 'welcome') {
          this.id = msg.id;
          clearTimeout(timer);
          this.startPings();
          resolve();
        }
        if (msg.type === 'pong') this.clock.add(msg.t, msg.now, performance.now());
        for (const h of [...this.handlers]) h(msg);
      };
      ws.onclose = () => {
        clearTimeout(timer);
        clearInterval(this.pinger);
        if (!this.id) reject(new Error('Der Server ist nicht erreichbar.'));
        else this.onClose?.();
      };
    });
  }

  private startPings() {
    const ping = () => this.send({ type: 'ping', t: performance.now() });
    // a few at once for a good first estimate of the clock
    for (let i = 0; i < 5; i++) setTimeout(ping, i * 120);
    this.pinger = window.setInterval(ping, NET.pingMs);
  }

  /** Listens to all messages; returns the function that stops it. */
  on(h: Handler) {
    this.handlers.add(h);
    return () => void this.handlers.delete(h);
  }

  send(msg: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  close() {
    this.onClose = null;
    clearInterval(this.pinger);
    this.handlers.clear();
    this.ws?.close();
  }
}
