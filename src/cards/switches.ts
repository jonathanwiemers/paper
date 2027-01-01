import { icon } from "../kit/icons";
import { nod } from "../kit/motion";
import { tab, turn } from "../kit/tab";
import { card, needs, PaperCard } from "../ha/card";
import { html, raw, text } from "../ha/html";
import { isOn, setLamp, switched, switching } from "../ha/light";
import { openPane, type Pane } from "../ha/pane";
import { away } from "../ha/types";

interface Item {
  entity: string;
  name?: string;
  icon?: string;
}
interface Config {
  entities: (string | Item)[];
  name?: string;
  icon?: string;
}
class Switches extends PaperCard<Config> {
  #pane?: Pane;

  static getStubConfig(h: { states: object }) {
    return {
      entities: Object.keys(h.states)
        .filter((e) => /^(light|switch)\./.test(e))
        .slice(0, 4),
    };
  }
  protected check(c: Config) {
    needs(
      Array.isArray(c.entities) && c.entities.length,
      "paper-switches-card needs entities, a list of lights and plugs",
    );
  }
  get #list(): Item[] {
    return this.config.entities.map((e) => (typeof e == "string" ? { entity: e } : e));
  }
  protected uses() {
    return this.#list.map((i) => i.entity);
  }
  get #title() {
    return this.config.name ?? this.say("lights");
  }
  protected build() {
    this.put(
      html`<button type="button" class="g key more">
        ${raw(icon(this.config.icon ?? "bulb"))}<b class="n">${this.#title}</b><span class="v"></span
        ><i class="beam"></i>
      </button>`,
    );
    this.$("button").onclick = () => this.#open();
  }
  #open() {
    if (!this.hass) return;
    this.#pane = openPane({
      title: this.#title,
      build: (body) => {
        body.innerHTML = this.#list
          .map((i) => {
            const n = this.name(i.entity, i.name);
            return html`<div class="item" data-id="${i.entity}">
              ${raw(icon(i.icon ?? (i.entity.startsWith("light.") ? "bulb" : "plug")))}<b class="n">${n}</b
              ><span class="v"></span>${tab("press", n)}
            </div>`.s;
          })
          .join("");
        body.onclick = (ev) => {
          const row = (ev.target as Element).closest(".tab")?.parentElement;
          const e = this.state(row?.dataset.id);
          if (!row || !e || !this.hass || away(e) || !this.free(e.entity_id)) return;
          nod(row.querySelector(".ic"));
          void setLamp(this.hass, e.entity_id, !switched(this.hass, [e.entity_id]).wanted);
        };
      },
      keys: [
        [
          this.say("allOff"),
          () =>
            this.#list
              .filter((i) => isOn(this.state(i.entity)) && this.free(i.entity))
              .forEach((i, n) => setTimeout(() => this.hass && setLamp(this.hass, i.entity, false), n * 45)),
        ],
        [this.say("close"), null],
      ],
    });
    this.update();
  }
  protected stop() {
    this.#pane?.close();
  }
  protected update() {
    const n = this.#list.filter((i) => isOn(this.state(i.entity))).length;
    text(this.$(".v"), this.hass ? this.say("onCount", { n }) : "");
    if (!this.#pane?.open) return;
    this.#pane.offline(!this.hass?.connected);
    for (const row of this.#pane.body.querySelectorAll<HTMLElement>(".item")) {
      const e = this.state(row.dataset.id);
      const gone = away(e);
      const now = switched(this.hass, [row.dataset.id!]);
      row.toggleAttribute("data-on", now.on);
      const b = row.querySelector<HTMLButtonElement>(".tab")!;
      turn(b, { ...now, gone });
      b.hidden = !this.free(row.dataset.id!);
      text(
        row.querySelector(".v")!,
        this.say(
          gone
            ? e
              ? "gone"
              : "missing"
            : (switching(now) ?? (e!.state == "unknown" ? "unknown" : now.on ? "on" : "off")),
        ),
      );
    }
  }
}
card("paper-switches-card", "switches", "One key that opens the list of lights and plugs", Switches);
