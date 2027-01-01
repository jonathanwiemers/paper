/* Blind: 100 is open, as in Home Assistant. goal is the wish, pos is where the slats really are. */
import { cl, lp } from "./num";
import { anim } from "./motion";
import { words, type Say } from "./words";

export const LEVELS = [100, 75, 50, 25, 0];
const nearest = (g: number) => LEVELS.reduce((a, l, i) => (Math.abs(l - g) < Math.abs(LEVELS[a]! - g) ? i : a), 0);

export interface BlindState {
  pos: number;
  goal: number;
  /** Asked, and the device has not moved yet. */
  sent?: boolean;
  fail?: boolean;
  /** The position is not known. */
  busy?: boolean;
  /** Some blinds only know open and closed, so a number would be made up. */
  rough?: boolean;
  /** False when nothing that moves could be stopped. */
  stops?: boolean;
  /** Nobody knows where it is, but it can be moved. */
  unsure?: boolean;
  /** Replaces the resting text. */
  say?: string;
}
/** Opening or closing, with the position when there is one. */
export const movingText = (say: Say, up: boolean, n: number, rough?: boolean) => {
  const s = say(up ? "opening" : "closing", { n });
  return rough ? s.split(",")[0]! : s;
};
export interface BlindView {
  draw(s: BlindState): void;
}

/** Draws a blind and reports what the hand wants. It never moves the slats by itself. */
export function blindView(
  E: HTMLElement,
  o: { id: string; name: string; say?: Say; beam?: boolean; held?: number; onGo(goal: number): void; onStop(): void },
): BlindView {
  const say = o.say ?? words();
  const names = [say("up"), "75 %", "50 %", "25 %", say("down")];
  E.innerHTML = `<div class="row"><b class="n" id="${o.id}n"></b><span class="v"></span></div><div class="sill"><div class="c win" role="slider" tabindex="0" aria-labelledby="${o.id}n" aria-valuemin="0" aria-valuemax="100" aria-orientation="vertical"><svg viewBox="0 0 200 200" preserveAspectRatio="none" aria-hidden="true"><path d="M0 138Q50 104 104 132T200 118V200H0Z" fill="var(--hill)" opacity=".5"/><path d="M0 168Q66 132 128 160T200 152V200H0Z" fill="var(--hill)"/></svg><div class="pl"></div><i class="goal"></i><i class="grip"></i></div><div class="levels" role="group" aria-label="${say("height")}">${names.map((n, i) => `<button type="button" class="g key"${i % 4 ? ` aria-label="${say("levelOpen", { n: LEVELS[i]! })}"` : ""}>${n}</button>`).join("")}</div></div>`;
  const q = <T extends HTMLElement>(s: string) => E.querySelector<T>(s)!;
  q(".n").textContent = o.name;
  const W = q(".win");
  const v = q(".v");
  const pl = q(".pl");
  const gl = q(".goal");
  const gr = q(".grip");
  const ks = [...E.querySelectorAll<HTMLButtonElement>(".levels .key")];
  if (o.beam) W.insertAdjacentHTML("beforeend", '<i class="beam" style="--bx:0px;--bw:100%"></i>');
  const top = (p: number) => lp(100, 7, p / 100) + "%";
  let s: BlindState = { pos: 0, goal: 0, busy: true };
  let aim: number | null = null;
  let held = o.held ?? -1;
  let went = false;
  const moving = () => Math.abs(s.goal - s.pos) > 0.01;

  const draw = () => {
    const go = moving();
    const p = Math.round(s.pos);
    if (go && !s.fail) held = nearest(s.goal);
    const text =
      aim != null
        ? say("aim", { n: aim })
        : s.fail
          ? say("silent")
          : s.sent
            ? say("sent")
            : go
              ? movingText(say, s.goal > s.pos, p, s.rough)
              : s.unsure
                ? say("unknownPos")
                : (s.say ?? (p == 0 ? say("closed") : p == 100 ? say("open") : say("partly", { n: p })));
    pl.style.height = top(s.pos);
    gl.style.height = gr.style.top = top(aim ?? s.goal);
    W.toggleAttribute("data-goes", go || aim != null);
    W.toggleAttribute("data-hold", aim != null);
    W.toggleAttribute("data-wait", !!s.sent);
    E.toggleAttribute("data-fail", !!s.fail);
    if (o.beam) E.setAttribute("aria-busy", String(!!s.busy));
    ks.forEach((k, i) => {
      const t =
        s.fail && i == held
          ? say("again")
          : go && !s.sent && !s.fail && s.stops !== false && i == held
            ? say("stop")
            : names[i]!;
      const node = k.firstChild as Text;
      if (node.data != t) node.data = t;
      k.setAttribute("aria-pressed", String(!s.busy && !s.unsure && !go && !s.fail && p == LEVELS[i]));
    });
    if (went && !go && !s.fail)
      anim(
        pl,
        [{ transform: "none" }, { transform: "scaleY(1.018)" }, { transform: "scaleY(.992)" }, { transform: "none" }],
        { duration: 420 },
      );
    went = go && !s.sent;
    if (s.busy) {
      v.textContent = "";
      W.setAttribute("aria-valuetext", say("unknownPos"));
      return;
    }
    if (v.textContent != text) v.textContent = text;
    W.setAttribute("aria-valuenow", String(Math.round(s.goal)));
    W.setAttribute("aria-valuetext", text);
  };
  const go = (g: number, i?: number) => {
    const to = cl(Math.round(g), 0, 100);
    held = i ?? nearest(to);
    o.onGo(to);
  };
  ks.forEach(
    (k, i) =>
      (k.onclick = () =>
        held == i && !s.sent && !s.fail && s.stops !== false && moving() ? o.onStop() : go(LEVELS[i]!, i)),
  );
  /* Pull: the grip follows the finger and rests briefly on each level. The blind is told only when you let go. */
  const pull = (e: PointerEvent) => {
    const r = W.getBoundingClientRect();
    const g = cl(Math.round(100 - (((e.clientY - r.top) / r.height) * 100 - 7) / 0.93), 0, 100);
    const l = LEVELS[nearest(g)]!;
    aim = Math.abs(l - g) < 4 ? l : g;
    draw();
  };
  W.addEventListener("pointerdown", (e) => {
    if (s.busy) return;
    W.setPointerCapture(e.pointerId);
    pull(e);
  });
  W.addEventListener("pointermove", (e) => aim != null && pull(e));
  W.addEventListener("pointerup", () => {
    if (aim == null) return;
    const g = aim;
    aim = null;
    go(g);
  });
  W.addEventListener("pointercancel", () => {
    aim = null;
    draw();
  });
  W.addEventListener("keydown", (e) => {
    const k = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5, Home: -100, End: 100 }[e.key];
    if (!k || s.busy) return;
    e.preventDefault();
    go(s.goal + k);
  });
  return {
    draw(n) {
      s = n;
      draw();
    },
  };
}
