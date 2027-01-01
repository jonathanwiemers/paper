/* Motion. Nothing here is needed to see or use a component: if an animation never runs, the end state is already there. */
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const spring = CSS.supports("transition-timing-function", "linear(0,1)")
  ? "linear(0,.096,.298,.534,.752,.924,1.041,1.106,1.128,1.121,1.098,1.068,1.039,1.015,.998,.988,.984,.984,.986,.99,.994,.997,1,1.001,1.002,1)"
  : "cubic-bezier(.3,1.35,.5,1)";
const EASE = "cubic-bezier(.3,.7,.3,1)";

export const still = () => calm.matches || document.hidden;
export const anim = (e: Element | null | undefined, k: Keyframe[], o: KeyframeAnimationOptions) =>
  e && !still() ? e.animate(k, { easing: EASE, ...o }) : null;
const soon = (e: Element, ms: number) => setTimeout(() => e.remove(), ms);
const mark = (cls: string, x: number | string, y: number | string, unit = "%") => {
  const i = document.createElement("i");
  i.className = cls;
  i.style.cssText = `--x:${x}${unit};--y:${y}${unit}`;
  return i;
};

/* Where the finger was last. Lamps fill from there, popups unfold from there. */
export interface Touch {
  x: number;
  y: number;
  t: number;
  el: HTMLElement | null;
}
let touch: Touch = { x: 0, y: 0, t: -1e9, el: null };
export const last = () => touch;

const within = (e: Element, x: number, y: number): [number, number] => {
  const r = e.getBoundingClientRect();
  return [((x - r.left) / r.width) * 100, ((y - r.top) / r.height) * 100];
};
/* Home Assistant has many other elements on the page; only ours answer. */
const ours = (ev: Event): Element | null => {
  const t = ev.composedPath()[0];
  if (!(t instanceof Element)) return null;
  const root = t.getRootNode();
  return root instanceof ShadowRoot && root.host.localName.startsWith("paper-") ? t : null;
};

addEventListener(
  "pointerdown",
  (ev) => {
    const t = ours(ev);
    if (!t) return;
    touch = { x: ev.clientX, y: ev.clientY, t: performance.now(), el: t.closest("button") };
    const g = t.closest<HTMLElement>(".g:not(.blur)");
    if (!g || still() || t.matches("input,:disabled") || g.closest("[data-off]")) return;
    const [x, y] = within(g, ev.clientX, ev.clientY);
    const i = mark("tap", x, y);
    g.append(i);
    soon(i, 800);
    if (g.matches(".lamp,.cat,.open")) {
      g.style.setProperty("--ry", (x - 50) * 0.14 + "deg");
      g.style.setProperty("--rx", (50 - y) * 0.14 + "deg");
      g.setAttribute("data-press", "");
      const up = () => {
        g.removeAttribute("data-press");
        removeEventListener("pointerup", up);
        removeEventListener("pointercancel", up);
      };
      addEventListener("pointerup", up);
      addEventListener("pointercancel", up);
    }
  },
  true,
);
addEventListener(
  "keydown",
  (ev) => {
    if (ev.key != "Enter" && ev.key != " ") return;
    const b = ours(ev)?.closest("button");
    if (!b) return;
    const r = b.getBoundingClientRect();
    touch = { x: r.left + r.width / 2, y: r.top + r.height / 2, t: performance.now(), el: b };
  },
  true,
);

/* Lit: switch a pane on or off and let the light pour in from the finger */
export function lit(e: HTMLElement, on: unknown) {
  on = !!on;
  if (e.hasAttribute("data-on") == on) return;
  const moves = !still() && performance.now() - touch.t <= 4000;
  /* Measured first: measuring after the switch would start the change of colour before the light is there. */
  let [x, y] = moves ? within(e, touch.x, touch.y) : [0, 0];
  e.toggleAttribute("data-on", !!on);
  if (!moves) return;
  if (x < 0 || x > 100 || y < 0 || y > 100) [x, y] = [50, 60];
  e.querySelectorAll(".pour").forEach((p) => p.remove());
  const i = mark("pour " + (on ? "fill" : "drain"), x, y);
  e.append(i);
  soon(i, 740);
}

