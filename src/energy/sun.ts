/* Views about what the sun brought. */
import { html, put, raw } from "../ha/html";
import { cl, lp, nf } from "../kit/num";
import { complete, dayFrom, direct, floor, ledger, levels, sum, type Ledger, type Level } from "./data";
import {
  GRID,
  STORE,
  SUN,
  bar,
  dash,
  digits,
  f1,
  fade,
  hill,
  kwh,
  label,
  level,
  step,
  strip,
  type Point,
  upTo,
  watts,
} from "./draw";
import { daylight } from "./now";
import { hoursOf } from "./span";
import { named, wants, type Kind } from "./view";

const LEFT = 40;
export const year: Kind = {
  title: "yearLand",
  size: [6, 3],
  lacks: (_, s) => wants(s, "solar_energy", "import_energy"),
  make(f) {
    let data: Ledger | null = null;
    const rows = () => {
      if (!data) return [];
      const l = complete(data, f.source, f.hass);
      /* The running week is not over yet and would look like a fall. */
      return l.length > 3 ? l.filter((r) => r.start < floor(Date.now(), "week")) : l;
    };
    const shape = (w: number, h: number) => {
      const l = rows();
      const max = Math.max(...l.map((r) => Math.max(r.pv, r.buy)), 1);
      const b = h - 24;
      return {
        l,
        b,
        max,
        x: (i: number) => LEFT + (i / Math.max(1, l.length - 1)) * (w - LEFT),
        y: (v: number) => b - (v / max) * (b - 14),
      };
    };
    return {
      more: () => f.say("perWeek"),
      uses: () => [],
      async load(fresh) {
        data = await ledger(f.hass, f.source, "week", new Date(floor(dayFrom(Date.now(), -364), "week")), fresh);
      },
      draw() {
        const p = f.plot();
        if (!p) return;
        const { l, x, y, b, max } = shape(p.w, p.h);
        if (l.length < 2) return f.none();
        const by = step(max);
        let g = `<defs>${fade("lg", "var(--sun)", `var(${SUN})`, 14, b)}${fade("lb", "var(--grid)", "var(--grid2)", b * 0.25, b)}</defs>`;
        g += upTo(max, by)
          .map((v) => level(p.w, y(v), nf(v, digits(by), f.lang), LEFT))
          .join("");
        /* The smaller one stands in front, week by week that changes, so the sun is behind as the larger one. */
        g +=
          hill(
            l.map((r, i): Point => [x(i), y(r.pv)]),
            b,
            "url(#lg)",
          ) +
          hill(
            l.map((r, i): Point => [x(i), y(r.buy)]),
            b,
            "url(#lb)",
          );
        const first = l[0]!.start;
        const end = l.at(-1)!.start;
        for (
          const d = new Date(new Date(first).getFullYear(), new Date(first).getMonth(), 15);
          +d <= end;
          d.setMonth(d.getMonth() + 1)
        ) {
          const at = LEFT + ((+d - first) / (end - first)) * (p.w - LEFT);
          if (at > LEFT + 8 && at < p.w - 12) g += label(at, p.h - 4, d.toLocaleDateString(f.lang, { month: "short" }));
        }
        /* Names stand in the hills themselves, where there is room for them. */
        for (const [k, name, c] of [
          ["pv", "sun", "on"],
          ["buy", "grid", "on w"],
        ] as const) {
          const i = l.reduce((a, r, n) => (r[k] > l[a]![k] ? n : a), 0);
          const inside = (b + y(l[i]![k])) / 2 + 5;
          if (b - y(l[i]![k]) > 48)
            g += label(Math.min(p.w - 28, Math.max(LEFT + 28, x(i))), inside, f.say(name), "middle", c);
        }
        put(p.svg, raw(g));
      },
      probe: {
        label: "yearLand",
        count: () => rows().length,
        find: (at) => {
          const w = f.plot()?.w ?? 1;
          return Math.round(((at - LEFT) / (w - LEFT)) * (rows().length - 1));
        },
        mark(i) {
          const p = f.plot();
          if (!p) return null;
          const { l, x, y } = shape(p.w, p.h);
          const r = l[i];
          if (!r) return null;
          const d = (t: Date) => t.toLocaleDateString(f.lang, { day: "numeric", month: "short" });
          return {
            x: x(i),
            title: f.say("weekSpan", { a: d(new Date(r.start)), b: d(dayFrom(r.start, 6)) }),
            rows: [
              { name: f.say("sun"), value: kwh(r.pv, f.lang), color: SUN, y: y(r.pv) },
              { name: f.say("grid"), value: kwh(r.buy, f.lang), color: GRID, y: y(r.buy) },
              { name: f.say("house"), value: kwh(r.load, f.lang) },
            ],
          };
        },
      },
    };
  },
};

