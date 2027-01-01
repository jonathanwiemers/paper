/* Views for any sensor: lines over today, rows, and one small number. */
import { html, put, raw, type Raw } from "../ha/html";
import { GONE, num, type Entity } from "../ha/types";
import { cl, nf } from "../kit/num";
import type { Word } from "../kit/words";
import {
  amount,
  complete,
  dayFrom,
  floor,
  kilo,
  ledger,
  levels,
  own,
  powerNow,
  sum,
  type Ledger,
  type Level,
  type Row,
} from "./data";
import { digits, f1, GRID, key, keys, level, soft, step, STORE, SUN, upTo, watts } from "./draw";
import { daylight } from "./now";
import { hoursOf } from "./span";
import { dayTicks, halfAt, halfName, halves, points } from "./sun";
import { named, wants, type Frame, type Kind, type Named, type View } from "./view";

const label1 = (f: Frame, e: Named) => e.name ?? String(f.hass.states[e.entity]?.attributes.friendly_name ?? e.entity);
/** A state in words, the way the person set it, else the way Home Assistant says it. */
const wordOf = (f: Frame, n: Named): string => {
  const all = [n.entity, ...(n.also ?? [])].map((id) => f.hass.states[id]).filter((e): e is Entity => !!e);
  const e = (n.also && all.find((x) => x.state != all[0]!.state)) || all[0];
  if (!e || e.state == "unavailable") return f.say("gone");
  if (n.text?.[e.state]) return n.text[e.state]!;
  if (GONE.has(e.state)) return f.say("unknown");
  const v = num(e);
  const unit = e.attributes.unit_of_measurement;
  if (v != null && unit) return `${v.toLocaleString(f.lang, { maximumFractionDigits: 2 })}\u00a0${unit}`;
  return f.hass.formatEntityState?.(e) ?? e.state;
};
/** The rows of a card, one line each. Holding one opens its details. */
export const rowsOf = (f: Frame) => {
  const list = (f.config.entities ?? []).map(named);
  return {
    uses: list.flatMap((e) => [e.entity, ...(e.also ?? [])]),
    rows: () =>
      html`${list.map(
        (e) =>
          html`<div class="line" data-entity="${e.entity}">
            <span class="n">${label1(f, e)}</span><span class="v right">${wordOf(f, e)}</span>
          </div>`,
      )}`,
  };
};

export const facts: Kind = {
  title: "condition",
  size: [2, 3],
  lacks: (c) => !c.entities?.length && "entities",
  make(f) {
    return {
      body: () => html`<div class="facts"></div>`,
      uses: () => rowsOf(f).uses,
      draw: () => put(f.$(".facts"), rowsOf(f).rows()),
    };
  },
};

