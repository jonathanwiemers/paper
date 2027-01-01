import { icon } from "../kit/icons";
import { lit } from "../kit/motion";
import { card, needs, PaperCard } from "../ha/card";
import { html, raw, text } from "../ha/html";
import { canDim, isOn, level, setLamp } from "../ha/light";
import { slide } from "../ha/slide";
import { tap } from "../ha/tap";
import { away, type Action } from "../ha/types";
import { wishes } from "../ha/wish";

interface Config {
  entity: string;
  name?: string;
  icon?: string;
  /** false hides the brightness of a lamp that could be dimmed. */
  slider?: boolean;
  /** For lamps that are switched by a script or an automation. */
  tap_action?: Action;
  timeout?: number;
}
class Lamp extends PaperCard<Config> {
  #drag: number | null = null;
  #dim = false;

  static getStubConfig(h: { states: object }) {
    return { entity: Object.keys(h.states).find((e) => e.startsWith("light.")) ?? "light.example" };
  }
  protected check(c: Config) {
    needs(c.entity, "paper-lamp-card needs an entity");
  }
  protected uses() {
    return [this.config.entity];
  }
  get #ms() {
    return (this.config.timeout ?? 10) * 1000;
  }
  protected build() {
    const { entity, icon: ic, slider } = this.config;
    this.#dim = slider !== false && canDim(this.state(entity)) && (!this.hass || this.free(entity));
    const inner = html`${raw(icon(ic ?? "bulb"))}<b class="n"></b><span class="v"></span>`;
    this.put(
      this.#dim
        ? html`<div class="g stack lamp" data-entity="${entity}">
            <button type="button">${inner}</button><input type="range" min="0" max="100" /><i class="beam"></i>
          </div>`
        : html`<button type="button" class="g stack lamp plain" data-entity="${entity}">
            ${inner}<i class="beam"></i>
          </button>`,
    );
    this.$("button").onclick = () => this.#toggle();
    if (!this.#dim) return;
    slide(this.$<HTMLInputElement>("input"), {
      aim: (v) => (this.#drag = v),
      draw: this.refresh,
      go: (v) => this.hass && void setLamp(this.hass, entity, v, this.#ms),
    });
  }
  #toggle() {
    const { entity, tap_action: a } = this.config;
    const e = this.state(entity);
    if (!this.hass || !e || away(e) || !this.free(entity)) return;
    const wish = wishes.get(entity);
    /* A second tap while waiting means: I changed my mind. */
    const on = wish && wish.phase != "failed" && typeof wish.goal == "boolean" ? !wish.goal : !isOn(e);
    if (!a) return void setLamp(this.hass, entity, on, this.#ms);
    tap(this, this.hass, entity, a, {
      ms: this.#ms,
      title: this.name(entity, this.config.name) + "?",
      yes: this.say("yes"),
      no: this.say("cancel"),
      goal: isOn(e) ? "off" : "on",
    });
  }
  #words(): string {
    const e = this.state(this.config.entity);
    const wish = wishes.get(this.config.entity);
    if (!this.hass) return "";
    if (this.#drag != null) return this.#drag ? this.say("aim", { n: this.#drag }) : this.say("off");
    if (wish?.phase == "failed") return this.say("silent");
    if (!e) return this.say("missing");
    if (away(e)) return this.say("gone");
    if (typeof wish?.goal == "number" && wish.goal) return this.say("aim", { n: wish.goal });
    if (wish) return this.say(isOn(e) ? "turningOff" : "turningOn");
    if (e.state == "unknown") return this.say("unknown");
    return isOn(e) ? (this.#dim ? level(e) + "\u00a0%" : this.say("on")) : this.say("off");
  }
  protected update() {
    const { entity, name, slider } = this.config;
    const e = this.state(entity);
    /* A lamp that was unreachable while loading may turn out to be dimmable. */
    if (slider !== false && !this.#dim && canDim(e) && this.free(entity)) this.build();
    else if (this.#dim && this.hass && !this.free(entity)) this.build();
    const wish = wishes.get(entity);
    const on = isOn(e);
    const box = this.$(".lamp");
    lit(box, on);
    const gone = !!this.hass && away(e);
    box.toggleAttribute("data-wait", !!wish && wish.phase != "failed");
    box.toggleAttribute("data-fail", wish?.phase == "failed");
    box.classList.toggle("gone", gone);
    this.$<HTMLButtonElement>("button").disabled = !!this.hass && !this.free(entity);
    this.$("button").setAttribute("aria-pressed", String(on));
    text(this.$(".n"), this.hass ? this.name(entity, name) : (name ?? "\u00a0"));
    text(this.$(".v"), this.#words());
    const now = level(e);
    box.style.setProperty("--paper-b", String(this.#dim ? (this.#drag ?? now) / 100 : 0.6));
    if (!this.#dim) return;
    const r = this.$<HTMLInputElement>("input");
    const shown = this.#drag ?? (typeof wish?.goal == "number" ? wish.goal : now);
    r.disabled = gone;
    r.setAttribute("aria-label", this.say("brightness", { n: this.name(entity, name) }));
    if (this.#drag == null) r.value = String(shown);
    r.style.setProperty("--p", shown + "%");
  }
}
card("paper-lamp-card", "lamp", "A light, a plug or a group that glows when it is on", Lamp);
