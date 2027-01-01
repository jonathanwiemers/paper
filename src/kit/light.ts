/* Light engine: time of day in, custom properties out. Here 6 is sunrise and 20 is sunset, whatever the clock says. */
import { cl, lp, sm } from "./num";

type Rgb = number[];
type Stops = [number, string, string, string][];

const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: Rgb, b: Rgb, k: number): Rgb => a.map((v, i) => lp(v, b[i]!, k));
const rgb = (c: Rgb) => `rgb(${c.map(Math.round).join(" ")})`;
const rgba = (c: Rgb, a: number) => `rgb(${c.map(Math.round).join(" ")}/${a})`;

/* The sky at key hours: three soft stops each. Day and night are separate, so text never meets a mid grey. */
const DAY: Stops = [
  [6, "#f4cfc4", "#f2dfe0", "#e0e3f1"],
  [9.5, "#d6e6f8", "#e8eef6", "#f8ecdd"],
  [13.5, "#cde3fb", "#e2edf9", "#f5f2e8"],
  [17, "#dde3f5", "#f1e7e4", "#fcdcbe"],
  [20, "#e9c6d3", "#f4c8b6", "#f9c096"],
];
const NIGHT: Stops = [
  [0, "#12162b", "#1a1f3a", "#262a49"],
  [4.5, "#12162b", "#1a1f3a", "#262a49"],
  [6.1, "#23264a", "#352f50", "#553f54"],
  [19.9, "#23264a", "#352f50", "#573f52"],
  [22.5, "#151a33", "#1d2342", "#2b2e50"],
  [24, "#12162b", "#1a1f3a", "#262a49"],
];
const at = (stops: Stops, t: number): [Rgb, Rgb, Rgb] => {
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1]![0]) i++;
  const a = stops[i]!;
  const b = stops[i + 1]!;
  const k = cl((t - a[0]) / (b[0] - a[0]));
  return [mix(hex(a[1]), hex(b[1]), k), mix(hex(a[2]), hex(b[2]), k), mix(hex(a[3]), hex(b[3]), k)];
};

export interface Light {
  vars: Record<string, string>;
  dark: boolean;
  /** Height of the sun in degrees, 0 at night. */
  h: number;
  low: number;
  sx: number;
  sha: number;
  glow: number;
}

