import { beam } from "../kit/lines";
import { cl, nf } from "../kit/num";
import { card, needs, PaperCard } from "../ha/card";
import { html, text } from "../ha/html";
import { num } from "../ha/types";

interface Config {
  name?: string;
  used: string;
  /** What should have been used by today. */
  target?: string;
  /** An entity or a number. */
  max: string | number;
  forecast?: string;
  /** Price per unit. */
  price?: number;
}
class Budget extends PaperCard<Config> {
  static getStubConfig() {
    return { used: "sensor.example", max: 6000 };
  }
  protected check(c: Config) {
    needs(c.used && c.max, "paper-budget-card needs used and max");
  }
  protected uses() {
    const c = this.config;
    return [c.used, c.target, typeof c.max == "string" ? c.max : undefined, c.forecast];
  }
  protected build() {
    if (this.lines)
      return this.put(
        html`<div class="year">
            <div class="line"><b class="n">${this.config.name ?? this.say("budget")}</b><span class="v state right"></span></div>
            <div class="line"><span class="run" role="progressbar"><i></i><i class="over"></i><u></u></span></div>
          </div>
          ${beam}`,
      );
    this.put(
      html`<div class="s stack year">
        <div class="row"><b class="n">${this.config.name ?? this.say("budget")}</b><span class="v state"></span></div>
        <span class="run" role="progressbar"><i></i><i class="over"></i><u></u></span>
        <div class="row"><span class="v used"></span><span class="v end"></span></div>
        <i class="beam"></i>
      </div>`,
    );
  }
  protected update() {
    const c = this.config;
    const used = num(this.state(c.used));
    const max = typeof c.max == "number" ? c.max : num(this.state(c.max));
    const goal = num(this.state(c.target));
    const end = num(this.state(c.forecast));
    const u = this.state(c.used)?.attributes.unit_of_measurement ?? "";
    const n = (v: number) => nf(v, 0, this.locale);
    const part = (v: number | null) => cl((v ?? 0) / (max || 1)) * 100;
    const run = this.$(".run");
    const over = used != null && goal != null && used > goal;
    run.style.setProperty("--p", part(over ? goal : used) + "%");
    run.style.setProperty("--o", part(used) + "%");
    run.style.setProperty("--q", part(goal) + "%");
    run.toggleAttribute("data-over", over);
    run.setAttribute("aria-label", c.name ?? this.say("budget"));
    run.setAttribute("aria-valuenow", String(Math.round(part(used))));
    this.$("u").hidden = goal == null;
    this.$(".state").hidden = !!this.hass && (goal == null || used == null);
    const more = !this.lines;
    if (more) this.$(".end").hidden = !!this.hass && end == null;
    if (!this.hass) return;
    if (used != null && goal != null)
      text(this.$(".state"), this.say(over ? "over" : more ? "under" : "spare", { n: n(Math.abs(goal - used)), u }));
    else if (!more) {
      this.$(".state").hidden = false;
      text(
        this.$(".state"),
        used == null || max == null ? this.say("gone") : this.say("usedOf", { a: n(used), b: n(max), u }),
      );
    }
    if (!more) return;
    const cost =
      c.price && used != null
        ? new Intl.NumberFormat(this.locale, {
            style: "currency",
            currency: this.hass.config?.currency ?? "EUR",
            maximumFractionDigits: 0,
          }).format(used * c.price)
        : "";
    text(
      this.$(".used"),
      used == null || max == null
        ? this.say("gone")
        : [this.say("usedOf", { a: n(used), b: n(max), u }), cost].filter(Boolean).join(", "),
    );
    if (end != null) text(this.$(".end"), this.say("yearEnd", { n: n(end), u }));
  }
}
card("paper-budget-card", "budget", "How much of a yearly amount is used, and whether that is on plan", Budget);
