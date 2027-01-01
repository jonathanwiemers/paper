import { beam, head } from "../kit/lines";
import { nf } from "../kit/num";
import { probe, type Mark } from "../kit/probe";
import { card, needs, PaperCard } from "../ha/card";
import { area, line, resample, scale, type Point } from "../ha/chart";
import { timeOf } from "../ha/format";
import { html, put, raw } from "../ha/html";
import { num } from "../ha/types";

interface Config {
  name?: string;
  /** Power now, in W or kW. */
  home: string;
  solar?: string;
  battery?: string;
  grid?: string;
  /** Energy of today. */
  home_today?: string;
  solar_today?: string;
  grid_today?: string;
  battery_level?: string;
  /** Set when your sensor counts the other way round. */
  battery_charging?: "positive" | "negative";
  grid_import?: "positive" | "negative";
}
const HOURS = 12;
const STEPS = HOURS * 12;
type Kind = "solar" | "home" | "battery";
const COLOR = { solar: "--sun2", home: "--grid2", battery: "--store" };

class Energy extends PaperCard<Config> {
  #past?: Partial<Record<Kind, (number | null)[]>>;
  #until = 0;
  #timer?: ReturnType<typeof setInterval>;
  /** What the graph shows, so the line across it reads the same numbers. */
  #drawn?: { lines: [Kind, (number | null)[]][]; x(i: number): number; y(v: number): number };
  #probe?: ReturnType<typeof probe>;
  #size = new ResizeObserver(() => this.#plot());

