import "../src/paper";
import type { CardConfig, Hass } from "../src/ha/types";
import { create, sampleHome } from "./sample";
import { GERMAN, giveYear } from "./year";

/* ?t=21 sets the light, ?lang=de the language, ?page=2 opens a page, ?wait keeps the cards waiting, ?bare leaves out sun and battery, ?none has no statistics. */
const q = new URLSearchParams(location.search);
const german = q.get("lang") == "de";
const home = sampleHome(q.get("lang") ?? "en");
const { since, used } = giveYear(home, german);
/** Names of the sample in the language of the page. */
const t = (s: string) => (german && GERMAN[s]) || s;
if (q.has("none")) home.stats = () => ({});
if (q.has("t")) home.sun(Number(q.get("t")));
const bare = q.has("bare");
const fig = (value: string, size = [2, 1]) => ({ show: "figure", value, size });
const any = (entity: string, name: string) => ({ show: "figure", entity, name });
const pages = {
  type: "custom:paper-pages-card",
  source: {
    home: "sensor.home_power",
    grid: "sensor.grid_power",
    home_energy: "sensor.meter_home",
    import_energy: "sensor.meter_import",
    price: 0.27,
    ...(!bare && {
      solar: "sensor.solar_power",
      battery: "sensor.battery_power",
      solar_energy: "sensor.meter_solar",
      export_energy: "sensor.meter_export",
      charge_energy: "sensor.meter_charge",
      discharge_energy: "sensor.meter_discharge",
      battery_level: "sensor.battery_level",
      capacity: 10,
      reserve: 5,
    }),
  },
  pages: [
    {
      name: t("Now"),
      cards: [
        { show: "flow" },
        { show: "clock" },
        ...["own", ...(bare ? [] : ["lasts"]), "base", "peak", "grid_change", "daylight"].map((v) => fig(v, [1, 1])),
        { show: "hours" },
        {
          show: "use",
          entities: ["desk", "tv", "fridge", "router", "washer"].map((n) => "sensor.plug_" + n),
        },
      ],
    },
    ...(bare
      ? []
      : [
          {
            name: t("Sun"),
            door: "solar",
            cards: [
              { show: "year" },
              {
                show: "roofs",
                entities: [
                  { entity: "sensor.roof_east", name: t("East") },
                  { entity: "sensor.roof_south", name: t("South") },
                  { entity: "sensor.roof_west", name: t("West") },
                ],
              },
              fig("best_day"),
              fig("top_power"),
              any("sensor.meter_solar", t("Solar in total")),
              { show: "split" },
            ],
          },
          {
            name: t("Battery"),
            door: "battery",
            cards: [
              { show: "battery", entities: ["sensor.charge_limit"] },
              { show: "level" },
              { show: "days" },
              any("sensor.battery_health", t("Health")),
              fig("cycles"),
              fig("efficiency"),
              { show: "months" },
            ],
          },
        ]),
    {
      name: t("Costs"),
      door: "grid",
      cards: [
        { show: "cost" },
        { show: "period" },
        {
          show: "contract",
          contract: {
            used: "sensor.grid_contract",
            max: Math.round((used * 2.7) / 100) * 100,
            forecast: "sensor.grid_year_end",
            start: `${since.getMonth() + 1}-${since.getDate()}`,
            weights: [18, 15, 11, 5, 2, 1, 1, 1, 2, 6, 14, 18],
          },
        },
        { show: "cold", outside: "sensor.outside_temperature" },
      ],
    },
    {
      name: t("System"),
      icon: "plug",
      value: { entity: "sensor.inverter_state", text: { running: t("runs") } },
      cards: [
        {
          show: "lines",
          name: t("Temperatures"),
          entities: [
            { entity: "sensor.inverter_temperature", name: t("Inverter") },
            { entity: "sensor.cell_temperature", name: t("Cells") },
          ],
        },
        {
          show: "facts",
          entities: [
            { entity: "sensor.inverter_state", text: { running: t("Running") } },
            { entity: "sensor.grid_state", text: { on_grid: t("Connected") } },
            { entity: "sensor.alarm_one", also: ["sensor.alarm_two"], text: { none: t("None") } },
            "sensor.inverter_limit",
          ],
        },
        any("sensor.meter_home", t("House in total")),
        any("sensor.meter_export", t("Fed in, in total")),
        any("sensor.meter_import", t("Bought in total")),
      ],
    },
  ],
} as CardConfig;
const e = create(pages) as HTMLElement & { hass: Hass };
document.body.append(e);
const start = () => home.show((h) => (e.hass = h));
if (!q.has("wait")) start();
if (q.has("page"))
  setTimeout(() => e.shadowRoot!.querySelectorAll<HTMLElement>("[role=tab]")[Number(q.get("page"))]?.click(), 100);
Object.assign(window, { home, start });
