export const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const sm = (v: number) => ((v = cl(v)), v * v * (3 - 2 * v));
export const lp = (a: number, b: number, k: number) => a + (b - a) * k;
export const nf = (v: number, d = 1, lang = "de-DE") =>
  v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "\u2212");
