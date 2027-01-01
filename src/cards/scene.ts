import { icon } from "../kit/icons";
import { last, nod } from "../kit/motion";
import { fire } from "../ha/act";
import { card, needs, PaperCard } from "../ha/card";
import { html, raw, text } from "../ha/html";
import { isOn, setLamp } from "../ha/light";
import { openPane, type Pane } from "../ha/pane";
import { GONE } from "../ha/types";

interface Config {
  /** A script, scene, automation or button. */
  entity: string;
  name?: string;
  icon?: string;
  /** Helpers (input_boolean) that can be changed before the start. */
  choices?: { entity: string; name?: string; icon?: string }[];
  /** What the key says after the start. */
  done?: string;
  confirm?: boolean;
}
class Scene extends PaperCard<Config> {
  #pane?: Pane;
  #done: "done" | "failed" | "" = "";
  #timer?: ReturnType<typeof setTimeout>;

  static getStubConfig(h: { states: object }) {
    return { entity: Object.keys(h.states).find((e) => /^(scene|script)\./.test(e)) ?? "scene.example" };
  }
  protected check(c: Config) {
    needs(c.entity, "paper-scene-card needs an entity, a script or a scene");
  }
  protected uses() {
    return [this.config.entity, ...(this.config.choices ?? []).map((c) => c.entity)];
  }
  protected build() {
    this.put(
      html`<button type="button" class="g key large">${raw(icon(this.config.icon ?? "moon"))}<span></span></button>`,
    );
    this.$("button").onclick = () => {
      if (!this.hass) return;
      const { choices, confirm } = this.config;
      if (choices?.length || confirm) this.#ask();
      else void this.#run();
    };
  }
  #ask() {
    const c = this.config;
    this.#pane = openPane({
      title: this.name(c.entity, c.name),
      small: true,
      build: (body) => {
        body.innerHTML = (c.choices ?? [])
          .map((x) => {
            const n = this.name(x.entity, x.name);
            return html`<div class="item" data-id="${x.entity}">
              ${raw(icon(x.icon ?? "bulb"))}<b class="n">${n}</b><span class="v"></span
              ><button type="button" class="tab" role="switch" aria-label="${n}"><i></i></button>
            </div>`.s;
          })
          .join("");
        body.onclick = (ev) => {
          const row = (ev.target as Element).closest(".tab")?.parentElement;
          const e = this.state(row?.dataset.id);
          if (!row || !e || !this.hass) return;
          nod(row.querySelector(".ic"));
          void setLamp(this.hass, e.entity_id, !isOn(e));
        };
      },
      keys: [
        [
          this.say("start"),
          () => {
            this.#pane?.close();
            void this.#run();
          },
        ],
        [this.say("cancel"), null],
      ],
    });
    this.update();
  }
  async #run() {
    const id = this.config.entity;
    const domain = id.split(".")[0]!;
    const r = this.$("button").getBoundingClientRect();
    const t = last();
    const here = t.x >= r.left && t.x <= r.right && t.y >= r.top && t.y <= r.bottom;
    fire(this, "paper-wave", here ? { x: t.x, y: t.y } : { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    nod(this.$(".ic"));
    const service =
      domain == "button" || domain == "input_button" ? "press" : domain == "automation" ? "trigger" : "turn_on";
    this.#show("done");
    try {
      await this.hass!.callService(domain, service, {}, { entity_id: id });
    } catch {
      this.#show("failed");
    }
  }
  #show(what: "done" | "failed") {
    this.#done = what;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#done = "";
      this.refresh();
    }, 5000);
    this.refresh();
  }
  protected stop() {
    this.#pane?.close();
  }
  protected update() {
    const c = this.config;
    const e = this.state(c.entity);
    const gone = !!this.hass && (!e || e.state == "unavailable");
    const runs = c.entity.startsWith("script.") && isOn(e);
    const b = this.$<HTMLButtonElement>("button");
    b.disabled = gone;
    b.toggleAttribute("data-on", this.#done == "done" || runs);
    text(
      this.$("button span"),
      gone
        ? `${this.name(c.entity, c.name)}: ${this.say(e ? "gone" : "missing")}`
        : this.#done == "failed"
          ? this.say("silent")
          : this.#done
            ? (c.done ?? this.say("goodbye"))
            : runs
              ? this.say("running")
              : this.hass
                ? this.name(c.entity, c.name)
                : (c.name ?? "\u00a0"),
    );
    if (!this.#pane?.open) return;
    for (const row of this.#pane.body.querySelectorAll<HTMLElement>(".item")) {
      const s = this.state(row.dataset.id);
      const on = isOn(s);
      row.toggleAttribute("data-on", on);
      row.querySelector(".tab")!.setAttribute("aria-checked", String(on));
      text(row.querySelector(".v")!, !s || GONE.has(s.state) ? this.say("gone") : this.say(on ? "yes" : "no"));
    }
  }
}
card("paper-scene-card", "scene", "Starts a script or scene and sends a wave through the board", Scene);
