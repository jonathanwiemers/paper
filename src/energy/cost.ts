/* Views about money, and about what drives it. */
import { html, put, raw } from "../ha/html";
import { num } from "../ha/types";
import { nf } from "../kit/num";
import {
  amount,
  complete,
  dayFrom,
  fit,
  kilo,
  ledger,
  levels,
  planOf,
  spared,
  yearStart,
  type Ledger,
  type Level,
} from "./data";
import { bar, dash, digits, esc, f1, fade, GRID, key, kwh, label, level, money, step, SUN, upTo } from "./draw";
import { bars, choiceOf, daysOf, load, type Span } from "./span";
import { wants, type Frame, type Kind } from "./view";

const LEFT = 40;
const DAY = 864e5;
const currency = (f: Frame) => f.hass.config?.currency ?? "EUR";
const euro = (f: Frame, v: number) => money(v, f.lang, currency(f));
const sign = (f: Frame) =>
  new Intl.NumberFormat(f.lang, { style: "currency", currency: currency(f), currencyDisplay: "narrowSymbol" })
    .formatToParts(0)
    .find((p) => p.type == "currency")?.value ?? "";

export const cost: Kind = {
  title: "costs",
  size: [3, 4],
  lacks: (_, s) => wants(s, "import_energy", "price"),
  make(f) {
    const choice = choiceOf(f.source);
    const data = new Map<Span, Ledger>();
    const price = () => amount(f.hass, f.source.price) ?? 0;
    const now = () => {
      const l = data.get(choice.span);
      return l && bars(l, f.source, f.hass, choice.span, f.say, f.lang);
    };
    const changed = () => (data.has(choice.span) ? f.redraw() : f.reload());
    return {
      more: () =>
        html`<span class="right legend">${now()?.before ? key("--ink", now()!.before!.name) : ""}<span class="v">${f.say("perKwh", { n: euro(f, price()) })}</span></span>`,
      body: () =>
        html`<div class="line sums"><strong class="fig"></strong></div>
          <div class="plot"><svg></svg></div>`,
      uses: () => [f.source.import_energy, f.source.home_energy],
      async load(fresh) {
        const s = choice.span;
        data.set(s, await load(f.hass, f.source, s, fresh));
      },
      empty: () => data.get(choice.span)?.rows.length == 0,
      start: () => choice.addEventListener("change", changed),
      stop: () => choice.removeEventListener("change", changed),
      draw() {
        const b = now();
        const p = f.plot();
        if (!b || !p) return;
        const ct = price();
        const one = (c: string, v: number, n: string) =>
          html`<span class="sum">${dash(c)}<strong class="fig">${euro(f, v)}<small> ${n}</small></strong></span>`;
        put(
          f.$(".sums"),
          html`${one(GRID, b.sum.buy * ct, f.say("paid"))}${one(SUN, spared(b.sum) * ct, f.say("saved"))}`,
        );
        const n = b.rows.length;
        const zero = p.h - 24;
        const up = Math.max(
          0.05,
          ...b.rows.map((r) => (r ? (r.buy + spared(r)) * ct : 0)),
          ...(b.before?.rows ?? []).map((r) => (r?.buy ?? 0) * ct),
        );
        const k = (zero - 8) / up;
        const w = (p.w - LEFT) / n;
        const bw = Math.min(26, Math.max(w - 4, w * 0.66));
        const by = step(up);
        let g =
          `<defs>${fade("hs", `color-mix(in srgb, var(--sun), var(${SUN}) 45%)`, `var(${SUN})`, 0, zero)}</defs>` +
          label(LEFT - 8, zero + 4, sign(f), "end") +
          upTo(up, by)
            .map((v) => level(p.w, zero - v * k, nf(v, digits(by), f.lang), LEFT))
            .join("");
        b.rows.forEach((r, i) => {
          const x = LEFT + i * w + (w - bw) / 2;
          const pay = r ? r.buy * ct * k : 0;
          const save = r ? spared(r) * ct * k : 0;
          g += `<g opacity="${choice.at != null && choice.at != i ? 0.45 : 1}">`;
          if (save > 2.5) {
            const gap = pay > 0.5 ? 2 : 0;
            if (gap)
              g += `<rect x="${f1(x)}" y="${f1(zero - pay)}" width="${f1(bw)}" height="${f1(pay)}" fill="var(${GRID})"/>`;
            g += bar(x, zero - pay - gap, bw, save - gap, "url(#hs)");
          } else g += bar(x, zero, bw, pay, `var(${GRID})`);
          g += "</g>";
          const o = b.before?.rows[i];
          if (o) g += `<path class="was" d="M${f1(LEFT + i * w + 1)} ${f1(zero - o.buy * ct * k)}h${f1(w - 2)}"/>`;
          g += label(LEFT + (i + 0.5) * w, p.h - 4, b.label(i), "middle", choice.at == i ? "" : "ax");
        });
        g += `<line class="ground" x1="${LEFT}" x2="${f1(p.w)}" y1="${f1(zero)}" y2="${f1(zero)}"/>`;
        put(p.svg, raw(g));
      },
      probe: {
        label: "costs",
        count: () => (now()?.rows ?? []).reduce((a, r, i) => (r ? i + 1 : a), 0),
        find: (x) => Math.floor(((x - LEFT) / ((f.plot()?.w ?? 1) - LEFT)) * (now()?.rows.length ?? 1)),
        mark(i) {
          const b = now();
          if (!b) return null;
          const r = b.rows[i];
          const o = b.before?.rows[i];
          return {
            x: LEFT + ((i + 0.5) * ((f.plot()?.w ?? 0) - LEFT)) / b.rows.length,
            title: b.name(i),
            rows: [
              { name: f.say("paid"), value: euro(f, (r?.buy ?? 0) * price()), color: GRID },
              { name: f.say("saved"), value: euro(f, r ? spared(r) * price() : 0), color: SUN },
              ...(o ? [{ name: b.before!.name, value: euro(f, o.buy * price()), color: "--ink" }] : []),
            ],
          };
        },
        change: (i) => choice.set({ at: i }),
      },
    };
  },
};

