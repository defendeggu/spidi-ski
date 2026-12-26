/** Set by the Windows app (desktop/src/preload.ts), missing in the browser. */
interface DesktopBridge {
  lanHost(): string | null;
  /** loads and starts the installer of the newest version; resolves to an error text or null (the app closes itself) */
  update(onProgress: (share: number) => void): Promise<string | null>;
}

const bridge = () => (window as { spidiDesktop?: DesktopBridge }).spidiDesktop;

/** Windows app: address the other devices open; null in the browser or without a network. */
export const desktopHost = () => bridge()?.lanHost() ?? null;

/** Windows app: installs the newest version; null in the browser. */
export const desktopUpdate = () => bridge()?.update ?? null;
