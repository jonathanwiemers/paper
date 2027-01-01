import { beam, head } from "../kit/lines";
import { act, moreInfo } from "../ha/act";
import { card, needs, PaperCard } from "../ha/card";
import { batteryText, momentOf } from "../ha/format";
import { html, text } from "../ha/html";
import { away, num, type Action, type Hass } from "../ha/types";
import { wishes } from "../ha/wish";

interface Config {
  /** A lock. */
  entity: string;
  name?: string;
  title?: string;
  /** A door contact, on when the door stands open. */
  contact?: string;
  battery?: string;
  days_left?: string;
  /** How to open, for example lock.open. */
  tap_action?: Action;
  /** Seconds to wait for the lock. */
  timeout?: number;
}
type Look = "locked" | "wait" | "free" | "wide" | "none";
/** A finger that slides away has changed its mind. */
const SLIP = 30;
const DONE = ["unlocked", "open", "jammed"];

/** A flap of paper. Opening needs a finger that stays, locking is one tap. */
class Door extends PaperCard<Config> {
  #hold?: ReturnType<typeof setTimeout>;
  #end?: () => void;
  /** What the door was when the finger came down. A click locks only a door that was open then. */
  #began?: string;
  #byKey = false;
  /** Home Assistant knows a code for this lock and adds it by itself. */
  #ownCode = false;

