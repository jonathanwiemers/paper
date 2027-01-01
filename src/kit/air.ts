/* Air: what a humidity means. These limits are the usual ones for living rooms. */
import { nf } from "./num";
import { words, type Say } from "./words";

export interface Limits {
  dry: number;
  damp: number;
  wet: number;
}
export type AirLevel = "dry" | "ok" | "damp" | "wet";
export const LIMITS: Limits = { dry: 30, damp: 60, wet: 70 };
export const air = (h: number, l: Limits = LIMITS): AirLevel =>
  h < l.dry ? "dry" : h < l.damp ? "ok" : h < l.wet ? "damp" : "wet";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
let count = 0;
/** The small climate tile. null means not known. */
export function airTile(
  name: string,
  t: number | null,
  h: number | null,
  o: { limits?: Limits; say?: Say; lang?: string; note?: string } = {},
) {
  const say = o.say ?? words();
  const y = 100 - (h ?? 0) * 0.82;
  const level = h == null ? "ok" : air(h, o.limits);
  const id = "paper-air" + count++;
  const f = t == null ? "" : `${nf(t, 1, o.lang)}<small>°</small>`;
  const v = h == null ? "" : Math.round(h) + "\u202f%";
  const label =
    o.note ??
    say("airLabel", {
      n: name,
      t: t == null ? "?" : nf(t, 1, o.lang),
      h: h == null ? "?" : Math.round(h),
      a: say(level),
    });
  const water =
    h == null
      ? ""
      : `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".2" stop-color="var(--wet)"/><stop offset="1" stop-color="var(--wet2)"/></linearGradient></defs><path d="M0 ${y + 2}C14 ${y - 4} 26 ${y + 4} 42 ${y}S72 ${y - 5} 84 ${y + 1}S96 ${y + 3} 100 ${y - 1}V110H0Z" fill="url(#${id})" opacity="${h >= (o.limits ?? LIMITS).damp ? 1 : 0.6}"/></svg>`;
  return `<div class="s damp air" data-air="${level}" role="group" aria-label="${esc(label)}">${water}<b class="n">${esc(name)}</b><div class="row"><strong class="fig">${f}</strong><span class="v">${v}</span></div></div>`;
}
