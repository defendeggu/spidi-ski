/** "192.168.1.20:8092" or "http://server/": origin of the server, null if it is no usable address. Without a port the game's own one. */
export function parseServerAddress(text: string, defaultPort: number): string | null {
  const m = /^(?:(https?):\/\/)?([a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?)(?::(\d{1,5}))?\/?$/i.exec(text.trim());
  if (!m) return null;
  const port = m[3] ? Number(m[3]) : null;
  if (port !== null && (port < 1 || port > 65535)) return null;
  // a complete address without a port means the usual one of http / https (reverse proxy)
  const suffix = port !== null ? `:${port}` : m[1] ? '' : `:${defaultPort}`;
  try {
    return new URL(`${m[1]?.toLowerCase() ?? 'http'}://${m[2]}${suffix}`).origin;
  } catch {
    return null;
  }
}
