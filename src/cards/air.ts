import { airTile, LIMITS, type Limits } from "../kit/air";
import { card, needs, PaperCard } from "../ha/card";
import { html, put, raw } from "../ha/html";
import { num, type Hass } from "../ha/types";

interface Room {
  name?: string;
  temperature?: string;
  humidity?: string;
}
interface Config {
  rooms?: Room[];
  /** Area ids in this order. Without rooms and areas, every area with a humidity sensor is shown. */
  areas?: string[];
  /** Shorter names by area id. */
  names?: Record<string, string>;
  limits?: Partial<Limits>;
  columns?: number;
}
type Place = { entity_id: string; device_id?: string | null; area_id?: string | null };

/** Rooms by area: a humidity sensor, and the temperature sensor of the same device. */
export function findRooms(h: Hass, areas?: string[], names: Record<string, string> = {}): Room[] {
  const kind = (id: string) => h.states[id]?.attributes.device_class;
  const area = (r: Place) => r.area_id ?? (r.device_id ? h.devices?.[r.device_id]?.area_id : null);
  const title = (a: string) => names[a] ?? h.areas?.[a]?.name ?? a;
  const sensors = Object.values(h.entities ?? {}).filter((r): r is Place => !!r?.entity_id.startsWith("sensor."));
  const found = new Map<string, Room>();
  for (const r of sensors) {
    const a = area(r);
    if (!a || found.has(a) || kind(r.entity_id) != "humidity") continue;
    const t = sensors.find(
      (x) => kind(x.entity_id) == "temperature" && (r.device_id ? x.device_id == r.device_id : area(x) == a),
    );
    found.set(a, { name: title(a), humidity: r.entity_id, temperature: t?.entity_id });
  }
  if (areas) return areas.map((a) => found.get(a) ?? { name: title(a) });
  return [...found.values()].sort((a, b) => a.name!.localeCompare(b.name!));
}

class Air extends PaperCard<Config> {
  #rooms: Room[] = [];
  #from: unknown = null;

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
    this.#from = null;
    const n = Math.max(1, Math.round(Number(this.config.columns) || 4));
    this.put(html`<div class="rooms" style="--n:${n}"></div>`);
  }
  protected update() {
    const h = this.hass;
    const c = this.config;
    if (!h) this.#rooms = c.rooms ?? (c.areas ?? ["", "", "", ""]).map((a) => ({ name: c.names?.[a] ?? "\u00a0" }));
    else if (this.#from !== h.entities) {
      this.#from = h.entities;
      this.#rooms = c.rooms ?? findRooms(h, c.areas, c.names);
    }
    const box = this.$(".rooms");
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
      const note = gone ? `${name}, ${this.say("gone")}` : undefined;
      put(e, raw(airTile(name, t, w, { limits: { ...LIMITS, ...c.limits }, say: this.say, lang: this.locale, note })));
      const tile = e.firstElementChild!;
      tile.insertAdjacentHTML("beforeend", '<i class="beam"></i>');
      if (!h) return;
      if (gone) put(tile.querySelector(".row")!, html`<span class="v">${this.say("gone")}</span>`);
      else tile.querySelectorAll(".fig:empty,.v:empty").forEach((x) => (x.textContent = "–"));
    });
  }
}
card("paper-air-card", "climate", "Temperature and humidity of every room, with warnings", Air);
