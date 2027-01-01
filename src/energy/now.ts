/* Views about right now and about today. */
import { html, put, raw } from "../ha/html";
import { num } from "../ha/types";
import { joined } from "../kit/lines";
import { cl, nf } from "../kit/num";
import { complete, dayFrom, kilo, own, powerNow, sum, type Ledger, type Row } from "./data";
import { esc, f1, GRID, key, keys, kwh, label, STORE, strip, SUN, watts } from "./draw";
import { drawFlow, slide, wires } from "./flow";
import { dayHours, hourName, hoursOf, periods, SPANS, type Span } from "./span";
import { named, wants, type Door, type Frame, type Kind } from "./view";

const doors = (f: Frame) => {
  for (const b of f.box.querySelectorAll<HTMLElement>("[data-door]"))
    b.addEventListener("click", () => f.door(b.dataset.door as Door));
};

export const flow: Kind = {
  title: "liveFlow",
  size: [3, 4],
  lacks: (_, s) => !s.home && !s.grid && "source with home or grid",
  make(f) {
    const run = slide((v) => drawFlow(f.$(".wire"), v, "kW", f.source, f.say, f.lang, !f.paged));
    return {
      body: () => wires(f.source, f.say),
      uses: () => [f.source.home, f.source.solar, f.source.battery, f.source.grid],
      ready: () => doors(f),
      draw() {
        const v = powerNow(f.hass, f.source);
        if (v) run.to(v);
      },
      stop: run.stop,
    };
  },
};

export const period: Kind = {
  title: "span",
  size: [3, 4],
  lacks: (_, s) => wants(s, "import_energy"),
  make(f) {
    const { choice, now, empty, load, start, stop } = periods(f);
    const run = slide((v) => drawFlow(f.$(".wire"), v, "kWh", f.source, f.say, f.lang, true));
    const mark = () => {
      for (const b of f.box.querySelectorAll<HTMLElement>("[data-span]"))
        b.setAttribute("aria-pressed", String(b.dataset.span == choice.span));
    };
    return {
      title() {
        const b = now();
        return b ? (choice.at == null ? b.title : b.name(choice.at)) : f.say("span");
      },
      more() {
        const b = now();
        return b?.rows.some((r) => r)
          ? f.say("ownShare", { n: own((choice.at == null ? null : b.rows[choice.at]) ?? b.sum) })
          : "";
      },
      body: () =>
        html`<div class="line keep">
            ${joined(
              f.say("span"),
              SPANS.map((s) => html`<button type="button" data-span="${s}">${f.say(s)}</button>`),
              "words",
            )}
          </div>
          ${wires(f.source, f.say)}`,
      uses: () => [f.source.import_energy, f.source.solar_energy, f.source.home_energy],
      ready() {
        doors(f);
        for (const b of f.box.querySelectorAll<HTMLElement>("[data-span]"))
          b.addEventListener("click", () => choice.set({ span: b.dataset.span as Span }));
      },
      load,
      empty,
      draw() {
        const b = now();
        if (b) run.to((choice.at == null ? null : b.rows[choice.at]) ?? b.sum);
      },
      start() {
        start();
        choice.addEventListener("change", mark);
        mark();
      },
      stop() {
        stop();
        choice.removeEventListener("change", mark);
        run.stop();
      },
    };
  },
};

/** Sunrise and sunset in hours. */
export const daylight = (f: Frame): [rise: number, set: number] => {
  const a = f.hass.states["sun.sun"]?.attributes;
  const at = (v: unknown, or: number) => {
    const d = new Date(String(v));
    /* After sunrise the next one is tomorrow. The clocks may change until then. */
    if (+d >= +dayFrom(Date.now(), 1)) d.setTime(+d - 864e5);
    return v && !isNaN(+d) ? d.getHours() + d.getMinutes() / 60 : or;
  };
  const r = at(a?.next_rising, 6);
  const s = at(a?.next_setting, 20);
  return s > r ? [r, s] : [6, 20];
};
/** Where the power of an hour came from. */
const origin = (r: Row) => {
  const buy = Math.min(r.load, r.buy);
  const bat = Math.min(r.load - buy, r.dis);
  return { sun: Math.max(0, r.load - buy - bat), bat, buy };
};