export const contract: Kind = {
  title: "budget",
  size: [3, 3],
  lacks: (c, s) =>
    !(c.contract?.used && c.contract.max != null && c.contract.start)
      ? "contract with used, max and start"
      : wants(s, "import_energy"),
  make(f) {
    let data: Ledger | null = null;
    const c = () => f.config.contract!;
    const start = () => yearStart(c().start);
    const course = () => {
      const used = kilo(f.hass, c().used);
      const max = amount(f.hass, c().max);
      if (!data || used == null || !max) return null;
      const from = +start();
      const w = c().weights;
      const weights = Array.isArray(w) ? w : w && f.hass.states[w.entity]?.attributes[w.attribute];
      const plan = planOf(start(), max, Array.isArray(weights) ? weights.map(Number) : undefined);
      const now = (Date.now() - from) / DAY;
      const rows = complete(data, f.source, f.hass).filter((r) => r.start >= from);
      const all = rows.reduce((a, r) => a + r.buy, 0);
      /* The meter of the contract decides. The daily numbers only give the line its shape. */
      const whole = rows[0] && rows[0].start - from < DAY * 1.5;
      const k = whole && all > 0 ? used / all : 1;
      let n = whole ? 0 : Math.max(0, used - all);
      const real: [day: number, v: number][] = rows[0]
        ? [[whole ? 0 : (rows[0].start - from) / DAY, n]]
        : [[now, used]];
      for (const r of rows) real.push([Math.min(now, Math.round((r.start - from) / DAY) + 1), (n += r.buy * k)]);
      const today = Math.floor(now);
      const should =
        num(f.hass.states[c().target ?? ""]) ?? plan[today]! + (plan[today + 1]! - plan[today]!) * (now - today);
      const end = kilo(f.hass, c().forecast);
      const last = plan.length - 1;
      const then = (d: number) => used + ((plan[d]! - should) * (end! - used)) / Math.max(1e-6, plan[last]! - should);
      return { used, max, plan, real, now, should, end, last, then };
    };
    const shape = (w: number, h: number, k: NonNullable<ReturnType<typeof course>>) => {
      const top = Math.max(k.max, k.end ?? 0, k.used) * 1.08;
      const b = h - 24;
      return { b, x: (d: number) => (d / k.last) * w, y: (v: number) => b - (v / top) * (b - 6) };
    };
    return {
      more: () => f.say("sinceDay", { d: start().toLocaleDateString(f.lang, { day: "numeric", month: "long" }) }),
      body: () =>
        html`<div class="line gap"><strong class="fig"></strong></div>
          <div class="plot"><svg></svg></div>`,
      uses: () => [c().used, c().target, c().forecast],
      async load(fresh) {
        data = await ledger(f.hass, f.source, "day", start(), fresh);
      },
      draw() {
        const p = f.plot();
        const k = course();
        if (!p || !data) return;
        if (!k) return f.none();
        const { x, y, b } = shape(p.w, p.h, k);
        const n = (v: number) => nf(v, 0, f.lang);
        const gap = k.used - k.should;
        const price = amount(f.hass, f.source.price);
        put(
          f.$(".gap"),
          html`<strong class="fig">${n(Math.abs(gap))}<small> kWh ${f.say(gap > 0 ? "overPlan" : "underPlan")}</small></strong>${price == null ? "" : html`<span class="v right">${f.say("soFar", { n: euro(f, k.used * price) })}</span>`}`,
        );
        const path = (l: [number, number][]) =>
          l.map(([d, v], i) => `${i ? "L" : "M"}${f1(x(d))} ${f1(y(v))}`).join("");
        const t = (at: number, high: number, name: string, v: string, anchor = "start") =>
          `<text x="${f1(at)}" y="${f1(high)}" text-anchor="${anchor}">${esc(name)} <tspan class="st">${esc(v)}</tspan></text>`;
        const late = k.now > k.last * 0.72;
        let g =
          `<line class="limit" x1="0" x2="${f1(p.w)}" y1="${f1(y(k.max))}" y2="${f1(y(k.max))}"/>` +
          t(0, y(k.max) - 8, f.say("contract"), `${n(k.max)} kWh`) +
          `<line class="hl" x1="0" x2="${f1(p.w)}" y1="${f1(b)}" y2="${f1(b)}"/>` +
          `<path class="plan" d="${path(k.plan.map((v, i) => [i, v]))}"/>`;
        if (k.end != null) {
          const on: [number, number][] = [[k.now, k.used]];
          for (let d = Math.ceil(k.now) + 1; d < k.last; d += 3) on.push([d, k.then(d)]);
          on.push([k.last, k.end]);
          g += `<path class="dots2" d="${path(on)}"/><circle class="ring2" cx="${f1(p.w - 4)}" cy="${f1(y(k.end))}" r="5"/>`;
          g += t(p.w, y(k.end) - 12, f.say("forecast"), n(k.end), "end");
        }
        g +=
          `<path d="${path(k.real)}V${f1(b)}H${f1(x(k.real[0]![0]))}Z" fill="var(${GRID})" opacity=".16"/><path class="real" d="${path(k.real)}"/>` +
          `<circle class="dot2" cx="${f1(x(k.now))}" cy="${f1(y(k.used))}" r="5.5"/>` +
          t(x(k.now) + (late ? -12 : 12), y(k.used) + 18, f.say("now"), n(k.used), late ? "end" : "start");
        const mid = Math.round(k.last * (late ? 0.3 : 0.64));
        g += label(x(mid), y(k.plan[mid]!) + 20, f.say("plan"));
        for (let i = 0; i < 12; i += 3) {
          const d = new Date(start().getFullYear(), start().getMonth() + i, i ? 1 : start().getDate());
          g += label(
            x((+d - +start()) / DAY),
            p.h - 4,
            d.toLocaleDateString(f.lang, { month: "short" }),
            i ? "middle" : "start",
          );
        }
        put(p.svg, raw(g));
      },
      probe: {
        label: "budget",
        count: () => {
          const k = course();
          return k ? (k.end == null ? Math.floor(k.now) + 1 : k.last + 1) : 0;
        },
        mark(i) {
          const k = course();
          const p = f.plot();
          if (!k || !p) return null;
          const { x, y } = shape(p.w, p.h, k);
          const past = i <= k.now;
          const v = past ? (k.real.findLast(([d]) => d <= i)?.[1] ?? k.real[0]![1]) : k.then(i);
          const gap = v - k.plan[i]!;
          const d = new Date(start());
          d.setDate(d.getDate() + i);
          return {
            x: x(i),
            title: d.toLocaleDateString(f.lang, { day: "numeric", month: "long", year: "numeric" }),
            rows: [
              { name: f.say(past ? "bought" : "forecast"), value: `${nf(v, 0, f.lang)} kWh`, color: GRID, y: y(v) },
              { name: f.say("plan"), value: `${nf(k.plan[i]!, 0, f.lang)} kWh`, color: "--soft", y: y(k.plan[i]!) },
              { name: f.say(gap > 0 ? "above" : "below"), value: `${nf(Math.abs(gap), 0, f.lang)} kWh` },
            ],
          };
        },
        find: (at) => Math.round((at / (f.plot()?.w ?? 1)) * (course()?.last ?? 0)),
      },
    };
  },
};

