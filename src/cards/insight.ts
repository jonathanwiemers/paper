import { beam, head } from "../kit/lines";
import { probe } from "../kit/probe";
import { card, needs, PaperCard } from "../ha/card";
import { moreInfo } from "../ha/act";
import { html, put, raw, text } from "../ha/html";
import { free } from "../ha/types";
import { kinds } from "../energy/kinds";
import type { Door, Frame, InsightConfig, View } from "../energy/view";

interface Config extends InsightConfig {
  /** Columns of six, and rows of three lines. */
  size?: [columns: number, rows: number];
  /** Set by the card with pages. */
  on_pages?: boolean;
}
const PLOT = html`<div class="plot"><svg></svg></div>`;
const EVERY = 5 * 60_000;

/** One thing about energy, chosen with show. The view draws it; this card brings everything around it. */
class Insight extends PaperCard<Config> {
  #view?: View;
  #loaded = false;
  #turn = 0;
  #timer?: ReturnType<typeof setInterval>;
  #probe?: ReturnType<typeof probe>;
  #size = new ResizeObserver(() => this.#draw());
  #resting = false;
  #missed = false;

  static getStubConfig() {
    return { show: "flow", source: { home: "sensor.example_power" } };
  }
  protected check(c: Config) {
    const k = Object.hasOwn(kinds, c.show) ? kinds[c.show] : undefined;
    needs(k, `paper-insight-card needs show, one of ${Object.keys(kinds).join(", ")}`);
    const lacks = k!.lacks?.(c, c.source ?? {});
    needs(!lacks, `paper-insight-card with show: ${c.show} needs ${lacks}`);
    needs(!c.size || (Array.isArray(c.size) && c.size.every((n) => n > 0)), "size needs two numbers, columns and rows");
  }
  /** These are always drawn on lines. */
  protected get lines() {
    return true;
  }
  protected uses() {
    return this.#view?.uses() ?? [];
  }
  protected waiting() {
    return !!this.#view?.load && !this.#loaded;
  }
  /** A card on a page that nobody looks at keeps still, and catches up when it is seen. */
  set resting(on: boolean) {
    this.#resting = on;
    this.toggleAttribute("data-rest", on);
    if (!on && this.#missed) this.#draw();
  }
  #frame(): Frame {
    const me = this;
    return {
      box: this.box,
      get hass() {
        return me.hass!;
      },
      get config() {
        return me.config;
      },
      get source() {
        return me.config.source ?? {};
      },
      get say() {
        return me.say;
      },
      get lang() {
        return me.locale;
      },
      get paged() {
        return !!me.config.on_pages;
      },
      $: (s) => this.$(s),
      plot: () => {
        const svg = this.box.querySelector<SVGSVGElement>(".plot svg");
        const w = svg?.parentElement?.clientWidth;
        const h = svg?.parentElement?.clientHeight;
        return svg && w && h ? { svg, w, h } : null;
      },
      none: () => {
        const p = this.box.querySelector<SVGSVGElement>(".plot svg");
        if (p)
          put(
            p,
            raw(`<text class="ax" x="50%" y="50%" text-anchor="middle">${html`${this.say("noHistory")}`.s}</text>`),
          );
      },
      redraw: () => this.refresh(),
      reload: () => void this.#load(false),
      door: (to) => this.#door(to),
    };
  }
  #door(to: Door) {
    /* The card with pages takes this. Without one, the sensor itself opens. */
    const e = new CustomEvent("paper-door", { detail: to, bubbles: true, composed: true, cancelable: true });
    if (!this.dispatchEvent(e)) return;
    const s = this.config.source ?? {};
    const id = {
      solar: s.solar ?? s.solar_energy,
      grid: s.grid ?? s.import_energy,
      battery: s.battery ?? s.battery_level,
    }[to];
    if (id && free(this.hass, id)) moreInfo(this, id);
  }
  protected clear() {
    this.#view?.stop?.();
    this.#probe?.stop();
  }
  protected build() {
    this.#loaded = false;
    const view = (this.#view = kinds[this.config.show]!.make(this.#frame()));
    const [w, h] = this.config.size ?? kinds[this.config.show]!.size;
    this.style.setProperty("--cols", String(w));
    this.style.setProperty("--rows", String(h));
    const body = view.body?.() ?? PLOT;
    this.put(
      html`${view.bare ? "" : head("\u00a0", html`<span class="right more"></span>`)}${body}<p class="v nothing">${this.say("noHistory")}</p>${beam}`,
    );
    this.#size.disconnect();
    const plot = this.box.querySelector<HTMLElement>(".plot,.wire,.dialbox");
    if (plot) this.#size.observe(plot);
    const p = view.probe;
    this.#probe = p && probe(this.$(p.on ?? ".plot"), this.say(p.label), p);
    view.ready?.();
    if (this.isConnected) {
      view.start?.();
      void this.#load(false);
    }
  }
  protected start() {
    clearInterval(this.#timer);
    this.#timer = setInterval(() => this.#load(false), EVERY);
    /* Back on the page. The first time, build() does this. */
    if (!this.#view || !this.box.firstChild) return;
    const plot = this.box.querySelector<HTMLElement>(".plot,.wire,.dialbox");
    if (plot) this.#size.observe(plot);
    this.#view.stop?.();
    this.#view.start?.();
    void this.#load(false);
  }
  protected stop() {
    clearInterval(this.#timer);
    this.#view?.stop?.();
    this.#probe?.stop();
    this.#size.disconnect();
  }
  protected again(fresh: boolean) {
    /* A new configuration builds a new view, and that loads by itself. */
    if (!fresh) void this.#load(true);
  }
  async #load(fresh: boolean) {
    const v = this.#view;
    if (!v?.load || !this.hass?.connected) return;
    const me = ++this.#turn;
    try {
      await v.load(fresh);
    } catch {
      /* What is already drawn stays. The next try is in five minutes. */
    }
    if (v !== this.#view || me != this.#turn) return;
    this.#loaded = true;
    this.refresh();
  }
  protected update() {
    if (this.#resting && this.#loaded) this.#missed = true;
    else this.#draw();
  }
  #draw() {
    const v = this.#view;
    if (!v || !this.hass) return;
    this.#missed = false;
    /* Nothing is said instead of zeros that nobody measured. */
    const empty = this.#loaded && !!v.empty?.();
    this.box.toggleAttribute("data-none", empty);
    if (!v.bare) {
      text(this.$(".head1 > .n"), this.config.name ?? v.title?.() ?? this.say(kinds[this.config.show]!.title));
      const more = (empty ? "" : v.more?.()) ?? "";
      put(
        this.$(".head1 > .more"),
        typeof more == "string" ? (more ? html`<span class="v">${more}</span>` : raw("")) : more,
      );
    }
    if (empty) return;
    v.draw();
    if (this.#loaded && v.probe && !v.probe.count()) this.#none();
    this.#probe?.draw();
  }
  /** A graph that has nothing to say after its numbers should be there. */
  #none() {
    const svg = this.box.querySelector(".plot svg");
    if (svg && !svg.childElementCount) this.#frame().none();
  }
  getCardSize() {
    return ((this.config.size ?? kinds[this.config.show]!.size)[1] * 132) / 50;
  }
  getGridOptions() {
    const [w, h] = this.config.size ?? kinds[this.config.show]!.size;
    /* A section of Home Assistant has 12 columns, and rows of 56 with 8 between them. */
    return { columns: Math.max(6, w * 2), rows: Math.ceil((h * 132 - 12 + 8) / 64), min_columns: 3 };
  }
}
card(
  "paper-insight-card",
  "insight",
  "One thing about energy: the flow, a clock, costs, the battery and more",
  Insight,
);
