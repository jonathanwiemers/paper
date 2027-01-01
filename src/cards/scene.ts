import { icon } from "../kit/icons";
import { last, nod } from "../kit/motion";
import { fire } from "../ha/act";
import { card, needs, PaperCard } from "../ha/card";
import { html, raw, text } from "../ha/html";
import { isOn, setLamp } from "../ha/light";
import { openPane, type Pane } from "../ha/pane";
import { GONE, type Hass } from "../ha/types";
import { wishes } from "../ha/wish";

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
  #done = false;
  /** Where the finger was, until the start is confirmed. */
  #from?: { x: number; y: number };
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
      else this.#run();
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
            this.#run();
          },
        ],
        [this.say("cancel"), null],
      ],
    });
    this.update();
  }
  #run() {
    const h = this.hass;
    if (!h) return;
    const id = this.config.entity;
    const domain = id.split(".")[0]!;
    const r = this.$("button").getBoundingClientRect();
    const t = last();
    const here = t.x >= r.left && t.x <= r.right && t.y >= r.top && t.y <= r.bottom;
    this.#from = here ? { x: t.x, y: t.y } : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    nod(this.$(".ic"));
    const service =
      domain == "button" || domain == "input_button" ? "press" : domain == "automation" ? "trigger" : "turn_on";
    /* An automation answers only when it is through, but shows at once that it was triggered. */
    const sign = (n: Hass) => `${n.states[id]?.state}|${n.states[id]?.attributes.last_triggered}`;
    const was = sign(h);
    void wishes.ask(id, {
      goal: "start",
      enough: true,
      met: (n) => sign(n) != was,
      act: () => h.callService(domain, service, {}, { entity_id: id }),
    });
  }
  /** Home Assistant has taken it. Only now the wave runs and the key says so. */
  #started() {
    fire(this, "paper-wave", this.#from);
    this.#from = undefined;
    this.#done = true;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#done = false;
      this.refresh();
    }, 5000);
  }
  protected stop() {
    this.#from = undefined;
    this.#pane?.close();
  }
  protected update() {
    const c = this.config;
    const e = this.state(c.entity);
    const gone = !!this.hass && (!e || e.state == "unavailable");
    const wish = wishes.get(c.entity);
    if (this.#from && !wish) this.#started();
    if (wish?.phase == "failed") this.#from = undefined;
    const runs = c.entity.startsWith("script.") && isOn(e);
    const b = this.$<HTMLButtonElement>("button");
    b.disabled = gone;
    b.toggleAttribute("data-on", this.#done || runs);
    text(
      this.$("button span"),
      gone
        ? `${this.name(c.entity, c.name)}: ${this.say(e ? "gone" : "missing")}`
        : wish
          ? this.say(wish.phase == "failed" ? "silent" : "sent")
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
