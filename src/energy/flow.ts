/* The flow: grooves are cut into the sheet and always there. Light runs in those that carry power, wider for more. */
import { html, raw, type Raw } from "../ha/html";
import { icon } from "../kit/icons";
import { calm } from "../kit/motion";
import type { Say, Word } from "../kit/words";
import { esc, f1, GRID, kwh, STORE, SUN, watts } from "./draw";
import type { Flow, Source } from "./data";
import type { Door } from "./view";

/** Half a disc, the radius of the home, and how far its name is from a disc. */
const DISC = 26;
const RING = 47;
const PI = Math.PI;
const THINGS: { door: Door; name: Word; icon: string; color: string; back?: Word }[] = [
  { door: "solar", name: "sun", icon: "sun", color: SUN },
  { door: "grid", name: "grid", icon: "pylon", color: GRID, back: "fedIn" },
  { door: "battery", name: "store", icon: "battery", color: STORE, back: "charged" },
];
const there = (s: Source) =>
  THINGS.filter(
    (t) => t.door == "grid" || (t.door == "solar" ? (s.solar ?? s.solar_energy) : (s.battery ?? s.charge_energy)),
  );

export const wires = (s: Source, say: Say): Raw =>
  html`<div class="wire">
    <svg class="wires" aria-hidden="true"></svg>
    ${there(s).map(
      (t) =>
        html`<button type="button" class="g node" data-door="${t.door}" aria-label="${say("openPage", { n: say(t.name) })}">
          ${raw(icon(t.icon))}
        </button>`,
    )}<span class="s node home">${raw(icon("house"))}</span>
  </div>`;

export function drawFlow(
  host: HTMLElement,
  v: Flow,
  unit: "kW" | "kWh",
  s: Source,
  say: Say,
  lang: string,
  home: boolean,
) {
  const w = host.clientWidth;
  const h = host.clientHeight;
  if (!w || !h) return;
  const cx = w - RING - 12;
  const cy = h / 2 - 14;
  const val = (x: number) => (unit == "kW" ? watts(x, lang) : kwh(x, lang));
  const on = (x: number) => x >= 0.01;
  const most = Math.max(v.pv, v.buy, v.dis, v.ch, v.out, 0.01);
  const t = performance.now() / 1000;
  const from = DISC * 2 + 12;
  const groove = (p: string) => `<path d="${p}" class="cut2"/><path d="${p}" class="cut1"/>`;
  const light = (p: string, x: number, c: string) => {
    const k = Math.sqrt(x / most);
    const wide = 3 + 5 * k;
    const time = 3.4 - 1.8 * k;
    return (
      `<path d="${p}" class="ray" stroke="var(${c})" stroke-width="${f1(wide)}"/>` +
      `<path d="${p}" pathLength="100" class="ray bead" stroke-width="${f1(wide / 2)}" style="animation-duration:${time.toFixed(2)}s;animation-delay:${(-(t % time)).toFixed(2)}s"/>`
    );
  };
  /* From the disc along the line, then into the ring, straight towards its middle. */
  const way = (y: number, a: number, back: boolean) => {
    const ex = cx + Math.cos(a) * (RING + 17);
    const ey = cy + Math.sin(a) * (RING + 17);
    if (Math.abs(a) == PI)
      return back ? `M${f1(ex + 5)} ${f1(y)}L${from + 6} ${f1(y)}` : `M${from} ${f1(y)}L${f1(ex)} ${f1(y)}`;
    const bend = Math.min(w * 0.5, ex - 56);
    const q: [number, number][] = [
      [from, y],
      [bend, y],
      [bend + (ex - bend) * 0.62, y],
      [ex + Math.cos(a) * 34, ey + Math.sin(a) * 34],
      [ex, ey],
    ];
    if (back) q.reverse();
    const p = q.map((k) => `${f1(k[0])} ${f1(k[1])}`);
    return back ? `M${p[0]}C${p[1]} ${p[2]} ${p[3]}L${p[4]}` : `M${p[0]}L${p[1]}C${p[2]} ${p[3]} ${p[4]}`;
  };
  const tip = (x: number, y: number, a: number, c: string) =>
    `<path class="tipp" d="M-5 -6 2 0-5 6" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1((a * 180) / PI)})" stroke="var(${c})"/>`;

  const things = there(s);
  const n = things.length;
  const place = (i: number) =>
    n == 1 || (n == 3 && i == 1)
      ? { y: cy, a: PI, b: PI }
      : i == 0
        ? { y: h * (n == 3 ? 0.16 : 0.24), a: -PI * 0.75, b: -PI * 0.86 }
        : { y: h * (n == 3 ? 0.84 : 0.76) - 14, a: PI * 0.84, b: PI * 0.73 };
  const discs = host.querySelectorAll<HTMLElement>(".node");
  let cuts = "";
  let top = "";
  things.forEach((r, i) => {
    const { y, a, b } = place(i);
    const go = { solar: v.pv, grid: v.buy, battery: v.dis }[r.door];
    const back = { solar: 0, grid: v.out, battery: v.ch }[r.door];
    const two = on(go) && on(back);
    const name = (at: number, x: string, strong: boolean) =>
      `<text x="${from + 2}" y="${f1(at)}"><tspan class="nm">${esc(say(r.name))}</tspan><tspan dx="7" class="${strong ? "vl" : "ax"}">${esc(x)}</tspan></text>`;
    if (on(back) && !two) {
      const p = way(y, a, true);
      cuts += groove(p);
      top += light(p, back, SUN) + tip(from - 3, y, PI, SUN) + name(y - 15, val(back), true);
      top += `<text class="ax" x="${from + 2}" y="${f1(y + 26)}">${esc(say(r.back!))}</text>`;
    } else {
      const y1 = two ? y - 7 : y;
      const p = way(y1, a, false);
      const flat = a == PI;
      cuts += groove(p);
      if (on(go))
        top +=
          light(p, go, r.color) +
          tip(cx + Math.cos(a) * (RING + 11), flat ? y1 : cy + Math.sin(a) * (RING + 11), a + PI, r.color);
      top += name(y1 - 15, on(go) ? val(go) : say("rests"), on(go));
      if (two) {
        const q = way(y + 7, b, true);
        cuts += groove(q);
        top += light(q, back, SUN) + tip(from - 3, y + 7, PI, SUN);
        top += `<text x="${from + 2}" y="${f1(y + 33)}"><tspan class="st">${esc(val(back))}</tspan><tspan dx="5" class="ax">${esc(say(r.back!))}</tspan></text>`;
      }
    }
    const e = discs[i]!;
    e.style.left = "0";
    e.style.top = y - DISC + "px";
    e.style.setProperty("--m", `var(${r.color})`);
    e.toggleAttribute("data-on", on(go) || on(back));
  });
  /* The ring is the home. It wears the colours of what it lives on. */
  const len = 2 * PI * RING;
  const mix = (
    [
      [Math.max(0, v.pv - v.out - v.ch), SUN],
      [v.dis, STORE],
      [v.buy, GRID],
    ] as [number, string][]
  ).filter(([x]) => on(x));
  const all = mix.reduce((q, [x]) => q + x, 0) || 1;
  const gap = mix.length > 1 ? 12 : 0;
  let at = 0;
  const ring = mix
    .map(([x, c]) => {
      const part = (x / all) * len;
      const o = at + gap / 2;
      at += part;
      return `<circle class="ray" cx="${f1(cx)}" cy="${f1(cy)}" r="${RING}" stroke="var(${c})" stroke-width="8" stroke-dasharray="${f1(Math.max(0.1, part - gap))} ${f1(len)}" stroke-dashoffset="${f1(-o)}" transform="rotate(-90 ${f1(cx)} ${f1(cy)})"/>`;
    })
    .join("");
  const round = `M${f1(cx - RING)} ${f1(cy)}a${RING} ${RING} 0 1 1 ${2 * RING} 0a${RING} ${RING} 0 1 1 ${-2 * RING} 0`;
  host.querySelector(".wires")!.innerHTML =
    cuts +
    groove(round) +
    top +
    ring +
    `<text class="nm" x="${f1(cx)}" y="${f1(cy + RING + 31)}" text-anchor="middle">${esc(say("house"))}</text>` +
    (home
      ? `<text class="vl" x="${f1(cx)}" y="${f1(cy + RING + 53)}" text-anchor="middle">${esc(val(v.load))}</text>`
      : "");
  const me = discs[n]!;
  me.style.left = cx - DISC + "px";
  me.style.top = cy - DISC + "px";
}