/* Glide: the pill of an index slides to the new choice. render() draws the new state. */
export function glide(box: HTMLElement, render: () => void) {
  const at = () => {
    const b = box.querySelector<HTMLElement>("[aria-selected=true]");
    return b && { left: b.offsetLeft, width: b.offsetWidth, top: b.offsetTop, height: b.offsetHeight };
  };
  const a = at();
  render();
  const b = at();
  if (!a || !b || a.left == b.left || still()) return;
  const i = document.createElement("i");
  i.className = "g pill";
  i.style.cssText = `left:${b.left}px;width:${b.width}px;top:${b.top}px;height:${b.height}px`;
  box.append(i);
  box.classList.add("gliding");
  i.animate(
    [
      { left: a.left + "px", width: a.width + "px" },
      { left: b.left + "px", width: b.width + "px" },
    ],
    { duration: 480, easing: spring },
  );
  setTimeout(() => {
    i.remove();
    if (!box.querySelector(".pill")) box.classList.remove("gliding");
  }, 480);
}

/* Nod: a small icon answers */
export const nod = (e: Element | null | undefined) =>
  anim(
    e,
    [
      { transform: "none" },
      { transform: "rotate(-14deg) scale(1.1)" },
      { transform: "rotate(10deg) scale(1.1)" },
      { transform: "rotate(-5deg)" },
      { transform: "none" },
    ],
    { duration: 520 },
  );

/* Unfold: a popup opens out of the key that asked for it, and folds back into it */
const folded = (p: HTMLElement, from: Element | null) => {
  const r = p.getBoundingClientRect();
  const k = r.width / p.offsetWidth || 1;
  const f = from?.isConnected
    ? from.getBoundingClientRect()
    : { left: r.left, top: r.bottom, width: r.width, height: 0 };
  const x = (f.left + f.width / 2 - r.left - r.width / 2) / k;
  const y = (f.top + f.height / 2 - r.top - r.height / 2) / k;
  return `perspective(1600px) translate(${x}px,${y}px) scale(${Math.max(0.2, Math.min(1, f.width / r.width))},.3) rotateX(-64deg)`;
};
export function unfold(p: HTMLElement, from: Element | null, rows: Iterable<Element> = []) {
  if (still()) return;
  p.animate(
    [
      { transform: folded(p, from), opacity: 0 },
      { opacity: 1, offset: 0.3 },
      { transform: "perspective(1600px)", opacity: 1 },
    ],
    { duration: 560, easing: spring },
  );
  [...rows].forEach((e, i) =>
    e.animate(
      [
        { transform: "translateY(16px)", opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 320, delay: 90 + i * 22, easing: EASE, fill: "backwards" },
    ),
  );
}
export function fold(p: HTMLElement, from: Element | null): Promise<void> {
  if (still()) return Promise.resolve();
  p.animate(
    [
      { transform: "perspective(1600px)", opacity: 1 },
      { transform: folded(p, from), opacity: 0 },
    ],
    { duration: 240, easing: "cubic-bezier(.5,0,.8,.4)", fill: "forwards" },
  );
  return new Promise((r) =>
    setTimeout(() => {
      p.getAnimations().forEach((a) => a.cancel());
      r();
    }, 230),
  );
}

/* Wave: a scene runs through the board from the key you pressed. Each sheet dips as it passes. Returns how long it takes. */
export function wave(
  root: HTMLElement,
  sheets: HTMLElement[],
  from: { x: number; y: number },
  hit: (e: HTMLElement) => void = () => {},
): number {
  if (still()) {
    sheets.forEach(hit);
    return 0;
  }
  const o = root.getBoundingClientRect();
  const k = o.width / root.offsetWidth || 1;
  const i = mark("wave", (from.x - o.left) / k, (from.y - o.top) / k, "px");
  root.append(i);
  soon(i, 1250);
  let max = 0;
  for (const e of sheets) {
    const r = e.getBoundingClientRect();
    const d = (Math.hypot(r.left + r.width / 2 - from.x, r.top + r.height / 2 - from.y) / k) * 0.75;
    max = Math.max(max, d);
    e.animate(
      [
        { transform: "none" },
        { transform: "translateY(5px) scale(.982)" },
        { transform: "translateY(-2px) scale(1.004)" },
        { transform: "none" },
      ],
      { duration: 640, delay: d, easing: "ease-in-out" },
    );
    setTimeout(() => hit(e), d + 160);
  }
  return max + 200;
}
/** The outermost sheets and panes inside an element, which are what the wave moves. */
export const sheetsIn = (root: ParentNode): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(".s,.g")].filter((e) => e.offsetWidth && !e.parentElement?.closest(".s,.g"));

/* Came: values just arrived, so they fade in once */
export const came = (e: Element) => {
  e.setAttribute("data-came", "");
  setTimeout(() => e.removeAttribute("data-came"), 400);
};
