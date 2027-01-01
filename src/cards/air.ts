import { air, airTile, LIMITS, type Limits } from "../kit/air";
import { beam, head } from "../kit/lines";
import { nf } from "../kit/num";
import { card, needs, PaperCard } from "../ha/card";
import { html, put, raw } from "../ha/html";
import { findRooms, type Room } from "../ha/rooms";
import { num, type Hass } from "../ha/types";

interface Config {
  /** On lines: the title. */
  name?: string;
  rooms?: Room[];
  /** Area ids in this order. Without rooms and areas, every area with a humidity sensor is shown. */
  areas?: string[];
  /** Shorter names by area id. */
  names?: Record<string, string>;
  limits?: Partial<Limits>;
  columns?: number;
}
class Air extends PaperCard<Config> {
  #rooms: Room[] = [];
  #from: unknown[] = [];
  #found = 0;
  #tries = 0;
  #retry?: ReturnType<typeof setTimeout>;

  static getStubConfig() {
    return {};
  }
  protected check(c: Config) {
    needs(!c.rooms || Array.isArray(c.rooms), "rooms in paper-air-card must be a list");
  }
  protected uses() {
    return this.#rooms.flatMap((r) => [r.temperature, r.humidity]);
  }
  protected build() {
    this.#from = [];
    this.#tries = 0;
    const n = Math.max(1, Math.round(Number(this.config.columns) || 4));
    this.put(
      this.lines
        ? html`${head(this.config.name ?? this.say("rooms"))}
            <div class="list"></div>
            ${beam}`
        : html`<div class="rooms" style="--n:${n}"></div>`,
    );
  }
  /** On the page the search starts over, because its timer runs only here. */
  protected start() {
    this.#from = [];
  }
  protected stop() {
    clearTimeout(this.#retry);
  }
  /** Entities, devices, areas and states arrive one after the other, in any order. */
  #search(h: Hass) {
    const c = this.config;
    if (c.rooms) return void (this.#rooms = c.rooms);
    const from = [h.entities, h.devices, h.areas];
    if (from.every((x, i) => x === this.#from[i]) && Date.now() - this.#found < 55_000) return;
    this.#from = from;
    this.#found = Date.now();
    /* While Home Assistant restarts, states are missing. A known room stays and says that it cannot be reached. */
    const old = this.#rooms.filter((r) => r.humidity && h.entities?.[r.humidity] && !h.states[r.humidity]);
    const now = findRooms(h, c.areas, c.names);
    this.#rooms = now.map((r) => (r.humidity ? r : (old.find((o) => o.name == r.name) ?? r)));
    if (!c.areas) {
      const more = old.filter((o) => !now.some((r) => r.name == o.name));
      if (more.length) this.#rooms = [...now, ...more].sort((a, b) => a.name!.localeCompare(b.name!));
    }
    clearTimeout(this.#retry);
    const all = this.#rooms.length && this.#rooms.every((r) => r.humidity);
    if (all || this.#tries++ > 20 || !this.isConnected) return;
    this.#retry = setTimeout(() => {
      this.#found = 0;
      this.refresh();
    }, 5_000);
  }
  protected update() {
    const h = this.hass;
    const c = this.config;
    if (!h) this.#rooms = c.rooms ?? (c.areas ?? ["", "", "", ""]).map((a) => ({ name: c.names?.[a] ?? "\u00a0" }));
    else this.#search(h);
    const box = this.$(this.lines ? ".list" : ".rooms");
    while (box.children.length > this.#rooms.length) box.lastElementChild!.remove();
    /* Each tile is redrawn only when its own numbers change, so a swaying tile is not disturbed by its neighbour. */
    this.#rooms.forEach((r, i) => {
      const t = num(this.state(r.temperature));
      const w = num(this.state(r.humidity));
      const name = r.name ?? this.name(r.humidity ?? r.temperature ?? "");
      const gone = !!h && t == null && w == null;
      const key = [name, t, w, !!h, this.locale].join("|");
      const e = (box.children[i] as HTMLElement | undefined) ?? box.appendChild(document.createElement("div"));
      if (e.dataset.key == key) return;
      e.dataset.key = key;
      if (this.lines) return this.#row(e, name, t, w, gone);
      const note = gone ? `${name}, ${this.say("gone")}` : undefined;
      put(e, raw(airTile(name, t, w, { limits: { ...LIMITS, ...c.limits }, say: this.say, lang: this.locale, note })));
      const tile = e.firstElementChild!;
      tile.insertAdjacentHTML("beforeend", '<i class="beam"></i>');
      if (!h) return;
      if (gone) put(tile.querySelector(".row")!, html`<span class="v">${this.say("gone")}</span>`);
      else tile.querySelectorAll(".fig:empty,.v:empty").forEach((x) => (x.textContent = "–"));
    });
  }
  #row(e: HTMLElement, name: string, t: number | null, w: number | null, gone: boolean) {
    const level = w == null ? "ok" : air(w, { ...LIMITS, ...this.config.limits });
    e.className = "line climate";
    e.dataset.air = level;
    const wait = !this.hass;
    const a = wait ? "" : this.say(level);
    put(
      e,
      html`<b class="n">${name}</b>${
        gone
          ? html`<span class="v">${this.say("gone")}</span>`
          : html`<strong class="fig">${t == null ? (wait ? "" : "–") : nf(t, 1, this.locale) + "°"}</strong
              ><span class="v badge" title="${level == "ok" ? "" : a}" aria-label="${w == null ? "" : `${Math.round(w)} %, ${a}`}"
                >${w == null ? (wait ? "" : "–") : Math.round(w) + "\u202f%"}</span
              >`
      }`,
    );
  }
}
card("paper-air-card", "climate", "Temperature and humidity of every room, with warnings", Air);
