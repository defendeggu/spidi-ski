import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { DEFAULT_PORT } from '@spidi-ski/shared';
import { createApp } from './app';

const PORT = Number(process.env.PORT) || DEFAULT_PORT;
const { server, api } = createApp({
  staticDir: resolve(process.env.STATIC_DIR ?? join(process.cwd(), 'client/dist')),
  dataDir: resolve(process.env.DATA_DIR ?? join(process.cwd(), 'data')),
  profiles: process.env.PROFILES !== 'off',
  trustProxy: (process.env.TRUST_PROXY ?? '').split(',').map((x) => x.trim()).filter(Boolean),
  update: { password: process.env.UPDATE_PASSWORD, statusDir: process.env.UPDATE_DIR },
});

// pending changes must not get lost when the container stops
for (const sig of ['SIGTERM', 'SIGINT'] as const)
  process.on(sig, () => {
    api.flushSync();
    process.exit(0);
  });

server.listen(PORT, () => {
  console.log(`Spidi Ski Server läuft auf Port ${PORT}`);
  if (process.env.IN_DOCKER) {
    console.log('  im LAN: http://<IP-dieses-Rechners>:<veröffentlichter Port>');
    return;
  }
  for (const list of Object.values(networkInterfaces()))
    for (const i of list ?? []) if (i.family === 'IPv4' && !i.internal) console.log(`  im LAN: http://${i.address}:${PORT}`);
});