/* 24 hours, with noon on top because that is where the sun stands. */
const turn = (h: number) => ((h - 12) / 24) * 2 * Math.PI - Math.PI / 2;
const STAY = 4000;
export const clock: Kind = {
  title: "dayClock",
  size: [3, 4],
  lacks: (_, s) => wants(s, "import_energy"),
  make(f) {
    let data: Ledger | null = null;
    let hand: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hours = () => {
      return dayHours(data ? complete(data, f.source, f.hass) : [], dayFrom(Date.now()));
    };
    const time = () => {
      const d = new Date();
      return d.getHours() + d.getMinutes() / 60;
    };
    const draw = () => {
      const box = f.$(".dialbox");
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (!w || !h) return;
      const l = hours();
      const [cx, cy] = [w / 2, h / 2];
      const R = Math.min(w, h) / 2 - 20;
      const r0 = R * 0.5;
      const max = Math.max(...l.map((r) => r?.load ?? 0), 0.1);
      const at = (r: number, t: number): [number, number] => [cx + Math.cos(turn(t)) * r, cy + Math.sin(turn(t)) * r];
      const p = (r: number, t: number) => at(r, t).map(f1).join(" ");
      const wedge = (ra: number, rb: number, a: number, b: number) => {
        const big = b - a > 12 ? 1 : 0;
        return `M${p(ra, a)}L${p(rb, a)}A${f1(rb)} ${f1(rb)} 0 ${big} 1 ${p(rb, b)}L${p(ra, b)}A${f1(ra)} ${f1(ra)} 0 ${big} 0 ${p(ra, a)}Z`;
      };
      const len = (v: number) => (v / max) * (R - r0 - 14);
      const [rise, set] = daylight(f);
      const c = `cx="${f1(cx)}" cy="${f1(cy)}"`;
      const now = time();
      const i = Math.floor(hand ?? now);
      let g =
        `<defs><radialGradient id="cs" gradientUnits="userSpaceOnUse" ${c} r="${f1(R)}"><stop offset=".5" stop-color="var(${SUN})"/><stop offset="1" stop-color="var(--sun)"/></radialGradient></defs>` +
        `<circle ${c} r="${f1((R + r0) / 2)}" fill="none" stroke="var(--deep)" stroke-width="${f1(R - r0)}"/>` +
        `<path d="${wedge(r0, R, rise, set)}" fill="var(--paper)" opacity=".62"/>` +
        `<circle class="lip" ${c} r="${f1(R)}"/><circle class="lip in" ${c} r="${f1(r0)}"/>`;
      l.forEach((r, n) => {
        if (!r) return;
        const o = origin(r);
        let from = r0 + 4;
        g += `<g opacity="${hand == null || i == n ? 1 : 0.4}">`;
        for (const [v, fill] of [
          [o.sun, "url(#cs)"],
          [o.bat, `var(${STORE})`],
          [o.buy, `var(${GRID})`],
        ] as const)
          if (len(v) > 0.8) {
            g += `<path d="${wedge(from, from + len(v), n + 0.12, n + 0.88)}" fill="${fill}"/>`;
            from += len(v) + 1.2;
          }
        g += "</g>";
      });
      for (let n = 0; n < 24; n += 3) {
        const [x, y] = at(R + 12, n);
        g += label(x, y + 4, String(n));
      }
      const t = hand ?? now;
      const [x1, y1] = at(r0, t);
      const [x2, y2] = at(R, t);
      g += `<line class="hand" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;
      put(f.$<HTMLElement>(".dial"), raw(g));
      const knob = f.$(".knob2");
      const [kx, ky] = at(R - 11, t);
      knob.style.left = kx + "px";
      knob.style.top = ky + "px";
      for (const e of f.box.querySelectorAll<HTMLElement>(".touch")) {
        const s = e.matches(".core") ? r0 * 2 : (R + 20) * 2;
        e.style.width = e.style.height = s + "px";
      }
      const all = sum(l);
      const r = l[i] ?? null;
      const one = hand != null;
      const v = one ? (r?.load ?? 0) : all.load;
      const side = one ? f.say("sunN", { n: kwh(r?.pv ?? 0, f.lang) }) : f.say("boughtN", { n: kwh(all.buy, f.lang) });
      put(
        f.$(".core"),
        data
          ? html`<span class="v">${one ? hourName(f.say, i) : f.say("houseToday")}</span
              ><strong class="fig">${nf(v, 1, f.lang)}<small> kWh</small></strong><span class="v">${side}</span>`
          : html`<strong class="fig"></strong>`,
      );
      const s = f.$(".ringbox");
      s.setAttribute("aria-valuenow", String(i));
      s.setAttribute(
        "aria-valuetext",
        `${hourName(f.say, i)}, ${f.say("house")} ${kwh(r?.load ?? 0, f.lang)}, ${f.say("sunN", { n: kwh(r?.pv ?? 0, f.lang) })}`,
      );
    };
    return {
      more: () =>
        keys(
          ...(f.source.solar_energy || hours().some((r) => r && origin(r).sun > 0.05) ? [key(SUN, f.say("sun"))] : []),
          ...(f.source.discharge_energy ? [key(STORE, f.say("store"))] : []),
          key(GRID, f.say("grid")),
        ),
      body: () =>
        html`<div class="dialbox">
          <svg class="dial" aria-hidden="true"></svg>
          <div
            class="touch ringbox"
            tabindex="0"
            role="slider"
            aria-label="${f.say("hourOfDay")}"
            aria-valuemin="0"
            aria-valuemax="23"
          ></div>
          <div class="touch core"></div>
          <span class="g knob2"></span>
        </div>`,
      uses: () => [f.source.home_energy, f.source.import_energy, "sun.sun"],
      async load(fresh) {
        data = await hoursOf(f.hass, f.source, fresh);
      },
      empty: () => !data?.rows.length,
      draw,
      ready() {
        const b = f.$(".ringbox");
        let down = false;
        const to = (h: number | null) => {
          clearTimeout(timer);
          hand = h;
          draw();
        };
        const aim = (e: PointerEvent) => {
          const r = b.getBoundingClientRect();
          const a = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
          const h = ((a + Math.PI / 2) / (2 * Math.PI)) * 24 + 12;
          /* What is yet to come has no values. */
          to(Math.min(((h % 24) + 24) % 24, time()));
        };
        b.addEventListener("pointerdown", (e) => {
          down = true;
          b.setPointerCapture(e.pointerId);
          aim(e);
        });
        b.addEventListener("pointermove", (e) => (down || e.pointerType == "mouse") && aim(e));
        const up = (e: PointerEvent) => {
          down = false;
          if (e.pointerType != "mouse") timer = setTimeout(() => to(null), STAY);
        };
        b.addEventListener("pointerup", up);
        b.addEventListener("pointercancel", up);
        b.addEventListener("pointerleave", (e) => e.pointerType == "mouse" && !down && to(null));
        b.addEventListener("blur", () => to(null));
        b.addEventListener("keydown", (e) => {
          const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
          if (e.key == "Escape") to(null);
          if (!s) return;
          e.preventDefault();
          const n = Math.floor(time()) + 1;
          to(((Math.floor(hand ?? n - 1) + s + n) % n) + (n == 1 ? 0 : 0.5));
        });
      },
      stop() {
        clearTimeout(timer);
        hand = null;
      },
    };
  },
};

/* Every hour is a hole in the card, and light falls through the large ones. */
const LEFT = 56;
export const hours: Kind = {
  title: "punch",
  size: [6, 3],
  lacks: (_, s) => wants(s, "import_energy"),
  make(f) {
    let data: Ledger | null = null;
    const days = () => {
      const all = data ? complete(data, f.source, f.hass) : [];
      return Array.from({ length: 8 }, (_, i) => {
        const day = dayFrom(Date.now(), i - 7);
        const l = dayHours(all, day).map((r) => r?.load ?? null);
        return {
          l,
          name:
            i == 7
              ? f.say("today")
              : day.toLocaleDateString(f.lang, { weekday: "short", day: "numeric" }).replace(",", ""),
        };
      });
    };
    const x = (i: number, w: number) => LEFT + ((i + 0.5) / 24) * (w - LEFT);
    return {
      more: () => f.say("whenUsed"),
      uses: () => [f.source.home_energy],
      async load(fresh) {
        data = await hoursOf(f.hass, f.source, fresh);
      },
      draw() {
        const p = f.plot();
        if (!p) return;
        const all = days();
        const max = Math.max(...all.flatMap((d) => d.l.map((v) => v ?? 0)));
        if (!max) return f.none();
        const high = (p.h - 24) / 8;
        const R = Math.min((p.w - LEFT) / 24, high) / 2 - 1.5;
        let g = `<defs><radialGradient id="hole" cx=".55" cy=".6" r=".6"><stop offset="0" stop-color="var(--lit)"/><stop offset="1" stop-color="var(--sun2)"/></radialGradient></defs>`;
        all.forEach((d, j) => {
          const y = (j + 0.5) * high;
          g += `<text class="${j == 7 ? "" : "ax"}" x="0" y="${f1(y + 5)}">${esc(d.name)}</text>`;
          d.l.forEach((v, i) => {
            if (v == null) return;
            const r = Math.max(2, R * Math.sqrt(v / max));
            const c = `cx="${f1(x(i, p.w))}" cy="${f1(y)}" r="${f1(r)}"`;
            g += `<circle class="rim" ${c}/><circle ${c} fill="var(--deep)"/><circle ${c} fill="url(#hole)" opacity="${cl((v / max - 0.15) / 0.48).toFixed(2)}"/>`;
            g += `<path class="lid" d="M${f1(x(i, p.w) - r)} ${f1(y)}a${f1(r)} ${f1(r)} 0 0 1 ${f1(r * 1.7)} ${f1(-r * 0.7)}"/>`;
          });
        });
        for (let i = 0; i < 24; i += 3) g += label(x(i, p.w), p.h - 4, String(i));
        put(p.svg, raw(g));
      },
      probe: {
        label: "whenUsed",
        count: () => (data ? 24 : 0),
        find: (at) => Math.floor(((at - LEFT) / ((f.plot()?.w ?? 1) - LEFT)) * 24),
        mark: (i) => ({
          x: x(i, f.plot()?.w ?? 0),
          title: hourName(f.say, i),
          rows: days().flatMap((d) => (d.l[i] == null ? [] : [{ name: d.name, value: kwh(d.l[i]!, f.lang) }])),
        }),
      },
    };
  },
};

export const use: Kind = {
  title: "inUse",
  size: [6, 2],
  lacks: (c, s) => (!c.entities?.length ? "entities, plugs with their own meter" : wants(s, "home")),
  make(f) {
    const list = () => (f.config.entities ?? []).map(named);
    return {
      body: () => html`<div class="used"></div>`,
      uses: () => [f.source.home, ...list().map((e) => e.entity)],
      draw() {
        const all = list()
          .map((e) => ({
            e,
            name: e.name ?? String(f.hass.states[e.entity]?.attributes.friendly_name ?? e.entity),
            v: Math.max(0, kilo(f.hass, e.entity) ?? 0),
          }))
          .sort((a, b) => b.v - a.v);
        const known = all.reduce((a, x) => a + x.v, 0);
        /* The row for the others takes the place of one plug. */
        const max = f.config.max ?? 5;
        const first = all.length > max ? all.slice(0, Math.max(0, max - 1)) : all;
        const more = known - first.reduce((a, x) => a + x.v, 0);
        const home = Math.max(kilo(f.hass, f.source.home) ?? 0, known, 0.001);
        put(
          f.$(".used"),
          html`${strip([...first.map((x, i): [number, string, number] => [x.v / home, "--ink", Math.max(0.3, 1 - i * 0.16)]), [more / home, "--ink", 0.2], [(home - known) / home, GRID]])}
            <div class="cols2">
              <div class="line"><span class="n">${f.say("noPlug")}</span><span class="v right">${watts(home - known, f.lang)}</span></div>
              ${first.map(
                (x) =>
                  html`<div class="line" data-entity="${x.e.entity}">
                    <span class="n">${x.name}</span
                    ><span class="v right">${num(f.hass.states[x.e.entity]) == null ? f.say("gone") : watts(x.v, f.lang)}</span>
                  </div>`,
              )}
              ${all.length > first.length ? html`<div class="line"><span class="n">${f.say("otherPlugs")}</span><span class="v right">${watts(more, f.lang)}</span></div>` : ""}
            </div>`,
        );
      },
    };
  },
};
