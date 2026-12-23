import { createServer, type Server } from 'node:http';
import type { NetworkInterfaceInfo } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { lanAddress, listen } from './lan';

const v4 = (address: string, internal = false) => ({ address, internal, family: 'IPv4' }) as NetworkInterfaceInfo;

describe('address for the other devices', () => {
  it('prefers the real network adapter', () => {
    expect(lanAddress({ lo: [v4('127.0.0.1', true)], 'vEthernet (WSL)': [v4('172.20.0.1')], 'WLAN': [v4('192.168.1.20')] })).toBe('192.168.1.20');
  });
  it('takes a virtual one if there is nothing else', () => {
    expect(lanAddress({ docker0: [v4('172.17.0.1')] })).toBe('172.17.0.1');
  });
  it('knows when there is no network', () => {
    expect(lanAddress({ lo: [v4('127.0.0.1', true)], Ethernet: [v4('169.254.3.4')] })).toBeNull();
  });
});

describe('port of the app', () => {
  const open: Server[] = [];
  const server = () => {
    const s = createServer();
    open.push(s);
    return s;
  };
  afterEach(() => open.splice(0).forEach((s) => s.close()));

  it('moves on to a following port if the usual one is taken', async () => {
    const taken = await listen(server(), 0, '127.0.0.1');
    const port = await listen(server(), taken, '127.0.0.1');
    expect(port).not.toBe(taken);
    // normally one of the next ones; any free port only if all of them are taken
    expect(port).toBeGreaterThan(0);
  });
  it('reports other errors', async () => {
    await expect(listen(server(), 18099, '203.0.113.1')).rejects.toThrow();
  });
});