const LEFT = 40;
const COLORS = ["--ink", STORE, SUN, GRID];
export const lines: Kind = {
  title: "course",
  size: [4, 3],
  lacks: (c) => !c.entities?.length && "entities with the same unit",
  make(f) {
    let data: Level[][] | null = null;
    const list = () => (f.config.entities ?? []).map(named).slice(0, COLORS.length);
    const own = () => String(f.hass.states[list()[0]!.entity]?.attributes.unit_of_measurement ?? "");
    /* Power and energy arrive in kW and kWh, whatever the sensor says. */
    const scaled = () => /^[kMG]?Wh?$/.test(own());
    const unit = () => (scaled() ? (own().endsWith("h") ? "kWh" : "kW") : own());
    const all = () =>
      (data ?? []).map((l, i) => {
        const r = halves(l, dayFrom(Date.now()));
        const now = new Date();
        const id = list()[i]!.entity;
        const v = scaled() ? kilo(f.hass, id) : num(f.hass.states[id]);
        if (v != null) r[now.getHours() * 2 + (now.getMinutes() < 30 ? 0 : 1)] = v;
        return r;
      });
    const shape = (h: number) => {
      const v = all()
        .flat()
        .filter((x) => x != null);
      const by = step(Math.max(...v) - Math.min(...v) || 1);
      const lo = Math.floor(Math.min(...v) / by) * by;
      const hi = Math.max(Math.ceil(Math.max(...v) / by) * by, lo + by);
      return { some: v.length > 0, by, lo, hi, y: (n: number) => h - 24 - ((n - lo) / (hi - lo)) * (h - 36) };
    };
    return {
      more: () => keys(...list().map((e, i) => key(COLORS[i]!, label1(f, e)))),
      uses: () => list().map((e) => e.entity),
      async load(fresh) {
        data = await levels(
          f.hass,
          list().map((e) => e.entity),
          "5minute",
          dayFrom(Date.now()),
          fresh,
        );
      },
      draw() {
        const p = f.plot();
        if (!p || !data) return;
        const { some, by, lo, hi, y } = shape(p.h);
        if (!some) return f.none();
        const u = unit().startsWith("°") ? "°" : "";
        put(
          p.svg,
          raw(
            upTo(hi, by, lo)
              .map((v) => level(p.w, y(v), nf(v, digits(by), f.lang) + u, LEFT))
              .join("") +
              all()
                .map((l, i) => {
                  const q = points(l, (n) => halfAt(n, p.w, LEFT), y);
                  return q.length > 1 ? `<path class="thread" d="${soft(q)}" stroke="var(${COLORS[i]})"/>` : "";
                })
                .join("") +
              dayTicks(p.w, p.h, LEFT),
          ),
        );
      },
      probe: {
        label: "course",
        count: () => (data ? all().reduce((a, l) => Math.max(a, l.findLastIndex((v) => v != null) + 1), 0) : 0),
        find: (x) => Math.floor(((x - LEFT) / ((f.plot()?.w ?? 1) - LEFT)) * 48),
        mark(i) {
          const p = f.plot();
          if (!p) return null;
          const { y } = shape(p.h);
          return {
            x: halfAt(i, p.w, LEFT),
            title: halfName(i, f.lang),
            rows: all().map((l, n) => ({
              name: label1(f, list()[n]!),
              value:
                l[i] == null ? "–" : unit() == "kW" ? watts(l[i], f.lang) : `${nf(l[i], 1, f.lang)}\u00a0${unit()}`,
              color: COLORS[n],
              y: l[i] == null ? undefined : y(l[i]),
            })),
          };
        },
      },
    };
  },
};

/* One small number with one small drawing, cut into the sheet. */
interface Small {
  v: string;
  unit?: string;
  note?: string;
  mini?: string;
}
const mini = (s: string, wide = false) =>
  `<svg class="tiny${wide ? " wide" : ""}" viewBox="0 0 ${wide ? 72 : 36} 36" aria-hidden="true">${s}</svg>`;
const ring = (k: number, c: string) =>
  mini(
    `<circle class="ray" cx="18" cy="18" r="14" stroke="var(--deep)" stroke-width="7"/><circle class="ray" cx="18" cy="18" r="14" stroke="var(${c})" stroke-width="5" pathLength="100" stroke-dasharray="${f1(cl(k, 0.1, 99.9))} 100" transform="rotate(-90 18 18)"/>`,
  );
const pair = (a: number, b: number, c: string) => {
  const m = Math.max(a, b, 1e-6);
  const one = (x: number, v: number, fill: string) =>
    `<rect x="${x}" width="10" rx="3" y="${f1(36 - Math.max(3, (v / m) * 34))}" height="${f1(Math.max(3, (v / m) * 34))}" fill="var(${fill})"/>`;
  return mini(one(6, a, "--deep") + one(20, b, c));
};
/** Eight bars for 24 hours. The one that is meant has colour and its true height. */
const spark = (l: number[], hit: number, c: string) => {
  const m = Math.max(...l, 1e-6);
  const g = Array.from({ length: Math.ceil(l.length / 3) }, (_, i) => l.slice(i * 3, i * 3 + 3));
  return mini(
    g
      .map((q, i) => {
        const me = Math.floor(hit / 3) == i;
        const h = Math.max(2, ((me ? l[hit]! : q.reduce((a, v) => a + v, 0) / q.length) / m) * 34);
        return `<rect x="${f1(i * 4.6)}" width="3.2" y="${f1(36 - h)}" height="${f1(h)}" rx="1" fill="var(${me ? c : "--deep"})"/>`;
      })
      .join(""),
  );
};
interface Number1 {
  title: Word;
  lacks?: Kind["lacks"];
  load?(f: Frame, fresh: boolean): Promise<unknown>;
  uses?(f: Frame): (string | undefined)[];
  show(f: Frame, data: any): Small;
}
const NONE: Small = { v: "–" };
const scaled = (f: Frame, v: number): Small =>
  v >= 1000 ? { v: nf(v / 1000, 1, f.lang), unit: "MWh" } : { v: nf(v, v >= 100 ? 0 : 1, f.lang), unit: "kWh" };
