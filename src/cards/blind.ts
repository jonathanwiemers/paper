import { blindView, movingText, type BlindState, type BlindView } from "../kit/blind";
import { icon } from "../kit/icons";
import { glide } from "../kit/motion";
import { lp } from "../kit/num";
import { card, needs, PaperCard } from "../ha/card";
import { blindOf, moveBlinds, stopBlinds, sumUp, type One } from "../ha/blind";
import { html, put, raw, text } from "../ha/html";
import { openPane, type Pane } from "../ha/pane";
import { BlindLines, type Airing } from "./blind-lines";

interface Item {
  entity: string;
  name?: string;
}
interface Group {
  name: string;
  entities: (string | Item)[];
}
interface Config {
  name?: string;
  entities?: (string | Item)[];
  /** For example one group per floor. */
  groups?: Group[];
  /** Seconds without any movement until a blind counts as silent. */
  timeout?: number;
  /** On lines: the height of the middle key. */
  favourite?: number;
  /** On lines: keys that open a blind and let Home Assistant close it again. */
  airing?: Airing[];
}
const items = (l: (string | Item)[] = []): Item[] => l.map((e) => (typeof e == "string" ? { entity: e } : e));

class Blind extends PaperCard<Config> {
  #groups: { name: string; items: Item[] }[] = [];
  #sel = 0;
  #view?: BlindView;
  #rowsOf?: BlindLines;
  #named = "";
  #pane?: Pane;
  #aim = new Map<string, number>();

