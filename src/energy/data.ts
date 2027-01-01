/* Numbers of energy, from the long-term statistics of Home Assistant. Energy is in kWh and power in kW, whatever the sensor says. */
import { num, type Hass } from "../ha/types";

/** The sensors of a home. Everything is optional; what is missing is left out of the cards. */
export interface Source {
  /** Power now. */
  home?: string;
  solar?: string;
  battery?: string;
  grid?: string;
  /** Set when your sensor counts the other way round. */
  battery_charging?: "positive" | "negative";
  grid_import?: "positive" | "negative";
  /** Meters that only count up. */
  home_energy?: string;
  solar_energy?: string;
  import_energy?: string;
  export_energy?: string;
  charge_energy?: string;
  discharge_energy?: string;
  battery_level?: string;
  /** Size of the battery in kWh, and the percentage it keeps. */
  capacity?: string | number;
  reserve?: string | number;
  /** Price of a kWh from the grid. */
  price?: string | number;
}
/** What was made, fed in, bought, used, charged and given back. */
export interface Flow {
  pv: number;
  out: number;
  buy: number;
  load: number;
  ch: number;
  dis: number;
}
export interface Row extends Flow {
  start: number;
}
export type Period = "5minute" | "hour" | "day" | "week" | "month";
interface Stat {
  start: number;
  end?: number;
  change?: number | null;
  state?: number | null;
  mean?: number | null;
  max?: number | null;
}
type Stats = Record<string, Stat[] | undefined>;

const METERS = {
  pv: "solar_energy",
  out: "export_energy",
  buy: "import_energy",
  load: "home_energy",
  ch: "charge_energy",
  dis: "discharge_energy",
} as const;
type Key = keyof typeof METERS;
const KEYS = Object.keys(METERS) as Key[];
export const meters = (s: Source) => KEYS.map((k) => s[METERS[k]]);

const FACTOR: Record<string, number> = { Wh: 1e-3, MWh: 1e3, GWh: 1e6, W: 1e-3, MW: 1e3, GW: 1e6 };
/** The value of a power or energy sensor in kW or kWh. */
export const kilo = (h: Hass | undefined, id?: string): number | null => {
  const e = id ? h?.states[id] : undefined;
  const v = num(e);
  return v == null ? null : v * (FACTOR[String(e!.attributes.unit_of_measurement)] ?? 1);
};
/** A number from the configuration, or the value of an entity. */
export const amount = (h: Hass | undefined, v?: string | number): number | null =>
  typeof v == "number" ? v : v == null ? null : kilo(h, v);

/** Power now. null when the home says nothing about it. */
export function powerNow(h: Hass | undefined, s: Source): Flow | null {
  const signed = (id?: string, turn?: string) => (kilo(h, id) ?? 0) * (turn == "negative" ? -1 : 1);
  const bat = signed(s.battery, s.battery_charging);
  const pv = Math.max(0, signed(s.solar));
  const home = kilo(h, s.home);
  /* Without a sensor for the grid, it gives what nothing else does. */
  const grid = kilo(h, s.grid) == null && home != null ? home + bat - pv : signed(s.grid, s.grid_import);
  if (home == null && kilo(h, s.grid) == null) return null;
  return {
    pv,
    out: Math.max(0, -grid),
    buy: Math.max(0, grid),
    load: Math.max(0, home ?? pv + grid - bat),
    ch: Math.max(0, bat),
    dis: Math.max(0, -bat),
  };
}

/* Cards that need the same numbers share one request. */
const LIFE = 4 * 60_000;
const known = new WeakMap<object, Map<string, { at: number; p: Promise<Stats> }>>();
function ask(h: Hass, ids: string[], period: Period, from: Date, types: string[], fresh: boolean): Promise<Stats> {
  const msg = {
    type: "recorder/statistics_during_period",
    start_time: from.toISOString(),
    statistic_ids: ids,
    period,
    types,
    units: { energy: "kWh", power: "kW" },
  };
  if (!ids.length) return Promise.resolve({});
  const all = known.get(h.connection) ?? known.set(h.connection, new Map()).get(h.connection)!;
  const key = JSON.stringify(msg);
  const now = Date.now();
  for (const [k, v] of all) if (now - v.at > LIFE) all.delete(k);
  const old = all.get(key);
  /* After a lost connection every card asks for fresh numbers at once. */
  if (old && (!fresh || now - old.at < 5000)) return old.p;
  const p = h.callWS<Stats>(msg);
  all.set(key, { at: now, p });
  p.catch(() => all.delete(key));
  return p;
}

export const floor = (t: number | Date, period: Period): number => {
  const d = new Date(t);
  if (period == "5minute") return Math.floor(+d / 3e5) * 3e5;
  d.setMinutes(0, 0, 0);
  if (period == "hour") return +d;
  d.setHours(0);
  if (period == "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (period == "month") d.setDate(1);
  return +d;
};
/** Midnight, n days before or after a day. */
export const dayFrom = (t: number | Date, n = 0) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
};

/** Days of Home Assistant start at its midnight, which is another hour for a browser in another time zone. */
const begin = (t: number, period: Period) =>
  period == "hour" || period == "5minute" ? +new Date(t) : floor(+new Date(t) + 12 * 36e5, period);

