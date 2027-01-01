import type { Entity } from "./types";

/** Minutes until a timer of Home Assistant ends, rounded up. null when it is not running. */
export function minutesLeft(e: Entity | undefined, now = Date.now()): number | null {
  if (e?.state != "active") return null;
  const end = Date.parse(e.attributes.finishes_at);
  return Number.isNaN(end) ? null : Math.max(1, Math.ceil((end - now) / 60_000));
}
