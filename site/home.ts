/* A made-up home that behaves like Home Assistant: things take a moment, blinds move slowly, some never answer. */
import type { Entity, Hass } from "../src/ha/types";

type Changes = Record<string, { state?: string; attributes?: Record<string, unknown> }>;
const g = (h: number, m: number, w: number) => Math.exp(-(((h - m) / w) ** 2));
const solar = (h: number) => (h < 7 || h > 19 ? 0 : 4.6 * g(h, 12.8, 2.5));
const house = (h: number) =>
  0.42 + 1.2 * g(h, 7.3, 1.1) + 2 * g(h, 19, 1.9) + 0.4 * g(h, 12.6, 1) + 0.05 * Math.sin(h * 9);
const battery = (h: number) => Math.min(2.6, Math.max(-1.7, (solar(h) - house(h)) * 0.72));
const hourOf = (d: Date) => d.getHours() + d.getMinutes() / 60;

export class Home {
  hass: Hass;
  /** Entities that never answer. */
  deaf = new Set<string>();
  calls: { service: string; data: object; target: object }[] = [];
  lag = 700;
  /** Long-term statistics, when this home has any. */
  stats?: (msg: { statistic_ids: string[]; period: string; start_time: string }) => Record<string, object[]>;
  /** Percent per second. */
  speed = 20;
  #screens: ((h: Hass) => void)[] = [];
  #runs = new Map<string, ReturnType<typeof setInterval>>();

