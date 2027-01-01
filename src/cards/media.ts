import { icon } from "../kit/icons";
import { card, needs, PaperCard } from "../ha/card";
import { html, put, raw, text } from "../ha/html";
import { slide } from "../ha/slide";
import { GONE, type Entity } from "../ha/types";
import { wishes } from "../ha/wish";

interface Config {
  entity?: string;
  /** The first one that plays is shown, otherwise the first one. */
  entities?: (string | { entity: string; name?: string })[];
  name?: string;
}
/* Feature bits of a media player */
const PAUSE = 1;
const VOLUME = 4;
const PREV = 16;
const NEXT = 32;
const PLAY = 16384;
const PLAYS = new Set(["playing", "buffering"]);
const volume = (e?: Entity) => Math.round(Number(e?.attributes.volume_level ?? 0) * 100);

class Media extends PaperCard<Config> {
  #drag: number | null = null;

  static getStubConfig(h: { states: object }) {
    return { entity: Object.keys(h.states).find((e) => e.startsWith("media_player.")) ?? "media_player.example" };
  }
  protected check(c: Config) {
    needs(c.entity || c.entities?.length, "paper-media-card needs entity or entities");
  }
  get #list(): { entity: string; name?: string }[] {
    const c = this.config;
    return c.entity
      ? [{ entity: c.entity, name: c.name }]
      : c.entities!.map((e) => (typeof e == "string" ? { entity: e } : e));
  }
  get #one() {
    const by = (ok: (s: string) => boolean) => this.#list.find((i) => ok(this.state(i.entity)?.state ?? "unavailable"));
    return by((s) => PLAYS.has(s)) ?? by((s) => s == "paused") ?? by((s) => !GONE.has(s)) ?? this.#list[0]!;
  }
  protected uses() {
    return this.#list.map((i) => i.entity);
  }
  protected build() {
    const key = (k: string) => html`<button type="button" class="g key dot" data-k="${k}"></button>`;
    this.put(
      html`<div class="s music">
        <i class="disc" aria-hidden="true"></i><span class="txt"><b class="n"></b><span class="v"></span></span>
        <div class="keys">${key("prev")}${key("play")}${key("next")}</div>
        <span class="vol">${raw(icon("sound"))}<input type="range" min="0" max="100" /></span><i class="beam"></i>
      </div>`,
    );
    this.$(".keys").onclick = (ev) => {
      const k = (ev.target as Element).closest("button")?.dataset.k;
      const id = this.#one.entity;
      const service = {
        prev: "media_previous_track",
        next: "media_next_track",
        play: PLAYS.has(this.state(id)?.state ?? "") ? "media_pause" : "media_play",
      }[k ?? ""];
      if (!service || !this.hass) return;
      const h = this.hass;
      const was = this.state(id);
      const moved = k == "play" ? "" : "media_position_updated_at";
      const sign = (e?: Entity) => `${e?.state}|${e?.attributes.media_title}|${e?.attributes[moved]}`;
      void wishes.ask(id, {
        goal: k,
        met: (n) => sign(n.states[id]) != sign(was),
        /* Back often starts the same title again, which cannot be told from no answer. */
        enough: k == "prev",
        act: () => h.callService("media_player", service, {}, { entity_id: id }),
      });
    };
    slide(this.$<HTMLInputElement>("input"), {
      aim: (v) => (this.#drag = v),
      draw: this.refresh,
      go: (goal) => {
        const id = this.#one.entity;
        const h = this.hass;
        if (!h) return;
        void wishes.ask(id + "#volume", {
          goal,
          met: (n) => Math.abs(volume(n.states[id]) - goal) <= 1,
          act: () => h.callService("media_player", "volume_set", { volume_level: goal / 100 }, { entity_id: id }),
        });
      },
    });
  }
  protected update() {
    const one = this.#one;
    const e = this.state(one.entity);
    const plays = PLAYS.has(e?.state ?? "");
    const gone = !e || GONE.has(e.state);
    const can = (bit: number) => !gone && !!((e.attributes.supported_features ?? 0) & bit);
    const silent = !plays && e?.state != "paused";
    this.$(".music").toggleAttribute("data-play", plays);
    text(this.$(".n"), this.hass ? this.name(one.entity, one.name) : (one.name ?? "\u00a0"));
    const a = e?.attributes ?? {};
    const title = [a.media_title, a.media_artist].filter(Boolean).join(", ") || a.source || a.app_name || "";
    const failed = wishes.get(one.entity)?.phase == "failed";
    text(
      this.$(".v"),
      !this.hass
        ? ""
        : failed
          ? this.say("silent")
          : gone
            ? this.say(e ? "gone" : "missing")
            : silent
              ? this.say("silence")
              : plays
                ? title || this.say("running")
                : this.say("paused", { n: title || this.say("pause") }),
    );
    for (const b of this.$(".keys").querySelectorAll("button")) {
      const k = b.dataset.k as "prev" | "play" | "next";
      const shown = k == "play" && plays ? "pause" : k;
      put(b, raw(icon(shown)));
      b.setAttribute("aria-label", this.say(shown));
      b.disabled = k == "play" ? !can(plays ? PAUSE : PLAY) : silent || !can(k == "prev" ? PREV : NEXT);
    }
    const r = this.$<HTMLInputElement>("input");
    const wish = wishes.get(one.entity + "#volume");
    const v = this.#drag ?? (wish && wish.phase != "failed" ? Number(wish.goal) : volume(e));
    r.disabled = !can(VOLUME) || a.volume_level == null;
    r.setAttribute("aria-label", this.say("volume"));
    if (this.#drag == null) r.value = String(v);
    r.style.setProperty("--p", (r.disabled ? 0 : v) + "%");
  }
}
card("paper-media-card", "music", "One player: what is on, previous, play, next and volume", Media);
