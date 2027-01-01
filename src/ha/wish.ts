/* Wish and truth. A wish is what was asked; it ends when Home Assistant reports it, or when nothing happens for too long. */
import type { Hass } from "./types";

export interface Wish {
  readonly goal: unknown;
  /** sent: asked. moving: the device has started. failed: no answer. */
  readonly phase: "sent" | "moving" | "failed";
}
export interface Ask {
  goal: unknown;
  /** True once Home Assistant reports the goal. */
  met(h: Hass): boolean;
  act(): Promise<unknown>;
  /** Something that changes while the device works, for example its position. Each change starts the clock again. */
  trace?(h: Hass): unknown;
  /** True while the device is known to be at work. Then the wait goes on, even if nothing else changes. */
  busy?(h: Hass): boolean;
  /** A command that was carried out is answer enough, because the goal cannot be seen. */
  enough?: boolean;
  ms?: number;
  /** Asks again after these times, as long as the device has not reacted in any way. Never for a lock. */
  again?: { after: number[]; quiet(h: Hass): boolean; act(): Promise<unknown> };
}
type Entry = { -readonly [K in keyof Wish]: Wish[K] } & {
  ask: Ask;
  seen: unknown;
  timer?: ReturnType<typeof setTimeout>;
  repeats?: ReturnType<typeof setTimeout>[];
};

/** How long "no answer" stays when nobody tries again. */
const LINGER = 60_000;
/** A tablet that slept runs its timers when it wakes up. Nobody wants that command any more. */
const LATE = 2_000;

export class Wishes extends EventTarget {
  #all = new Map<string, Entry>();
  #hass?: Hass;

  get(key: string): Wish | undefined {
    return this.#all.get(key);
  }

  async ask(key: string, ask: Ask): Promise<void> {
    this.#end(key);
    const e: Entry = { goal: ask.goal, phase: "sent", ask, seen: this.#hass && ask.trace?.(this.#hass) };
    this.#all.set(key, e);
    this.#wait(key, e);
    const { again } = ask;
    const asked = Date.now();
    e.repeats = again?.after.map((ms) =>
      setTimeout(() => {
        /* Only silence is asked again. Whoever moved or stopped it in the meantime is right. */
        const late = Date.now() - asked - ms > LATE;
        if (!late && e.phase == "sent" && this.#hass?.connected && again.quiet(this.#hass))
          again.act().catch(() => undefined);
      }, ms),
    );
    this.#tell();
    try {
      await ask.act();
    } catch {
      if (this.#all.get(key) === e) this.#fail(key, e);
      return;
    }
    if (this.#all.get(key) === e && (ask.enough || (this.#hass && ask.met(this.#hass)))) this.drop(key);
  }

  /** Never ask again for this wish. It stays until it is answered or dropped. */
  hush(key: string) {
    this.#all.get(key)?.repeats?.forEach(clearTimeout);
  }
  /** Forget a wish, for example because the blind was stopped. */
  drop(key: string) {
    if (this.#all.has(key)) {
      this.#end(key);
      this.#tell();
    }
  }

  /** Called with every new state of the home. */
  see(h: Hass) {
    if (h.states === this.#hass?.states) return;
    this.#hass = h;
    let changed = false;
    for (const [key, e] of [...this.#all]) {
      if (e.ask.met(h)) {
        this.#end(key);
        changed = true;
        continue;
      }
      const now = e.ask.trace?.(h);
      if (now === e.seen) continue;
      e.seen = now;
      e.phase = "moving";
      this.#wait(key, e);
      changed = true;
    }
    if (changed) this.#tell();
  }

  #wait(key: string, e: Entry) {
    clearTimeout(e.timer);
    e.timer = setTimeout(
      () => (this.#hass && e.ask.busy?.(this.#hass) ? this.#wait(key, e) : this.#fail(key, e)),
      e.ask.ms ?? 10_000,
    );
  }
  #fail(key: string, e: Entry) {
    clearTimeout(e.timer);
    e.repeats?.forEach(clearTimeout);
    e.phase = "failed";
    e.timer = setTimeout(() => this.drop(key), LINGER);
    this.#tell();
  }
  #end(key: string) {
    const e = this.#all.get(key);
    clearTimeout(e?.timer);
    e?.repeats?.forEach(clearTimeout);
    this.#all.delete(key);
  }
  #tell() {
    this.dispatchEvent(new Event("change"));
  }
}
export const wishes = new Wishes();
