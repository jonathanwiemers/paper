import { icon } from "../kit/icons";
import { head } from "../kit/lines";
import { byDay, midnight, type Event } from "../ha/agenda";
import { card, needs, PaperCard } from "../ha/card";
import { sameDay, timeOf } from "../ha/format";
import { html, put, raw } from "../ha/html";

interface Calendar {
  entity: string;
  icon?: string;
  name?: string;
}
interface Config {
  /** On lines: the title. */
  name?: string;
  calendars: (string | Calendar)[];
  /** At most this many events. */
  max?: number;
  /** How far to look ahead. */
  days?: number;
  /** Nicer words for events, for example from a waste calendar. */
  rename?: Record<string, string>;
}
interface Stamp {
  dateTime?: string;
  date?: string;
}
interface Answer {
  summary: string;
  start: Stamp;
  end: Stamp;
}
const date = (s: Stamp) => new Date(s.dateTime ?? s.date + "T00:00:00");
class Agenda extends PaperCard<Config> {
  #events?: Event[];
  #silent: string[] = [];
  #timer?: ReturnType<typeof setInterval>;
  #seen = "";
  #size = new ResizeObserver(() => this.#fit());

  static getStubConfig(h: { states: object }) {
    return {
      calendars: Object.keys(h.states)
        .filter((e) => e.startsWith("calendar."))
        .slice(0, 2),
    };
  }
  protected check(c: Config) {
    needs(Array.isArray(c.calendars) && c.calendars.length, "paper-agenda-card needs calendars, a list of entities");
  }
  get #list(): Calendar[] {
    return this.config.calendars.map((c) => (typeof c == "string" ? { entity: c } : c));
  }
  protected uses() {
    return this.#list.map((c) => c.entity);
  }
  protected waiting() {
    return !this.#events;
  }
  protected build() {
    this.put(
      this.lines
        ? html`${head(this.config.name ?? this.say("agenda"))}
            <div class="agenda"></div>`
        : html`<div class="s stack agenda"></div>`,
    );
  }
  protected start() {
    clearInterval(this.#timer);
    this.#timer = setInterval(() => this.#load(), 15 * 60_000);
    this.#size.observe(this);
    this.#load();
  }
  protected stop() {
    clearInterval(this.#timer);
    this.#size.disconnect();
  }
  protected again(fresh: boolean) {
    if (fresh) this.#events = undefined;
    void this.#load();
  }
  async #load() {
    const h = this.hass;
    if (!h?.connected) return;
    const config = this.config;
    const now = new Date();
    const from = encodeURIComponent(midnight(now).toISOString());
    const to = encodeURIComponent(midnight(now, this.config.days ?? 14).toISOString());
    const silent: string[] = [];
    const lists = await Promise.all(
      this.#list.map(async (c) => {
        try {
          const r = await h.callApi<Answer[]>("GET", `calendars/${c.entity}?start=${from}&end=${to}`);
          return r.map((e) => ({
            title: this.config.rename?.[e.summary] ?? e.summary,
            start: date(e.start),
            end: date(e.end),
            allDay: !e.start.dateTime,
            icon: c.icon,
          }));
        } catch {
          silent.push(this.name(c.entity, c.name));
          return [];
        }
      }),
    );
    if (config !== this.config) return;
    this.#silent = silent;
    this.#events = lists.flat();
    this.refresh();
  }
  protected update() {
    /* A calendar that changed or came back is read again. */
    const seen = this.#list.map((c) => this.state(c.entity)?.last_updated).join();
    if (this.#events && this.#seen && seen != this.#seen) this.#load();
    this.#seen = seen;

    const now = new Date();
    const beam = raw('<i class="beam"></i>');
    if (this.lines) return this.#rows(now);
    if (!this.#events) {
      const blank = [6, 9, 7].map((w) =>
        raw(
          `<div class="ev"><span class="v" style="--w:2.4em"></span><span class="v" style="--w:${w}em"></span></div>`,
        ),
      );
      put(
        this.$(".agenda"),
        html`<div class="day"><b class="n">${this.say("today")}</b>${blank}</div>
          ${beam}`,
      );
      return;
    }
    const head = (d: Date) =>
      sameDay(d, now)
        ? this.say("today")
        : sameDay(d, midnight(now, 1))
          ? this.say("tomorrow")
          : d.toLocaleDateString(this.locale, { weekday: "long", day: "numeric", month: "short" });
    const event = (e: Event) =>
      html`<div class="ev${+e.end < +now ? " done" : ""}">
        ${e.icon || e.allDay ? raw(icon(e.icon ?? "star")) : html`<span class="v">${timeOf(e.start, this.hass)}</span>`}<b
          class="trim"
          >${e.title}</b
        >
      </div>`;
    const days = byDay(this.#events, now, this.config.max ?? 7).map(
      (g) =>
        html`<div class="day">
          <b class="n">${head(g.day)}</b
          >${g.events.length ? g.events.map(event) : html`<span class="v">${this.say("nothing")}</span>`}
        </div>`,
    );
    const silent = this.#silent.map((n) => html`<span class="v">${this.say("calendarGone", { n })}</span>`);
    if (put(this.$(".agenda"), html`${days}${silent}${beam}`)) this.#fit();
  }
  /** On lines every event is one row: when, and what. */
  #rows(now: Date) {
    const box = this.$(".agenda");
    const row = (when: unknown, what: unknown, time: unknown = "", c = "") =>
      html`<div class="line ev${c}"><span class="v" style="--w:2.4em">${when}</span><b class="n">${what}</b>${time}</div>`;
    if (!this.#events) {
      const blank = [7, 9, 6].map((w) => row("", raw(`<span class="v" style="--w:${w}em"></span>`)));
      put(box, html`${blank}<i class="beam"></i>`);
      return;
    }
    const day = (d: Date) =>
      sameDay(d, now)
        ? this.say("today")
        : `${d.toLocaleDateString(this.locale, { weekday: "short" }).replace(".", "")} ${d.getDate()}${this.locale.startsWith("de") ? "." : ""}`;
    const days = byDay(this.#events, now, this.config.max ?? 7);
    const rows = days.flatMap((g) =>
      g.events.length
        ? g.events.map((e) =>
            row(
              day(g.day),
              e.title,
              e.allDay ? "" : html`<span class="v right">${timeOf(e.start, this.hass)}</span>`,
              +e.end < +now ? " done" : "",
            ),
          )
        : [row(day(g.day), this.say("nothing"), "", " done")],
    );
    const silent = this.#silent.map(
      (n) => html`<div class="line bad"><span class="v">${this.say("calendarGone", { n })}</span></div>`,
    );
    if (put(box, html`${silent}${rows}`)) this.#fit();
  }
  /** Never shows half an event. What is over makes room first, then the last ones. */
  #fit() {
    const box = this.box.querySelector<HTMLElement>(".agenda");
    if (!box) return;
    const events = [...box.querySelectorAll<HTMLElement>(".ev")];
    const days = [...box.querySelectorAll<HTMLElement>(".day")];
    for (const e of [...events, ...days]) e.hidden = false;
    const done = events.filter((e) => e.matches(".done"));
    const rest = events.filter((e) => !done.includes(e)).reverse();
    for (const e of [...done, ...rest]) {
      if (box.scrollHeight <= box.clientHeight + 1) return;
      e.hidden = true;
      const day = e.parentElement!;
      if (day == box) continue;
      day.hidden = day != days[0] && !day.querySelector(".ev:not([hidden])");
    }
  }
}
card("paper-agenda-card", "agenda", "Calendars: today and what comes next", Agenda);
