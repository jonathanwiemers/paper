import { nod } from "../kit/motion";
import { beam, head, ic, joined } from "../kit/lines";
import { card, needs, PaperCard } from "../ha/card";
import { momentOf } from "../ha/format";
import { html, text } from "../ha/html";
import { tap } from "../ha/tap";
import { away, type Action } from "../ha/types";
import { wishes } from "../ha/wish";

interface Option {
  name: string;
  /** The state in which this option is the chosen one. */
  state: string;
  tap_action?: Action;
}
interface Config {
  entity: string;
  title?: string;
  name?: string;
  icon?: string;
  options: Option[];
  /** true uses the last change, a name uses that attribute. */
  since?: boolean | string;
  /** For every option that has none of its own. */
  tap_action?: Action;
  timeout?: number;
}
/** How to reach a state when the configuration says nothing. */
const reach = (id: string, state: string): Action | undefined => {
  const domain = id.split(".")[0]!;
  const target = { entity_id: id };
  if (domain == "select" || domain == "input_select")
    return { action: "perform-action", perform_action: domain + ".select_option", data: { option: state }, target };
  if (state == "on" || state == "off")
    return { action: "perform-action", perform_action: "homeassistant.turn_" + state, target };
  return undefined;
};

/** One line with two or more joined keys. */
class Choice extends PaperCard<Config> {
  static getStubConfig() {
    return {
      entity: "input_boolean.example",
      options: [
        { name: "On", state: "on" },
        { name: "Off", state: "off" },
      ],
    };
  }
  protected get lines() {
    return true;
  }
  protected check(c: Config) {
    needs(
      c.entity && Array.isArray(c.options) && c.options.length > 1 && c.options.every((o) => o.name && o.state != null),
      "paper-choice-card needs an entity and two or more options, each with name and state",
    );
  }
  protected uses() {
    return [this.config.entity];
  }
  protected build() {
    const c = this.config;
    this.put(
      html`${c.title ? head(c.title) : ""}
        <div class="line" data-entity="${c.entity}">
          ${ic(c.icon ?? "star")}<span class="two"><b class="n"></b><span class="v"></span></span>${joined(
            c.name ?? c.entity,
            c.options.map((o, i) => html`<button type="button" data-i="${i}">${o.name}</button>`),
            "named",
          )}
        </div>
        ${beam}`,
    );
    this.$(".sg").onclick = (ev) => {
      const i = (ev.target as Element).closest<HTMLElement>("[data-i]")?.dataset.i;
      const e = this.state(c.entity);
      const o = c.options[Number(i)];
      if (i == null || !o || !this.hass || away(e) || !this.free(c.entity) || e!.state == String(o.state)) return;
      const a = o.tap_action ?? c.tap_action ?? reach(c.entity, String(o.state));
      if (!a) return;
      nod(this.$(".ic"));
      tap(this, this.hass, c.entity, a, {
        ms: (c.timeout ?? 10) * 1000,
        title: `${this.name(c.entity, c.name)}: ${o.name}?`,
        yes: this.say("yes"),
        no: this.say("cancel"),
        goal: String(o.state),
      });
    };
  }
  protected update() {
    const c = this.config;
    const e = this.state(c.entity);
    const w = wishes.get(c.entity);
    const fail = w?.phase == "failed";
    text(this.$(".two .n"), this.hass ? this.name(c.entity, c.name) : (c.name ?? "\u00a0"));
    this.$(".sg").hidden = !!this.hass && !this.free(c.entity);
    if (!this.hass) return;
    const at = new Date(c.since === true ? (e?.last_changed ?? "") : e?.attributes[c.since || ""]);
    const since = c.since && !isNaN(+at) ? this.say("sinceOnly", { t: momentOf(at, this.hass) }) : "";
    const gone = away(e);
    this.$(".line[data-entity]").classList.toggle("bad", fail || gone);
    text(
      this.$(".two .v"),
      fail
        ? this.say("silent")
        : !e
          ? this.say("missing")
          : gone
            ? this.say("gone")
            : e.state == "unknown"
              ? this.say("unknown")
              : this.free(c.entity)
                ? since
                : [c.options.find((o) => String(o.state) == e.state)?.name ?? e.state, since]
                    .filter(Boolean)
                    .join(", "),
    );
    this.box.querySelectorAll<HTMLButtonElement>("[data-i]").forEach((b, i) => {
      const s = String(c.options[i]!.state);
      b.disabled = gone;
      b.setAttribute("aria-pressed", String(e?.state == s));
      b.toggleAttribute("data-wait", !!w && !fail && w.goal === s);
    });
  }
}
card("paper-choice-card", "choice", "One line with two or more keys, for example inside and outside", Choice);