/** Averages of each half hour of a day. null where nothing is known. */
export const halves = (l: Level[], day: Date): (number | null)[] => {
  const s = Array.from({ length: 48 }, () => [0, 0]);
  for (const r of l) {
    const i =
      floor(r.start, "day") == +day
        ? new Date(r.start).getHours() * 2 + (new Date(r.start).getMinutes() < 30 ? 0 : 1)
        : -1;
    if (i < 0 || r.mean == null) continue;
    s[i]![0]! += r.mean;
    s[i]![1]!++;
  }
  return s.map(([a, n]) => (n ? a! / n : null));
};
export const halfAt = (i: number, w: number, left = 0) => left + ((i + 0.5) / 48) * (w - left);
export const halfName = (i: number, lang: string) =>
  new Date(2000, 0, 1, Math.floor(i / 2), (i % 2) * 30).toLocaleTimeString(lang, {
    hour: "2-digit",
    minute: "2-digit",
  });
export const points = (l: (number | null)[], x: (i: number) => number, y: (v: number) => number) =>
  l.flatMap((v, i): Point[] => (v == null ? [] : [[x(i), y(v)]]));
export const dayTicks = (w: number, h: number, left = 0) =>
  [3, 6, 9, 12, 15, 18, 21].map((t) => label(left + (t / 24) * (w - left), h - 4, String(t))).join("");

