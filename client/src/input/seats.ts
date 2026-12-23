import type { DeviceSlot } from './input';

/**
 * Seats of the local lobby (concept 5.4): every device that presses its button gets the next free seat
 * (colour, name, figure). Pure data, no DOM, so it can be tested in Node.
 */
export type Device = { kind: 'keys'; index: number } | { kind: 'pad'; index: number } | { kind: 'touch' };

export const MAX_SEATS = 4;

export const sameDevice = (a: Device, b: Device) =>
  a.kind === b.kind && (a.kind === 'touch' || a.index === (b as { index: number }).index);

/** Label of a device for the lobby cards. */
export function deviceLabel(d: Device, padName = 'Gamepad') {
  if (d.kind === 'touch') return 'Touch';
  if (d.kind === 'keys') return d.index === 0 ? 'Tastatur rechts (Pfeile)' : 'Tastatur links (WASD)';
  return `${padName} ${d.index + 1}`;
}

export class Seats {
  /** seat index → device (null = free); the seat decides colour and name */
  readonly seats: (Device | null)[] = Array(MAX_SEATS).fill(null);

  get count() {
    return this.seats.filter(Boolean).length;
  }

  indexOf(d: Device) {
    return this.seats.findIndex((s) => s !== null && sameDevice(s, d));
  }

  /** Takes the first free seat; returns the seat, or −1 if the device sits already or all seats are taken. */
  join(d: Device) {
    if (this.indexOf(d) >= 0) return -1;
    const free = this.seats.indexOf(null);
    if (free < 0) return -1;
    this.seats[free] = d;
    return free;
  }

  /** Frees the seat of a device; returns the seat or −1. */
  leave(d: Device) {
    const i = this.indexOf(d);
    if (i >= 0) this.seats[i] = null;
    return i;
  }

  /** The keyboard player who joined last (Backspace lets him leave). */
  lastKeyboard(): Device | null {
    for (let i = MAX_SEATS - 1; i >= 0; i--) if (this.seats[i]?.kind === 'keys') return this.seats[i];
    return null;
  }

  /**
   * The players for a game, in seat order without gaps. A single player may use every device at once
   * (both sides of the keyboard, the first gamepad, touch); in splitscreen each player has exactly the device he joined with.
   */
  players(): { seat: number; slot: DeviceSlot }[] {
    const taken = this.seats.map((d, seat) => ({ d, seat })).filter((x): x is { d: Device; seat: number } => x.d !== null);
    if (taken.length === 1) {
      const d = taken[0].d;
      return [{ seat: taken[0].seat, slot: { keys: d.kind === 'keys' ? d.index : 0, allKeys: true, pad: d.kind === 'pad' ? d.index : 0, touch: true } }];
    }
    return taken.map(({ d, seat }) => ({
      seat,
      slot: { keys: d.kind === 'keys' ? d.index : null, pad: d.kind === 'pad' ? d.index : null, touch: d.kind === 'touch' },
    }));
  }
}
