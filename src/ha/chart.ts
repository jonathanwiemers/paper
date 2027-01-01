/* Numbers to lines. null means: nothing is known for this moment, so the line has a gap. */
export type Point = [time: number, value: number | null];

/** Values at evenly spread moments. Each value holds until the next one. */
export function resample(points: Point[], start: number, end: number, steps: number): (number | null)[] {
  const out: (number | null)[] = [];
  let i = -1;
  for (let n = 0; n < steps; n++) {
    const t = start + ((end - start) * n) / (steps - 1);
    while (i + 1 < points.length && points[i + 1]![0] <= t) i++;
    out.push(i < 0 ? null : points[i]![1]);
  }
  return out;
}

/** Round limits and at most five lines. Zero is always one of them. */
export function scale(min: number, max: number): { min: number; max: number; ticks: number[] } {
  const raw = (max - min) / 4;
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? p * 10;
  const lo = Math.floor(min / step + 1e-9) * step;
  const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6 || 0);
  return { min: lo, max: hi, ticks };
}

type Map1 = (v: number) => number;
const runs = (l: (number | null)[]) => {
  const out: [number, number][][] = [];
  let on = false;
  l.forEach((v, i) => {
    if (v == null) on = false;
    else {
      if (!on) out.push([]);
      on = true;
      out.at(-1)!.push([i, v]);
    }
  });
  return out;
};
const path = (r: [number, number][], x: Map1, y: Map1) =>
  r.map(([i, v], n) => `${n ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
export const line = (l: (number | null)[], x: Map1, y: Map1) =>
  runs(l)
    .map((r) => path(r, x, y))
    .join("");
export const area = (l: (number | null)[], x: Map1, y: Map1) =>
  runs(l)
    .map(
      (r) =>
        `${path(r, x, y)}L${x(r.at(-1)![0]).toFixed(1)} ${y(0).toFixed(1)}L${x(r[0]![0]).toFixed(1)} ${y(0).toFixed(1)}Z`,
    )
    .join("");
