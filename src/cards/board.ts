import { sheetsIn, wave } from "../kit/motion";
import { sheets } from "../ha/style";
import { follow } from "../ha/sun";
import type { CardConfig, Hass } from "../ha/types";

interface Row {
  row: CardConfig[];
}
interface Column {
  /** A number of points, or any width CSS grid knows. */
  width?: number | string;
  cards: (CardConfig | Row)[];
}
interface Config {
  columns: Column[];
  /** false keeps the board still when a scene starts. */
  wave?: boolean;
  /** Fills the whole screen, over the sidebar and the title bar of Home Assistant. */
  kiosk?: boolean;
}
interface Child extends HTMLElement {
  hass?: Hass;
}
/** The board is drawn for this size and is scaled as a whole on other tablets. */
const WIDE = 1366;
const HIGH = 970;
/** Narrower screens get one column and scroll. */
const NARROW = 900;

/**
 * The whole tablet: columns of cards on the sky. Put it alone into a view of type panel.
 * It owns what crosses cards: the size, the shared light of the loading state, and the wave of a scene.
 */
class Board extends HTMLElement {
  #config?: Config;
  #hass?: Hass;
  #cards: Child[] = [];
  #box = document.createElement("div");
  #turn = 0;
  #editing = false;
  #size = new ResizeObserver(() => this.#fit());

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = sheets;
    this.#box.className = "board";
    root.append(this.#box);
    this.addEventListener("paper-wave", (e) => {
      const from = (e as CustomEvent<{ x: number; y: number }>).detail;
      if (this.#config?.wave === false) return;
      wave(
        this.#box,
        this.#cards.flatMap((c) => (c.shadowRoot && c.localName.startsWith("paper-") ? sheetsIn(c.shadowRoot) : [c])),
        from,
      );
    });
  }
  setConfig(c: Config) {
    if (!Array.isArray(c.columns) || !c.columns.every((k) => Array.isArray(k?.cards)))
      throw new Error("paper-board-card needs columns, each with cards");
    this.#config = c;
    void this.#build();
  }
  set hass(h: Hass) {
    this.#hass = h;
    follow(h);
    for (const c of this.#cards) c.hass = h;
  }
  /** Home Assistant sets this while a dashboard is edited. Its bars are needed then. */
  set preview(on: boolean) {
    this.#editing = on;
    this.#fit();
  }
  async #build() {
    const me = ++this.#turn;
    const c = this.#config!;
    const { loadCardHelpers } = window as unknown as {
      loadCardHelpers(): Promise<{ createCardElement(c: CardConfig): Child }>;
    };
    const helpers = await loadCardHelpers();
    if (me != this.#turn) return;
    const cards: Child[] = [];
    const make = (k: CardConfig) => {
      const e = helpers.createCardElement(k);
      e.setAttribute("data-board", "");
      e.toggleAttribute("data-grow", !!k.grow);
      /* Home Assistant sends this when a card was not loaded yet and can be built now. */
      e.addEventListener("ll-rebuild", (ev) => {
        ev.stopPropagation();
        void this.#build();
      });
      if (this.#hass) e.hass = this.#hass;
      cards.push(e);
      return e;
    };
    const width = (w: Column["width"]) => (w == null ? "minmax(0,1fr)" : typeof w == "number" ? `${w}px` : w);
    this.#box.style.setProperty("--columns", c.columns.map((k) => width(k.width)).join(" "));
    this.#box.replaceChildren(
      ...c.columns.map((k) => {
        const s = document.createElement("section");
        for (const x of k.cards) {
          if (!("row" in x)) {
            s.append(make(x));
            continue;
          }
          const r = document.createElement("div");
          r.className = "pair";
          r.append(...(x as Row).row.map(make));
          s.append(r);
        }
        return s;
      }),
    );
    this.#cards = cards;
    this.#fit();
  }
  connectedCallback() {
    this.#size.observe(document.documentElement);
    this.#size.observe(this);
    this.#fit();
  }
  disconnectedCallback() {
    this.#size.disconnect();
  }
  #fit() {
    const full = !!this.#config?.kiosk && !this.#editing && innerWidth >= NARROW;
    this.toggleAttribute("data-full", full);
    const w = this.clientWidth;
    if (!w) return;
    const narrow = w < NARROW;
    this.#box.toggleAttribute("data-narrow", narrow);
    if (narrow) {
      this.style.height = "";
      this.#box.style.cssText = `--columns:${this.#box.style.getPropertyValue("--columns")}`;
      return;
    }
    const h = Math.max(400, full ? innerHeight : innerHeight - (this.getBoundingClientRect().top + scrollY));
    const k = Math.min(1.6, w / WIDE, h / HIGH);
    this.style.height = h + "px";
    this.#box.style.transform = k == 1 ? "" : `scale(${k})`;
    this.#box.style.width = w / k + "px";
    this.#box.style.height = h / k + "px";
  }
  getCardSize() {
    return 12;
  }
}
if (!customElements.get("paper-board-card")) customElements.define("paper-board-card", Board);