  static getStubConfig(h: { states: object }) {
    return {
      entities: Object.keys(h.states)
        .filter((e) => e.startsWith("cover."))
        .slice(0, 3),
    };
  }
  protected check(c: Config) {
    const ok = (l: unknown) => Array.isArray(l) && l.length > 0;
    needs(
      ok(c.entities) || (ok(c.groups) && c.groups!.every((g) => g.name && ok(g.entities))),
      "paper-blind-card needs entities, or groups with name and entities",
    );
    needs(
      (c.airing ?? []).every((a) => a.entity && a.name && a.script && a.timer),
      "airing in paper-blind-card needs entity, name, script and timer",
    );
  }
  protected uses() {
    return [...this.#all.map((i) => i.entity), ...(this.config.airing ?? []).flatMap((a) => [a.script, a.timer])];
  }
  get #all() {
    return this.#groups[0]?.items ?? [];
  }
  #names() {
    return this.#all.map((i) => this.name(i.entity, i.name)).join();
  }
  get #ms() {
    return (this.config.timeout ?? 30) * 1000;
  }
  protected build() {
    const c = this.config;
    const groups = (c.groups ?? []).map((g) => ({ name: g.name, items: items(g.entities) }));
    const all = c.entities ? items(c.entities) : groups.flatMap((g) => g.items);
    this.#groups = [{ name: this.say("all"), items: all }, ...groups];
    this.#sel = Math.min(this.#sel, this.#groups.length - 1);
    this.#rowsOf?.stop();
    this.#rowsOf = undefined;
    this.#named = this.#names();
    if (this.lines) {
      const name = (i: Item) => ({ entity: i.entity, name: this.name(i.entity, i.name) });
      this.#rowsOf = new BlindLines(this.box, {
        title: c.name ?? this.say("blinds"),
        groups: (c.entities || !groups.length ? [{ name: "", items: all }] : groups).map((g) => ({
          name: g.name,
          items: g.items.map(name),
        })),
        airing: c.airing ?? [],
        favourite: Math.round(Number(c.favourite ?? 70)),
        ms: this.#ms,
        say: this.say,
        hass: () => this.hass,
      });
      return;
    }
    const single = all.length == 1;
    this.put(
      html`<div class="s blinds">
        ${groups.length > 1 ? html`<div class="c index" role="tablist" aria-label="${c.name ?? this.say("blinds")}"></div>` : ""}
        <div class="blind"></div>
        ${single ? "" : html`<button type="button" class="g key each">${this.say("each")}</button>`}
      </div>`,
    );
    const name = c.name ?? (single ? this.name(all[0]!.entity, all[0]!.name) : this.say("blinds"));
    this.#view = blindView(this.$(".blind"), {
      id: "b",
      name,
      say: this.say,
      beam: true,
      onGo: (goal) => this.hass && moveBlinds(this.hass, this.#ids, goal, this.#ms),
      onStop: () => this.hass && stopBlinds(this.hass, this.#ids),
    });
    if (!single) this.$(".each").onclick = () => this.#open();
    const index = this.box.querySelector<HTMLElement>(".index");
    if (!index) return;
    const draw = () =>
      put(
        index,
        html`${this.#groups.map((g, i) => html`<button type="button" role="tab" aria-selected="${i == this.#sel}" class="${i == this.#sel ? "g" : ""}" data-i="${i}">${g.name}</button>`)}`,
      );
    draw();
    index.onclick = (ev) => {
      const i = (ev.target as Element).closest<HTMLElement>("[data-i]")?.dataset.i;
      if (i == null || +i == this.#sel) return;
      this.#sel = +i;
      glide(index, draw);
      (index.children[this.#sel] as HTMLElement).focus({ preventScroll: true });
      this.update();
    };
  }
  get #ids() {
    return this.#groups[this.#sel]!.items.map((i) => i.entity);
  }

  #open() {
    const row = (i: Item) => {
      const n = this.name(i.entity, i.name);
      return html`<div class="cov" data-id="${i.entity}">
        <span class="c mini" aria-hidden="true"><i></i></span
        ><span class="txt"><b class="n">${n}</b><span class="v"></span></span
        ><button type="button" class="g key dot" data-go="100"></button
        ><button type="button" class="g key dot" data-go="0"></button
        ><input type="range" min="0" max="100" step="5" aria-label="${this.say("heightOf", { n })}" />
      </div>`;
    };
    const named = this.#groups.length > 2;
    this.#pane = openPane({
      title: this.say("eachTitle"),
      build: (body) => {
        body.innerHTML = (named ? this.#groups.slice(1) : this.#groups.slice(0, 1))
          .map((g) => html`${named ? html`<h3>${g.name}</h3>` : ""}${g.items.map(row)}`.s)
          .join("");
        const id = (ev: Event) => (ev.target as Element).closest<HTMLElement>(".cov")?.dataset.id;
        body.addEventListener("click", (ev) => {
          const k = (ev.target as Element).closest<HTMLElement>(".key");
          const e = id(ev);
          if (!k || !e || !this.hass) return;
          if (k.dataset.w == "stop") void stopBlinds(this.hass, [e]);
          else moveBlinds(this.hass, [e], +k.dataset.go!, this.#ms);
        });
        body.addEventListener("input", (ev) => {
          this.#aim.set(id(ev)!, +(ev.target as HTMLInputElement).value);
          this.#rows();
        });
        body.addEventListener("change", (ev) => {
          const e = id(ev)!;
          this.#aim.delete(e);
          if (this.hass) moveBlinds(this.hass, [e], +(ev.target as HTMLInputElement).value, this.#ms);
        });
        /* Some browsers send no change when the finger returns to where it began. */
        const release = (ev: Event) => {
          const e = id(ev);
          if (e && this.#aim.has(e)) setTimeout(() => this.#aim.delete(e) && this.#rows(), 80);
        };
        body.addEventListener("pointerup", release);
        body.addEventListener("pointercancel", release);
      },
      keys: [[this.say("close"), null]],
    });
    this.#rows();
  }
  protected stop() {
    this.#rowsOf?.stop();
    this.#pane?.close();
  }
  #rows() {
    if (!this.#pane?.open) return;
    for (const row of this.#pane.body.querySelectorAll<HTMLElement>(".cov")) {
      const id = row.dataset.id!;
      const b = blindOf(this.hass!, id);
      const aim = this.#aim.get(id);
      const item = this.#all.find((i) => i.entity == id);
      const n = this.name(id, item?.name);
      const shown = aim ?? b.goal;
      row.querySelector<HTMLElement>(".mini i")!.style.height = lp(100, 10, b.pos / 100) + "%";
      text(row.querySelector(".v")!, aim != null ? this.say("aim", { n: aim }) : this.#words(b));
      const input = row.querySelector("input")!;
      input.disabled = b.gone;
      if (aim == null) input.value = String(shown);
      input.style.setProperty("--p", shown + "%");
      for (const k of row.querySelectorAll<HTMLButtonElement>(".key")) {
        const up = k.dataset.go == "100";
        const runs = b.moves && b.stops && !b.fail && (b.way ? b.way > 0 : b.goal > b.pos) == up;
        const w = runs ? "stop" : up ? "up" : "down";
        k.disabled = b.gone;
        k.dataset.w = w;
        put(k, raw(icon(w)));
        k.setAttribute("aria-label", this.say(w == "stop" ? "stopOf" : w == "up" ? "upOf" : "downOf", { n }));
      }
    }
  }
  #words(b: One): string {
    const n = Math.round(b.pos);
    if (b.gone) return this.say("gone");
    if (b.fail) return this.say("silent");
    if (b.sent) return this.say("sent");
    if (b.moves) return movingText(this.say, (b.way || b.goal - b.pos) > 0, n, !b.exact);
    if (b.unsure) return this.say("unknownPos");
    return n == 0 ? this.say("closed") : n == 100 ? this.say("open") : this.say("partly", { n });
  }
  protected update() {
    if (this.#rowsOf) {
      /* Names arrive with the entities, which may be later than the card. */
      if (this.#named != this.#names() && !this.#rowsOf.pulling) this.build();
      return this.#rowsOf.draw();
    }
    const all = this.#groups[this.#sel]!.items;
    if (!this.hass) {
      this.#view!.draw({ pos: 0, goal: 0, busy: true });
      return;
    }
    const list = all.map((i) => blindOf(this.hass!, i.entity));
    const known = list.filter((b) => !b.gone);
    const s: BlindState = sumUp(list);
    if (!known.length) s.say = this.say("gone");
    else if (all.length > 1 && !s.unsure)
      s.say = this.say("ofOpen", { a: known.filter((b) => b.pos > 0 && !b.unsure).length, b: all.length });
    this.$(".blind").inert = !known.length;
    this.#view!.draw(s);
    this.#rows();
  }
}
card("paper-blind-card", "blinds", "Blinds by group and height, with every single one in a popup", Blind);
