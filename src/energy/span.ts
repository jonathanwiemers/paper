/* Periods: today, and the last 7 days, 30 days and 12 months. Cards of one home follow the same choice. */
import { complete, dayFrom, floor, ledger, sum, type Flow, type Ledger, type Row, type Source } from "./data";
import type { Hass } from "../ha/types";
import type { Say } from "../kit/words";
import type { Frame } from "./view";

export const SPANS = ["day", "week", "month", "year"] as const;
export type Span = (typeof SPANS)[number];

/** The chosen period, and the bar somebody reads right now. */
export class Choice extends EventTarget {
  span: Span = "day";
  at: number | null = null;
  set(c: { span?: Span; at?: number | null }) {
    const span = c.span ?? this.span;
    const at = c.span ? null : (c.at ?? null);
    if (span == this.span && at == this.at) return;
    this.span = span;
    this.at = at;
    this.dispatchEvent(new Event("change"));
  }
}
const choices = new Map<string, Choice>();
export const choiceOf = (s: Source) => {
  const key = JSON.stringify(s);
  return choices.get(key) ?? choices.set(key, new Choice()).get(key)!;
};

export interface Bars {
  rows: (Row | null)[];
  sum: Flow;
  title: string;
  label(i: number): string;
  name(i: number): string;
  /** The same hours or days, one period earlier. */
  before?: { rows: (Row | null)[]; name: string };
}
/* Every card takes the same hours and the same days, so that Home Assistant is asked once. */
export const hoursOf = (h: Hass, s: Source, fresh: boolean, now = new Date()) =>
  ledger(h, s, "hour", dayFrom(now, -7), fresh);
export const daysOf = (h: Hass, s: Source, fresh: boolean, now = new Date()) =>
  ledger(h, s, "day", dayFrom(now, -60), fresh);
const LENGTH = { day: 24, week: 7, month: 30, year: 12 };
export const load = (h: Hass, s: Source, span: Span, fresh: boolean, now = new Date()): Promise<Ledger> => {
  if (span == "day") return hoursOf(h, s, fresh, now);
  if (span != "year") return daysOf(h, s, fresh, now);
  return ledger(h, s, "month", new Date(now.getFullYear(), now.getMonth() - 11, 1), fresh);
};
export function bars(l: Ledger, s: Source, h: Hass | undefined, span: Span, say: Say, lang: string, now = new Date()) {
  const got = complete(l, s, h, +now);
  const at = new Map(got.map((r) => [r.start, r]));
  const d = (t: Date | number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString(lang, o);
  const n = LENGTH[span];
  const slots = (shift: number): number[] =>
    Array.from({ length: n }, (_, i) =>
      span == "year" ? +new Date(now.getFullYear(), now.getMonth() - n + 1 + i, 1) : +dayFrom(now, i - n + 1 - shift),
    );
  const hours = (day: Date) => dayHours(got, day);
  let when = slots(0);
  let rows = span == "day" ? hours(dayFrom(now)) : when.map((t) => at.get(t) ?? null);
  if (span == "year") {
    /* A system that is younger than a year starts with its first month. */
    const first = Math.max(
      0,
      rows.findIndex((r) => r),
    );
    when = when.slice(first);
    rows = rows.slice(first);
  }
  const before =
    span == "day"
      ? { rows: hours(dayFrom(now, -1)), name: say("yesterday") }
      : span == "week"
        ? { rows: slots(7).map((t) => at.get(t) ?? null), name: say("weekBefore") }
        : undefined;
  return {
    rows,
    sum: sum(rows),
    title: say(({ day: "today", week: "last7", month: "last30", year: "last12" } as const)[span]),
    label: (i) =>
      span == "day"
        ? i % 3
          ? ""
          : String(i)
        : span == "week"
          ? d(when[i]!, { weekday: "short" })
          : span == "month"
            ? (n - 1 - i) % 5
              ? ""
              : d(when[i]!, { day: "numeric" })
            : d(when[i]!, { month: "short" }),
    name: (i) =>
      span == "day"
        ? hourName(say, i)
        : span == "year"
          ? d(when[i]!, { month: "long", year: "numeric" })
          : d(when[i]!, { weekday: "long", day: "numeric", month: "long" }),
    before: before?.rows.some((r) => r) ? before : undefined,
  } satisfies Bars as Bars;
}
export const hourName = (say: Say, i: number) => say("hourSpan", { a: i, b: i + 1 });

/** What cards with a period share: the numbers of each period, and the choice. */
const FRESH = 5 * 60_000;
export function periods(f: Frame) {
  const choice = choiceOf(f.source);
  const data = new Map<Span, { l: Ledger; at: number }>();
  let seen = choice.span;
  let busy = true;
  const changed = () => {
    const s = choice.span;
    if (s != seen) {
      seen = s;
      /* A period that was looked at some time ago would show old numbers as those of today. */
      const old = data.get(s);
      if (old && Date.now() - old.at > FRESH) data.delete(s);
      if (!data.has(s)) {
        busy = true;
        f.reload();
      }
    }
    f.redraw();
  };
  return {
    choice,
    now() {
      const l = data.get(choice.span)?.l;
      return l && bars(l, f.source, f.hass, choice.span, f.say, f.lang);
    },
    /** Also when the first request failed. */
    empty: () => !busy && !data.get(choice.span)?.l.rows.length,
    async load(fresh: boolean) {
      const s = choice.span;
      seen = s;
      try {
        data.set(s, { l: await load(f.hass, f.source, s, fresh), at: Date.now() });
      } finally {
        busy = s != choice.span;
      }
    },
    start: () => choice.addEventListener("change", changed),
    stop() {
      choice.removeEventListener("change", changed);
      choice.set({ at: null });
    },
  };
}
/** The hours of one day. The hour that comes twice when summer time ends is one hour here. */
export function dayHours(rows: Row[], day: Date): (Row | null)[] {
  const out: (Row | null)[] = Array(24).fill(null);
  for (const r of rows) {
    if (floor(r.start, "day") != +day) continue;
    const h = new Date(r.start).getHours();
    out[h] = out[h] ? { ...sum([out[h], r]), start: out[h].start } : r;
  }
  return out;
}
