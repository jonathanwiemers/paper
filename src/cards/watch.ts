import { icon } from "../kit/icons";
import { beam, head } from "../kit/lines";
import { nod } from "../kit/motion";
import { card, needs, PaperCard } from "../ha/card";
import { batteryText, momentOf } from "../ha/format";
import { html, put, raw } from "../ha/html";
import { tap } from "../ha/tap";
import { away, num, type Action, type Entity } from "../ha/types";
import { wishes } from "../ha/wish";

interface Row {
  entity: string;
  name?: string;
  icon?: string;
  /** Words for states, for example { on: Wet, off: Dry }. */
  text?: Record<string, string>;
  /** State that raises the alert. Default: on, for binary sensors. */
  alert?: string;
  battery?: string;
  days_left?: string;
  /** Battery level that needs attention. */
  low?: number;
  tap_action?: Action;
}
interface Config {
  /** On lines: the title. */
  title?: string;
  rows: Row[];
  /** Seconds to wait for a lock. */
  timeout?: number;
}
const isLock = (r: Row) => r.entity.startsWith("lock.");
const BUSY = ["locking", "unlocking", "opening"];
/* What was seen stays quiet until it happens again. */
const seen = new Map<string, string>();

class Watch extends PaperCard<Config> {
  #was = new Map<string, string>();

