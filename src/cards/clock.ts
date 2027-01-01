import { icon } from "../kit/icons";
import { beam } from "../kit/lines";
import { card, PaperCard } from "../ha/card";
import { timeOf } from "../ha/format";
import { html, put, raw, text } from "../ha/html";
import { isDark } from "../ha/sun";
import { away, GONE } from "../ha/types";

interface Config {
  weather?: string;
  /** Days ahead, 0 hides the forecast. */
  forecast?: number;
}
interface Day {
  datetime: string;
  condition?: string;
  temperature?: number;
  templow?: number;
}
/* Condition of Home Assistant: drawing, German, English */
const SKY: Record<string, [string, string, string]> = {
  sunny: ["sun", "sonnig", "sunny"],
  "clear-night": ["moon", "klar", "clear"],
  partlycloudy: ["cloud", "leicht bewölkt", "partly cloudy"],
  cloudy: ["overcast", "bewölkt", "cloudy"],
  rainy: ["rain", "Regen", "rain"],
  pouring: ["rain", "starker Regen", "heavy rain"],
  "snowy-rainy": ["snow", "Schneeregen", "sleet"],
  snowy: ["snow", "Schnee", "snow"],
  hail: ["snow", "Hagel", "hail"],
  fog: ["fog", "Nebel", "fog"],
  lightning: ["storm", "Gewitter", "thunder"],
  "lightning-rainy": ["storm", "Gewitter", "thunder"],
  windy: ["wind", "windig", "windy"],
  "windy-variant": ["wind", "windig", "windy"],
  exceptional: ["overcast", "Unwetter", "severe weather"],
};
const WET = new Set(["rain", "snow", "storm"]);
const deg = (v: unknown) =>
  v == null || !Number.isFinite(Number(v)) ? "" : String(Math.round(Number(v)) || 0).replace("-", "\u2212") + "°";
const weekday = (d: Date, lang: string) => d.toLocaleDateString(lang, { weekday: "short" }).replace(".", "");

class Clock extends PaperCard<Config> {
  #days?: Day[];
  #end?: Promise<() => void>;
  #asked?: object;
  #retry?: ReturnType<typeof setTimeout>;
  #lost = false;

  static getStubConfig(h: { states: object }) {
    return { weather: Object.keys(h.states).find((e) => e.startsWith("weather.")) };
  }
  protected check() {}
  protected uses() {
    return [this.config.weather];
  }
  get #count() {
    return this.config.weather ? (this.config.forecast ?? 4) : 0;
  }
  protected build() {
    this.put(
      this.lines
        ? html`<div class="line tall"><time class="trim"></time></div>
            <div class="line"><b class="n date"></b></div>
            <div class="line wx"></div>
            <div class="fc"></div>`
        : html`<div class="s stack clock">
              <time class="trim"></time><b class="n big date"></b>
              <div class="wx"></div>
            </div>
            <div class="s fc"></div>`,
    );
    this.$(".wx").hidden = !this.config.weather;
    this.$(".fc").hidden = !this.#count;
  }
  protected start() {
    const id = this.config.weather;
    if (!this.#count || !id || this.#end) return;
    clearTimeout(this.#retry);
    /* Answers to an older request are ignored. */
    const mine = (this.#asked = {});
    this.#end = this.hass!.connection.subscribeMessage<{ forecast: Day[] | null }>(
      (m) => {
        if (this.#asked !== mine) return;
        this.#days = m.forecast ?? [];
        this.refresh();
      },
      { type: "weather/subscribe_forecast", forecast_type: "daily", entity_id: id },
    );
    this.#end.catch((e: { code?: string } | undefined) => {
      if (this.#asked !== mine) return;
      this.#end = undefined;
      this.#days ??= [];
      this.refresh();
      /* While Home Assistant starts, the weather is not there yet. Weather without daily values never will be. */
      if (e?.code != "forecast_not_supported") this.#retry = setTimeout(() => this.start(), 10_000);
    });
  }
  protected stop() {
    clearTimeout(this.#retry);
    /* After a lost connection the old subscription may be gone already. */
    void this.#end?.then((end) => end()).catch(() => undefined);
    this.#end = this.#asked = undefined;
  }
  protected again(fresh: boolean) {
    if (fresh) this.#days = undefined;
    this.stop();
    this.start();
  }
  #weather(): string {
    const w = this.state(this.config.weather);
    if (!this.hass) return "";
    if (!this.hass.connected) return this.say("offline");
    if (!w) return this.say("missing");
    if (GONE.has(w.state)) return this.say("gone");
    const s = SKY[w.state]?.[this.locale.startsWith("de") ? 1 : 2] ?? w.state;
    return [deg(w.attributes.temperature), s].filter(Boolean).join(", ");
  }
  protected update() {
    const now = new Date();
    text(this.$("time"), timeOf(now, this.hass, false));
    text(this.$(".date"), now.toLocaleDateString(this.locale, { weekday: "long", day: "numeric", month: "long" }));
    if (!this.config.weather) return;
    /* The weather was away and is back: its old subscription is dead. */
    const lost = !!this.hass && away(this.state(this.config.weather));
    if (this.#lost && !lost && this.isConnected) this.again(false);
    this.#lost = lost;
    const sky = SKY[this.state(this.config.weather)?.state ?? ""]?.[0] ?? "overcast";
    put(
      this.$(".wx"),
      html`${raw(icon(sky == "sun" && isDark() ? "moon" : sky))}<span class="v">${this.#weather()}</span>`,
    );
    if (!this.#count) return;
    const fc = this.$(".fc");
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const days = this.#days?.filter((d) => +new Date(d.datetime) >= +midnight).slice(0, this.#count);
    const blank = Array.from({ length: this.#count }, (_, i): Day => {
      const d = new Date(+midnight + i * 864e5 + 432e5);
      return { datetime: d.toISOString() };
    });
    fc.hidden = days?.length == 0;
    fc.setAttribute("aria-busy", String(!days));
    put(
      fc,
      html`${(days ?? blank).map((d) => {
        const i = SKY[d.condition ?? ""]?.[0];
        const day = weekday(new Date(d.datetime), this.locale);
        const wet = i && WET.has(i) ? "wet" : "";
        const sky = raw(i ? icon(i) : '<svg class="ic"></svg>');
        if (this.lines)
          return html`<div class="line ${wet}">
            <b class="n">${day}</b>${sky}<span class="v right"
              >${[deg(d.temperature), deg(d.templow)].filter(Boolean).join(" / ")}</span
            >
          </div>`;
        return html`<div class="${wet}">
            <b class="n">${day}</b
            >${sky}<span class="v"
              >${[deg(d.temperature), deg(d.templow)].filter(Boolean).join(" ")}</span
            >
          </div>`;
      })}${beam}`,
    );
  }
}
card("paper-clock-card", "clock", "Time, date, weather and the next days", Clock);
