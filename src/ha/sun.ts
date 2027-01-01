/* One sun for all cards. It writes the light into a stylesheet that every card shares. */
import { light, lightHour } from "../kit/light";
import type { Hass } from "./types";

export const lightSheet = new CSSStyleSheet();
/** Tells cards that a new minute has started. */
export const minute = new EventTarget();
let hass: Hass | undefined;
let shown = "";
let dark = false;
export const isDark = () => dark;

const hour = (d: Date) => d.getHours() + d.getMinutes() / 60;
export function shine() {
  const s = hass?.states["sun.sun"]?.attributes;
  const at = (v: unknown, or: number) => {
    const d = new Date(String(v));
    return v && !isNaN(+d) ? hour(d) : or;
  };
  const t = lightHour(hour(new Date()), at(s?.next_rising, 6), at(s?.next_setting, 20)).toFixed(1);
  if (t === shown) return;
  shown = t;
  const l = light(+t);
  dark = l.dark;
  lightSheet.replaceSync(
    `:host{color-scheme:${dark ? "dark" : "light"};${Object.entries(l.vars)
      .map(([k, v]) => `--${k}:${v}`)
      .join(";")}}`,
  );
}
export function follow(h: Hass) {
  const before = hass?.states["sun.sun"];
  hass = h;
  if (before !== h.states["sun.sun"] || !shown) shine();
}
const tick = () => {
  setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20);
  shine();
  minute.dispatchEvent(new Event("tick"));
};
setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20);
/* A tablet that slept wakes up with an old time. */
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  shine();
  minute.dispatchEvent(new Event("tick"));
});
shine();
