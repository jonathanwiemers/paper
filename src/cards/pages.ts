import { ic } from "../kit/lines";
import { nf } from "../kit/num";
import { calm } from "../kit/motion";
import { words, type Say } from "../kit/words";
import { langOf, timeOf } from "../ha/format";
import { html, put, text } from "../ha/html";
import { checkLabels, guard, protect } from "../ha/protect";
import { sheets } from "../ha/style";
import { follow, minute } from "../ha/sun";
import { GONE, num, type CardConfig, type Hass } from "../ha/types";
import { amount, complete, dayFrom, powerNow, sum, type Flow, type Ledger, type Source } from "../energy/data";
import { kwh, money } from "../energy/draw";
import { sentence } from "../energy/flow";
import { hoursOf } from "../energy/span";
import type { Door, Named } from "../energy/view";

interface Page {
  name: string;
  icon?: string;
  /** What this page is about. The same disc of the energy flow opens it. */
  door?: Door;
  /** A small value beside the name: an entity, or false for none. Pages with a door have one by themselves. */
  value?: string | Named | false;
  /** Without a type a card is an insight card. size is columns of six, and rows of three lines. */
  cards: (Partial<CardConfig> & { size?: [number, number] })[];
}
interface Config {
  source?: Source;
  pages: Page[];
  /** Fills the whole screen, over the sidebar and the title bar of Home Assistant. */
  kiosk?: boolean;
  /** Labels of Home Assistant. What has one of them is shown, but never switched from these pages. */
  protect?: string[];
}
interface Child extends HTMLElement {
  hass?: Hass;
  resting?: boolean;
}
/** Drawn for this width and scaled as a whole on other tablets. Narrower screens get two columns. */
const WIDE = 1366;
const NARROW = 900;
const EVERY = 5 * 60_000;