/* A house of folded paper. The sun runs over it in a groove, every half hour is one of its rays, and each roof area glows with what it brings. */
const ROOFS = ["--sun", "--sun2", "--ember", "--c-store"];
const PI = Math.PI;
export const roofs: Kind = {
  title: "roofs",
  size: [4, 3],
  lacks: (c) => !c.entities?.length && "entities, the power of each roof area from east to west",
  make(f) {
    let data: Level[][] | null = null;
    let read: number | null = null;
    const list = () => (f.config.entities ?? []).map(named).slice(0, ROOFS.length);
    const name = (i: number) => {
      const e = list()[i]!;
      return e.name ?? String(f.hass.states[e.entity]?.attributes.friendly_name ?? e.entity);
    };
    /* Before sunrise there is nothing to see yet, so the day before stays. */
    const shown = () => {
      const day = (n: number) => (data ?? []).map((l) => halves(l, dayFrom(Date.now(), n)));
      const now = day(0);
      const today = now.flat().some((v) => (v ?? 0) > 0.02);
      return { l: today ? now : day(-1), today };
    };
    /** The half hours with daylight, and where each lies between sunrise and sunset. */
    const sky = () => {
      const [rise, set] = daylight(f);
      const first = Math.floor(rise * 2);
      const n = Math.max(1, Math.ceil(set * 2) - first);
      return { rise, set, first, n, part: (t: number) => cl((t - first / 2) / (n / 2)) };
    };
    const shape = (w: number, h: number) => {
      const rx = Math.min(w / 2 - 62, 300);
      const ry = Math.min(h - 80, rx * 0.95);
      /* On a high card the picture stays in the middle. */
      const ground = h - 22 - (h - 80 - ry) / 2;
      const cx = w / 2;
      return {
        ground,
        rx,
        ry,
        cx,
        at: (k: number): Point => [cx - Math.cos(k * PI) * rx, ground - Math.sin(k * PI) * ry],
      };
    };
    const total = (i: number) => shown().l.reduce((a, r) => a + (r[i] ?? 0), 0);
    return {
      more() {
        if (!data) return "";
        if (read != null) return `${halfName(read, f.lang)}, ${watts(total(read), f.lang)}`;
        return f.say(shown().today ? "today" : "yesterday");
      },
      body: () => html`<div class="plot roofs"><svg></svg><span class="g sunny"></span></div>`,
      uses: () => ["sun.sun"],
      stop: () => void (read = null),
      async load(fresh) {
        data = await levels(
          f.hass,
          list().map((e) => e.entity),
          "5minute",
          dayFrom(Date.now(), -1),
          fresh,
        );
      },
      empty: () => !data?.some((l) => l.length),
      draw() {
        const p = f.plot();
        if (!p || !data) return;
        const { l, today } = shown();
        const s = sky();
        const { ground, rx, ry, cx, at } = shape(p.w, p.h);
        /* Each value stands for five minutes. The running half hour is not over yet. */
        const from = +dayFrom(Date.now(), today ? 0 : -1);
        const day = data.map((r) =>
          r.reduce((a, v) => a + (floor(v.start, "day") == from ? (v.mean ?? 0) / 12 : 0), 0),
        );
        /* The groove of the sun. */
        const arc = `M${f1(cx - rx)} ${f1(ground)}A${f1(rx)} ${f1(ry)} 0 0 1 ${f1(cx + rx)} ${f1(ground)}`;
        let g = `<defs>${fade("shine", "#fff", "rgb(255 255 255 / 0)", ground - 52 - Math.min(104, ry * 0.42), ground - 60)}</defs><path class="cut2" d="${arc}"/><path class="cut1" d="${arc}"/>`;
        /* Rays. Their parts are the roof areas, so one sees who works when. */
        const most = Math.max(...Array.from({ length: s.n }, (_, i) => total(s.first + i)), 0.01);
        const wide = Math.min(13, ((PI * (rx + ry)) / 2 / s.n) * 0.62);
        for (let i = 0; i < s.n; i++) {
          const half = s.first + i;
          const k = (i + 0.5) / s.n;
          const [x, y] = at(k);
          /* Straight away from the arc. */
          const a = Math.atan2(-Math.sin(k * PI) * rx, -Math.cos(k * PI) * ry);
          let from = 14;
          g += `<g opacity="${read == null || read == half ? 1 : 0.35}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1((a * 180) / PI + 90)})">`;
          const parts = l.map((r, n) => [((r[half] ?? 0) / most) * 40, n] as const).filter(([v]) => v > 1.6);
          parts.forEach(([v, n], j) => {
            g += bar(-wide / 2, -from, wide, v, `var(${ROOFS[n]})`, true, j == parts.length - 1 ? 4 : 0);
            from += v + 1;
          });
          g += "</g>";
        }
        for (let t = Math.ceil((s.rise + 0.7) / 3) * 3; rx > 180 && t < s.set - 0.7; t += 3) {
          const [x, y] = at(s.part(t));
          const d = Math.hypot(x - cx, ground - y) || 1;
          g += label(x - ((x - cx) / d) * 20, y + ((ground - y) / d) * 20 + 4, String(t));
        }
        /* The house: one wall and one roof area for each sensor, folded at the corners. */
        const n = l.length;
        const wall = ground - 52;
        const ridge = wall - Math.min(104, ry * 0.42);
        const broad = rx > 180 ? 1.36 : 1.58;
        const eave = (i: number): Point => [cx + (i / n - 0.5) * rx * broad, wall + (i % n ? 7 : 0)];
        const top = (i: number): Point => [cx + (i / n - 0.5) * rx * 0.74, ridge];
        const poly = (q: Point[]) => q.map((k) => k.map(f1).join(" ")).join("L");
        const mid = (a: Point, b: Point, k: number): Point => [lp(a[0], b[0], k), lp(a[1], b[1], k)];
        const now = l.map((r) => (read == null ? 0 : (r[read] ?? 0)));
        const peak = read == null ? Math.max(...day, 0.01) : Math.max(...l.flat().map((v) => v ?? 0), 0.01);
        g += `<clipPath id="land"><rect width="${f1(p.w)}" height="${f1(ground)}"/></clipPath><g clip-path="url(#land)"><path class="shadow" d="M${poly([top(0), top(n), eave(n), [eave(n)[0] - 8, ground], [eave(0)[0] + 8, ground], eave(0)])}Z"/></g>`;
        for (let i = 0; i < n; i++) {
          const [a, b] = [eave(i), eave(i + 1)];
          const [c, d] = [top(i), top(i + 1)];
          const x0 = a[0] + (i ? 0 : 8);
          const x1 = b[0] - (i == n - 1 ? 8 : 0);
          g += `<path class="wall${i % 2 ? " turned" : ""}" d="M${poly([
            [x0, a[1]],
            [x1, b[1]],
            [x1, ground],
            [x0, ground],
          ])}Z"/>`;
          const v = read == null ? day[i]! : now[i]!;
          const q = `M${poly([c, d, b, a])}Z`;
          g += `<path class="tiles" d="${q}"/><path class="glow" d="${q}" fill="var(${ROOFS[i]})" opacity="${(v < 0.005 ? 0 : 0.22 + 0.78 * (v / peak)).toFixed(2)}"/>`;
          /* Light from above, as on every sheet. */
          g += `<path class="shine" d="${q}" fill="url(#shine)"/>`;
          /* Panels: three rows, in columns as wide as they are high. */
          const cols = Math.max(2, Math.round((b[0] - a[0]) / 34));
          let seams = "";
          for (let k = 1; k < 3; k++) seams += `M${poly([mid(c, a, k / 3), mid(d, b, k / 3)])}`;
          for (let k = 1; k < cols; k++) seams += `M${poly([mid(c, d, k / cols), mid(a, b, k / cols)])}`;
          g += `<path class="seams" d="${seams}"/><path class="edge" d="${q}"/>`;
          const m = (x0 + x1) / 2;
          g +=
            label(m, ground - 29, name(i)) +
            label(m, ground - 10, read == null ? kwh(v, f.lang) : watts(v, f.lang), "middle", "st");
        }
        g += `<line class="ground" x1="${f1(cx - rx - 54)}" x2="${f1(cx + rx + 54)}" y1="${f1(ground)}" y2="${f1(ground)}"/>`;
        g +=
          label(cx - rx, ground + 18, halfName(s.first, f.lang)) +
          label(cx + rx, ground + 18, halfName(s.first + s.n, f.lang));
        put(p.svg, raw(g));
        /* The sun is where it stands now, or at the moment that is read. At night it is gone. */
        const d = new Date();
        const hour = read == null ? d.getHours() + d.getMinutes() / 60 : read / 2 + 0.25;
        const up = read != null || (today && hour > s.rise && hour < s.set);
        const e = f.$(".sunny");
        e.hidden = !up;
        const [x, y] = at(s.part(hour));
        e.style.left = x + "px";
        e.style.top = y + "px";
      },
      probe: {
        label: "roofs",
        own: true,
        count: () => (data ? sky().n : 0),
        find(x) {
          const p = f.plot();
          if (!p) return 0;
          const { cx, rx } = shape(p.w, p.h);
          return Math.floor((Math.acos(cl((cx - x) / rx, -1, 1)) / PI) * sky().n);
        },
        mark(i) {
          const half = sky().first + i;
          return {
            x: 0,
            title: halfName(half, f.lang),
            rows: shown().l.map((r, n) => ({ name: name(n), value: watts(r[half] ?? 0, f.lang) })),
          };
        },
        change(i) {
          read = i == null ? null : sky().first + i;
          f.redraw();
        },
      },
    };
  },
};

