/**
 * Fixed places for gamepads. The browser only gives a list of what is connected right now: when the first pad
 * falls asleep or loses its radio link for a moment, the others would move up and steer the wrong skier.
 * Here a pad keeps its place until the page is closed; a place whose pad is gone stays empty until the pad
 * (or a replacement) comes back. Pure, no DOM, so it can be tested in Node.
 */
export interface PadInfo {
  id: string;
  /** place in the list of the browser; may be another one after reconnecting */
  index: number;
}

export class PadSlots {
  private readonly slots: { id: string; index: number; here: boolean }[] = [];

  /** The connected pads at their places, null where one is missing. */
  update<P extends PadInfo>(pads: readonly P[]): (P | null)[] {
    const out: (P | null)[] = this.slots.map((s) => pads.find((p) => p.index === s.index && p.id === s.id && s.here) ?? null);
    this.slots.forEach((s, i) => (s.here = out[i] !== null));
    const fresh = pads.filter((p) => !out.includes(p));
    const take = (p: P, i: number) => {
      this.slots[i] = { id: p.id, index: p.index, here: true };
      out[i] = p;
    };
    // first everybody back to the place of his own kind, then replacements, then new places
    const rest = fresh.filter((p) => {
      const i = this.slots.findIndex((s) => !s.here && s.id === p.id);
      if (i >= 0) take(p, i);
      return i < 0;
    });
    for (const p of rest) {
      const i = this.slots.findIndex((s) => !s.here);
      take(p, i < 0 ? this.slots.length : i);
    }
    return out;
  }
}
