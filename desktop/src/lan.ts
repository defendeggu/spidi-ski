import type { Server } from 'node:http';
import type { NetworkInterfaceInfo } from 'node:os';

/** How many ports after the usual one are tried before any free one is taken. */
const NEXT_PORTS = 10;
/** Adapters of virtual machines, containers and VPNs: other devices at home cannot reach them. */
const VIRTUAL = /vethernet|virtualbox|vmware|hyper-v|wsl|docker|^br-|^veth|tailscale|zerotier|vpn|^tun|^tap/i;

/** IPv4 address in the home network (for the hint in the network lobby), or null without a network. */
export function lanAddress(adapters: NodeJS.Dict<NetworkInterfaceInfo[]>): string | null {
  const found = Object.entries(adapters).flatMap(([name, list]) =>
    (list ?? []).filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')).map((i) => ({ name, address: i.address })));
  return (found.find((f) => !VIRTUAL.test(f.name)) ?? found[0])?.address ?? null;
}

/**
 * Listens on the usual port, or on the next free one if it is taken (e.g. by the Docker container).
 * Always in the same order: the browser storage with names and settings belongs to the port.
 */
export function listen(server: Server, port: number, host = '0.0.0.0'): Promise<number> {
  const attempts = [...Array.from({ length: NEXT_PORTS + 1 }, (_, i) => port + i), 0];
  return new Promise((resolve, reject) => {
    const next = () => server.listen(attempts.shift(), host);
    const onError = (err: NodeJS.ErrnoException) => {
      // EACCES: Windows reserves port ranges for Hyper-V
      if ((err.code === 'EADDRINUSE' || err.code === 'EACCES') && attempts.length) return void next();
      reject(err);
    };
    server.on('error', onError);
    server.once('listening', () => {
      server.off('error', onError);
      resolve((server.address() as { port: number }).port);
    });
    next();
  });
}
