import { icon } from "../kit/icons";
import { card, PaperCard } from "../ha/card";
import { timeOf } from "../ha/format";
import { html, put, raw, text } from "../ha/html";
import { isDark } from "../ha/sun";
import { GONE } from "../ha/types";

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
  #end?: Promise<(() => void) | void>;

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
      html`<div class="s stack clock">
          <time class="trim"></time><b class="n big"></b>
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
    const take = (days: Day[]) => {
      this.#days = days;
      this.refresh();
    };
    this.#end = this.hass!.connection.subscribeMessage<{ forecast: Day[] | null }>((m) => take(m.forecast ?? []), {
      type: "weather/subscribe_forecast",
      forecast_type: "daily",
      entity_id: id,
    }).catch(() => take([]));
  }
  protected stop() {
    this.#end?.then((end) => end?.());
    this.#end = undefined;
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
    text(this.$(".clock .n"), now.toLocaleDateString(this.locale, { weekday: "long", day: "numeric", month: "long" }));
    if (!this.config.weather) return;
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
        return html`<div class="${i && WET.has(i) ? "wet" : ""}">
            <b class="n">${weekday(new Date(d.datetime), this.locale)}</b
            >${raw(i ? icon(i) : '<svg class="ic"></svg>')}<span class="v"
              >${[deg(d.temperature), deg(d.templow)].filter(Boolean).join(" ")}</span
            >
          </div>`;
      })}<i class="beam"></i>`,
    );
  }
}
card("paper-clock-card", "clock", "Time, date, weather and the next days", Clock);