  static getStubConfig(h: { states: object }) {
    const ids = Object.keys(h.states).filter((e) => /^(lock|binary_sensor)\./.test(e));
    return { rows: ids.slice(0, 3).map((entity) => ({ entity })) };
  }
  protected check(c: Config) {
    needs(Array.isArray(c.rows) && c.rows.every((r) => r?.entity), "paper-watch-card needs rows, each with an entity");
  }
  protected uses() {
    return this.config.rows.flatMap((r) => [r.entity, r.battery, r.days_left]);
  }
  protected build() {
    if (this.lines) {
      this.put(
        html`${this.config.title ? head(this.config.title) : ""}
          <div class="list" role="status"></div>
          ${beam}`,
      );
      this.$(".list").onclick = (ev) => {
        const b = (ev.target as Element).closest<HTMLElement>("button");
        const r = this.config.rows[Number(b?.dataset.i)];
        if (!b || !r) return;
        if (!b.matches(".seen")) return this.#turn(r);
        seen.set(r.entity, this.state(r.entity)!.last_changed);
        this.refresh();
      };
      return;
    }
    this.put(
      html`<div class="s stack note" role="alert" hidden></div>
        <div class="s watch"></div>`,
    );
    this.$(".watch").onclick = (ev) => {
      const i = (ev.target as Element).closest<HTMLElement>("button")?.dataset.i;
      if (i != null) this.#turn(this.config.rows[+i]!);
    };
    this.$(".note").onclick = (ev) => {
      if (!(ev.target as Element).closest("button")) return;
      for (const r of this.#alerts()) seen.set(r.entity, this.state(r.entity)!.last_changed);
      this.refresh();
    };
  }
  #turn(r: Row) {
    const e = this.state(r.entity);
    if (!this.hass || !e || away(e)) return;
    const n = this.name(r.entity, r.name);
    const unlock = e.state == "locked";
    const own = {
      action: "perform-action",
      perform_action: unlock ? "lock.unlock" : "lock.lock",
      target: { entity_id: r.entity },
    };
    /* An own action is for opening, and tap() always asks before that. Locking is always the same. */
    tap(this, this.hass, r.entity, (unlock && r.tap_action) || own, {
      ms: (this.config.timeout ?? 20) * 1000,
      title: unlock ? this.say("unlockAsk", { n }) : this.say("lockOf", { n }) + "?",
      yes: this.say(unlock ? "unlock" : "lock"),
      no: this.say("cancel"),
      goal: unlock ? undefined : "locked",
      change: true,
    });
  }
  #alert(r: Row) {
    const s = this.state(r.entity)?.state;
    return (
      !!s && (s == (r.alert ?? (r.entity.startsWith("binary_sensor.") ? "on" : "")) || (isLock(r) && s == "jammed"))
    );
  }
  #alerts() {
    return this.config.rows.filter((r) => this.#alert(r) && seen.get(r.entity) != this.state(r.entity)!.last_changed);
  }
  /** What a row says, and whether it needs attention. */
  #words(r: Row): [text: string, bad: boolean] {
    const e = this.state(r.entity);
    if (!e) return [this.say("missing"), true];
    if (e.state == "unavailable") return [this.say("gone"), true];
    if (e.state == "unknown") return [this.say("unknown"), true];
    const phase = wishes.get(r.entity)?.phase;
    if (phase == "failed") return [this.say("silent"), true];
    if (phase || (isLock(r) && BUSY.includes(e.state))) return [this.say("switching"), false];

    const isBattery = e.attributes.device_class == "battery" && num(e) != null;
    const level = num(this.state(r.battery)) ?? (isBattery ? num(e) : null);
    const low = level != null && level < (r.low ?? 10);
    const power = batteryText(this.say, level, num(this.state(r.days_left)));
    if (isBattery) return [power, low];
    return [
      [r.text?.[e.state] ?? this.#state(r, e), low || isLock(r) ? power : ""].filter(Boolean).join(", "),
      low || this.#alert(r) || (isLock(r) && e.state != "locked"),
    ];
  }
  #state(r: Row, e: Entity): string {
    if (isLock(r)) {
      if (e.state == "locked") return this.say("locked");
      if (e.state == "jammed") return this.say("jammed");
      return this.say("since", { s: this.say("unlocked"), t: momentOf(new Date(e.last_changed), this.hass) });
    }
    const kind = e.attributes.device_class;
    const wet = kind == "moisture";
    if (kind == "battery" && /^(on|off)$/.test(e.state)) return this.say(e.state == "on" ? "weak" : "fine");
    return e.state == "on"
      ? this.say(wet ? "wetNow" : "on")
      : e.state == "off"
        ? this.say(wet ? "dryNow" : "off")
        : e.state;
  }
  #icon(r: Row): string {
    const e = this.state(r.entity);
    if (isLock(r)) return e && e.state != "locked" ? "unlock" : "lock";
    return (
      r.icon ??
      ({ moisture: "drop", battery: "battery" } as Record<string, string>)[e?.attributes.device_class] ??
      "door"
    );
  }
  /** On lines nothing moves: a row that needs a look turns red where it is. */
  #rows() {
    const alerts = this.#alerts();
    put(
      this.$(".list"),
      html`${this.config.rows.map((r, i) => {
        const [s, bad] = this.hass ? this.#words(r) : ["", false];
        const e = this.state(r.entity);
        const n = this.hass ? this.name(r.entity, r.name) : (r.name ?? "\u00a0");
        const alarm = alerts.includes(r);
        const locked = e?.state == "locked";
        return html`<div class="line ${alarm ? "alarm" : bad ? "bad" : ""}" data-entity="${r.entity}">
          ${raw(icon(this.#icon(r)))}<b class="n">${n}</b><span class="v right">${s}</span>${
            alarm
              ? html`<button type="button" class="g k seen" data-i="${i}">${this.say("seen")}</button>`
              : isLock(r) && this.free(r.entity)
                ? html`<button
                  type="button"
                  class="g k"
                  data-i="${i}"
                  aria-label="${this.say(locked ? "unlockOf" : "lockOf", { n })}"
                  ${raw(away(e) ? " disabled" : "")}
                >
                  ${raw(icon(locked ? "unlock" : "lock"))}
                </button>`
                : ""
          }
        </div>`;
      })}`,
    );
  }
  protected update() {
    if (this.lines) return this.#rows();
    const alerts = this.#alerts();
    const note = this.$(".note");
    note.hidden = !alerts.length;
    put(
      note,
      html`${alerts.map(
        (r) =>
          html`<div class="txt">
              ${raw(icon(this.#icon(r)))}<b class="n big">${this.name(r.entity, r.name)}</b
              ><span class="v"
                >${this.#words(r)[0]}.
                ${this.say("sinceOnly", { t: momentOf(new Date(this.state(r.entity)!.last_changed), this.hass) })}.</span
              >
            </div>`,
      )}
        <div class="keys"><button type="button" class="g key">${this.say("seen")}</button></div>`,
    );
    const key = (r: Row, i: number) => {
      const e = this.state(r.entity);
      const locked = e?.state == "locked";
      const n = this.name(r.entity, r.name);
      return html`<button
        type="button"
        class="g key dot"
        data-i="${i}"
        aria-label="${this.say(locked ? "unlockOf" : "lockOf", { n })}"
        ${raw(away(e) ? " disabled" : "")}
      >
        ${raw(icon(locked ? "unlock" : "lock"))}
      </button>`;
    };
    put(
      this.$(".watch"),
      html`${this.config.rows.map((r, i) => {
        const [s, bad] = this.hass ? this.#words(r) : ["", false];
        return html`<div class="${bad ? "bad" : ""}" data-entity="${r.entity}">
            ${raw(icon(this.#icon(r)))}<span class="txt"
              ><b class="n">${this.hass ? this.name(r.entity, r.name) : (r.name ?? "\u00a0")}</b
              ><span class="v">${s}</span></span
            >${isLock(r) && (!this.hass || this.free(r.entity)) ? key(r, i) : ""}
          </div>`;
      })}<i class="beam"></i>`,
    );
    this.config.rows.forEach((r, i) => {
      const s = this.state(r.entity)?.state ?? "";
      const was = this.#was.get(r.entity);
      if (isLock(r) && was && was != s) nod(this.$(".watch").children[i]?.querySelector(".ic"));
      this.#was.set(r.entity, s);
    });
  }
}
card("paper-watch-card", "watch", "Locks, leaks and batteries that should stay quiet", Watch);
