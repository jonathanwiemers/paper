import type { Hass } from "./types";
import type { Say } from "../kit/words";

export const langOf = (h?: Hass) => h?.locale?.language || h?.language || navigator.language || "en";
const clock = (h?: Hass): Intl.DateTimeFormatOptions => {
  const f = h?.locale?.time_format;
  return {
    hour: "numeric",
    minute: "2-digit",
    ...(f == "12" ? { hour12: true } : f == "24" ? { hourCycle: "h23" } : {}),
  };
};
/** 09:30 or 9:30 pm, as the person set it in Home Assistant. */
export const timeOf = (d: Date, h?: Hass, half = true) => {
  const parts = new Intl.DateTimeFormat(langOf(h), clock(h)).formatToParts(d);
  const is12 = parts.some((p) => p.type == "dayPeriod");
  const s = parts
    .map((p) =>
      p.type == "dayPeriod"
        ? half
          ? p.value.toLowerCase()
          : ""
        : p.type == "hour" && !is12
          ? p.value.padStart(2, "0")
          : p.value,
    )
    .join("")
    .trim();
  return s.replace(/\s/g, "\u00a0");
};
export const sameDay = (a: Date, b: Date) => a.toDateString() == b.toDateString();
/** 14:05 today, 3. Jan. on any other day. */
export const momentOf = (d: Date, h?: Hass) =>
  sameDay(d, new Date()) ? timeOf(d, h) : d.toLocaleDateString(langOf(h), { day: "numeric", month: "short" });
/** Battery level with the days left, when both are known. */
export const batteryText = (say: Say, level: number | null, days: number | null) =>
  [
    level == null ? "" : say("battery", { n: Math.round(level) }),
    days == null || days < 0 ? "" : Math.round(days) == 1 ? say("dayLeft") : say("daysLeft", { n: Math.round(days) }),
  ]
    .filter(Boolean)
    .join(", ");
