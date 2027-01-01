import { nod } from "../kit/motion";
import { beam, head, ic, sub } from "../kit/lines";
import { tab, turn } from "../kit/tab";
import { card, needs, PaperCard } from "../ha/card";
import { html, text, type Raw } from "../ha/html";
import { canDim, isOn, level, setLamp, switched, switching } from "../ha/light";
import { slide } from "../ha/slide";
import { away, type Hass } from "../ha/types";
import { wishes } from "../ha/wish";

interface Item {
  entity: string;
  name?: string;
  icon?: string;
  /** false hides the brightness of a lamp that could be dimmed. */
  slider?: boolean;
}
interface Group {
  name: string;
  entities: (string | Item)[];
  /** false leaves out the switch for the whole group. */
  switch?: boolean;
}
interface Config {
  name?: string;
  entities?: (string | Item)[];
  groups?: Group[];
}
const items = (l: (string | Item)[]): Item[] => l.map((e) => (typeof e == "string" ? { entity: e } : e));

/** Every lamp is one small key, lit when it is on. */
class Lamps extends PaperCard<Config> {
  #groups: { name: string; all: boolean; items: Item[] }[] = [];
  #shape = "";
  #drag = new Map<string, number>();

  static getStubConfig(h: { states: object }) {
    return {
      entities: Object.keys(h.states)
        .filter((e) => e.startsWith("light."))
        .slice(0, 6),
    };
  }
  protected get lines() {
    return true;
  }
  protected check(c: Config) {
    const ok = (l: unknown) => Array.isArray(l) && l.length > 0 && l.every((i) => typeof i == "string" || i?.entity);
    needs(
      ok(c.entities) || (Array.isArray(c.groups) && c.groups.length && c.groups.every((g) => g.name && ok(g.entities))),
      "paper-lamps-card needs entities, or groups with name and entities",
    );
  }
  protected uses() {
    return this.#items.map((i) => i.entity);
  }
  get #items() {
    return this.#groups.flatMap((g) => g.items);
  }
  /** Nobody knows yet whether a lamp may be switched. */
  protected waiting() {
    const h = this.hass;
    return !!h?.shield && this.#items.some((i) => h.shield!(i.entity) === undefined);
  }
  protected build() {
    const c = this.config;
    this.#groups = c.entities
      ? [{ name: "", all: false, items: items(c.entities) }]
      : c.groups!.map((g) => ({ name: g.name, all: g.switch !== false, items: items(g.entities) }));
    this.#shape = this.#shapeNow();
    this.put(
      html`${head(
        c.name ?? this.say("light"),
        html`<span class="v count"></span><button type="button" class="g k right off">${this.say("allOff")}</button>`,
      )}${this.#groups.map(
        (g, i) =>
          html`${
            g.name
              ? sub(
                  g.name,
                  g.all && g.items.some((x) => this.hass?.shield?.(x.entity) !== true)
                    ? html`<span class="v right">&nbsp;</span>${tab(
                        "window",
                        this.say("allOf", { n: g.name }),
                        html`data-group="${i}"`,
                      )}`
                    : "",
                )
              : ""
          }
            <div class="three">${this.#sorted(g.items).map((x) => this.#key(x))}</div>`,
      )}${beam}`,
    );
    this.box.onclick = (ev) => this.#click(ev.target as Element);
    for (const r of this.box.querySelectorAll<HTMLInputElement>("input")) {
      const id = r.dataset.dim!;
      slide(r, {
        aim: (v) => (v == null ? this.#drag.delete(id) : this.#drag.set(id, v)),
        draw: this.refresh,
        go: (v) => this.hass && void setLamp(this.hass, id, v),
      });
    }
  }
  #dims(i: Item) {
    return i.slider !== false && this.free(i.entity) && canDim(this.state(i.entity));
  }
  /** A lamp with a slot fills a line, so those come first and the others stay together. */
  #sorted(l: Item[]) {
    return [...l.filter((i) => this.#dims(i)), ...l.filter((i) => !this.#dims(i))];
  }
  #shapeNow() {
    return this.#items
      .map((i) => `${this.#dims(i)}${this.hass?.shield?.(i.entity)}${this.name(i.entity, i.name)}`)
      .join();
  }
  #key(i: Item): Raw {
    const n = this.hass ? this.name(i.entity, i.name) : (i.name ?? "\u00a0");
    const inner = html`${ic(i.icon ?? (i.entity.startsWith("light.") ? "bulb" : "plug"))}<span>${n}</span>`;
    /* Until the labels are known this is a key that cannot be pressed. */
    if (this.hass?.shield && this.hass.shield(i.entity) === true)
      return html`<span class="fixed" data-lamp="${i.entity}">${inner}</span>`;
    const key = html`<button type="button" class="g k lk" data-lamp="${i.entity}" data-entity="${i.entity}">${inner}</button>`;
    return this.#dims(i)
      ? html`<div class="dim">
          ${key}<input type="range" min="0" max="100" data-dim="${i.entity}" aria-label="${this.say("brightness", { n })}" />
        </div>`
      : key;
  }
  #on(id: string) {
    const w = wishes.get(id);
    return w && w.phase != "failed" ? !!w.goal : isOn(this.state(id));
  }
  #ready(l: Item[]) {
    return l.map((i) => i.entity).filter((id) => this.free(id) && !away(this.state(id)));
  }
  /** A lamp that is there already gets no command. If it kept silent before, that no longer matters. */
  #all(h: Hass, ids: string[], on: boolean) {
    for (const id of ids)
      if (this.#on(id) != on) void setLamp(h, id, on);
      else if (wishes.get(id)?.phase == "failed") wishes.drop(id);
  }
  #click(t: Element) {
    const b = t.closest<HTMLElement>("button");
    const h = this.hass;
    if (!b || !h) return;
    if (b.matches(".off")) this.#all(h, this.#ready(this.#items), false);
    const { group, lamp } = b.dataset;
    if (group) {
      const ids = this.#ready(this.#groups[+group]!.items);
      this.#all(h, ids, !switched(h, ids).wanted);
    }
    if (lamp && this.free(lamp) && !away(this.state(lamp))) {
      nod(b.querySelector(".ic"));
      void setLamp(h, lamp, !this.#on(lamp));
    }
  }
  protected update() {
    /* A lamp that was unreachable while loading may turn out to be dimmable, and labels come late. */
    if (this.#shape != this.#shapeNow() && !this.#drag.size) this.build();
    if (!this.hass) return;
    const wait = this.waiting();
    for (const e of this.box.querySelectorAll<HTMLElement>("[data-lamp]")) {
      const id = e.dataset.lamp!;
      const s = this.state(id);
      const w = wishes.get(id);
      const on = isOn(s);
      const fail = w?.phase == "failed";
      const n = this.name(id, this.#items.find((i) => i.entity == id)?.name);
      e.toggleAttribute("data-on", on);
      e.toggleAttribute("data-wait", !!w && !fail);
      e.toggleAttribute("data-fail", fail);
      const words = !s ? "missing" : away(s) ? "gone" : fail ? "silent" : on ? "on" : "off";
      if (e instanceof HTMLButtonElement) {
        e.disabled = wait || away(s);
        e.setAttribute("aria-pressed", String(on));
        e.setAttribute("aria-label", ["on", "off"].includes(words) ? n : `${n}, ${this.say(words)}`);
      } else {
        e.setAttribute("role", "img");
        e.setAttribute("aria-label", `${n}, ${this.say(words)}`);
      }
      e.title = ["on", "off"].includes(words) ? "" : `${n}, ${this.say(words)}`;
    }
    for (const r of this.box.querySelectorAll<HTMLInputElement>("input")) {
      const id = r.dataset.dim!;
      const s = this.state(id);
      const w = wishes.get(id);
      const aim = this.#drag.get(id);
      const shown = aim ?? (w && w.phase != "failed" && typeof w.goal == "number" ? w.goal : level(s));
      r.disabled = wait || away(s);
      if (aim == null) r.value = String(shown);
      r.style.setProperty("--p", shown + "%");
    }
    for (const b of this.box.querySelectorAll<HTMLButtonElement>("[data-group]")) {
      const ids = this.#ready(this.#groups[+b.dataset.group!]!.items);
      const now = switched(this.hass, ids);
      const word = switching(now);
      turn(b, { ...now, gone: !wait && !ids.length, locked: wait });
      text(b.previousElementSibling!, word ? this.say(word) : "\u00a0");
    }
    const n = this.#items.filter((i) => isOn(this.state(i.entity))).length;
    text(this.$(".count"), n ? this.say("onCount", { n }) : "\u00a0");
    this.$<HTMLButtonElement>(".off").disabled = wait || !this.#ready(this.#items).some((id) => this.#on(id));
  }
}
card("paper-lamps-card", "lamps", "Every lamp and plug as one small key, in groups", Lamps);
