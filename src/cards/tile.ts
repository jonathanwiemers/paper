import { icon } from "../kit/icons";
import { nod } from "../kit/motion";
import { moreInfo } from "../ha/act";
import { card, needs, PaperCard } from "../ha/card";
import { momentOf } from "../ha/format";
import { html, raw, text } from "../ha/html";
import { tap } from "../ha/tap";
import { GONE, type Action, type Entity } from "../ha/types";
import { wishes } from "../ha/wish";

interface Config {
  entity: string;
  name?: string;
  icon?: string;
  /** Words for states, for example { on: Home, off: Away }. */
  text?: Record<string, string>;
  /** States in which the icon lights up. */
  lit?: string | string[];
  /** true uses the last change, a name uses that attribute. */
  since?: boolean | string;
  tap_action?: Action;
  /** Seconds until a tap without an answer counts as failed. */
  timeout?: number;
}
const TOGGLES = new Set(["light", "switch", "input_boolean", "fan", "siren", "humidifier", "automation"]);

class Tile extends PaperCard<Config> {
  static getStubConfig() {
    return { entity: "sun.sun" };
  }
  protected check(c: Config) {
    needs(c.entity, "paper-tile-card needs an entity");
  }
  protected uses() {
    return [this.config.entity];
  }
  protected build() {
    const c = this.config;
    this.put(
      html`<button type="button" class="g stack cat" data-entity="${c.entity}">
        ${raw(icon(c.icon ?? "star"))}<b class="n"></b><span class="v"></span><i class="beam"></i>
      </button>`,
    );
    this.$("button").onclick = () => {
      if (!this.hass || !this.free(c.entity)) return;
      nod(this.$(".ic"));
      const a = c.tap_action ?? { action: TOGGLES.has(c.entity.split(".")[0]!) ? "toggle" : "more-info" };
      if (a.action == "more-info") return moreInfo(this, c.entity);
      tap(this, this.hass, c.entity, a, {
        ms: (c.timeout ?? 10) * 1000,
        title: this.name(c.entity, c.name) + "?",
        yes: this.say("yes"),
        no: this.say("cancel"),
      });
    };
  }
  #words(e: Entity | undefined): string {
    const c = this.config;
    const phase = wishes.get(c.entity)?.phase;
    if (phase) return this.say(phase == "failed" ? "silent" : "switching");
    if (!e) return this.say("missing");
    if (GONE.has(e.state)) return this.say(e.state == "unknown" ? "unknown" : "gone");
    const own: Record<string, string> = {
      on: this.say("on"),
      off: this.say("off"),
      open: this.say("open"),
      closed: this.say("closed"),
      home: this.say("home"),
      not_home: this.say("away"),
      ...c.text,
    };
    const unit = e.attributes.unit_of_measurement;
    const s = (own[e.state] ?? e.state) + (unit ? `\u202f${unit}` : "");
    const at = new Date(c.since === true ? e.last_changed : e.attributes[c.since || ""]);
    return c.since && !isNaN(+at) ? `${s}, ${momentOf(at, this.hass)}` : s;
  }
  protected update() {
    const c = this.config;
    const e = this.state(c.entity);
    const phase = wishes.get(c.entity)?.phase;
    const b = this.$("button");
    b.toggleAttribute("data-home", !!e && [c.lit ?? ["on", "home", "open"]].flat().includes(e.state));
    b.toggleAttribute("data-wait", !!phase && phase != "failed");
    text(this.$(".n"), this.hass ? this.name(c.entity, c.name) : (c.name ?? "\u00a0"));
    text(this.$(".v"), this.hass ? this.#words(e) : "");
  }
}
card("paper-tile-card", "tile", "One state with an icon that lights up", Tile);
