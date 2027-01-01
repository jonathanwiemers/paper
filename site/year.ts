/* A made-up year of a made-up home, hour by hour: seasons, clouds, a heat pump and a battery of 10 kWh. Always the same one. */
import type { Home } from "./home";

interface Hour {
  t: number;
  pv: number;
  roofs: number[];
  load: number;
  buy: number;
  out: number;
  ch: number;
  dis: number;
  soc: number;
  out_t: number;
  box: number;
  cells: number;
}
const DAYS = 300;
const CAP = 10;
const roll = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const g = (h: number, m: number, w: number) => Math.exp(-(((h - m) / w) ** 2));

export function simulate(now = Date.now()): Hour[] {
  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - DAYS);
  const out: Hour[] = [];
  let soc = 30;
  for (let t = +from; t <= now; t += 36e5) {
    const d = new Date(t);
    const day = Math.floor(+d / 864e5);
    const h = d.getHours() + 0.5;
    /* 1 in the middle of summer, 0 in the middle of winter. */
    const season = (1 - Math.cos(((+d / 864e5 - 355) / 365.25) * 2 * Math.PI)) / 2;
    const clear = 0.25 + 0.75 * Math.sqrt(roll(day));
    const long = 2 + 2.6 * season;
    const roofs = [10.4, 12.9, 15.2].map(
      (m, i) => Math.max(0, g(h, m, long * 0.72) - 0.04) * (1.1 + 2.7 * season) * clear * [1, 1.15, 0.9][i]!,
    );
    const pv = roofs.reduce((a, v) => a + v, 0);
    const out_t = 1 + 19 * season + 6 * (roll(day + 9000) - 0.5) + 2.5 * g(h, 15, 5);
    const warm = Math.max(0, 15 - out_t) * 0.045 * (0.8 + 0.4 * roll(t / 36e5));
    const load =
      0.3 + 0.7 * g(h, 7.5, 1.2) + 1.3 * g(h, 19, 2) + 0.4 * g(h, 12.5, 1) + 0.15 * roll(t / 36e5 + 5) + warm;
    const spare = pv - load;
    const ch = Math.max(0, Math.min(spare, 4, ((100 - soc) / 100) * CAP));
    const dis = Math.max(0, Math.min(-spare, 4, ((soc - 5) / 100) * CAP));
    soc += ((ch * 0.97 - dis) / CAP) * 100;
    soc = Math.min(100, Math.max(5, soc));
    out.push({
      t,
      pv,
      roofs,
      load,
      ch,
      dis,
      soc,
      buy: Math.max(0, -spare - dis),
      out: Math.max(0, spare - ch),
      out_t,
      box: 38 + pv * 2.4 + (ch + dis) * 2,
      cells: 21 + 9 * season + (ch + dis) * 1.5,
    });
  }
  return out;
}
type Read = (h: Hour) => number;
const meters: Record<string, Read> = {
  "sensor.meter_solar": (h) => h.pv,
  "sensor.meter_home": (h) => h.load,
  "sensor.meter_import": (h) => h.buy,
  "sensor.meter_export": (h) => h.out,
  "sensor.meter_charge": (h) => h.ch,
  "sensor.meter_discharge": (h) => h.dis,
};
const gauges: Record<string, Read> = {
  "sensor.solar_power": (h) => h.pv,
  "sensor.battery_power": (h) => h.ch - h.dis,
  "sensor.battery_level": (h) => h.soc,
  "sensor.roof_east": (h) => h.roofs[0]!,
  "sensor.roof_south": (h) => h.roofs[1]!,
  "sensor.roof_west": (h) => h.roofs[2]!,
  "sensor.outside_temperature": (h) => h.out_t,
  "sensor.inverter_temperature": (h) => h.box,
  "sensor.cell_temperature": (h) => h.cells,
};
const begin = (t: number, period: string) => {
  const d = new Date(t);
  if (period == "hour" || period == "5minute") return t;
  d.setHours(0, 0, 0, 0);
  if (period == "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (period == "month") d.setDate(1);
  return +d;
};

/** Gives the sample home this year: statistics for every meter, and states that fit to them. */
export const GERMAN: Record<string, string> = {
  Now: "Jetzt",
  Sun: "Sonne",
  Battery: "Akku",
  Costs: "Kosten",
  System: "Anlage",
  runs: "läuft",
  East: "Ost",
  South: "Süd",
  West: "West",
  Desk: "Schreibtisch",
  TV: "Fernseher",
  Fridge: "Kühlschrank",
  Washer: "Waschmaschine",
  Inverter: "Wechselrichter",
  Cells: "Akkuzellen",
  Grid: "Netz",
  Alarms: "Meldungen",
  None: "keine",
  Running: "läuft",
  Connected: "verbunden",
  "At most": "Höchstens",
  Health: "Gesundheit",
  "Charges up to": "Lädt mit bis zu",
  Temperatures: "Temperaturen",
  "Solar in total": "Sonne insgesamt",
  "House in total": "Haus insgesamt",
  "Fed in, in total": "Eingespeist insgesamt",
  "Bought in total": "Gekauft insgesamt",
};
export function giveYear(home: Home, german = false) {
  const all = simulate();
  const now = all.at(-1)!;
  const part = (Date.now() - now.t) / 36e5;
  /* Like in Home Assistant, the hour that runs has no statistics yet. */
  const done = all.slice(0, -1);
  home.stats = ({ statistic_ids, period, start_time }) => {
    const out: Record<string, object[]> = {};
    for (const id of statistic_ids) {
      const m = meters[id];
      const v = m ?? gauges[id];
      if (!v) continue;
      const rows = new Map<
        number,
        { start: number; end: number; change: number; state: number; mean: number; max: number; n: number }
      >();
      let state = 0;
      for (const h of period == "5minute" ? all : done) {
        state += m ? m(h) : 0;
        if (h.t < begin(+new Date(start_time), period)) continue;
        for (let i = 0; i < (period == "5minute" ? 12 : 1); i++) {
          const start = begin(h.t, period) + i * 3e5;
          if (start > Date.now()) break;
          /* Between two hours the values slide. */
          const next = period == "5minute" ? all[all.indexOf(h) + 1] : undefined;
          const at = next ? v(h) + ((v(next) - v(h)) * i) / 12 : v(h);
          const r =
            rows.get(start) ??
            rows.set(start, { start, end: 0, change: 0, state: 0, mean: 0, max: -1e9, n: 0 }).get(start)!;
          r.end = h.t + 36e5;
          r.change += at;
          r.state = state;
          r.mean = (r.mean * r.n + at) / (r.n + 1);
          r.max = Math.max(r.max, at);
          r.n++;
        }
      }
      out[id] = [...rows.values()];
    }
    return out;
  };
  const states: Parameters<Home["set"]>[0] = {};
  const kwh = { unit_of_measurement: "kWh", device_class: "energy" };
  const c = { unit_of_measurement: "°C", device_class: "temperature" };
  for (const [id, f] of Object.entries(meters))
    states[id] = { state: (done.reduce((a, h) => a + f(h), 0) + f(now) * part).toFixed(3), attributes: kwh };
  for (const id of ["roof_east", "roof_south", "roof_west"])
    states["sensor." + id] = {
      state: gauges["sensor." + id]!(now).toFixed(3),
      attributes: { unit_of_measurement: "kW" },
    };
  states["sensor.solar_power"] = { state: now.pv.toFixed(3) };
  states["sensor.home_power"] = { state: now.load.toFixed(3) };
  states["sensor.battery_power"] = { state: (now.ch - now.dis).toFixed(3) };
  states["sensor.grid_power"] = { state: (now.buy - now.out).toFixed(3) };
  states["sensor.battery_level"] = { state: now.soc.toFixed(0) };
  states["sensor.outside_temperature"] = { state: now.out_t.toFixed(1), attributes: c };
  states["sensor.inverter_temperature"] = { state: now.box.toFixed(1), attributes: c };
  states["sensor.cell_temperature"] = { state: now.cells.toFixed(1), attributes: c };
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - 75);
  const used = all.reduce((a, h) => a + (h.t >= +since ? meters["sensor.meter_import"]!(h) : 0), 0);
  states["sensor.grid_contract"] = { state: used.toFixed(1), attributes: kwh };
  states["sensor.grid_year_end"] = { state: (used * 2.9).toFixed(0), attributes: kwh };
  const w = { unit_of_measurement: "W", device_class: "power" };
  for (const [id, name, v] of [
    ["plug_desk", "Desk", 84],
    ["plug_tv", "TV", 61],
    ["plug_fridge", "Fridge", 42],
    ["plug_router", "Router", 11],
    ["plug_washer", "Washer", 3],
  ] as const)
    states["sensor." + id] = { state: String(v), attributes: { ...w, friendly_name: name } };
  states["sensor.inverter_state"] = { state: "running", attributes: { friendly_name: "Inverter" } };
  states["sensor.grid_state"] = { state: "on_grid", attributes: { friendly_name: "Grid" } };
  states["sensor.alarm_one"] = { state: "none", attributes: { friendly_name: "Alarms" } };
  states["sensor.alarm_two"] = { state: "none" };
  states["sensor.inverter_limit"] = {
    state: "10",
    attributes: { unit_of_measurement: "kW", friendly_name: "At most" },
  };
  states["sensor.battery_health"] = { state: "98", attributes: { unit_of_measurement: "%", friendly_name: "Health" } };
  states["sensor.charge_limit"] = {
    state: "4",
    attributes: { unit_of_measurement: "kW", friendly_name: "Charges up to" },
  };
  /* The same home in German. */
  if (german)
    for (const e of Object.values(states)) {
      const n = e.attributes?.friendly_name as string | undefined;
      if (n && GERMAN[n]) e.attributes!.friendly_name = GERMAN[n];
    }
  home.set(states);
  return { since, used };
}