const COLD = 60;
export const cold: Kind = {
  title: "coldDays",
  size: [3, 3],
  lacks: (c, s) => (!c.outside ? "outside, the temperature outside" : wants(s, "import_energy")),
  make(f) {
    let data: { t: Level[]; l: Ledger } | null = null;
    /* Each whole day, from the coldest to the warmest. */
    const list = () => {
      if (!data) return [];
      const at = new Map(data.l.rows.map((r) => [r.start, r.buy]));
      return data.t
        .filter((d) => d.start < +dayFrom(Date.now()) && d.mean != null && at.has(d.start))
        .map((d) => ({ d: d.start, t: d.mean!, v: at.get(d.start)! }))
        .sort((a, b) => a.t - b.t);
    };
    const shape = (w: number, h: number) => {
      const l = list();
      const v = l.map((d) => d.v);
      const [lo, hi] = [l[0]?.t ?? 0, l.at(-1)?.t ?? 1];
      const min = Math.min(...v) * 0.9;
      const max = Math.max(...v, 1);
      return {
        l,
        lo,
        hi,
        min,
        max,
        x: (t: number) => LEFT + 10 + ((t - lo) / Math.max(1, hi - lo)) * (w - LEFT - 18),
        y: (n: number) => h - 32 - ((n - min) / Math.max(1, max - min)) * (h - 42),
      };
    };
    return {
      more: () => f.say("gridPerDay"),
      body: () =>
        html`<div class="line slope"><span class="v"></span></div>
          <div class="plot"><svg></svg></div>`,
      uses: () => [],
      async load(fresh) {
        const [t, l] = await Promise.all([
          levels(f.hass, [f.config.outside!], "day", dayFrom(Date.now(), -COLD), fresh),
          daysOf(f.hass, f.source, fresh),
        ]);
        data = { t: t[0]!, l };
      },
      draw() {
        const p = f.plot();
        if (!p || !data) return;
        const { l, x, y, lo, hi, min, max } = shape(p.w, p.h);
        const line = fit(l.map((d) => [d.t, d.v]));
        put(
          f.$(".slope"),
          html`<span class="v">${line && line.b < -0.2 ? f.say("perDegree", { n: kwh(-line.b, f.lang) }) : "\u00a0"}</span>`,
        );
        if (l.length < 2) return f.none();
        const by = step(max - min);
        const warm = step(hi - lo, 4);
        put(
          p.svg,
          raw(
            upTo(max, by, Math.ceil(min / by) * by)
              .map((v) => level(p.w, y(v), nf(v, digits(by), f.lang), LEFT))
              .join("") +
              (line && line.b < -0.2
                ? `<line class="trend" x1="${f1(x(lo))}" y1="${f1(y(line.a + line.b * lo))}" x2="${f1(x(hi))}" y2="${f1(y(line.a + line.b * hi))}"/>`
                : "") +
              l.map((d) => `<circle class="dot2" cx="${f1(x(d.t))}" cy="${f1(y(d.v))}" r="6"/>`).join("") +
              upTo(hi, warm, Math.ceil(lo / warm) * warm)
                .map((t) => label(x(t), p.h - 4, `${nf(t, digits(warm), f.lang)}°`))
                .join(""),
          ),
        );
      },
      probe: {
        label: "coldDays",
        count: () => list().length,
        find(at) {
          const { l, x } = shape(f.plot()?.w ?? 1, f.plot()?.h ?? 1);
          return l.reduce((a, d, i) => (Math.abs(x(d.t) - at) < Math.abs(x(l[a]!.t) - at) ? i : a), 0);
        },
        mark(i) {
          const p = f.plot();
          if (!p) return null;
          const { l, x, y } = shape(p.w, p.h);
          const d = l[i];
          return d
            ? {
                x: x(d.t),
                title: new Date(d.d).toLocaleDateString(f.lang, { weekday: "long", day: "numeric", month: "long" }),
                rows: [
                  { name: f.say("outside"), value: `${nf(d.t, 1, f.lang)} °C` },
                  { name: f.say("bought"), value: kwh(d.v, f.lang), color: GRID, y: y(d.v) },
                ],
              }
            : null;
        },
      },
    };
  },
};