  static getStubConfig(h: { states: object }) {
    return { entity: Object.keys(h.states).find((e) => e.startsWith("lock.")) ?? "lock.example" };
  }
  protected get lines() {
    return true;
  }
  protected check(c: Config) {
    needs(c.entity?.startsWith?.("lock."), "paper-door-card needs an entity, a lock");
  }
  protected uses() {
    const c = this.config;
    return [c.entity, c.contact, c.battery, c.days_left];
  }
  protected build() {
    this.#release();
    this.put(
      html`${this.config.title ? head(this.config.title) : ""}
        <div class="door">
          <button type="button" class="frame c" data-door tabindex="-1" aria-hidden="true">
            <i class="bolt"></i><i class="leaf"><i class="knob"></i></i>
          </button>
          <div class="txt">
            <b class="n"></b><span class="v state"></span><span class="v power"></span
            ><button type="button" class="g k hold" data-door><span class="what"></span><i class="sure" aria-hidden="true"></i></button>
          </div>
        </div>
        ${beam}`,
    );
    const door = this.$(".door");
    door.onpointerdown = (ev) => {
      if (!(ev.target as Element).closest("[data-door]") || !ev.isPrimary || ev.button) return;
      this.#began = this.state(this.config.entity)?.state;
      this.#byKey = false;
      const gone = (e: PointerEvent) =>
        e.pointerId == ev.pointerId &&
        Math.hypot(e.clientX - ev.clientX, e.clientY - ev.clientY) > SLIP &&
        this.#release();
      this.#press(() => removeEventListener("pointermove", gone));
      if (this.#end) addEventListener("pointermove", gone);
    };
    door.onkeydown = (ev) => {
      if (ev.key != "Enter" && ev.key != " ") return;
      if (!ev.repeat) this.#began = this.state(this.config.entity)?.state;
      if (this.#state() == "locked" && !this.#code) {
        ev.preventDefault();
        this.#byKey = true;
        if (!ev.repeat) this.#press();
      }
    };
    door.onkeyup = () => this.#release();
    door.addEventListener("focusout", () => this.#byKey && this.#release());
    door.oncontextmenu = (ev) => ev.preventDefault();
    door.onclick = (ev) => {
      if (!(ev.target as Element).closest("[data-door]")) return;
      const began = this.#began;
      this.#began = undefined;
      const s = this.#state();
      if (!s || (began && began != s)) return;
      if (this.#code) moreInfo(this, this.config.entity);
      else if (DONE.includes(s)) this.#turn(true);
    };
  }
  /** The state that can be acted on, or nothing while the lock is busy or not reachable. */
  #state() {
    const { entity } = this.config;
    const e = this.state(entity);
    const phase = wishes.get(entity)?.phase;
    if (!this.hass?.connected || !this.free(entity) || away(e) || (phase && phase != "failed")) return undefined;
    return e!.state;
  }
  /** Home Assistant asks for the code itself. */
  get #code() {
    const e = this.state(this.config.entity);
    return !!e?.attributes.code_format && !this.#ownCode;
  }
  protected start() {
    const { entity } = this.config;
    type Entry = { options?: { lock?: { default_code?: string | null } } };
    void Promise.resolve(this.hass!.callWS<Entry>({ type: "config/entity_registry/get", entity_id: entity }))
      .then((r) => {
        this.#ownCode = entity == this.config.entity && !!r?.options?.lock?.default_code;
        this.refresh();
      })
      /* Not in the registry: then Home Assistant asks, which always works. */
      .catch(() => undefined);
  }
  protected again(fresh: boolean) {
    if (fresh) this.#ownCode = false;
    this.start();
  }
  #press(more = () => {}) {
    this.#release();
    if (this.#state() != "locked" || this.#code) return;
    const end = () => this.#release();
    for (const t of ["pointerup", "pointercancel", "blur"]) addEventListener(t, end);
    document.addEventListener("visibilitychange", end);
    this.#end = () => {
      more();
      for (const t of ["pointerup", "pointercancel", "blur"]) removeEventListener(t, end);
      document.removeEventListener("visibilitychange", end);
    };
    this.$(".door").setAttribute("data-hold", "");
    const sure = parseFloat(getComputedStyle(this).getPropertyValue("--sure")) || 1.1;
    this.#hold = setTimeout(() => {
      this.#release();
      /* It may have changed while the finger was waiting. */
      if (this.#state() == "locked") this.#turn(false);
    }, sure * 1000);
  }
  #release() {
    clearTimeout(this.#hold);
    this.#end?.();
    this.#end = undefined;
    this.box.querySelector(".door")?.removeAttribute("data-hold");
  }
  #turn(lock: boolean) {
    const h = this.hass;
    const { entity, tap_action, timeout } = this.config;
    if (!h) return;
    const before = this.state(entity)?.last_updated;
    const is = (n: Hass, l: string[]) => l.includes(n.states[entity]?.state ?? "");
    const own = {
      action: "perform-action",
      perform_action: lock ? "lock.lock" : "lock.unlock",
      target: { entity_id: entity },
    };
    void wishes.ask(entity, {
      goal: lock ? "locked" : "unlocked",
      ms: (timeout ?? 20) * 1000,
      met: (n) =>
        is(n, [lock ? "locked" : "unlocked", "open"].slice(0, lock ? 1 : 2)) ||
        (is(n, ["jammed"]) && n.states[entity]!.last_updated !== before),
      trace: (n) => n.states[entity]?.state,
      busy: (n) => is(n, ["locking", "unlocking", "opening"]),
      act: () => act(this, h, (!lock && tap_action) || own, entity),
    });
  }
  protected stop() {
    this.#release();
  }
  protected update() {
    const { entity, name, contact, battery, days_left } = this.config;
    const e = this.state(entity);
    const phase = wishes.get(entity)?.phase;
    text(this.$(".door .n"), this.hass ? this.name(entity, name) : (name ?? "\u00a0"));
    const key = this.$<HTMLButtonElement>(".k");
    const door = this.$(".door");
    if (!this.hass) {
      door.dataset.d = "none";
      key.hidden = true;
      return;
    }
    const s = e?.state ?? "";
    const wide = this.state(contact)?.state == "on";
    const busy = (!!phase && phase != "failed") || ["locking", "unlocking", "opening"].includes(s);
    const look: Look =
      away(e) || s == "unknown" ? "none" : busy ? "wait" : s == "locked" && !wide ? "locked" : wide ? "wide" : "free";
    const since = (x?: { last_changed: string }) => momentOf(new Date(x!.last_changed), this.hass);
    door.dataset.d = s == "jammed" ? "wait" : look;
    door.toggleAttribute("data-bad", look != "locked" && look != "wait");
    text(
      this.$(".state"),
      phase == "failed"
        ? this.say("silent")
        : !e
          ? this.say("missing")
          : away(e)
            ? this.say("gone")
            : s == "unknown"
              ? this.say("unknown")
              : busy
                ? this.say("switching")
                : s == "jammed"
                  ? this.say("jammed")
                  : wide
                    ? this.say("wideOpen", { t: since(this.state(contact)) })
                    : s == "locked"
                      ? this.say("locked")
                      : this.say("free", { t: since(e) }),
    );
    const power = batteryText(this.say, num(this.state(battery)), num(this.state(days_left)));
    text(this.$(".power"), power);
    this.$(".power").hidden = !power;
    const open = s == "locked";
    key.hidden = !this.free(entity);
    key.disabled = this.#state() == null || s == "unknown";
    key.classList.toggle("ink", !open && !busy && !key.disabled);
    const what = this.say(open ? (this.#code ? "askCode" : "holdOpen") : this.#code ? "askLock" : "lockDoor");
    text(this.$(".what"), what);
    text(this.$(".sure"), open ? what : "");
    key.setAttribute("aria-label", `${this.name(entity, name)}, ${what}`);
    /* A hold that is no longer about a locked door ends here. */
    if (this.#end && !open) this.#release();
  }
}
card("paper-door-card", "door", "A lock as a paper flap: hold to open, tap to lock", Door);
