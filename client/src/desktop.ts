/** Set by the Windows app (desktop/src/preload.ts), missing in the browser. */
interface DesktopBridge {
  lanHost(): string | null;
}

/** Windows app: address the other devices open; null in the browser or without a network. */
export const desktopHost = () => (window as { spidiDesktop?: DesktopBridge }).spidiDesktop?.lanHost() ?? null;
