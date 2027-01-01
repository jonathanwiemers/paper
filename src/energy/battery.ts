/* Views about the battery. */
import { html, put, raw } from "../ha/html";
import { num } from "../ha/types";
import { cl, nf } from "../kit/num";
import { amount, complete, dayFrom, levels, type Ledger, type Level } from "./data";
import { bar, f1, fade, hill, key, keys, kwh, label, level as lineAt, STORE, SUN, watts } from "./draw";
import { rowsOf } from "./more";
import { bars, daysOf, load } from "./span";
import { dayTicks, halfAt, halfName, halves, points } from "./sun";
import { wants, type Kind } from "./view";

/* A window in the sheet, filled with colour. */
const WAVE = "M0 10V5Q12.5 0 25 5T50 5T75 5T100 5T125 5T150 5T175 5T200 5V10Z";
export const battery: Kind = {
  title: "store",
  size: [2, 4],
  lacks: (_, s) => wants(s, "battery_level"),
  make(f) {
    return {
      more() {
        const cap = amount(f.hass, f.source.capacity);
        const v = num(f.hass.states[f.source.battery_level!]);
        return cap == null || v == null
          ? ""
          : f.say("kwOf", { a: nf((v / 100) * cap, 1, f.lang), b: nf(cap, cap % 1 ? 1 : 0, f.lang) });
      },
      body: () =>
        html`<div class="line batfig"><strong class="fig"></strong></div>
          <div class="bat">
            <i class="c cap"></i>
            <div class="c cell">
              <div class="liq">${raw(`<svg viewBox="0 0 200 10" preserveAspectRatio="none"><path d="${WAVE}"/></svg>`)}</div>
            </div>
          </div>
          <div class="facts"></div>`,
      uses: () => [f.source.battery_level, f.source.battery, ...rowsOf(f).uses],
      draw() {
        const v = num(f.hass.states[f.source.battery_level!]);
        const low = amount(f.hass, f.source.reserve) ?? 0;
        put(
          f.$(".batfig"),
          html`<strong class="fig">${v == null ? "–" : html`${nf(v, 0, f.lang)}<small> %</small>`}</strong>${
            v != null && v <= low ? html`<span class="v">${f.say("reserveLeft")}</span>` : ""
          }`,
        );
        f.$(".cell").style.setProperty("--v", String(cl(v ?? 0, 0, 100)));
        put(f.$(".facts"), rowsOf(f).rows());
      },
    };
  },
};