/** Slides from the values shown to new ones. */
export function slide(draw: (v: Flow) => void) {
  let now: Flow | null = null;
  let goal: Flow | null = null;
  let frame = 0;
  const same = (a: Flow | null, b: Flow) => !!a && (Object.keys(b) as (keyof Flow)[]).every((k) => a[k] == b[k]);
  return {
    to(v: Flow) {
      /* A new size draws the same values again, at once. */
      if (same(goal, v)) return frame ? undefined : draw(v);
      cancelAnimationFrame(frame);
      frame = 0;
      const old = now;
      goal = v;
      if (!old || calm.matches) return draw((now = v));
      const start = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, Math.max(0, (t - start) / 480));
        const q = 1 - (1 - k) ** 3;
        now = Object.fromEntries(
          (Object.keys(v) as (keyof Flow)[]).map((n) => [n, old[n] + (v[n] - old[n]) * q]),
        ) as unknown as Flow;
        frame = k < 1 ? requestAnimationFrame(step) : 0;
        draw(k < 1 ? now : (now = v));
      };
      frame = requestAnimationFrame(step);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      goal = null;
    },
  };
}

/** One sentence about where the power comes from. */
export function sentence(v: Flow): Word {
  const sun = Math.max(0, v.pv - v.out - v.ch);
  const home = Math.max(v.load, 0.01);
  const store = v.ch > 0.1;
  const out = v.out > 0.1;
  if (sun > home * 0.9) return store && out ? "saySunAll" : out ? "saySunOut" : store ? "saySunStore" : "saySun";
  if (v.dis > home * 0.9) return "sayStore";
  if (v.buy > home * 0.9) return "sayGrid";
  const [a, b, c] = [sun > 0.05, v.dis > 0.05, v.buy > 0.05];
  return a && b && c
    ? "sayThree"
    : a && c
      ? "saySunGrid"
      : a && b
        ? "saySunBat"
        : b
          ? c
            ? "sayBatGrid"
            : "sayStore"
          : a
            ? "saySun"
            : "sayGrid";
}
