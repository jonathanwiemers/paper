/* Sample home and sample configuration. All names and numbers are invented. */
import type { CardConfig } from "../src/ha/types";
import { Home, power } from "./home";

const lamp = (name: string, on = false, brightness?: number): [string, Record<string, unknown>] => [
  on ? "on" : "off",
  {
    friendly_name: name,
    ...(brightness == null ? {} : { supported_color_modes: ["brightness"], brightness: brightness * 2.55 }),
  },
];
const cover = (name: string, pos: number): [string, Record<string, unknown>] => [
  pos ? "open" : "closed",
  { friendly_name: name, current_position: pos, supported_features: 15 },
];
const kw = (name: string): [string, Record<string, unknown>] => [
  "0",
  { friendly_name: name, unit_of_measurement: "kW", device_class: "power" },
];
const kwh = (v: string): [string, Record<string, unknown>] => [
  v,
  { unit_of_measurement: "kWh", device_class: "energy" },
];
const rooms: [string, number, number][] = [
  ["Living room", 21.4, 46],
  ["Office", 20.8, 27],
  ["Kitchen", 21.9, 55],
  ["Bedroom", 18.6, 58],
  ["Bath", 22.9, 64],
  ["Laundry", 17.2, 73],
  ["Hobby", 20.1, 49],
  ["Cellar", 16.4, 61],
];
const id = (s: string) => s.toLowerCase().replace(" ", "_");

export function sampleHome(language = "en") {
  const home = new Home(
    {
      "sun.sun": ["above_horizon"],
      "weather.home": ["partlycloudy", { temperature: 4, friendly_name: "Home" }],
      "calendar.family": ["off", { friendly_name: "Family" }],
      "calendar.waste": ["off", { friendly_name: "Waste" }],
      "binary_sensor.cat_one": ["on", { friendly_name: "Momo" }],
      "binary_sensor.cat_two": ["off", { friendly_name: "Pixel" }],
      "lock.back_door": ["locked", { friendly_name: "Back door" }],
      "binary_sensor.leak": ["off", { friendly_name: "Boiler room", device_class: "moisture" }],
      "sensor.flap_battery": ["62", { friendly_name: "Cat flap", device_class: "battery" }],
      "sensor.flap_days": ["48"],
      ...Object.fromEntries(
        rooms.flatMap(([n, t, h]) => [
          [`sensor.${id(n)}_temperature`, [String(t), { device_class: "temperature" }]],
          [`sensor.${id(n)}_humidity`, [String(h), { device_class: "humidity" }]],
        ]),
      ),
      "sensor.solar_power": kw("Solar"),
      "sensor.home_power": kw("House"),
      "sensor.battery_power": kw("Battery"),
      "sensor.grid_power": kw("Grid"),
      "sensor.solar_today": kwh("14.2"),
      "sensor.home_today": kwh("9.6"),
      "sensor.grid_today": kwh("1.3"),
      "sensor.battery_level": ["74", { unit_of_measurement: "%" }],
      "sensor.grid_year": kwh("1842"),
      "sensor.grid_plan": kwh("2056"),
      "sensor.grid_forecast": kwh("5380"),
      "media_player.bedroom": [
        "playing",
        {
          friendly_name: "Bedroom",
          media_title: "Evening song",
          volume_level: 0.32,
          supported_features: 1 + 4 + 16 + 32 + 16384,
        },
      ],
      "script.good_night": ["off", { friendly_name: "Good night" }],
      "input_boolean.lights_off": ["on", { friendly_name: "Lights off" }],
      "input_boolean.blinds_down": ["on", { friendly_name: "All blinds down" }],
      "input_boolean.plugs_off": ["off", { friendly_name: "All plugs off" }],
      "input_boolean.lock_door": ["on", { friendly_name: "Lock back door" }],
      "sensor.bell_battery": ["88", { friendly_name: "Doorbell", device_class: "battery" }],
      "sensor.lock_battery": ["81", { device_class: "battery" }],
      "script.air_bedroom": ["off", { friendly_name: "Air bedroom" }],
      "script.air_kitchen": ["off", { friendly_name: "Air kitchen" }],
      "timer.air_bedroom": ["idle"],
      "timer.air_kitchen": ["idle"],
      "light.floor": lamp("Floor lamp", true, 80),
      "light.desk": lamp("Desk", false, 60),
      "light.living": lamp("Living room", true),
      "light.office": lamp("Office"),
      "switch.shelf": lamp("Shelf", true),
      "switch.tv": lamp("TV lamp", true),
      "switch.console": lamp("Console"),
      "switch.star": lamp("Star", true),
      "switch.tree": lamp("Tree"),
      "switch.porch": lamp("Porch"),
      "switch.freezer": lamp("Freezer", true),
      "cover.window": cover("Window", 0),
      "cover.door_left": cover("Sliding door left", 0),
      "cover.door_right": cover("Sliding door right", 100),
      "cover.kitchen": cover("Kitchen", 100),
      "cover.bedroom": cover("Bedroom", 60),
      "cover.laundry": cover("Laundry", 100),
      "cover.office": cover("Office", 100),
      "cover.study": cover("Study", 100),
      "cover.hall": cover("Hall", 0),
      "cover.bath": cover("Bath", 35),
    },
    language,
  );
  /* One plug has a label that keeps it from being switched. */
  const plug = { "switch.freezer": { entity_id: "switch.freezer", labels: ["always_on"] } };
  home.set(power(), { entities: plug });
  return home;
}

