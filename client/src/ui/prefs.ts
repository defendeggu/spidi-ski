/** graphics: 'auto' = low on phones and tablets, medium elsewhere (concept 7.4) */
export type GraphicsLevel = 'auto' | 'high' | 'medium' | 'low';

export type CameraMode = 'chase' | 'helmet';

export interface Prefs {
  name: string;
  graphics: GraphicsLevel;
  /** gamepad stick dead zone (0..0.5) */
  deadZone: number;
  camera: CameraMode;
}

const KEY = 'spidi-ski-prefs';

export const DEFAULT_PREFS: Readonly<Prefs> = Object.freeze({ name: 'Spieler 1', graphics: 'auto', deadZone: 0.15, camera: 'chase' });

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    /* storage unavailable */
  }
  return { ...DEFAULT_PREFS };
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}
