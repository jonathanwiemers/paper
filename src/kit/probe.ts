/* Probe: a line across a graph, with the values of that moment beside it. Hover with a mouse, touch and drag, or use the arrow keys. */
import { html, put, text } from "../ha/html";
import { cl } from "./num";

export interface Mark {
  /** Distance from the left edge of the graph. */
  x: number;
  title: string;
  /** y puts a dot on the line. */
  rows: { name: string; value: string; color?: string; y?: number }[];
}
export interface ProbeOptions {
  /** How many moments the graph has. Zero while there is nothing to read. */
  count(): number;
  mark(i: number): Mark | null;
  /** Which moment lies at this distance from the left edge. */
  find?(x: number): number;
  /** The graph shows the moment itself, so there is no line and no pane. */
  own?: boolean;
  /** The moment that is read, or null once nobody reads any more. */
  change?(i: number | null): void;
}
/** How long the values stay after a finger has gone, since it hid them. */
const STAY = 4000;

export function probe(host: HTMLElement, label: string, o: ProbeOptions) {
  const e = document.createElement("div");
  e.className = "probe";
  e.hidden = true;
  e.innerHTML = `<i class="at"></i><div class="dots"></div><div class="tip"><b></b><dl></dl></div>`;
  host.append(e);
  host.classList.add("probed");
  host.tabIndex = 0;
  host.setAttribute("role", "slider");
  host.setAttribute("aria-label", label);
  const tip = e.querySelector<HTMLElement>(".tip")!;
  let now: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const draw = () => {
    const n = o.count();
    const last = Math.max(0, n - 1);
    if (now != null && now > last) now = n ? last : null;
    const m = n ? o.mark(now ?? last) : null;
    host.setAttribute("aria-valuemin", "0");
    host.setAttribute("aria-valuemax", String(last));
    host.setAttribute("aria-valuenow", String(now ?? last));
    host.setAttribute("aria-valuetext", m ? [m.title, ...m.rows.map((r) => `${r.name} ${r.value}`)].join(", ") : "");
    e.hidden = now == null || !m || !!o.own;
    if (e.hidden || !m) return;
    e.style.setProperty("--at", m.x + "px");
    text(tip.querySelector("b")!, m.title);
    put(
      tip.querySelector("dl")!,
      html`${m.rows.map(
        (r) => html`<div><dt style="${r.color ? `--m:var(${r.color})` : ""}">${r.name}</dt><dd>${r.value}</dd></div>`,
      )}`,
    );
    put(
      e.querySelector(".dots")!,
      html`${m.rows.map((r) => (r.y == null ? "" : html`<i style="top:${r.y.toFixed(1)}px"></i>`))}`,
    );
    /* Beside the line, on the side that has room. */
    const w = tip.offsetWidth;
    const right = m.x + w + 12 <= host.clientWidth;
    const left = right ? m.x + 12 : Math.max(0, m.x - w - 12);
    tip.style.left = left + "px";
    /* A narrow graph has room on neither side. Then it goes where it covers no dot. */
    const h = tip.offsetHeight;
    const dots = left + w > m.x - 8 && left < m.x + 8 ? m.rows.flatMap((r) => (r.y == null ? [] : [r.y])) : [];
    let top = 0;
    while (dots.some((y) => y > top - 8 && y < top + h + 8) && top + h < host.clientHeight) top += 8;
    tip.style.top = (top + h > host.clientHeight ? 0 : top) + "px";
  };
  const go = (i: number | null) => {
    clearTimeout(timer);
    if (i === now) return;
    now = i;
    draw();
    o.change?.(i);
  };
  const aim = (ev: PointerEvent) => {
    const n = o.count();
    if (!n) return;
    /* A board is scaled as a whole, so a step on the screen is not a step in the graph. */
    const r = host.getBoundingClientRect();
    const x = ((ev.clientX - r.left) * host.offsetWidth) / (r.width || 1);
    go(cl(o.find ? o.find(x) : Math.round((x / host.clientWidth) * (n - 1)), 0, n - 1));
  };
  host.addEventListener("pointerdown", aim);
  host.addEventListener("pointermove", aim);
  host.addEventListener("pointerleave", (ev) => {
    clearTimeout(timer);
    if (ev.pointerType == "mouse") go(null);
    else timer = setTimeout(() => go(null), STAY);
  });
  /* The page scrolls instead. */
  host.addEventListener("pointercancel", () => go(null));
  host.addEventListener("blur", () => go(null));
  host.addEventListener("keydown", (ev) => {
    const n = o.count();
    const i = now ?? n - 1;
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, PageDown: i - 12, PageUp: i + 12, Home: 0, End: n - 1 }[ev.key];
    if (ev.key == "Escape") go(null);
    if (to == null || !n) return;
    ev.preventDefault();
    go(cl(to, 0, n - 1));
  });
  /* Who comes back later finds the graph as it is now. Nothing is drawn here, since the view may be on its way out. */
  const stop = () => {
    clearTimeout(timer);
    now = null;
    e.hidden = true;
  };
  return { draw, stop };
}
