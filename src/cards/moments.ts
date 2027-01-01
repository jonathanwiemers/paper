import { last, nod } from "../kit/motion";
import { beam, head, ic, joined, sub } from "../kit/lines";
import { fire } from "../ha/act";
import { blindOf, moveBlinds } from "../ha/blind";
import { card, needs, PaperCard } from "../ha/card";
import { html, put, text } from "../ha/html";
import { isOn, setLamp } from "../ha/light";
import { blindsLeft, minuteOf, momentAt, sunOf, type Moment } from "../ha/moments";
import { startScene } from "../ha/scene";
import { away } from "../ha/types";
import { wishes } from "../ha/wish";

interface Config {
  name?: string;
  moments: Moment[];
  /** Seconds without any movement until a blind counts as silent. */
  timeout?: number;
}
/** Scenes by the hour. The dark key offers what fits now and says what it will do. Nothing starts by itself. */
class Moments extends PaperCard<Config> {
  /** Where the finger was, until the start is confirmed. */
  #from?: { id: string; x: number; y: number };
  #started = new Map<string, number>();

  static getStubConfig(h: { states: object }) {
    const blinds = Object.keys(h.states).filter((e) => e.startsWith("cover."));
    return {
      moments: [
        { name: "Morning", icon: "sun", from: "06:00", to: "11:00", blinds, position: 100 },
        { name: "Evening", icon: "moon", from: "sunset-01:00", to: "23:00", blinds, position: 0 },
      ],
    };
  }
  protected get lines() {
    return true;
  }
  protected check(c: Config) {
    needs(
      Array.isArray(c.moments) && c.moments.length && c.moments.every((m) => m?.name && (m.entity || m.blinds?.length)),
      "paper-moments-card needs moments, each with a name and blinds or an entity",
    );
    for (const t of c.moments.flatMap((m) => [m.from, m.to]))
      needs(t == null || !isNaN(minuteOf(t)), `${t} is not a time. Use 06:30, sunrise, sunset or sunset-01:00`);
  }
  protected uses() {
    return [
      "sun.sun",
      ...this.config.moments.flatMap((m) => [m.entity, ...(m.blinds ?? []), ...(m.choices ?? []).map((c) => c.entity)]),
    ];
  }
  protected build() {
    const c = this.config;
    this.put(
      html`${head(c.name ?? this.say("scenes"))}
        <div class="line"><button type="button" class="g k wide now"></button></div>
        <div class="line">
          ${joined(
            c.name ?? this.say("scenes"),
            c.moments.map((m, i) => html`<button type="button" data-i="${i}">${m.name}</button>`),
            "words",
          )}
        </div>
        ${c.moments.map((m) =>
          m.choices?.length
            ? html`${sub(this.say("belongs", { n: m.name }))}
                <div class="twice">
                  ${m.choices.map(
                    (x) =>
                      html`<button type="button" class="g k pick" data-choice="${x.entity}"><span>${this.name(x.entity, x.name)}</span></button>`,
                  )}
                </div>`
            : "",
        )}${beam}`,
    );
    this.box.onclick = (ev) => {
      const b = (ev.target as Element).closest<HTMLElement>("button");
      const { i, choice } = b?.dataset ?? {};
      if (!b || !this.hass) return;
      if (choice) {
        const w = wishes.get(choice);
        return void setLamp(this.hass, choice, w && w.phase != "failed" ? !w.goal : !isOn(this.state(choice)));
      }
      const m = i != null ? c.moments[+i] : this.#now();
      if (m) this.#run(m, b);
    };
  }
  #now() {
    return momentAt(this.config.moments, new Date(), sunOf(this.hass));
  }
  #run(m: Moment, key: HTMLElement) {
    const h = this.hass;
    if (!h) return;
    nod(key.querySelector(".ic"));
    const left = blindsLeft(h, m);
    if (left.length) moveBlinds(h, left, m.position ?? 0, (this.config.timeout ?? 30) * 1000);
    if (!m.entity || away(this.state(m.entity))) return;
    const phase = wishes.get(m.entity)?.phase;
    if (phase && phase != "failed") return;
    /* A second tap is an accident, not a second start. */
    if (m.entity.startsWith("script.") && isOn(this.state(m.entity))) return;
    if (Date.now() - (this.#started.get(m.entity) ?? 0) < 2_000) return;
    this.#started.set(m.entity, Date.now());
    const r = key.getBoundingClientRect();
    const t = last();
    const here = t.x >= r.left && t.x <= r.right && t.y >= r.top && t.y <= r.bottom;
    this.#from = { id: m.entity, x: here ? t.x : r.left + r.width / 2, y: here ? t.y : r.top + r.height / 2 };
    void startScene(h, m.entity);
  }
  protected stop() {
    this.#from = undefined;
  }
  protected update() {
    const h = this.hass;
    const key = this.$<HTMLButtonElement>(".now");
    if (!h) {
      key.disabled = true;
      return;
    }
    if (this.#from) {
      const w = wishes.get(this.#from.id);
      /* Home Assistant has taken it. Only now the wave runs. */
      if (!w) fire(this, "paper-wave", { x: this.#from.x, y: this.#from.y });
      if (!w || w.phase == "failed") this.#from = undefined;
    }
    const m = this.#now();
    const n = m ? blindsLeft(h, m).length : 0;
    const e = this.state(m?.entity);
    const w = m?.entity ? wishes.get(m.entity) : undefined;
    const wait = !!w && w.phase != "failed";
    const go = !!m && (n > 0 || (!!m.entity && !away(e)));
    const up = (m?.position ?? 0) >= 50;
    const count = this.say(up ? (n == 1 ? "nowUpOne" : "nowUp") : n == 1 ? "nowDownOne" : "nowDown", { n });
    const words = !m
      ? this.say("nowNothing")
      : m.entity
        ? away(e)
          ? `${m.label ?? m.name}: ${this.say(e ? "gone" : "missing")}`
          : w
            ? this.say(wait ? "sent" : "silent")
            : isOn(e)
              ? this.say("running")
              : (m.label ?? m.name)
        : n
          ? count
          : m.blinds!.some((id) => blindOf(h, id).moves)
            ? this.say("nowMoves")
            : this.say("nowDone");
    key.disabled = !go;
    key.classList.toggle("ink", go);
    key.toggleAttribute("data-wait", wait);
    put(key, html`${m ? ic(m.icon ?? "moon") : ""}<span>${words}</span>`);
    this.box.querySelectorAll<HTMLButtonElement>("[data-i]").forEach((b, i) => {
      const x = this.config.moments[i]!;
      const s = x.entity ? wishes.get(x.entity) : undefined;
      b.disabled = !!x.entity && away(this.state(x.entity)) && !x.blinds?.length;
      b.toggleAttribute("data-wait", !!s && s.phase != "failed");
      b.toggleAttribute("data-fail", s?.phase == "failed");
    });
    for (const b of this.box.querySelectorAll<HTMLButtonElement>("[data-choice]")) {
      const s = this.state(b.dataset.choice);
      const s2 = wishes.get(b.dataset.choice!);
      b.disabled = away(s) || !this.free(b.dataset.choice!);
      b.setAttribute("aria-pressed", String(isOn(s)));
      b.toggleAttribute("data-wait", !!s2 && s2.phase != "failed");
      text(
        b.firstElementChild!,
        this.name(
          b.dataset.choice!,
          this.config.moments.flatMap((y) => y.choices ?? []).find((y) => y.entity == b.dataset.choice)?.name,
        ),
      );
    }
  }
}
card("paper-moments-card", "moments", "Scenes by the hour: one key offers what fits now", Moments);