/** Meter changes per period, and where each meter stood at the end. */
export interface Ledger {
  period: Period;
  rows: Row[];
  /** The last known value of each meter, and the time up to which it is counted in rows. */
  last: Partial<Record<Key, { state: number; end: number }>>;
  has: Key[];
}
const empty = (start: number): Row => ({ start, pv: 0, out: 0, buy: 0, load: 0, ch: 0, dis: 0 });

export function toLedger(s: Source, stats: Stats, period: Period): Ledger {
  const rows = new Map<number, Row>();
  const last: Ledger["last"] = {};
  /* A meter without statistics counts as missing, so that the others can stand in for it. */
  const has = KEYS.filter((k) => stats[s[METERS[k]] ?? ""]?.length);
  for (const k of has) {
    for (const x of stats[s[METERS[k]]!] ?? []) {
      const start = begin(x.start, period);
      const r = rows.get(start) ?? rows.set(start, empty(start)).get(start)!;
      r[k] = Math.max(0, x.change ?? 0);
      if (x.state != null) last[k] = { state: x.state, end: x.end ? +new Date(x.end) : start };
    }
  }
  return { period, rows: [...rows.values()].sort((a, b) => a.start - b.start), last, has };
}
/** Adds what the meters counted since the last full hour, so that today is never an hour behind. */
export function complete(l: Ledger, s: Source, h: Hass | undefined, now = Date.now()): Row[] {
  const rows = new Map(l.rows.map((r) => [r.start, { ...r }]));
  if (rows.size)
    for (const k of l.has) {
      const before = l.last[k];
      const v = kilo(h, s[METERS[k]]);
      /* A meter that is now lower was reset or is broken. Home Assistant sorts that out within the hour. */
      if (!before || v == null || v < before.state) continue;
      /* Right after the full hour its statistics are not there yet. Then this belongs to that hour. */
      const late = before.end >= floor(now, "hour") - 36e5;
      const at = floor(late ? Math.min(before.end, now) : now, l.period);
      const r = rows.get(at) ?? rows.set(at, empty(at)).get(at)!;
      r[k] += v - before.state;
    }
  const out = [...rows.values()].sort((a, b) => a.start - b.start);
  /* A home without its own meter uses what came in and did not go out again. */
  if (!l.has.includes("load")) for (const r of out) r.load = Math.max(0, r.pv + r.buy + r.dis - r.out - r.ch);
  return out;
}
export const ledger = async (h: Hass, s: Source, period: Period, from: Date, fresh = false) =>
  toLedger(
    s,
    await ask(
      h,
      meters(s).filter((id) => id != null),
      period,
      from,
      ["change", "state"],
      fresh,
    ),
    period,
  );

/** Averages and highest values, by sensor. */
export const levels = async (h: Hass, ids: string[], period: Period, from: Date, fresh = false) => {
  const r = await ask(h, ids, period, from, ["mean", "max"], fresh);
  return ids.map((id) => (r[id] ?? []).map((x) => ({ ...x, start: begin(x.start, period) })));
};
export type Level = Awaited<ReturnType<typeof levels>>[number][number];

export const sum = (l: (Flow | null | undefined)[]): Flow =>
  l.reduce<Flow>(
    (a, r) => {
      if (r) for (const k of KEYS) a[k] += r[k];
      return a;
    },
    { pv: 0, out: 0, buy: 0, load: 0, ch: 0, dis: 0 },
  );
/** How much of the use did not come from the grid, in percent. */
export const own = (f: Flow) => (f.load > 0.005 ? Math.round(Math.min(1, Math.max(0, 1 - f.buy / f.load)) * 100) : 0);
/** What did not have to be bought. */
export const spared = (f: Flow) => Math.max(0, f.load - f.buy);
/** What went straight from the roof into the house. */
export const direct = (f: Flow) => Math.max(0, f.pv - f.out - f.ch);

/** Straight line through points: value = a + b * x. */
export function fit(p: [x: number, y: number][]): { a: number; b: number } | null {
  const n = p.length;
  const mx = p.reduce((s, q) => s + q[0], 0) / n;
  const my = p.reduce((s, q) => s + q[1], 0) / n;
  const d = p.reduce((s, q) => s + (q[0] - mx) ** 2, 0);
  if (n < 5 || d < 1) return null;
  const b = p.reduce((s, q) => s + (q[0] - mx) * (q[1] - my), 0) / d;
  return { a: my - b * mx, b };
}
/** A contract year: how much should be used after each of its days. Weights say how the use spreads over January to December. */
export function planOf(start: Date, max: number, weights?: number[]): number[] {
  const w = weights?.length == 12 && weights.some((v) => v > 0) ? weights : null;
  const end = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate());
  const days: number[] = [];
  for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1))
    days.push(w ? w[d.getMonth()]! / new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() : 1);
  const all = days.reduce((a, v) => a + v, 0);
  let n = 0;
  return [0, ...days.map((v) => (n += (v / all) * max))];
}
/** The first day of the running contract year, from a month and a day such as 11-04. */
export function yearStart(md: string, now = new Date()): Date {
  const [m, d] = md.split("-").slice(-2).map(Number);
  const s = new Date(now.getFullYear(), (m || 1) - 1, d || 1);
  return s > now ? new Date(now.getFullYear() - 1, (m || 1) - 1, d || 1) : s;
}