  constructor(states: Record<string, [state: string, attributes?: Record<string, unknown>]>, language = "en") {
    const at = new Date(Date.now() - 80 * 60_000).toISOString();
    const all: Hass["states"] = {};
    for (const [id, [state, attributes = {}]] of Object.entries(states))
      all[id] = { entity_id: id, state, attributes, last_changed: at, last_updated: at };
    this.hass = {
      states: all,
      connected: true,
      language,
      locale: { language, time_format: language == "de" ? "24" : "language" },
      config: { currency: "EUR" },
      entities: {},
      devices: {},
      areas: {},
      callService: (domain, service, data = {}, target = {}) => this.#serve(domain, service, data, target),
      callApi: async <T>(_: string, path: string) => this.#calendar(path) as T,
      callWS: async <T>(msg: object) =>
        (msg as { type?: string }).type == "config/entity_registry/get"
          ? ({} as T)
          : this.stats
            ? (this.stats(msg as Parameters<NonNullable<Home["stats"]>>[0]) as T)
            : (this.#past(msg as { statistic_ids?: string[]; start_time: string; end_time: string }) as T),
      connection: {
        subscribeMessage: async <T>(cb: (m: T) => void) => {
          const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString();
          const d = (n: number, condition: string, temperature: number, templow: number) => ({
            datetime: day(n),
            condition,
            temperature,
            templow,
          });
          cb({
            forecast: [
              d(0, "cloudy", 4, 1),
              d(1, "partlycloudy", 5, -1),
              d(2, "sunny", 3, -4),
              d(3, "rainy", 6, 2),
              d(4, "snowy", 1, -3),
              d(5, "cloudy", 2, -1),
            ],
          } as T);
          return () => {};
        },
      },
    };
  }
  /** Calls back with every new state, like Home Assistant does for a card. */
  show(f: (h: Hass) => void) {
    this.#screens.push(f);
    f(this.hass);
  }
  set(c: Changes, more: Partial<Hass> = {}) {
    const states = { ...this.hass.states };
    const now = new Date().toISOString();
    for (const [id, x] of Object.entries(c)) {
      const e: Entity = states[id] ?? {
        entity_id: id,
        state: "",
        attributes: {},
        last_changed: now,
        last_updated: now,
      };
      const state = x.state ?? e.state;
      states[id] = {
        ...e,
        state,
        attributes: { ...e.attributes, ...x.attributes },
        last_updated: now,
        last_changed: state == e.state ? e.last_changed : now,
      };
    }
    this.hass = { ...this.hass, ...more, states };
    for (const f of this.#screens) f(this.hass);
  }
  /** Places the sun so that the light is that of hour t, where 6 is sunrise and 20 is sunset. */
  sun(t: number) {
    const rise = new Date(Date.now() - (t - 6) * 36e5);
    const set = new Date(+rise + 14 * 36e5);
    this.set({
      "sun.sun": {
        state: "above_horizon",
        attributes: { next_rising: rise.toISOString(), next_setting: set.toISOString() },
      },
    });
  }

  async #serve(domain: string, service: string, data: Record<string, any>, target: { entity_id?: string | string[] }) {
    if (!this.hass.connected) throw new Error("Connection lost");
    this.calls.push({ service: `${domain}.${service}`, data, target });
    const ids = [target.entity_id ?? data.entity_id ?? []].flat() as string[];
    for (const id of ids) {
      if (service == "stop_cover") this.#stop(id);
      if (this.deaf.has(id)) continue;
      setTimeout(() => this.#do(domain, service, data, id), this.lag);
    }
  }
  #do(domain: string, service: string, data: Record<string, any>, id: string) {
    const e = this.hass.states[id];
    if (!e) return;
    const on = { turn_on: "on", turn_off: "off", toggle: e.state == "on" ? "off" : "on" }[service];
    if (domain == "script" || domain == "scene") {
      this.set({ [id]: { state: "on" } });
      setTimeout(() => this.set({ [id]: { state: "off" } }), 1500);
      if (id == "script.good_night") this.#sleep();
      if (id.startsWith("script.air_")) this.#air(id.slice(11), id == "script.air_bedroom" ? 7 : 30);
    } else if (domain == "timer") {
      if (e.state == "active" && service == "finish") this.#move("cover." + id.slice(10), 0);
      this.set({ [id]: { state: "idle", attributes: { finishes_at: undefined } } });
    } else if (domain == "cover") {
      const goal = { open_cover: 100, close_cover: 0, set_cover_position: data.position as number }[service];
      if (goal != null) this.#move(id, goal);
    } else if (domain == "lock") this.set({ [id]: { state: service == "lock" ? "locked" : "unlocked" } });
    else if (domain == "media_player") {
      if (service == "volume_set") this.set({ [id]: { attributes: { volume_level: data.volume_level } } });
      else if (service == "media_play" || service == "media_pause")
        this.set({ [id]: { state: service == "media_play" ? "playing" : "paused" } });
      else {
        const songs = ["Evening song", "Rain on the window", "Slow waltz"];
        const i = songs.indexOf(e.attributes.media_title) + (service == "media_next_track" ? 1 : 2);
        this.set({ [id]: { state: "playing", attributes: { media_title: songs[i % 3] } } });
      }
    } else if (on)
      this.set({
        [id]: {
          state: on,
          attributes: data.brightness_pct ? { brightness: Math.round(data.brightness_pct * 2.55) } : {},
        },
      });
  }
  /** Opens a blind and starts the timer that closes it again. */
  #air(room: string, minutes: number) {
    this.#move("cover." + room, 100);
    const finishes_at = new Date(Date.now() + minutes * 60_000).toISOString();
    this.set({ ["timer.air_" + room]: { state: "active", attributes: { finishes_at } } });
  }
  /** Does what was chosen before the start. */
  #sleep() {
    const chosen = (id: string) => this.hass.states[`input_boolean.${id}`]?.state == "on";
    const of = (domain: string) => Object.keys(this.hass.states).filter((id) => id.startsWith(domain + "."));
    const off = [...(chosen("lights_off") ? of("light") : []), ...(chosen("plugs_off") ? of("switch") : [])];
    this.set(Object.fromEntries(off.map((id) => [id, { state: "off" }])));
    if (chosen("lock_door")) this.set({ "lock.back_door": { state: "locked" } });
    if (chosen("blinds_down")) for (const id of of("cover")) this.#move(id, 0);
  }
  #stop(id: string) {
    clearInterval(this.#runs.get(id));
    this.#runs.delete(id);
    const e = this.hass.states[id];
    if (e) this.set({ [id]: { state: e.attributes.current_position ? "open" : "closed" } });
  }
  #move(id: string, goal: number) {
    clearInterval(this.#runs.get(id));
    const step = this.speed * 0.9;
    const tick = () => {
      const p = Number(this.hass.states[id]!.attributes.current_position);
      const n = Math.abs(goal - p) <= step ? goal : p + Math.sign(goal - p) * step;
      if (n == goal) {
        clearInterval(this.#runs.get(id));
        this.#runs.delete(id);
      }
      this.set({
        [id]: {
          state: n == goal ? (n ? "open" : "closed") : goal > p ? "opening" : "closing",
          attributes: { current_position: Math.round(n) },
        },
      });
    };
    this.#runs.set(id, setInterval(tick, 900));
    this.set({
      [id]: { state: goal > Number(this.hass.states[id]!.attributes.current_position) ? "opening" : "closing" },
    });
  }

  #calendar(path: string) {
    const d = (n: number, h?: number) => {
      const x = new Date();
      x.setDate(x.getDate() + n);
      const day = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
      return h == null ? { date: day } : { dateTime: `${day}T${String(h).padStart(2, "0")}:30:00` };
    };
    if (path.includes("waste"))
      return [
        { summary: "Paper bin", start: d(0), end: d(1) },
        { summary: "Glass bin", start: d(3), end: d(4) },
      ];
    return [
      { summary: "Breakfast", start: d(0, 0), end: d(0, 1) },
      { summary: "Dentist", start: d(0, 16), end: d(0, 17) },
      { summary: "Dinner with friends", start: d(0, 19), end: d(0, 22) },
      { summary: "Change tyres", start: d(1, 14), end: d(1, 15) },
    ];
  }
  #past(msg: { statistic_ids?: string[]; start_time: string; end_time: string }) {
    const f: Record<string, (h: number) => number> = {
      "sensor.solar_power": solar,
      "sensor.home_power": house,
      "sensor.battery_power": battery,
    };
    const out: Record<string, { start: number; mean: number }[]> = {};
    for (const id of msg.statistic_ids ?? []) {
      const l: { start: number; mean: number }[] = [];
      for (let t = +new Date(msg.start_time); t < +new Date(msg.end_time); t += 3e5)
        l.push({ start: t, mean: f[id]?.(hourOf(new Date(t))) ?? 0 });
      out[id] = l;
    }
    return out;
  }
}
/** What the meters say right now, from the same curves as the chart. */
export const power = (now = new Date()): Changes => {
  const h = hourOf(now);
  const kw = (v: number) => ({ state: v.toFixed(3) });
  return {
    "sensor.solar_power": kw(solar(h)),
    "sensor.home_power": kw(house(h)),
    "sensor.battery_power": kw(battery(h)),
    "sensor.grid_power": kw(house(h) + battery(h) - solar(h)),
  };
};