export const level: Kind = {
  title: "charge",
  size: [4, 2],
  lacks: (_, s) => wants(s, "battery_level"),
  make(f) {
    let data: Level[][] | null = null;
    const turn = () => (f.source.battery_charging == "negative" ? -1 : 1);
    const day = () => {
      const [soc, power] = (data ?? [[], []]).map((l) => halves(l, dayFrom(Date.now())));
      const now = new Date();
      const v = num(f.hass.states[f.source.battery_level!]);
      if (soc && v != null) soc[now.getHours() * 2 + (now.getMinutes() < 30 ? 0 : 1)] = v;
      return { soc: soc ?? [], power: (power ?? []).map((p) => (p == null ? null : p * turn())) };
    };
    const y = (v: number, h: number) => h - 24 - (v / 100) * (h - 42);
    return {
      more: () => f.say("today"),
      uses: () => [f.source.battery_level],
      async load(fresh) {
        const ids = [f.source.battery_level!, f.source.battery].filter((id) => id != null);
        data = await levels(f.hass, ids, "5minute", dayFrom(Date.now()), fresh);
      },
      draw() {
        const p = f.plot();
        if (!p || !data) return;
        const b = p.h - 24;
        const l = points(
          day().soc,
          (i) => halfAt(i, p.w),
          (v) => y(v, p.h),
        );
        put(
          p.svg,
          raw(
            `<defs>${fade("sg", `color-mix(in srgb,var(${STORE}),#fff 30%)`, `var(${STORE})`, 18, b)}</defs>` +
              lineAt(p.w, y(50, p.h), "50 %") +
              lineAt(p.w, y(100, p.h), "100 %") +
              hill(l, b, "url(#sg)") +
              dayTicks(p.w, p.h),
          ),
        );
      },
      probe: {
        label: "charge",
        count: () => (data ? day().soc.reduce<number>((a, v, i) => (v == null ? a : i + 1), 0) : 0),
        find: (x) => Math.floor((x / (f.plot()?.w ?? 1)) * 48),
        mark(i) {
          const p = f.plot();
          const d = day();
          const v = d.soc[i];
          if (!p) return null;
          const k = d.power[i];
          return {
            x: halfAt(i, p.w),
            title: halfName(i, f.lang),
            rows: [
              {
                name: f.say("charge"),
                value: v == null ? "–" : `${nf(v, 0, f.lang)} %`,
                color: STORE,
                y: v == null ? undefined : y(v, p.h),
              },
              ...(k == null || Math.abs(k) < 0.01
                ? []
                : [{ name: f.say(k < 0 ? "gives" : "loads"), value: watts(Math.abs(k), f.lang) }]),
            ],
          };
        },
      },
    };
  },
};

const DAYS = 30;
export const days: Kind = {
  title: "breath",
  size: [4, 2],
  lacks: (_, s) => wants(s, "battery_level"),
  make(f) {
    let data: { soc: Level[]; energy: Ledger } | null = null;
    const list = () => {
      if (!data) return [];
      const at = new Map(complete(data.energy, f.source, f.hass).map((r) => [r.start, r]));
      const top = new Map(data.soc.map((r) => [r.start, r.max ?? null]));
      return Array.from({ length: DAYS }, (_, i) => {
        const d = dayFrom(Date.now(), i - DAYS + 1);
        const now = i == DAYS - 1 ? num(f.hass.states[f.source.battery_level!]) : null;
        const v = top.get(+d) ?? null;
        return { d, v: now == null ? v : Math.max(now, v ?? 0), ch: at.get(+d)?.ch ?? null };
      });
    };
    return {
      more: () => f.say("perDay"),
      uses: () => [],
      async load(fresh) {
        const [soc, energy] = await Promise.all([
          levels(f.hass, [f.source.battery_level!], "day", dayFrom(Date.now(), 1 - DAYS), fresh),
          daysOf(f.hass, f.source, fresh),
        ]);
        data = { soc: soc[0]!, energy };
      },
      draw() {
        const p = f.plot();
        if (!p || !data) return;
        const l = list();
        const b = p.h - 24;
        const w = p.w / DAYS;
        const s = Math.min(16, w - 5);
        const box = (x: number, y: number, wide: number, high: number, fill: string) =>
          `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(wide)}" height="${f1(high)}" rx="${f1(wide / 2)}" ${fill}/>`;
        put(
          p.svg,
          raw(
            l
              .map(({ d, v }, i) => {
                const x = (i + 0.5) * w - s / 2;
                /* As round as it is wide, even when nearly empty. */
                const y = Math.min(b - 2 - ((v ?? 0) / 100) * (b - 4), b - s + 2);
                return (
                  box(x, 0, s, b, 'class="rim"') +
                  box(x, 0, s, b, 'fill="var(--deep)"') +
                  (v == null ? "" : box(x + 2, y, s - 4, b - 2 - y, `fill="var(${STORE})"`)) +
                  ((DAYS - 1 - i) % 5
                    ? ""
                    : label((i + 0.5) * w, p.h - 4, d.toLocaleDateString(f.lang, { day: "numeric" })))
                );
              })
              .join(""),
          ),
        );
      },
      probe: {
        label: "breath",
        count: () => (data ? DAYS : 0),
        find: (x) => Math.floor((x / (f.plot()?.w ?? 1)) * DAYS),
        mark(i) {
          const r = list()[i];
          if (!r) return null;
          return {
            x: ((i + 0.5) / DAYS) * (f.plot()?.w ?? 0),
            title: r.d.toLocaleDateString(f.lang, { weekday: "long", day: "numeric", month: "long" }),
            rows: [
              { name: f.say("atMost"), value: r.v == null ? "–" : `${nf(r.v, 0, f.lang)} %`, color: STORE },
              ...(r.ch == null ? [] : [{ name: f.say("charged"), value: kwh(r.ch, f.lang) }]),
            ],
          };
        },
      },
    };
  },
};

/* Two rows of paper, back to back: what went in and what came out. */
export const months: Kind = {
  title: "inOut",
  size: [6, 2],
  lacks: (_, s) => wants(s, "charge_energy", "discharge_energy"),
  make(f) {
    let data: Ledger | null = null;
    const now = () => data && bars(data, f.source, f.hass, "year", f.say, f.lang);
    return {
      more: () => keys(key(SUN, f.say("charged")), key(STORE, f.say("givenOff"))),
      uses: () => [],
      async load(fresh) {
        data = await load(f.hass, f.source, "year", fresh);
      },
      draw() {
        const p = f.plot();
        const b = now();
        if (!p || !b) return;
        const max = Math.max(...b.rows.map((r) => Math.max(r?.ch ?? 0, r?.dis ?? 0)));
        if (!max) return f.none();
        const mid = (p.h - 24) / 2;
        const k = (mid - 4) / max;
        const n = b.rows.length;
        const w = Math.min(54, p.w / n - 14);
        put(
          p.svg,
          raw(
            b.rows
              .map((r, i) => {
                const x = ((i + 0.5) / n) * p.w;
                return (
                  bar(x - w / 2, mid - 1, w, (r?.ch ?? 0) * k, `var(${SUN})`, true, 8) +
                  bar(x - w / 2, mid + 1, w, (r?.dis ?? 0) * k, `var(${STORE})`, false, 8) +
                  label(x, p.h - 4, b.label(i))
                );
              })
              .join(""),
          ),
        );
      },
      probe: {
        label: "inOut",
        count: () => now()?.rows.length ?? 0,
        find: (x) => Math.floor((x / (f.plot()?.w ?? 1)) * (now()?.rows.length ?? 1)),
        mark(i) {
          const b = now();
          if (!b) return null;
          const r = b.rows[i];
          return {
            x: ((i + 0.5) / b.rows.length) * (f.plot()?.w ?? 0),
            title: b.name(i),
            rows: [
              { name: f.say("charged"), value: kwh(r?.ch ?? 0, f.lang), color: SUN },
              { name: f.say("givenOff"), value: kwh(r?.dis ?? 0, f.lang), color: STORE },
            ],
          };
        },
      },
    };
  },
};