/** Pages side by side. The numbers of now stay on the left, and each page scrolls by itself. */
class Pages extends HTMLElement {
  #config?: Config;
  #hass?: Hass;
  #say: Say = words(langOf());
  #box = document.createElement("div");
  #cards: Child[][] = [];
  #turn = 0;
  #now = 0;
  #editing = false;
  #today?: Ledger;
  #timer?: ReturnType<typeof setInterval>;
  #settle?: ReturnType<typeof setTimeout>;
  #size = new ResizeObserver(() => this.#fit());

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = sheets;
    this.#box.className = "book";
    root.append(this.#box);
    guard(this.#box, () => this.#safe);
    this.#box.addEventListener("paper-door", (e) => {
      const i = this.#config!.pages.findIndex((p) => p.door == (e as CustomEvent<Door>).detail);
      /* Already there: then the sensor itself opens. */
      if (i < 0 || i == this.#now) return;
      e.preventDefault();
      this.#go(i);
      /* The page that held the focus cannot keep it. */
      this.#tabs[i]?.focus({ preventScroll: true });
    });
    /* The pages are written anew now and then, this stays. */
    const tabOf = (e: Event) => this.#tabs.indexOf((e.target as Element).closest<HTMLElement>("[role=tab]")!);
    this.#box.addEventListener("click", (e) => {
      const i = tabOf(e);
      if (i >= 0) this.#go(i);
    });
    this.#box.addEventListener("keydown", (e) => {
      const i = tabOf(e);
      const n = this.#tabs.length;
      const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key];
      if (i < 0 || to == null) return;
      e.preventDefault();
      this.#go((to + n) % n);
      this.#tabs[(to + n) % n]!.focus();
    });
    this.#box.addEventListener(
      "scroll",
      (e) => {
        const leaves = this.#leaves;
        if (!leaves || e.target != leaves) return;
        clearTimeout(this.#settle);
        this.#settle = setTimeout(() => this.#show(Math.round(leaves.scrollLeft / (leaves.clientWidth || 1))), 90);
      },
      true,
    );
  }
  get #tabs() {
    return [...this.#box.querySelectorAll<HTMLElement>("[role=tab]")];
  }
  setConfig(c: Config) {
    const ok = Array.isArray(c.pages) && c.pages.length && c.pages.every((p) => p?.name && Array.isArray(p.cards));
    if (!ok) throw new Error("paper-pages-card needs pages, each with name and cards");
    checkLabels(c.protect, "paper-pages-card");
    this.#config = c;
    this.#today = undefined;
    this.#now = Math.min(this.#now, c.pages.length - 1);
    void this.#build();
  }
  set hass(h: Hass) {
    const p = this.#hass;
    this.#hass = h;
    follow(h);
    if (!p || langOf(p) != langOf(h)) this.#say = words(langOf(h));
    for (const c of this.#cards.flat()) c.hass = this.#safe;
    if (!p || (!p.connected && h.connected)) void this.#load();
    this.#rail();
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
    const make = (k: Page["cards"][number]) => {
      const type = k.type ?? "custom:paper-insight-card";
      const own = type.startsWith("custom:paper-");
      const e = helpers.createCardElement({
        ...k,
        type,
        ...(own && { lines: true, on_pages: true }),
        ...(type == "custom:paper-insight-card" && { source: { ...c.source, ...(k.source as Source) } }),
      });
      if (k.size) {
        e.style.setProperty("--cols", String(k.size[0]));
        e.style.setProperty("--rows", String(k.size[1]));
      }
      /* Home Assistant sends this when a card was not loaded yet and can be built now. */
      e.addEventListener("ll-rebuild", (ev) => {
        ev.stopPropagation();
        void this.#build();
      });
      if (this.#hass) e.hass = this.#safe;
      return e;
    };
    this.#cards = c.pages.map((p) => p.cards.map(make));
    put(
      this.#box,
      html`<aside class="rail">
          <div class="huge"></div>
          <div class="line"><b class="n date"></b><span class="v right time"></span></div>
          <p class="sentence"></p>
          <div class="g tabs" role="tablist" aria-label="${this.#say("pages")}" aria-orientation="vertical">
            ${c.pages.map(
              (p, i) =>
                html`<button type="button" role="tab" id="t${i}" aria-controls="p${i}">
                  ${ic(p.icon ?? { solar: "sun", grid: "pylon", battery: "battery", none: "house" }[p.door ?? "none"])}<span
                    >${p.name}</span
                  ><em></em>
                </button>`,
            )}
          </div>
        </aside>
        <div class="leaves">
          ${c.pages.map((_, i) => html`<section class="leafpage" role="tabpanel" id="p${i}" aria-labelledby="t${i}"></section>`)}
        </div>`,
    );
    this.#box.querySelectorAll(".leafpage").forEach((s, i) => s.replaceChildren(...this.#cards[i]!));
    this.#fit();
    this.#show(this.#now);
    if (this.#hass && !this.#today) void this.#load();
  }
  get #leaves() {
    return this.#box.querySelector<HTMLElement>(".leaves");
  }
  #go(i: number) {
    const leaves = this.#leaves;
    const goal = leaves?.children[i] as HTMLElement | undefined;
    if (!leaves || !goal) return;
    this.#show(i);
    leaves.scrollTo({ left: i * leaves.clientWidth, behavior: calm.matches ? "instant" : "smooth" });
  }
  #show(i: number) {
    const n = this.#cards.length;
    this.#now = Math.min(Math.max(0, i), n - 1);
    this.#cards.forEach((l, k) => {
      for (const c of l) if (c.localName == "paper-insight-card") c.resting = k != this.#now;
    });
    this.#rail();
  }
  async #load() {
    const h = this.#safe;
    const s = this.#config?.source;
    if (!h?.connected || !(s?.import_energy ?? s?.solar_energy)) return;
    try {
      const l = await hoursOf(h, s, false);
      if (s !== this.#config?.source) return;
      this.#today = l;
    } catch {
      /* The tabs then have no values. */
    }
    this.#rail();
  }
  #sum(): Flow | null {
    const day = +dayFrom(Date.now());
    return this.#today?.rows.length
      ? sum(complete(this.#today, this.#config!.source!, this.#hass).filter((r) => r.start >= day))
      : null;
  }
  #value(p: Page, today: Flow | null): string {
    const h = this.#hass!;
    const lang = langOf(h);
    const s = this.#config!.source ?? {};
    if (p.value === false) return "";
    if (p.value) {
      const n: Named = typeof p.value == "string" ? { entity: p.value } : p.value;
      const e = h.states[n.entity];
      if (!e || GONE.has(e.state)) return "";
      const unit = e.attributes.unit_of_measurement;
      return n.text?.[e.state] ?? (unit && num(e) != null ? `${nf(num(e)!, 1, lang)}\u00a0${unit}` : e.state);
    }
    if (p.door == "solar") return today && s.solar_energy ? kwh(today.pv, lang) : "";
    if (p.door == "grid") {
      if (!s.import_energy) return "";
      const ct = amount(h, s.price);
      return today ? (ct == null ? kwh(today.buy, lang) : money(today.buy * ct, lang, h.config?.currency)) : "";
    }
    const soc = p.door == "battery" && s.battery_level ? num(h.states[s.battery_level]) : null;
    return soc == null ? "" : `${nf(soc, 0, lang)}\u00a0%`;
  }
  #rail = () => {
    const c = this.#config;
    const big = this.#box.querySelector(".huge");
    if (!c || !big) return;
    const h = this.#hass;
    const lang = langOf(h);
    const d = new Date();
    const now = powerNow(h, c.source ?? {});
    const load = now?.load;
    put(
      big,
      load == null
        ? html`<span class="fig"></span>`
        : load < 0.995
          ? html`${nf(load * 1000, 0, lang)}<small>W</small>`
          : html`${nf(load, 1, lang)}<small>kW</small>`,
    );
    big.toggleAttribute("hidden", !c.source?.home && !c.source?.grid);
    const $ = (s: string) => this.#box.querySelector(s)!;
    text($(".date"), d.toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "long" }));
    text($(".time"), timeOf(d, h));
    text($(".sentence"), now ? this.#say(sentence(now)) : "");
    const today = h ? this.#sum() : null;
    const here = c.pages[this.#now]?.door;
    this.#box.querySelectorAll("[role=tab]").forEach((t, i) => {
      const on = i == this.#now;
      const p = c.pages[i]!;
      t.setAttribute("aria-selected", String(on));
      t.setAttribute("tabindex", on ? "0" : "-1");
      /* A page says its own value, and the one about costs also what the sun brought. */
      const twice = on || (here == "grid" && p.door == "solar");
      text(t.querySelector("em")!, h && !twice ? this.#value(p, today) : "");
    });
    this.#box.querySelectorAll<HTMLElement>(".leafpage").forEach((s, i) => (s.inert = i != this.#now));
  };
  connectedCallback() {
    this.#size.observe(document.documentElement);
    this.#size.observe(this);
    minute.addEventListener("tick", this.#rail);
    this.#timer = setInterval(() => this.#load(), EVERY);
    this.#fit();
    if (this.#hass) void this.#load();
  }
  disconnectedCallback() {
    this.#size.disconnect();
    minute.removeEventListener("tick", this.#rail);
    clearInterval(this.#timer);
    clearTimeout(this.#settle);
  }
  #fit() {
    const full = !!this.#config?.kiosk && !this.#editing && innerWidth >= NARROW;
    this.toggleAttribute("data-full", full);
    const w = this.clientWidth;
    if (!w) return;
    const narrow = w < NARROW;
    this.#box.toggleAttribute("data-narrow", narrow);
    const h = Math.max(400, full ? innerHeight : innerHeight - Math.max(0, this.getBoundingClientRect().top + scrollY));
    const k = narrow ? 1 : Math.min(1.6, w / WIDE);
    this.style.height = h + "px";
    this.#box.style.transform = k == 1 ? "" : `scale(${k})`;
    this.#box.style.width = w / k + "px";
    this.#box.style.height = h / k + "px";
    /* A new size moves the pages, so the one in front is put back in place. */
    const leaves = this.#leaves;
    if (leaves) leaves.scrollLeft = this.#now * leaves.clientWidth;
  }
  getCardSize() {
    return 12;
  }
}
if (!customElements.get("paper-pages-card")) customElements.define("paper-pages-card", Pages);
