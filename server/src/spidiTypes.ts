/**
 * Types of the Spidi Hub for the servers and browsers of the Spidi games (docs/KONZEPT.md, chapter 12).
 * Lives in spidi-kit/link and is copied into the games: change it there, not in the copy.
 */

// ---- interface v1 (only ever extended; unknown fields are ignored on both sides)

/** A profile of the game with its figures. They hold the state, never a difference, and only grow. */
export interface ProfileReport {
  id: string;
  name: string;
  facts: Record<string, number>;
}

/** What a player has earned in this game, and for what. */
export interface EarnedItem {
  item: string;
  /** title of the rule, e.g. "Drei Landungen" */
  title: string;
  /** games in which it was earned */
  from: string[];
}

/** Something this game offers that is still to be earned. */
export interface OpenItem extends EarnedItem {
  /** one entry per condition */
  steps: { value: number; min: number }[];
}

export interface LinkedPlayer {
  id: string;
  name: string;
  color: string;
  /** ids of the profiles in this game */
  profiles: string[];
  items: EarnedItem[];
  open: OpenItem[];
}

export interface PlayersAnswer {
  players: LinkedPlayer[];
}

// ---- what the browser gets

/** Answer of GET /api/spidi. */
export type SpidiState = { on: false } | { on: true; players: LinkedPlayer[]; /** chosen extra per profile and slot */ looks: Looks };
export type Looks = Record<string, Record<string, string>>;