export const cards: Record<string, CardConfig> = {
  clock: { type: "custom:paper-clock-card", weather: "weather.home" },
  agenda: {
    type: "custom:paper-agenda-card",
    calendars: ["calendar.family", { entity: "calendar.waste", icon: "bin" }],
  },
  tile: {
    type: "custom:paper-tile-card",
    entity: "binary_sensor.cat_one",
    icon: "cat",
    text: { on: "Home", off: "Away" },
    since: true,
    tap_action: { action: "toggle" },
  },
  tile2: {
    type: "custom:paper-tile-card",
    entity: "binary_sensor.cat_two",
    icon: "cat",
    text: { on: "Home", off: "Away" },
    since: true,
    tap_action: { action: "toggle" },
  },
  watch: {
    type: "custom:paper-watch-card",
    rows: [
      { entity: "lock.back_door" },
      { entity: "binary_sensor.leak" },
      { entity: "sensor.flap_battery", icon: "cat", days_left: "sensor.flap_days" },
    ],
  },
  climate: {
    type: "custom:paper-air-card",
    rooms: rooms.map(([name]) => ({
      name,
      temperature: `sensor.${id(name)}_temperature`,
      humidity: `sensor.${id(name)}_humidity`,
    })),
  },
  energy: {
    type: "custom:paper-energy-card",
    solar: "sensor.solar_power",
    home: "sensor.home_power",
    battery: "sensor.battery_power",
    grid: "sensor.grid_power",
    solar_today: "sensor.solar_today",
    home_today: "sensor.home_today",
    grid_today: "sensor.grid_today",
    battery_level: "sensor.battery_level",
  },
  budget: {
    type: "custom:paper-budget-card",
    used: "sensor.grid_year",
    target: "sensor.grid_plan",
    max: 6000,
    forecast: "sensor.grid_forecast",
    price: 0.27,
  },
  music: { type: "custom:paper-media-card", entity: "media_player.bedroom" },
  scene: {
    type: "custom:paper-scene-card",
    entity: "script.good_night",
    done: "Sleep well",
    choices: [
      { entity: "input_boolean.lights_off" },
      { entity: "input_boolean.blinds_down", icon: "moon" },
      { entity: "input_boolean.plugs_off", icon: "plug" },
    ],
  },
  lamp: { type: "custom:paper-lamp-card", entity: "light.floor", icon: "floor" },
  lamp2: { type: "custom:paper-lamp-card", entity: "light.desk", icon: "desk" },
  living: { type: "custom:paper-lamp-card", entity: "light.living", icon: "sofa" },
  office: { type: "custom:paper-lamp-card", entity: "light.office", icon: "desk" },
  switches: {
    type: "custom:paper-switches-card",
    entities: [
      { entity: "light.floor", icon: "floor" },
      { entity: "light.desk", icon: "desk" },
      { entity: "switch.shelf", icon: "shelf" },
      { entity: "switch.tv", icon: "tv" },
      { entity: "switch.console", icon: "pad" },
      { entity: "switch.star", icon: "star" },
    ],
  },
  blinds: {
    type: "custom:paper-blind-card",
    groups: [
      {
        name: "Upstairs",
        entities: ["cover.window", "cover.door_left", "cover.door_right", "cover.kitchen", "cover.bedroom"],
      },
      { name: "Cellar", entities: ["cover.laundry"] },
    ],
  },
};
/* Cards that only exist as lines. */
const blinds = (...names: string[]) => names.map((n) => "cover." + n);
export const lines = {
  blinds: {
    type: "custom:paper-blind-card",
    groups: [
      { name: "Downstairs", entities: blinds("window", "door_left", "door_right", "kitchen", "office") },
      { name: "Upstairs", entities: blinds("bedroom", "study", "hall", "bath") },
      { name: "Cellar", entities: blinds("laundry") },
    ],
    airing: [
      { entity: "cover.bedroom", name: "Bedroom 7 min", script: "script.air_bedroom", timer: "timer.air_bedroom" },
      { entity: "cover.kitchen", name: "Kitchen 30 min", script: "script.air_kitchen", timer: "timer.air_kitchen" },
    ],
  },
  lamps: {
    type: "custom:paper-lamps-card",
    groups: [
      {
        name: "Living room",
        entities: [
          { entity: "light.floor", icon: "floor" },
          { entity: "switch.shelf", icon: "shelf" },
          { entity: "switch.tv", icon: "tv" },
          { entity: "switch.console", icon: "pad" },
        ],
      },
      { name: "Office", entities: [{ entity: "light.desk", icon: "desk" }] },
      {
        name: "More",
        switch: false,
        entities: [
          { entity: "switch.star", icon: "star" },
          { entity: "switch.tree", icon: "star" },
          { entity: "switch.porch", icon: "bulb" },
          { entity: "switch.freezer" },
        ],
      },
    ],
  },
  door: {
    type: "custom:paper-door-card",
    entity: "lock.back_door",
    battery: "sensor.lock_battery",
  },
  choice: {
    type: "custom:paper-choice-card",
    entity: "binary_sensor.cat_one",
    icon: "cat",
    since: true,
    options: [
      { name: "Inside", state: "on" },
      { name: "Outside", state: "off" },
    ],
  },
  moments: {
    type: "custom:paper-moments-card",
    moments: [
      {
        name: "Morning",
        icon: "sun",
        from: "05:00",
        to: "15:00",
        position: 100,
        blinds: blinds("window", "door_left", "door_right", "kitchen", "office", "study", "hall", "bath"),
      },
      {
        name: "Evening",
        from: "15:00",
        to: "21:00",
        position: 0,
        blinds: blinds("window", "door_left", "door_right", "kitchen", "office", "bedroom", "study"),
      },
      {
        name: "Night",
        label: "Good night",
        from: "21:00",
        to: "05:00",
        entity: "script.good_night",
        choices: [
          { entity: "input_boolean.lights_off" },
          { entity: "input_boolean.blinds_down", name: "Blinds down" },
          { entity: "input_boolean.lock_door" },
          { entity: "input_boolean.plugs_off", name: "Plugs off" },
        ],
      },
    ],
  },
} satisfies Record<string, CardConfig>;
const grow = (c: CardConfig): CardConfig => ({ ...c, grow: true });
const c = cards as Record<string, CardConfig> & Record<"clock", CardConfig>;
/** Everything in reach: one grid of lines, no popups. */
export const board: CardConfig = {
  type: "custom:paper-board-card",
  protect: ["always_on"],
  columns: [
    { width: 246, lines: true, sheet: false, cards: [{ ...c.clock!, forecast: 5 }, grow(c.agenda!), c.budget!] },
    { width: 346, lines: true, cards: [lines.blinds, lines.moments] },
    {
      width: 400,
      lines: true,
      cards: [
        lines.lamps,
        { ...lines.door, title: "Door and cats" },
        lines.choice,
        { ...lines.choice, entity: "binary_sensor.cat_two" },
        { ...c.watch!, rows: [...(c.watch!.rows as object[]).slice(1), { entity: "sensor.bell_battery" }] },
      ],
    },
    { lines: true, cards: [c.climate!, grow(c.energy!)] },
  ],
};
/** The same home as tiles. */
export const tiles: CardConfig = {
  type: "custom:paper-board-card",
  columns: [
    { width: 272, cards: [c.clock!, grow(c.agenda!), { row: [c.tile, c.tile2] }, c.watch!] },
    { cards: [c.climate!, grow(c.energy!), c.budget!, c.music!] },
    {
      width: 352,
      cards: [c.scene!, { row: [c.living, c.office] }, { row: [c.lamp, c.lamp2] }, c.switches!, grow(c.blinds!)],
    },
  ],
};

/** Creates a card the way Home Assistant does. */
export function create(k: CardConfig): HTMLElement {
  const e = document.createElement(k.type.replace("custom:", "")) as HTMLElement & { setConfig(c: CardConfig): void };
  e.setConfig(k);
  return e;
}
(window as unknown as { loadCardHelpers: unknown }).loadCardHelpers = async () => ({ createCardElement: create });
