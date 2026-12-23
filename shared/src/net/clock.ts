/**
 * Clock of the server as seen by a client (concept 6.2, like NTP): every ping gives a sample, the ones
 * with the shortest round trip are the most exact.
 */
export class ClockSync {
  private samples: { rtt: number; offset: number }[] = [];
  /** server time − local time (ms) */
  offset = 0;
  /** shortest recent round trip (ms) */
  rtt = 0;

  /** `sent` and `received` in local time, `server` = server time in the answer (ms). */
  add(sent: number, server: number, received: number) {
    const rtt = Math.max(0, received - sent);
    this.samples.push({ rtt, offset: server + rtt / 2 - received });
    if (this.samples.length > 12) this.samples.shift();
    const best = this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    this.offset = best.offset;
    this.rtt = best.rtt;
  }

  get count() {
    return this.samples.length;
  }

  /** Server time at a local time (ms). */
  at(local: number) {
    return local + this.offset;
  }
}
