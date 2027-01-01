/* Blinds on lines: every blind has up, a favourite height and down, and its small window can be pulled. */
import { beam, head, ic, joined, sub } from "../kit/lines";
import { movingText } from "../kit/blind";
import { cl, lp } from "../kit/num";
import type { Say } from "../kit/words";
import { blindOf, moveBlinds, NEAR, stopBlinds, type One } from "../ha/blind";
import { html, put, raw, text } from "../ha/html";
import { minutesLeft } from "../ha/timer";
import { away, free, type Hass } from "../ha/types";
import { wishes } from "../ha/wish";

export interface Airing {
  entity: string;
  name: string;
  /** Opens the blind, starts the timer, and closes the blind when it ends. */
  script: string;
  timer: string;
}
interface Options {
  title: string;
  groups: { name: string; items: { entity: string; name: string }[] }[];
  airing: Airing[];
  favourite: number;
  ms: number;
  say: Say;
  hass(): Hass | undefined;
}
/** Points the finger travels for one percent. */
const TRAVEL = 1.2;
const HALF = new Set([0, 100]);

export class BlindLines {
  #box: HTMLElement;
  #o: Options;
  #aim = new Map<string, number>();
  #drop?: () => void;

  constructor(box: HTMLElement, o: Options) {
    this.#box = box;
    this.#o = o;
    const { say } = o;
    const all = o.groups.flatMap((g) => g.items);
    const ends = (which: string, name: string) =>
      html`<span class="right"
        >${joined(
          name,
          [100, 0].map(
            (g) =>
              html`<button type="button" data-many="${which}" data-go-to="${g}" aria-label="${say(g ? "upOf" : "downOf", { n: name })}">
                ${ic(g ? "up" : "down")}
              </button>`,
          ),
        )}</span
      >`;
    const row = (i: { entity: string; name: string }) =>
      html`<div class="line" data-id="${i.entity}">
        <span
          class="pull"
          role="slider"
          tabindex="0"
          aria-orientation="vertical"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-label="${say("heightOf", { n: i.name })}"
          ><span class="look"><i></i></span><span class="two"><b class="n">${i.name}</b><span class="v"></span></span></span
        >${joined(
          i.name,
          [...new Set([100, o.favourite, 0])].map((g) => html`<button type="button" data-to="${g}"></button>`),
        )}
      </div>`;
    const named = o.groups.length > 1;
    box.innerHTML =
      html`${head(o.title, html`<span class="v count"></span>${all.length > 1 ? ends("all", say("all")) : ""}`)}
    ${o.groups.map(
      (g, i) => html`${named ? sub(g.name, g.items.length > 1 ? ends(String(i), g.name) : "") : ""}${g.items.map(row)}`,
    )}
    ${
      o.airing.length
        ? html`${sub(say("airing"))}<div class="twice">
            ${o.airing.map((_, i) => html`<button type="button" class="g k pick air1" data-air="${i}"><span></span></button>`)}
          </div>`
        : ""
    }${beam}`.s;
    box.onclick = (ev) => this.#click(ev.target as Element);
    box.onpointerdown = (ev) => this.#grab(ev);
    box.onkeydown = (ev) => {
      const id = (ev.target as Element).closest(".pull")?.parentElement?.dataset.id;
      const by = { ArrowUp: 10, ArrowRight: 10, ArrowDown: -10, ArrowLeft: -10 }[ev.key];
      const h = o.hass();
      if (!id || !by || !h) return;
      ev.preventDefault();
      this.#move([id], cl(Math.round(blindOf(h, id).goal) + by, 0, 100));
    };
  }
  #ids(which: string) {
    return (which == "all" ? this.#o.groups : [this.#o.groups[+which]!]).flatMap((g) => g.items.map((i) => i.entity));
  }
  #click(t: Element) {
    const h = this.#o.hass();
    const b = t.closest<HTMLElement>("button");
    if (!h || !b) return;
    const { many, goTo, to, air } = b.dataset;
    if (many) return this.#move(this.#ids(many), +goTo!);
    if (air) return this.#air(this.#o.airing[+air]!);
    const id = b.closest<HTMLElement>("[data-id]")?.dataset.id;
    if (!id || to == null) return;
    if (b.hasAttribute("data-go")) {
      this.#quit([id]);
      void stopBlinds(h, [id]);
    } else this.#move([id], +to);
  }
  #move(ids: string[], goal: number) {
    const h = this.#o.hass();
    if (!h) return;
    this.#quit(ids);
    moveBlinds(h, ids, goal, this.#o.ms);
  }
  /** Whoever moves a blind by hand does not want it to close by itself later. */
  #quit(ids: string[]) {
    const h = this.#o.hass();
    for (const a of this.#o.airing) {
      if (!h || !ids.includes(a.entity)) continue;
      const w = wishes.get(a.script);
      const starts = w?.goal === true && w.phase != "failed";
      /* The script may be on its way to start the timer. */
      if (starts) {
        wishes.drop(a.script);
        h.callService("script", "turn_off", {}, { entity_id: a.script }).catch(() => undefined);
      }
      if (starts || minutesLeft(h.states[a.timer]) != null)
        h.callService("timer", "cancel", {}, { entity_id: a.timer }).catch(() => undefined);
    }
  }
  #air(a: Airing) {
    const h = this.#o.hass();
    if (!h) return;
    const phase = wishes.get(a.script)?.phase;
    if (phase && phase != "failed") return;
    const runs = minutesLeft(h.states[a.timer]) != null;
    void wishes.ask(a.script, {
      goal: !runs,
      met: (n) => (minutesLeft(n.states[a.timer]) != null) != runs,
      act: () =>
        runs
          ? h.callService("timer", "finish", {}, { entity_id: a.timer })
          : h.callService("script", "turn_on", {}, { entity_id: a.script }),
    });
  }
  #grab(ev: PointerEvent) {
    const n = (ev.target as Element).closest<HTMLElement>(".pull");
    const id = n?.parentElement?.dataset.id;
    const h = this.#o.hass();
    if (!n || !id || !h || !ev.isPrimary || ev.button || !h.connected || !free(h, id)) return;
    if (innerWidth < 900 && !(ev.target as Element).closest(".look")) return;
    const b = blindOf(h, id);
    if (b.gone) return;
    this.#drop?.();
    const from = Math.round(b.pos);
    /* A tap is not a pull. */
    let aim = from;
    let pulled = false;
    const move = (e: PointerEvent) => {
      if (e.pointerId != ev.pointerId) return;
      const by = ev.clientY - e.clientY;
      if (!pulled && Math.abs(by) < 6) return;
      pulled = true;
      aim = cl(Math.round((from + by / TRAVEL) / 5) * 5, 0, 100);
      this.#aim.set(id, aim);
      n.setAttribute("data-pull", "");
      this.draw();
    };
    const end = (ok: boolean) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", cancel);
      this.#drop = undefined;
      this.#aim.delete(id);
      n.removeAttribute("data-pull");
      if (ok && pulled && aim != from) this.#move([id], aim);
      this.draw();
    };
    const up = (e: PointerEvent) => e.pointerId == ev.pointerId && end(true);
    const cancel = (e: PointerEvent) => e.pointerId == ev.pointerId && end(false);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
    this.#drop = () => end(false);
  }
  get pulling() {
    return !!this.#drop;
  }
  /** The card leaves the page: a pull that has not ended is forgotten. */
  stop() {
    this.#drop?.();
  }

  #words(id: string, b: One): string {
    const { say, airing } = this.#o;
    const h = this.#o.hass()!;
    const aim = this.#aim.get(id);
    const n = Math.round(b.pos);
    if (aim != null) return say("aim", { n: aim });
    if (b.gone) return say("gone");
    if (b.fail) return say("silent");
    if (b.sent) return say("sent");
    if (b.moves) return movingText(say, (b.way || b.goal - b.pos) > 0, n, !b.exact);
    const a = airing.find((a) => a.entity == id);
    const left = a && minutesLeft(h.states[a.timer]);
    if (left != null) return say("airs", { n: left });
    if (b.unsure) return say("unknownPos");
    /* Up and down are seen in the window and on the keys. */
    return n > 0 && n < 100 ? say("partly", { n }) : "";
  }
  draw() {
    const h = this.#o.hass();
    const { say, groups, airing } = this.#o;
    const items = groups.flatMap((g) => g.items);
    if (!h) return;
    const list = items.map((i) => blindOf(h, i.entity));
    text(
      this.#box.querySelector(".count")!,
      say("ofOpen", { a: list.filter((b) => !b.gone && !b.unsure && b.pos > 0).length, b: items.length }),
    );
    this.#box.querySelectorAll<HTMLElement>("[data-id]").forEach((row, i) => {
      const { entity, name } = items[i]!;
      const b = list[i]!;
      const ok = free(h, entity);
      const pull = row.querySelector<HTMLElement>(".pull")!;
      const shown = this.#aim.get(entity) ?? b.pos;
      const words = this.#words(entity, b);
      row.querySelector<HTMLElement>(".look i")!.style.height = lp(100, 10, shown / 100) + "%";
      row.classList.toggle("bad", b.fail || b.gone);
      pull.setAttribute("aria-valuenow", String(Math.round(this.#aim.get(entity) ?? b.goal)));
      pull.setAttribute("aria-valuetext", words || say(b.pos ? "open" : "closed"));
      pull.setAttribute("aria-disabled", String(!ok || b.gone));
      text(row.querySelector(".v")!, words);
      row.querySelector<HTMLElement>(".sg")!.hidden = !ok;
      for (const k of row.querySelectorAll<HTMLButtonElement>("[data-to]")) {
        const to = +k.dataset.to!;
        const end = HALF.has(to);
        /* A goal that came from outside has only a direction, which belongs to one of the ends. */
        const goes = b.moves && !b.fail && Math.abs(b.goal - to) <= (end ? 0 : NEAR);
        const stop = goes && b.stops;
        k.disabled = b.gone;
        k.toggleAttribute("data-go", stop);
        k.toggleAttribute("data-wait", goes && b.sent);
        k.setAttribute(
          "aria-pressed",
          String(!b.moves && !b.unsure && !b.gone && Math.abs(b.pos - to) <= (end ? 0 : NEAR)),
        );
        put(k, stop ? ic("stop") : end ? ic(to ? "up" : "down") : raw(`${to}\u202f%`));
        k.setAttribute(
          "aria-label",
          stop
            ? say("stopOf", { n: name })
            : end
              ? say(to ? "upOf" : "downOf", { n: name })
              : say("toHeight", { n: name, p: to }),
        );
      }
    });
    this.#box.querySelectorAll<HTMLButtonElement>("[data-air]").forEach((k, i) => {
      const a = airing[i]!;
      const left = minutesLeft(h.states[a.timer]);
      const phase = wishes.get(a.script)?.phase;
      k.disabled =
        away(h.states[a.script]) || away(h.states[a.timer]) || away(h.states[a.entity]) || !free(h, a.entity);
      k.toggleAttribute("data-wait", !!phase && phase != "failed");
      k.setAttribute("aria-pressed", String(left != null));
      k.setAttribute("aria-label", left != null ? say("closeNow", { n: a.name }) : a.name);
      text(
        k.firstElementChild!,
        phase == "failed" ? say("silent") : left != null ? say("airsShort", { n: left }) : a.name,
      );
    });
  }
}
