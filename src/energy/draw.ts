/* Drawing: sheets cut along a line, strips, rings and keys. The colour of a thing is the same in every graph. */
import { html, raw, type Raw } from "../ha/html";
import { nf } from "../kit/num";

export const SUN = "--c-sun";
export const STORE = "--c-store";
export const GRID = "--c-grid";
export type Point = [x: number, y: number];
export const f1 = (n: number) => n.toFixed(1);
export const esc = (s: unknown) => html`${s}`.s;

/** A soft line that never leaves the values: it is level at every peak. */
export function soft(p: Point[]): string {
  const n = p.length;
  if (!n) return "";
  const m = p.map((_, i) => {
    if (!i || i == n - 1) return 0;
    const a = (p[i]![1] - p[i - 1]![1]) / (p[i]![0] - p[i - 1]![0]);
    const b = (p[i + 1]![1] - p[i]![1]) / (p[i + 1]![0] - p[i]![0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return p.slice(1).reduce(
    (s, q, i) => {
      const o = p[i]!;
      const d = (q[0] - o[0]) / 3;
      return `${s}C${f1(o[0] + d)} ${f1(o[1] + m[i]! * d)} ${f1(q[0] - d)} ${f1(q[1] - m[i + 1]! * d)} ${f1(q[0])} ${f1(q[1])}`;
    },
    `M${f1(p[0]![0])} ${f1(p[0]![1])}`,
  );
}
/** A sheet cut along a line. It throws a shadow on what lies behind, and its edge catches light. */
export const hill = (p: Point[], base: number, fill: string) => {
  if (p.length < 2) return "";
  const d = soft(p);
  const x = f1(p[0]![0]);
  /* No shadow below the ground. */
  const floor = `<clipPath id="floor"><rect x="-20" y="-20" width="9999" height="${f1(base + 20)}"/></clipPath>`;
  return `${floor}<g clip-path="url(#floor)"><path class="cast" d="${d}V${f1(base - 4)}H${x}Z"/></g><path d="${d}V${f1(base)}H${x}Z" fill="${fill}"/><path class="cr" d="${d}"/>`;
};
export const fade = (id: string, a: string, b: string, y0: number, y1: number) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${f1(y0)}" y2="${f1(y1)}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
/** A line across the graph with its value above it, or to its left when there is room for it. */
export const level = (w: number, y: number, name: string, left = 0) =>
  `<line class="hl" x1="${left}" x2="${w}" y1="${f1(y)}" y2="${f1(y)}"/>` +
  (left
    ? `<text class="ax" x="${left - 8}" y="${f1(y + 4)}" text-anchor="end">${esc(name)}</text>`
    : `<text class="ax" x="0" y="${f1(y - 6)}">${esc(name)}</text>`);
export const label = (x: number, y: number, s: string, anchor = "middle", c = "ax") =>
  s ? `<text class="${c}" x="${f1(x)}" y="${f1(y)}" text-anchor="${anchor}">${esc(s)}</text>` : "";
/** A bar with a round end, standing up or hanging down. */
export const bar = (x: number, y: number, w: number, h: number, fill: string, up = true, round = 4) => {
  if (h < 0.5) return "";
  const r = Math.min(round, h, w / 2);
  const s = up ? -1 : 1;
  return `<path d="M${f1(x)} ${f1(y)}v${f1(s * (h - r))}q0 ${f1(s * r)} ${f1(r)} ${f1(s * r)}h${f1(w - 2 * r)}q${f1(r)} 0 ${f1(r)} ${f1(-s * r)}v${f1(-s * (h - r))}z" fill="${fill}"/>`;
};
export const dash = (color: string) => raw(`<i class="dash" style="--m:var(${color})"></i>`);
export const key = (color: string, name: string, value?: string): Raw =>
  html`<span class="key4">${dash(color)}<span>${name}</span>${value == null ? "" : html`<b>${value}</b>`}</span>`;
export const keys = (...l: Raw[]) => html`<span class="right legend">${l}</span>`;
/** A slot with coloured paper in it. */
export const strip = (l: [part: number, color: string, opacity?: number][]) =>
  html`<div class="line"><div class="strip c" aria-hidden="true">${l
    .filter(([p]) => p > 0.001)
    .map(([p, c, o = 1]) => raw(`<i style="flex:${p.toFixed(4)};--m:var(${c});opacity:${o}"></i>`))}</div></div>`;

/** kWh with as many digits as help. */
export const kwh = (v: number, lang: string) =>
  `${nf(v, v >= 1000 ? 0 : v < 0.095 && v > 0.004 ? 2 : 1, lang)}\u00a0kWh`;
/** Power: watts below one kilowatt. */
export const watts = (v: number, lang: string) =>
  v < 0.995 ? `${nf(v * 1000, 0, lang)}\u00a0W` : `${nf(v, 1, lang)}\u00a0kW`;
export const money = (v: number, lang: string, currency = "EUR") =>
  new Intl.NumberFormat(lang, {
    style: "currency",
    currency,
    minimumFractionDigits: v >= 100 ? 0 : 2,
    maximumFractionDigits: v >= 100 ? 0 : 2,
  }).format(v);
/** Round steps for at most n lines. */
export const step = (max: number, n = 4) => {
  const r = max / n || 1;
  const p = 10 ** Math.floor(Math.log10(r));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= r * 0.999)!;
};
export const upTo = (max: number, by: number, from = by) => {
  const out: number[] = [];
  for (let v = from; v <= max + by * 1e-6; v += by) out.push(Math.round(v * 1e6) / 1e6 || 0);
  return out;
};
export const digits = (by: number) =>
  [0, 1, 2, 3].find((d) => Math.abs(by * 10 ** d - Math.round(by * 10 ** d)) < 1e-6) ?? 3;
