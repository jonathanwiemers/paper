/* A tagged template that escapes every value, so a name from Home Assistant can never become markup. */
export class Raw {
  constructor(readonly s: string) {}
}
export const raw = (s: string) => new Raw(s);
const part = (v: unknown): string =>
  v instanceof Raw
    ? v.s
    : Array.isArray(v)
      ? v.map(part).join("")
      : v == null || v === false
        ? ""
        : String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const html = (s: TemplateStringsArray, ...v: unknown[]) =>
  new Raw(s.reduce((a, t, i) => a + part(v[i - 1]) + t));

const before = new WeakMap<Element, string>();
/** Writes markup only when it changed, so running animations and focus survive an update. */
export function put(e: Element, h: Raw): boolean {
  if (before.get(e) === h.s) return false;
  before.set(e, h.s);
  e.innerHTML = h.s;
  return true;
}
export const text = (e: Element, s: string) => {
  if (e.textContent !== s) e.textContent = s;
};