  static getStubConfig() {
    return { home: "sensor.example_power" };
  }
  protected check(c: Config) {
    needs(c.home, "paper-energy-card needs home, the power your home uses now");
  }
  protected uses() {
    const c = this.config;
    return [c.home, c.solar, c.battery, c.grid, c.home_today, c.solar_today, c.grid_today, c.battery_level];
  }
  protected build() {
    const plot = html`<div class="plot"><svg role="img" aria-label="${this.say("energyLabel")}"></svg></div>`;
    this.put(
      this.lines
        ? html`<div class="ridge energy">
            ${head(this.config.name ?? this.say("power"))}
            <div class="flows"></div>
            ${plot}${beam}
          </div>`
        : html`<div class="s stack ridge energy">
            <b class="n">${this.config.name ?? this.say("energy")}</b>
            <div class="now4"></div>
            ${plot}${beam}
          </div>`,
    );
    this.#size.disconnect();
    this.#size.observe(this.$(".plot"));
    this.#drawn = undefined;
    this.#probe?.stop();
    this.#probe = probe(this.$(".plot"), this.say("energyLabel"), {
      count: () => (this.#drawn ? STEPS : 0),
      mark: (i) => this.#mark(i),
    });
  }
  #mark(i: number): Mark | null {
    const d = this.#drawn;
    if (!d) return null;
    const at = new Date(this.#until - (1 - i / (STEPS - 1)) * HOURS * 36e5);
    return {
      x: d.x(i),
      title: i == STEPS - 1 ? this.say("now") : timeOf(at, this.hass),
      rows: d.lines.map(([k, l]) => {
        const v = l[i] ?? null;
        const still = v == null || Math.abs(v) < 0.05;
        return {
          name:
            k == "battery"
              ? this.say(still ? "idle" : v > 0 ? "charging" : "discharging")
              : this.say(k == "home" ? "house" : k),
          value: v == null ? "–" : `${nf(Math.abs(v), 1, this.locale)}\u00a0kW`,
          color: COLOR[k],
          y: v == null ? undefined : d.y(v),
        };
      }),
    };
  }
  protected start() {
    clearInterval(this.#timer);
    this.#timer = setInterval(() => this.#load(), 5 * 60_000);
    this.#size.observe(this.$(".plot"));
    void this.#load();
  }
  protected stop() {
    clearInterval(this.#timer);
    this.#probe?.stop();
    this.#size.disconnect();
  }
  /** Power in kW, positive when the battery charges and when the grid delivers. */
  #kw(kind: Kind | "grid", v?: number | null): number | null {
    const id = this.config[kind];
    const n = v === undefined ? num(this.state(id)) : v;
    if (n == null) return null;
    const unit = this.state(id)?.attributes.unit_of_measurement;
    const turn =
      (kind == "battery" && this.config.battery_charging == "negative") ||
      (kind == "grid" && this.config.grid_import == "negative");
    return (unit == "W" ? n / 1000 : unit == "MW" ? n * 1000 : n) * (turn ? -1 : 1) || 0;
  }
  protected again(fresh: boolean) {
    if (fresh) this.#past = undefined;
    void this.#load();
  }
  async #load() {
    const h = this.hass;
    if (!h?.connected) return;
    const config = this.config;
    const kinds = (["solar", "home", "battery"] as const).filter((k) => this.config[k]);
    const end = Date.now();
    const start = end - HOURS * 36e5;
    const ids = kinds.map((k) => this.config[k]!);
    const span = { start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString() };
    const past: Partial<Record<Kind, (number | null)[]>> = {};
    try {
      /* Five minute averages are small and already there. Sensors without statistics are read from the history. */
      const stats = await h.callWS<Record<string, { start: number; mean: number | null }[]>>({
        type: "recorder/statistics_during_period",
        ...span,
        statistic_ids: ids,
        period: "5minute",
        types: ["mean"],
      });
      const rest = ids.filter((id) => !stats[id]?.length);
      const hist = rest.length
        ? await h.callWS<Record<string, { s: string; lu: number }[]>>({
            type: "history/history_during_period",
            ...span,
            entity_ids: rest,
            minimal_response: true,
            no_attributes: true,
            significant_changes_only: false,
          })
        : {};
      for (const k of kinds) {
        const id = this.config[k]!;
        const points: Point[] = stats[id]?.length
          ? stats[id].map((p) => [+new Date(p.start) + 15e4, p.mean])
          : (hist[id] ?? []).map((p) => [p.lu * 1000, Number.isFinite(parseFloat(p.s)) ? parseFloat(p.s) : null]);
        past[k] = resample(points, start, end, STEPS).map((v) => this.#kw(k, v));
      }
    } catch {
      /* The numbers still work without a past. */
    }
    if (config !== this.config) return;
    this.#past = past;
    this.#until = end;
    this.refresh();
  }
  protected update() {
    const c = this.config;
    const k = (v: number | null) => (v == null ? "–" : html`${nf(Math.abs(v), 1, this.locale)}<small> kW</small>`);
    const today = (id?: string) => {
      const v = num(this.state(id));
      const unit = this.state(id)?.attributes.unit_of_measurement;
      return v == null
        ? ""
        : this.say(this.lines ? "todayKwh" : "kwhToday", { n: nf(unit == "Wh" ? v / 1000 : v, 1, this.locale) });
    };
    const bat = this.#kw("battery");
    const grid = this.#kw("grid");
    const soc = num(this.state(c.battery_level));
    const still = bat == null || Math.abs(bat) < 0.05;
    const cells: [string, string, number | null, string][] = [];
    if (c.solar) cells.push([COLOR.solar, this.say("solar"), this.#kw("solar"), today(c.solar_today)]);
    cells.push([COLOR.home, this.say("house"), this.#kw("home"), today(c.home_today)]);
    if (c.battery)
      cells.push([
        COLOR.battery,
        this.say(this.lines ? "store" : still ? "idle" : bat > 0 ? "charging" : "discharging"),
        bat,
        this.lines
          ? [still ? "" : this.say(bat > 0 ? "loads" : "gives"), soc == null ? "" : Math.round(soc) + "\u202f%"]
              .filter(Boolean)
              .join(", ")
          : soc == null
            ? ""
            : this.say("full", { n: Math.round(soc) }),
      ]);
    if (c.grid)
      cells.push([
        "",
        this.say("grid"),
        grid,
        grid != null && grid < -0.05 ? this.say(this.lines ? "feeds" : "feeding") : today(c.grid_today),
      ]);
    const empty = !this.hass;
    if (this.lines)
      put(
        this.$(".flows"),
        html`${cells.map(
          ([color, name, v, more]) =>
            html`<div class="line power">
              ${raw(`<i style="${color ? `--m:var(${color})` : ""}"></i>`)}<b class="n">${name}</b
              >${empty || more ? html`<span class="v">${empty ? "" : more}</span>` : ""}<strong class="fig"
                >${empty ? "" : k(v)}</strong
              >
            </div>`,
        )}`,
      );
    else
      put(
        this.$(".now4"),
        html`${cells.map(
          ([color, name, v, more]) =>
            html`<div>
            <b class="n">${color ? raw(`<i style="--m:var(${color})"></i>`) : ""}${name}</b
            ><strong class="fig">${empty ? "" : k(v)}</strong
            >${empty || more ? html`<span class="v" style="--w:6.4em">${empty ? "" : more}</span>` : ""}
          </div>`,
        )}`,
      );
    if (!this.lines) this.$(".now4").style.setProperty("--n", String(cells.length));
    this.$(".plot").setAttribute("aria-busy", String(!this.#past));
    this.#plot();
  }
  #plot() {
    const svg = this.box.querySelector("svg");
    const w = svg?.parentElement?.clientWidth ?? 0;
    const H = svg?.parentElement?.clientHeight ?? 0;
    if (!svg || !w || !H || !this.#past) return;
    const c = this.config;
    const get = (k: Kind) => {
      const l = this.#past![k];
      return c[k] && l?.some((v) => v != null) ? [...l.slice(0, -1), this.#kw(k) ?? l.at(-1)!] : null;
    };
    const solar = get("solar");
    const home = get("home");
    const battery = get("battery");
    const all = [solar, home, battery].flatMap((l) => l ?? []).filter((v): v is number => v != null);
    if (!all.length) {
      this.#drawn = undefined;
      this.#probe?.draw();
      put(svg, raw(`<text class="ax" x="${w / 2}" y="${H / 2}" text-anchor="middle">${this.say("noHistory")}</text>`));
      return;
    }
    const s = scale(Math.min(0, ...all), Math.max(1, ...all));
    /* Room for the time below and for the label of the top line. */
    const b = H - 24;
    const top = 20;
    const y = (v: number) => top + ((s.max - v) / (s.max - s.min)) * (b - top);
    const x = (i: number) => (i / (STEPS - 1)) * w;
    this.#drawn = {
      lines: (
        [
          ["solar", solar],
          ["home", home],
          ["battery", battery],
        ] as const
      ).flatMap(([k, l]) => (l ? [[k, l]] : [])),
      x,
      y,
    };
    const end = this.#until;
    const ticks: string[] = [];
    const t = new Date(end);
    t.setMinutes(0, 0, 0);
    for (; +t > end - HOURS * 36e5; t.setHours(t.getHours() - 1)) {
      const at = (1 - (end - +t) / (HOURS * 36e5)) * w;
      if (t.getHours() % 3 == 0 && at > 18 && at < w - 64)
        ticks.push(
          `<text class="ax" x="${at.toFixed(1)}" y="${H - 5}" text-anchor="middle">${this.say("hour", { n: t.getHours() })}</text>`,
        );
    }
    const grad = (id: string, a: string, z: string) =>
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y(s.max)}" x2="0" y2="${y(0)}"><stop offset="0" stop-color="var(${a})"/><stop offset="1" stop-color="var(${z})"/></linearGradient>`;
    const hill = (l: (number | null)[] | null, id: string) =>
      l
        ? `<path class="cast" d="${area(l, x, y)}"/><path d="${area(l, x, y)}" fill="url(#${id})" opacity=".94"/><path class="cr" d="${line(l, x, y)}"/>`
        : "";
    const dot = (l: (number | null)[] | null) =>
      l?.at(-1) == null
        ? ""
        : `<circle cx="${w}" cy="${y(l.at(-1)!).toFixed(1)}" r="4" fill="var(--paper)" stroke="var(--ink)" stroke-width="2"/>`;
    put(
      svg,
      raw(
        `<defs>${grad("gs", "--sun", "--sun2")}${grad("gh", "--grid", "--grid2")}</defs>${s.ticks
          .map(
            (v) =>
              `<line class="hl" x1="0" x2="${w}" y1="${y(v)}" y2="${y(v)}"/>${v ? `<text class="ax" x="0" y="${y(v) - 6}">${nf(v, v % 1 ? 1 : 0, this.locale)} kW</text>` : ""}`,
          )
          .join(
            "",
          )}${hill(solar, "gs")}${hill(home, "gh")}${battery ? `<path d="${line(battery, x, y)}" fill="none" stroke="var(--store)" stroke-width="2"/>` : ""}${[solar, home, battery].map(dot).join("")}${ticks.join("")}<text x="${w}" y="${H - 5}" text-anchor="end">${this.say("now")}</text>`,
      ),
    );
    this.#probe?.draw();
  }
}
card("paper-energy-card", "energy", "Power now, the energy of today and the last 12 hours", Energy);
