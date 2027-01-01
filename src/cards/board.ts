import { sheetsIn, wave } from "../kit/motion";
import { sheets } from "../ha/style";
import { ENTITY, protect } from "../ha/protect";
import { follow } from "../ha/sun";
import { free, type CardConfig, type Hass } from "../ha/types";

interface Row {
  row: CardConfig[];
}
interface Column {
  /** A number of points, or any width CSS grid knows. */
  width?: number | string;
  cards: (CardConfig | Row)[];
  /** One sheet for the whole column, and every card draws rows on the same lines. */
  lines?: boolean;
  /** false puts a column with lines directly on the sky. */
  sheet?: boolean;
}
interface Config {
  columns: Column[];
  /** false keeps the board still when a scene starts. */
  wave?: boolean;
  /** Fills the whole screen, over the sidebar and the title bar of Home Assistant. */
  kiosk?: boolean;
  /** Labels of Home Assistant. What has one of them is shown, but never switched from this board. */
  protect?: string[];
}
interface Child extends HTMLElement {
  hass?: Hass;
}
/** The board is drawn for this size and is scaled as a whole on other tablets. */
const WIDE = 1366;
const HIGH = 970;
/** 22 lines, the padding of a sheet and of the board. */
const HIGH_LINES = 22 * 44 + 16 + 40;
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
    for (const t of ["hass-action", "hass-more-info"]) this.#box.addEventListener(t, this.#block);
    this.addEventListener("paper-wave", (e) => {
      const from = (e as CustomEvent<{ x: number; y: number }>).detail;
      if (this.#config?.wave === false) return;
      wave(
        this.#box,
        this.#lined
          ? ([...this.#box.children] as HTMLElement[])
          : this.#cards.flatMap((c) =>
              c.shadowRoot && c.localName.startsWith("paper-") ? sheetsIn(c.shadowRoot) : [c],
            ),
        from,
      );
    });
  }
  /** Home Assistant itself answers these with a dialog or an action, and knows nothing of protection. */
  #block = (e: Event) => {
    const h = this.#safe;
    if (!h?.shield) return;
    const words = JSON.stringify((e as CustomEvent).detail ?? "").match(ENTITY) ?? [];
    if (words.some((id) => h.states[id] && !free(h, id))) e.stopImmediatePropagation();
  };
  setConfig(c: Config) {
    if (!Array.isArray(c.columns) || !c.columns.every((k) => Array.isArray(k?.cards)))
      throw new Error("paper-board-card needs columns, each with cards");
    /* A list that is not understood must never mean that nothing is protected. */
    if (c.protect != null && !(Array.isArray(c.protect) && c.protect.every((l) => l && typeof l == "string")))
      throw new Error("protect in paper-board-card must be a list of label ids");
    this.#config = c;
    void this.#build();
  }
  set hass(h: Hass) {
    this.#hass = h;
    follow(h);
    for (const c of this.#cards) c.hass = this.#safe;
  }
  get #safe() {
    return protect(this.#hass, this.#config?.protect);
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
    const make = (k: CardConfig, on: Column) => {
      const own = on.lines && String(k.type).startsWith("custom:paper-");
      const e = helpers.createCardElement(own ? { ...k, lines: true, on_board: true } : k);
      e.setAttribute("data-board", "");
      e.toggleAttribute("data-grow", !!k.grow);
      /* Home Assistant sends this when a card was not loaded yet and can be built now. */
      e.addEventListener("ll-rebuild", (ev) => {
        ev.stopPropagation();
        void this.#build();
      });
      if (this.#hass) e.hass = this.#safe;
      cards.push(e);
      return e;
    };
    const width = (w: Column["width"]) => (w == null ? "minmax(0,1fr)" : typeof w == "number" ? `${w}px` : w);
    this.#box.style.setProperty("--columns", c.columns.map((k) => width(k.width)).join(" "));
    this.#box.replaceChildren(
      ...c.columns.map((k) => {
        const s = document.createElement("section");
        s.className = k.lines ? (k.sheet === false ? "lines" : "s lines") : "";
        let before = "";
        for (const x of k.cards) {
          if (!("row" in x)) {
            const e = make(x as CardConfig, k);
            /* The sheet is creased where something else begins. */
            e.toggleAttribute("data-cut", !!before && before != e.localName);
            before = e.localName;
            s.append(e);
            continue;
          }
          const r = document.createElement("div");
          r.className = "pair";
          r.append(...(x as Row).row.map((y) => make(y, k)));
          s.append(r);
        }
        return s;
      }),
    );
    this.#cards = cards;
    this.#box.toggleAttribute("data-lines", this.#lined);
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
  get #lined() {
    return !!this.#config?.columns.some((k) => k.lines);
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
    const k = Math.min(1.6, w / WIDE, h / (this.#lined ? HIGH_LINES : HIGH));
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