export const split: Kind = {
  title: "sunWay",
  size: [6, 2],
  lacks: (_, s) => wants(s, "solar_energy"),
  make(f) {
    let data: Ledger | null = null;
    const shown = () => {
      const all = data ? complete(data, f.source, f.hass) : [];
      const of = (n: number) => sum(all.filter((r) => floor(r.start, "day") == +dayFrom(Date.now(), n)));
      const today = of(0);
      return today.pv > 0.05 ? { v: today, name: f.say("today") } : { v: of(-1), name: f.say("yesterday") };
    };
    return {
      more: () => (data ? shown().name : ""),
      body: () => html`<div class="ways"></div>`,
      uses: () => [f.source.solar_energy],
      async load(fresh) {
        data = await hoursOf(f.hass, f.source, fresh);
      },
      empty: () => !data?.rows.length,
      draw() {
        if (!data) return;
        const { v } = shown();
        const all = Math.max(v.pv, 0.001);
        const rows = (
          [
            ["direct", direct(v), SUN],
            ["toStore", f.source.charge_energy ? v.ch : null, STORE],
            ["toGrid", f.source.export_energy ? v.out : null, GRID],
          ] as const
        ).filter((r) => r[1] != null);
        put(
          f.$(".ways"),
          html`${strip(rows.map(([, x, c]) => [Math.min(1, x! / all), c]))}
          ${rows.map(
            ([n, x, c]) =>
              html`<div class="line">
                ${dash(c)}<span class="n">${f.say(n)}</span
                ><span class="v right">${nf(Math.min(1, x! / all) * 100, 0, f.lang)} %</span><b class="num">${kwh(x!, f.lang)}</b>
              </div>`,
          )}`,
        );
      },
    };
  },
};