export function light(t: number): Light {
  const a = (Math.PI * (t - 6)) / 14;
  const e = Math.sin(a);
  const d = sm((e + 0.12) / 0.3);
  const c0 = sm((d - 0.3) / 0.3);
  const c = c0 < 0.5 ? c0 * 0.36 : 1 - (1 - c0) * 0.36;
  const low = sm(1 - cl(e) / 0.6) * c;
  const len = lp(1.75, 0.75, cl(e));
  const sx = lp(0.25, cl(Math.cos(a), -1, 1) * len, d);
  const sy = lp(0.95, lp(0.75, 1.15, cl(e)), d);
  const warm = t < 13 ? [255, 232, 222] : [255, 222, 196];
  const dark = c0 < 0.5;
  const [k1, k2, k3] = at(dark ? NIGHT : DAY, t);
  const tint = (x: Rgb) => x.map((v, i) => v * lp(1, warm[i]! / 255, low * 0.6));
  const ink = hex(dark ? "#f4f2f0" : "#1d2030");
  const paper = dark ? mix(hex("#3a3f58"), k2, 0.12) : tint(hex("#fffefc"));
  const white = [255, 255, 255];
  const num = {
    sx,
    sy,
    sha: lp(0.38, lp(0.14, 0.17, cl(e)), c),
    rim: lp(0.13, 0.95, c),
    glow: lp(0.9, 0.6, c),
    g1: dark ? 0.12 : 0.88,
    ge: dark ? 0.13 : 0.6,
    gr: dark ? 0.34 : 0.95,
  };
  const vars: Record<string, string> = {
    sk1: rgb(k1),
    sk2: rgb(k2),
    sk3: rgb(k3),
    ground: rgb(k2),
    ink: rgb(ink),
    soft: rgb(mix(ink, k2, dark ? 0.15 : 0.21)),
    paper: rgb(paper),
    paperlo: rgb(dark ? mix(paper, k1, 0.42) : mix(paper, k3, 0.42)),
    part: rgb(hex(dark ? "#f1f3fa" : "#ffffff")),
    partlo: rgb(dark ? hex("#8d96b3") : mix(k1, hex("#b9c6da"), 0.35)),
    wet: rgb(mix(paper, hex(dark ? "#6aa6d6" : "#7db4dc"), dark ? 0.3 : 0.36)),
    wet2: rgb(mix(paper, hex(dark ? "#5d8fd6" : "#6f9fdc"), dark ? 0.5 : 0.56)),
    sky: rgb(dark ? mix(k1, hex("#0c1024"), 0.45) : mix(k1, hex("#8cc0ee"), 0.55 * (1 - low))),
    hill: rgb(mix(hex("#131731"), mix(hex("#86a59a"), hex("#8a6a78"), low), dark ? 0 : 1)),
    deep: dark ? "rgb(4 6 22/.42)" : "rgb(52 64 104/.13)",
    gt: dark ? "rgb(190 205 255/.07)" : rgba(mix(k1, hex("#a9c2e6"), 0.28), 0.62),
    e1: dark ? "rgb(236 240 255/.62)" : "#fff",
    e2: dark ? "rgb(214 222 255/.13)" : "rgb(255 255 255/.5)",
    e3: dark ? "rgb(150 190 255/.34)" : "rgb(214 236 255/.95)",
    e4: dark ? "rgb(255 206 178/.42)" : "rgb(255 226 206/.95)",
    beam: dark ? "rgb(206 216 255/.15)" : "rgb(255 255 255/.92)",
    touch: dark ? "rgb(200 214 255/.34)" : "rgb(255 255 255/.95)",
    shade: dark ? "rgb(3 5 20/.12)" : "rgb(52 62 104/.07)",
    glint: dark ? "#ffe2ae" : "#f0a548",
    dir: sx < 0 ? "-1" : "1",
    dull: dark ? "#b9b09a" : "#ece4d2",
    dull2: dark ? "#a59b84" : "#d9ccb4",
    disc: dark ? "rgb(226 232 255/.9)" : low > 0.4 ? "#fff3d6" : "#fffdf2",
    pane1: dark ? "rgb(64 68 102/.92)" : "rgb(255 255 255/.92)",
    pane2: dark ? "rgb(40 44 72/.94)" : rgba(mix(k1, white, 0.5), 0.92),
    "c-sun": dark ? "#d98324" : "#e0861a",
    "c-store": dark ? "#10a187" : "#0a9a80",
    "c-grid": dark ? "#7c96f4" : "#4a62d0",
    alert: dark ? "#ff9a86" : "#a81f26",
    ang: ((Math.atan2(sx, -sy) * 180) / Math.PI).toFixed(1) + "deg",
    sunx: (50 - 46 * cl(Math.cos(a), -1, 1)).toFixed(1) + "%",
    suny: lp(62, -8, cl(e)).toFixed(1) + "%",
    halo: dark ? "150 170 255/.1" : low > 0.4 ? "255 232 196/.85" : "255 253 240/.85",
    shc: dark ? "3 5 20" : low > 0.4 ? "120 66 62" : "52 62 104",
  };
  for (const [k, v] of Object.entries(num)) vars[k] = v.toFixed(3);
  return { vars, dark, h: e > 0 ? Math.round(e * 58) : 0, low, sx, sha: num.sha, glow: num.glow };
}

/** Clock hour to light hour: the real sunrise becomes 6, the real sunset 20. All in hours, 0 to 24. */
export function lightHour(now: number, rise = 6, set = 20): number {
  const day = (((set - rise) % 24) + 24) % 24 || 14;
  const since = (((now - rise) % 24) + 24) % 24;
  return since <= day ? 6 + (since / day) * 14 : (20 + ((since - day) / (24 - day)) * 10) % 24;
}
