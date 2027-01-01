/* Which scene fits the hour, and how much of it is still to do. */
import { blindOf, NEAR, reach } from "./blind";
import { away, free, type Hass } from "./types";

export interface Moment {
  name: string;
  icon?: string;
  /** 06:30, sunrise, sunset, or sunset-01:00. Without both the moment is never offered by itself. */
  from?: string;
  to?: string;
  blinds?: string[];
  /** Where the blinds go: 100 is open. */
  position?: number;
  /** A script or scene to start. */
  entity?: string;
  /** What the dark key says, for example Good night. */
  label?: string;
  /** Helpers (input_boolean) that say what the script does. */
  choices?: { entity: string; name?: string }[];
}
const DAY = 24 * 60;
/** Longer than any night between two moments. */
const LONGEST = 20 * 60;
const TIME = /^(?:(sunrise|sunset)(?:\s*([+-])\s*(\d{1,2}):(\d{2}))?|(\d{1,2}):(\d{2})(?::\d{2})?)$/;

/** Minutes after midnight. NaN when the words are not understood. */
export function minuteOf(s: string, sun: { rise: number; set: number } = { rise: 360, set: 1200 }): number {
  const m = TIME.exec(String(s).trim());
  if (!m) return NaN;
  if (!m[1]) return +m[5]! * 60 + +m[6]!;
  const by = m[2] ? (+m[3]! * 60 + +m[4]!) * (m[2] == "-" ? -1 : 1) : 0;
  return ((((m[1] == "sunrise" ? sun.rise : sun.set) + by) % DAY) + DAY) % DAY;
}
export function sunOf(h?: Hass) {
  const a = h?.states["sun.sun"]?.attributes;
  const at = (v: unknown, or: number) => {
    const d = new Date(String(v));
    return v && !isNaN(+d) ? d.getHours() * 60 + d.getMinutes() : or;
  };
  return { rise: at(a?.next_rising, 360), set: at(a?.next_setting, 1200) };
}
/** The moment that fits now. A time span may cross midnight. The first one wins. */
export function momentAt<M extends Pick<Moment, "from" | "to">>(list: M[], now: Date, sun = sunOf()): M | undefined {
  const n = now.getHours() * 60 + now.getMinutes();
  return list.find((m) => {
    if (!m.from || !m.to) return false;
    const a = minuteOf(m.from, sun);
    const b = minuteOf(m.to, sun);
    if (a <= b) return n >= a && n < b;
    /* sunrise to 08:00 turns around when the sun rises later. Then there is no such time today. */
    const moves = [m.from, m.to].some((t) => t.startsWith("sun"));
    return moves && DAY - a + b > LONGEST ? false : n >= a || n < b;
  });
}
/** Blinds of a moment that are neither there nor on their way. */
export const blindsLeft = (h: Hass, m: Moment) =>
  (m.blinds ?? []).filter((id) => {
    if (away(h.states[id]) || !free(h, id)) return false;
    const b = blindOf(h, id);
    return b.unsure || b.fail || Math.abs(b.goal - reach(h.states[id], m.position ?? 0)) > NEAR;
  });