const last24 = (f: Frame, l: Ledger): Row[] => {
  const now = floor(Date.now(), "hour");
  return complete(l, f.source, f.hass).filter((r) => r.start < now && r.start >= now - 24 * 36e5);
};
/** Today so far against yesterday up to the same minute, in percent. */
const against = (f: Frame, l: Ledger, k: "buy" | "pv", c: string): Small => {
  const rows = complete(l, f.source, f.hass);
  const now = new Date();
  const day = +dayFrom(now);
  const was = +dayFrom(now, -1);
  const at = now.getHours();
  const a = rows.reduce((s, r) => {
    if (floor(r.start, "day") != was) return s;
    const h = new Date(r.start).getHours();
    return s + (h < at ? r[k] : h == at ? (r[k] * now.getMinutes()) / 60 : 0);
  }, 0);
  const b = sum(rows.filter((r) => r.start >= day))[k];
  if (a < 0.05) return NONE;
  const p = Math.round((b / a - 1) * 100);
  return { v: (p > 0 ? "+" : "") + nf(p, 0, f.lang), unit: "%", mini: pair(a, b, c) };
};
const hourly = (f: Frame, fresh: boolean) => hoursOf(f.hass, f.source, fresh);
const extreme = (f: Frame, l: Ledger, pick: (...v: number[]) => number, c: string): Small => {
  const v = last24(f, l).map((r) => r.load);
  if (v.length < 2) return NONE;
  const i = v.indexOf(pick(...v));
  const small = v[i]! < 0.995;
  return { v: nf(small ? v[i]! * 1000 : v[i]!, small ? 0 : 1, f.lang), unit: small ? "W" : "kW", mini: spark(v, i, c) };
};
export const figures: Record<string, Number1> = {
  own: {
    title: "vOwn",
    lacks: (_, s) => wants(s, "import_energy"),
    load: hourly,
    uses: (f) => [f.source.import_energy],
    show(f, l: Ledger) {
      if (!l.rows.length) return NONE;
      const v = own(sum(complete(l, f.source, f.hass).filter((r) => r.start >= +dayFrom(Date.now()))));
      return { v: String(v), unit: "%", mini: ring(v, SUN) };
    },
  },
  lasts: {
    title: "vLasts",
    lacks: (_, s) => wants(s, "battery_level", "capacity"),
    uses: (f) => [f.source.battery_level, f.source.home],
    show(f) {
      const soc = num(f.hass.states[f.source.battery_level!]);
      const cap = amount(f.hass, f.source.capacity);
      const load = powerNow(f.hass, f.source)?.load;
      if (soc == null || cap == null || !load) return NONE;
      const h = (Math.max(0, soc - (amount(f.hass, f.source.reserve) ?? 0)) / 100) * (cap / load);
      const bar = `<span class="slotv c"><i style="height:${f1(soc)}%"></i></span>`;
      return h < 0.1
        ? { v: f.say("empty"), mini: bar }
        : { v: nf(h, h < 10 ? 1 : 0, f.lang), unit: f.say("hoursShort"), mini: bar };
    },
  },
  base: {
    title: "vBase",
    lacks: (_, s) => wants(s, "import_energy"),
    load: hourly,
    show: (f, l: Ledger) => extreme(f, l, Math.min, "--ink"),
  },
  peak: {
    title: "vPeak",
    lacks: (_, s) => wants(s, "import_energy"),
    load: hourly,
    show: (f, l: Ledger) => extreme(f, l, Math.max, GRID),
  },
  grid_change: {
    title: "vGrid",
    lacks: (_, s) => wants(s, "import_energy"),
    load: hourly,
    uses: (f) => [f.source.import_energy],
    show: (f, l: Ledger) => against(f, l, "buy", GRID),
  },
  solar_change: {
    title: "vSolar",
    lacks: (_, s) => wants(s, "solar_energy"),
    load: hourly,
    uses: (f) => [f.source.solar_energy],
    show: (f, l: Ledger) => against(f, l, "pv", SUN),
  },
  daylight: {
    title: "vLight",
    uses: () => ["sun.sun"],
    show(f) {
      const [a, b] = daylight(f);
      const min = Math.round((b - a) * 60);
      const n = min / 60;
      return {
        v: `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`,
        mini: mini(
          `<path d="M2 32h68" stroke="var(--soft)" stroke-opacity=".5"/><path class="ray" d="M${f1(36 - n * 2)} 32A${f1(n * 2)} ${f1(8 + n * 1.3)} 0 0 1 ${f1(36 + n * 2)} 32" stroke="var(${SUN})" stroke-width="3"/>`,
          true,
        ),
      };
    },
  },
  best_day: {
    title: "vBest",
    lacks: (_, s) => wants(s, "solar_energy"),
    load: (f, fresh) =>
      ledger(f.hass, { solar_energy: f.source.solar_energy }, "day", dayFrom(Date.now(), -1100), fresh),
    show(f, l: Ledger) {
      const r = l.rows.reduce<Row | null>((a, x) => (x.pv > (a?.pv ?? 0) ? x : a), null);
      return r
        ? {
            v: nf(r.pv, r.pv >= 100 ? 0 : 1, f.lang),
            unit: "kWh",
            note: new Date(r.start).toLocaleDateString(f.lang, { day: "numeric", month: "long" }),
          }
        : NONE;
    },
  },
  top_power: {
    title: "vTop",
    lacks: (_, s) => wants(s, "solar"),
    load: async (f, fresh) =>
      (
        await levels(f.hass, [f.source.solar!], "month", new Date(floor(dayFrom(Date.now(), -1100), "month")), fresh)
      )[0],
    show(f, l: Level[]) {
      const r = l.reduce<Level | null>((a, x) => ((x.max ?? 0) > (a?.max ?? 0) ? x : a), null);
      return r
        ? {
            v: nf(r.max!, 1, f.lang),
            unit: "kW",
            note: new Date(r.start).toLocaleDateString(f.lang, { month: "long" }),
          }
        : NONE;
    },
  },
  cycles: {
    title: "vCycles",
    lacks: (_, s) => wants(s, "discharge_energy", "capacity"),
    uses: (f) => [f.source.discharge_energy],
    show(f) {
      const all = kilo(f.hass, f.source.discharge_energy);
      const cap = amount(f.hass, f.source.capacity);
      return all == null || !cap ? NONE : { v: nf(all / cap, 0, f.lang) };
    },
  },
  efficiency: {
    title: "vEff",
    lacks: (_, s) => wants(s, "charge_energy", "discharge_energy"),
    uses: (f) => [f.source.discharge_energy],
    show(f) {
      const i = kilo(f.hass, f.source.charge_energy);
      const o = kilo(f.hass, f.source.discharge_energy);
      return !i || o == null ? NONE : { v: nf(Math.min(100, (o / i) * 100), 1, f.lang), unit: "%" };
    },
  },
};
/** Any sensor. Energy is scaled to MWh, and a percentage gets a ring. */
const any: Number1 = {
  title: "condition",
  uses: (f) => [f.config.entity],
  show(f) {
    const e = f.hass.states[f.config.entity!];
    const v = num(e);
    if (v == null) return NONE;
    const unit = String(e!.attributes.unit_of_measurement ?? "");
    if (/^[kMG]?Wh$/.test(unit)) return scaled(f, kilo(f.hass, f.config.entity)!);
    return {
      v:
        f.config.digits == null
          ? v.toLocaleString(f.lang, { maximumFractionDigits: 2 })
          : nf(v, f.config.digits, f.lang),
      unit,
      mini: unit == "%" ? ring(v, STORE) : undefined,
    };
  },
};
export const figure: Kind = {
  title: "condition",
  size: [2, 1],
  lacks: (c, s) => {
    if (c.entity) return;
    const k = figures[c.value ?? ""];
    return k ? k.lacks?.(c, s) : `entity, or value as one of ${Object.keys(figures).join(", ")}`;
  },
  make(f): View {
    const k = f.config.entity ? any : figures[f.config.value!]!;
    let data: unknown;
    const name = () => f.config.name ?? (f.config.entity ? label1(f, { entity: f.config.entity }) : f.say(k.title));
    return {
      bare: true,
      body: () =>
        html`<div class="single">
          <div class="line"><span class="n"></span><span class="v right note1"></span></div>
          <div class="line"><strong class="fig"></strong><span class="right drawing"></span></div>
        </div>`,
      uses: () => k.uses?.(f) ?? [],
      load: k.load && (async (fresh) => void (data = await k.load!(f, fresh))),
      draw() {
        const s: Small = k.load && !data ? NONE : k.show(f, data);
        const note = f.config.note ?? s.note ?? "";
        put(f.$(".single .n"), html`${name()}`);
        put(f.$(".note1"), html`${note}`);
        f.$(".note1").hidden = !note;
        put(f.$(".single .fig"), html`${s.v}${s.unit ? html`<small>\u00a0${s.unit}</small>` : ""}` as Raw);
        put(f.$(".drawing"), raw(s.mini ?? ""));
      },
    };
  },
};
