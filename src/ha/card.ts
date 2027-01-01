import { calm, came } from "../kit/motion";
import { words, type Say } from "../kit/words";
import { moreInfo } from "./act";
import { langOf } from "./format";
import type { Raw } from "./html";
import { sheets } from "./style";
import { follow, minute } from "./sun";
import { free, type CardConfig, type Entity, type Hass } from "./types";
import { wishes } from "./wish";

/** What every card shares: the sheet, the light, waiting, and redrawing only when one of its entities changed. */
export abstract class PaperCard<C extends object = CardConfig> extends HTMLElement {
  protected readonly box: HTMLElement;
  protected config!: C & CardConfig;
  protected say: Say = words(langOf());
  #hass?: Hass;
  #built = false;
  #hold?: ReturnType<typeof setTimeout>;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = sheets;
    this.box = document.createElement("div");
    this.box.className = "box";
    root.append(this.box);
    /* Holding a control opens the details of Home Assistant. */
    this.box.addEventListener("pointerdown", (e) => {
      const id = (e.target as Element).closest<HTMLElement>("[data-entity]")?.dataset.entity;
      clearTimeout(this.#hold);
      /* The details of Home Assistant have a switch, so a protected entity does not open them. */
      if (!id || (e.target as Element).matches("input") || !free(this.#hass, id)) return;
      const end = () => clearTimeout(this.#hold);
      addEventListener("pointerup", end, { once: true });
      addEventListener("pointercancel", end, { once: true });
      this.#hold = setTimeout(() => {
        /* The click that ends the hold is not a tap. If none comes, the next touch is a tap again. */
        const block = (c: Event) => c.stopPropagation();
        addEventListener("click", block, { once: true, capture: true });
        addEventListener("pointerdown", () => removeEventListener("click", block, true), { once: true, capture: true });
        moreInfo(this, id);
      }, 600);
    });
  }

  /** Throws when the configuration cannot work. Home Assistant shows the message. */
  protected abstract check(c: C & CardConfig): void;
  /** Entities that redraw this card. */
  protected abstract uses(): (string | undefined)[];
  protected abstract build(): void;
  protected abstract update(): void;
  /** Runs once the card is on the page and knows the home, and again after it was away. */
  protected start(): void {}
  protected stop(): void {}
  /** Runs before everything is drawn anew. Removing what has the focus still sends its events. */
  protected clear(): void {}
  /** Loads again: after a lost connection, and fresh when the configuration has changed. */
  protected again(_fresh: boolean): void {}
  /** True while the card waits for its first values. */
  protected waiting(): boolean {
    return false;
  }

  setConfig(c: C & CardConfig) {
    this.check(c);
    this.config = c;
    this.#built = false;
    this.toggleAttribute("data-lines", this.lines);
    this.box.classList.toggle("lines", this.lines);
    this.box.classList.toggle("s", this.lines && !c.on_board);
    if (this.#hass && this.isConnected) this.again(true);
    this.refresh();
  }
  get hass(): Hass | undefined {
    return this.#hass;
  }
  set hass(h: Hass | undefined) {
    if (!h) return;
    const p = this.#hass;
    this.#hass = h;
    follow(h);
    wishes.see(h);
    if (!p || langOf(p) != langOf(h)) {
      this.say = words(langOf(h));
      this.#built = false;
    }
    if (!p && this.isConnected) this.start();
    if (p && !p.connected && h.connected && this.isConnected) this.again(false);
    if (
      !this.#built ||
      !p ||
      p.connected !== h.connected ||
      p.entities !== h.entities ||
      p.devices !== h.devices ||
      p.areas !== h.areas ||
      this.uses().some((id) => id && p.states[id] !== h.states[id])
    )
      this.refresh();
  }

  /** Rows on the lines of a board instead of a tile. */
  protected get lines() {
    return !!this.config.lines;
  }
  /** False for protected entities, and as long as nobody knows. */
  protected free(id: string) {
    return !!this.#hass && free(this.#hass, id);
  }
  protected get locale() {
    return langOf(this.#hass);
  }
  protected state(id?: string): Entity | undefined {
    return id ? this.#hass?.states[id] : undefined;
  }
  protected name(id: string, own?: string) {
    if (!this.#hass) return own ?? "\u00a0";
    return own ?? String(this.state(id)?.attributes.friendly_name ?? id).trim();
  }

  protected refresh = () => {
    if (!this.config) return;
    if (!this.#built) {
      this.clear();
      this.box.replaceChildren();
      this.build();
      this.#built = true;
    }
    const busy = !this.#hass || this.waiting();
    const was = this.box.getAttribute("aria-busy") == "true";
    this.box.setAttribute("aria-busy", String(busy));
    this.toggleAttribute("data-away", !!this.#hass && !this.#hass.connected);
    const off = !!this.#hass && !this.#hass.connected;
    this.box.toggleAttribute("data-off", off);
    this.box.inert = off;
    this.update();
    if (busy) this.#beam();
    else if (was) came(this.box);
  };
  /** One light crosses the whole board: every sheet shows its own part, and all start from the same clock. */
  #beam() {
    const board = (this.getRootNode() as ShadowRoot).host?.getBoundingClientRect();
    const left = board?.left ?? 0;
    for (const b of this.box.querySelectorAll<HTMLElement>(".beam")) {
      const r = b.parentElement!.getBoundingClientRect();
      b.style.setProperty("--bx", r.left - left + "px");
      b.style.setProperty("--bw", (board?.width || innerWidth) + "px");
      if (!calm.matches && !b.style.getPropertyValue("--late"))
        b.style.setProperty("--late", -(performance.now() % 2600) + "ms");
    }
  }

  connectedCallback() {
    wishes.addEventListener("change", this.refresh);
    minute.addEventListener("tick", this.refresh);
    if (this.#hass) this.start();
    this.refresh();
  }
  disconnectedCallback() {
    wishes.removeEventListener("change", this.refresh);
    minute.removeEventListener("tick", this.refresh);
    clearTimeout(this.#hold);
    this.stop();
  }

  protected $<T extends HTMLElement = HTMLElement>(s: string): T {
    return this.box.querySelector<T>(s)!;
  }
  protected put(h: Raw) {
    this.box.innerHTML = h.s;
  }
  getCardSize() {
    return 3;
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }
}

export const needs = (ok: unknown, what: string) => {
  if (!ok) throw new Error(what);
};
/** Registers a card and lists it in the card picker. */
export function card(type: string, name: string, description: string, c: CustomElementConstructor) {
  if (customElements.get(type)) return;
  customElements.define(type, c);
  const w = window as unknown as { customCards?: object[] };
  (w.customCards ??= []).push({
    type,
    name: "Paper " + name,
    description,
    documentationURL: "https://github.com/jonathanwiemers/paper/blob/main/docs/cards.md",
  });
}
