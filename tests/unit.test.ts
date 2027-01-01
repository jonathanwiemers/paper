import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byDay } from "../src/ha/agenda";
import { blindOf, moveBlinds, stopBlinds, sumUp } from "../src/ha/blind";
import { resample, scale } from "../src/ha/chart";
import { opensDoor } from "../src/ha/act";
import { wishes, Wishes } from "../src/ha/wish";
import { blindsLeft, minuteOf, momentAt } from "../src/ha/moments";
import { allowed, isProtected, protect } from "../src/ha/protect";
import { findRooms } from "../src/ha/rooms";
import { minutesLeft } from "../src/ha/timer";
import type { Hass } from "../src/ha/types";
import { air } from "../src/kit/air";
import { light, lightHour } from "../src/kit/light";

const home = (state: string, position?: number) =>
  ({
    states: {
      x: { entity_id: "x", state, attributes: { current_position: position }, last_changed: "", last_updated: "" },
    },
  }) as unknown as Hass;

describe("wish", () => {
  let w: Wishes;
  const act = () => Promise.resolve();
  const on = { goal: true, act, met: (h: Hass) => h.states.x!.state == "on" };
  beforeEach(() => {
    vi.useFakeTimers();
    w = new Wishes();
    w.see(home("off"));
  });
  afterEach(() => vi.useRealTimers());

  it("ends when the home reports the goal", async () => {
    await w.ask("x", on);
    expect(w.get("x")?.phase).toBe("sent");
    w.see(home("on"));
    expect(w.get("x")).toBeUndefined();
  });
  it("fails after ten seconds without an answer and forgets that after a minute", async () => {
    await w.ask("x", on);
    vi.advanceTimersByTime(10_000);
    expect(w.get("x")?.phase).toBe("failed");
    vi.advanceTimersByTime(60_000);
    expect(w.get("x")).toBeUndefined();
  });
  it("still accepts an answer that comes too late", async () => {
    await w.ask("x", on);
    vi.advanceTimersByTime(15_000);
    w.see(home("on"));
    expect(w.get("x")).toBeUndefined();
  });
  it("fails at once when the command was refused", async () => {
    await w.ask("x", { ...on, act: () => Promise.reject(new Error("no")) });
    expect(w.get("x")?.phase).toBe("failed");
  });
  it("waits as long as the device keeps moving", async () => {
    await w.ask("x", { ...on, trace: (h) => h.states.x!.attributes.current_position });
    for (const p of [10, 20, 30]) {
      vi.advanceTimersByTime(8_000);
      w.see(home("off", p));
      expect(w.get("x")?.phase).toBe("moving");
    }
    vi.advanceTimersByTime(10_000);
    expect(w.get("x")?.phase).toBe("failed");
  });
  it("lets a newer wish replace an older one, even if the older command fails later", async () => {
    let refuse = (_: Error) => {};
    const first = w.ask("x", { ...on, act: () => new Promise((_, no) => (refuse = no)) });
    await w.ask("x", { ...on, goal: 50 });
    refuse(new Error("late"));
    await first;
    expect(w.get("x")).toMatchObject({ goal: 50, phase: "sent" });
  });
});

describe("wish with a device that says little", () => {
  const states = (state: string) => home(state);
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  it("waits on while the device is at work", async () => {
    const w = new Wishes();
    w.see(states("closing"));
    await w.ask("x", {
      goal: 0,
      act: async () => {},
      met: (h) => h.states.x!.state == "closed",
      busy: (h) => h.states.x!.state == "closing",
    });
    vi.advanceTimersByTime(60_000);
    expect(w.get("x")?.phase).toBe("sent");
    w.see(states("closed"));
    expect(w.get("x")).toBeUndefined();
  });
  it("takes a carried out command as the answer when the goal cannot be seen", async () => {
    const w = new Wishes();
    w.see(states("unknown"));
    await w.ask("x", { goal: 0, act: async () => {}, met: () => false, enough: true });
    expect(w.get("x")).toBeUndefined();
  });
});

describe("asking again", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const make = async () => {
    const w = new Wishes();
    w.see({ ...home("open"), connected: true });
    const act = vi.fn(async () => {});
    const again = { after: [5_000, 15_000], act, quiet: (h: Hass) => h.states.x!.state == "open" };
    const ask = { goal: 0, ms: 30_000, act: async () => {}, met: (h: Hass) => h.states.x!.state == "closed", again };
    await w.ask("x", { ...ask, trace: (h: Hass) => h.states.x!.state });
    return { w, act, ask };
  };
  it("repeats a command nobody answered twice, then gives up", async () => {
    const { w, act } = await make();
    vi.advanceTimersByTime(5_000);
    expect(act).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(act).toHaveBeenCalledTimes(2);
    expect(w.get("x")?.phase).toBe("failed");
  });
  it("is over once the device has moved, was stopped, or something else was asked", async () => {
    const moved = await make();
    moved.w.see({ ...home("closing"), connected: true });
    const stopped = await make();
    stopped.w.drop("x");
    const changed = await make();
    await changed.w.ask("x", { ...changed.ask, goal: 100, again: undefined });
    vi.advanceTimersByTime(60_000);
    for (const { act } of [moved, stopped, changed]) expect(act).not.toHaveBeenCalled();
  });
});

it("does not repeat a command after stop was pressed, even while the stop is on its way or fails", async () => {
  vi.useFakeTimers();
  for (const stop of [() => new Promise<void>((ok) => setTimeout(ok, 1_500)), () => Promise.reject(new Error("no"))]) {
    const calls: string[] = [];
    const attributes = { supported_features: 15, current_position: 50 };
    const states = { b: { entity_id: "b", state: "open", attributes, last_updated: "1" } };
    const callService = (_: string, service: string) => {
      calls.push(service);
      return service == "stop_cover" ? stop() : Promise.resolve();
    };
    const h = { states, callService, connected: true } as unknown as Hass;
    wishes.see(h);
    moveBlinds(h, ["b"], 100, 30_000);
    vi.advanceTimersByTime(4_000);
    void stopBlinds(h, ["b"]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(calls).toEqual(["open_cover", "stop_cover"]);
    wishes.drop("b");
  }
  vi.useRealTimers();
});

describe("protected plugs", () => {
  const make = (more: Partial<Hass> = {}) => {
    const sent: [string, object, object][] = [];
    const ids = ["switch.pc", "switch.lamp", "switch.strip", "switch.both", "script.x", "light.ceiling"];
    const states = Object.fromEntries(
      ids.map((id) => [id, { entity_id: id, state: "on", attributes: {} as Record<string, unknown> }]),
    );
    states["switch.both"]!.attributes.entity_id = ["switch.lamp", "switch.pc"];
    const h = {
      states,
      entities: {
        "switch.pc": { entity_id: "switch.pc", labels: ["fixed"], area_id: "office" },
        "switch.strip": { entity_id: "switch.strip", device_id: "d" },
      },
      devices: { d: { labels: ["fixed"] } },
      areas: { office: { area_id: "office", name: "Office" } },
      callWS: async () => undefined,
      callService: async (d: string, s: string, data: object, target: object) =>
        void sent.push([d + "." + s, data, target]),
      ...more,
    } as unknown as Hass;
    return { h, sent, safe: protect(h, ["fixed"]) };
  };
  it("are out of reach through the other ways a card can talk to Home Assistant", async () => {
    const through: string[] = [];
    const { safe } = make({
      callApi: async (...a: unknown[]) => void through.push(String(a[1])) as never,
      sendWS: (m: object) => void through.push(JSON.stringify(m)),
    });
    const api = safe.callApi as (m: string, p: string, d?: object) => Promise<unknown>;
    await expect(api("POST", "services/switch/turn_off", { entity_id: "switch.pc" })).rejects.toThrow();
    await expect(api("POST", "services/switch/turn_off", { area_id: "office" })).rejects.toThrow();
    safe.sendWS!({ type: "call_service", target: { entity_id: "switch.strip" } });
    expect(through).toEqual([]);
    await api("POST", "services/switch/turn_off", { entity_id: "switch.lamp" });
    await api("POST", "template", { template: "{{ states('switch.pc') }}" });
    await api("GET", "history/period?filter_entity_id=switch.pc");
    expect(through).toHaveLength(3);
  });
  it("stop only the action that runs, not what else a card could do", () => {
    const { safe } = make();
    const does = (action: string, config: object) => allowed(safe, "hass-action", { action, config });
    const room = { action: "perform-action", target: { area_id: "office" } };
    const both = {
      tap_action: { action: "navigate", navigation_path: "/office" },
      hold_action: { ...room, perform_action: "switch.turn_off" },
    };
    expect([does("tap", both), does("hold", both)]).toEqual([true, false]);
    expect(does("tap", { tap_action: { ...room, perform_action: "light.turn_off" } })).toBe(true);
    expect([does("tap", { entity: "switch.pc" }), does("tap", { entity: "switch.lamp" })]).toEqual([false, true]);
    expect(allowed(safe, "hass-more-info", { entityId: "switch.PC" })).toBe(false);
  });
  it("are known by their own label, the label of the device, and as part of a group", () => {
    const { h } = make();
    const is = (id: string) => isProtected(h, ["fixed"], id);
    expect(["switch.pc", "switch.strip", "switch.both", "switch.lamp"].map(is)).toEqual([true, true, true, false]);
  });
  it("are unknown until the registry is there, and then nothing is switched", async () => {
    for (const more of [{ entities: undefined }, { entities: {} }]) {
      const { safe, sent } = make(more);
      expect(safe.shield!("switch.lamp")).toBeUndefined();
      await expect(safe.callService("switch", "turn_off", {}, { entity_id: "switch.lamp" })).rejects.toThrow();
      expect(sent).toEqual([]);
    }
  });
  it("are unknown while their area is not there yet", () => {
    const entities = { "switch.lamp": { entity_id: "switch.lamp", area_id: "den" } };
    for (const areas of [undefined, {}]) expect(make({ entities, areas }).safe.shield!("switch.lamp")).toBeUndefined();
    const areas = { den: { area_id: "den", name: "Den", labels: ["fixed"] } };
    expect(make({ entities, areas }).safe.shield!("switch.lamp")).toBe(true);
  });
  it("are left out of a command for several", async () => {
    const { safe, sent } = make();
    await safe.callService("switch", "turn_off", {}, { entity_id: ["switch.pc", "switch.lamp"] });
    await safe.callService("switch", "turn_off", { entity_id: "switch.lamp, switch.strip" });
    expect(sent).toEqual([
      ["switch.turn_off", {}, { entity_id: ["switch.lamp"] }],
      ["switch.turn_off", { entity_id: ["switch.lamp"] }, {}],
    ]);
  });
  it("are never reached by a name, a group, an area, a label or a script", async () => {
    const { safe, sent } = make();
    for (const [data, target] of [
      [{}, { entity_id: "switch.pc" }],
      [{ entity_id: "switch.both" }, {}],
      [{}, { entity_id: "all" }],
      [{}, { area_id: "office" }],
      [{}, { device_id: ["d"] }],
      [{}, { label_id: "fixed" }],
      [{ plug: "switch.pc" }, { entity_id: "script.x" }],
      [{}, { entity_id: "switch.PC" }],
      [{}, { entity_id: "switch.nobody_knows" }],
    ])
      await expect(safe.callService("homeassistant", "toggle", data, target)).rejects.toThrow();
    expect(sent).toEqual([]);
    await expect(
      safe.callWS({ type: "execute_script", sequence: [{ target: { entity_id: "switch.pc" } }] }),
    ).rejects.toThrow();
    /* The service of an integration is not called like its entities. */
    for (const target of [{ device_id: "d" }, { area_id: "office" }])
      await expect(safe.callService("some_hub", "set_value", { value: false }, target)).rejects.toThrow();
    /* A room of lamps has nothing to do with its plugs. */
    await safe.callService("light", "turn_off", {}, { area_id: "office" });
    expect(sent).toHaveLength(1);
  });
});

describe("moments", () => {
  const sun = { rise: 8 * 60 + 30, set: 16 * 60 + 20 };
  it("understands times and the sun", () => {
    const at = (s: string) => minuteOf(s, sun);
    expect(["06:30", "sunrise", "sunset-01:00", "sunset + 8:00"].map(at)).toEqual([390, 510, 920, 20]);
    expect(minuteOf("soon")).toBeNaN();
  });
  it("finds the one that fits, also around sunset and midnight", () => {
    const list = [
      { name: "evening", from: "sunset-00:30", to: "21:30" },
      { name: "night", from: "21:30", to: "03:00" },
      { name: "by hand" },
    ];
    const at = (h: number, m: number) => momentAt(list, new Date(2027, 0, 5, h, m), sun)?.name;
    expect([at(15, 49), at(15, 50), at(21, 29), at(21, 30), at(0, 0), at(2, 59), at(3, 0)]).toEqual([
      undefined,
      "evening",
      "evening",
      "night",
      "night",
      "night",
      undefined,
    ]);
  });
  it("drops a time that the sun has turned around", () => {
    const winter = { rise: 8 * 60 + 20, set: 16 * 60 + 20 };
    const list = [
      { name: "morning", from: "sunrise", to: "08:00" },
      { name: "night", from: "sunset", to: "sunrise" },
    ];
    const at = (h: number) => momentAt(list, new Date(2027, 0, 5, h), winter)?.name;
    expect([9, 12, 18, 3].map(at)).toEqual([undefined, undefined, "night", "night"]);
  });
  it("counts only blinds that are neither there nor on their way", () => {
    const states = Object.fromEntries(
      Object.entries({ down: 0, almost: 2, half: 50, up: 100 }).map(([id, p]) => [
        id,
        { entity_id: id, state: p ? "open" : "closed", attributes: { current_position: p, supported_features: 15 } },
      ]),
    );
    states.goes = { ...states.up!, entity_id: "goes", state: "closing" };
    states.gone = { ...states.up!, entity_id: "gone", state: "unavailable" };
    const h = { states } as unknown as Hass;
    expect(blindsLeft(h, { name: "x", blinds: Object.keys(states), position: 0 })).toEqual(["half", "up"]);
  });
});

it("counts the minutes of a timer and knows when it does not run", () => {
  const timer = (state: string, finishes_at?: string) => ({ state, attributes: { finishes_at } }) as never;
  const now = Date.parse("2027-01-01T10:00:00Z");
  expect(minutesLeft(timer("active", "2027-01-01T10:06:10Z"), now)).toBe(7);
  expect(minutesLeft(timer("idle"), now)).toBeNull();
  expect(minutesLeft(undefined)).toBeNull();
});

describe("blinds", () => {
  const make = (list: Record<string, [state: string, features: number, position?: number]>) => {
    const calls: [string, object, string[]][] = [];
    const states = Object.fromEntries(
      Object.entries(list).map(([id, [state, supported_features, current_position]]) => [
        id,
        { entity_id: id, state, attributes: { supported_features, current_position } },
      ]),
    );
    const callService = async (_: string, service: string, data: object, target: { entity_id: string[] }) =>
      void calls.push([service, data, target.entity_id]);
    const h = { states, callService } as unknown as Hass;
    wishes.see(h);
    return { h, calls };
  };
  it("stops only those that can stop, because one refusal would stop none", async () => {
    const { h, calls } = make({ a: ["closing", 15, 40], b: ["closing", 3] });
    await stopBlinds(h, ["a", "b"]);
    expect(calls).toEqual([["stop_cover", {}, ["a"]]]);
  });
  it("keeps a command that was given while the stop was on its way", async () => {
    const { h } = make({ a: ["closing", 15, 40] });
    moveBlinds(h, ["a"], 0, 1000);
    const stop = stopBlinds(h, ["a"]);
    moveBlinds(h, ["a"], 75, 1000);
    await stop;
    expect(wishes.get("a")?.goal).toBe(75);
    wishes.drop("a");
  });
  it("offers a stop only when something that moves can stop", () => {
    const { h } = make({ a: ["closing", 3], b: ["open", 15, 100], c: ["closing", 15, 40] });
    const of = (...ids: string[]) => sumUp(ids.map((id) => blindOf(h, id))).stops;
    expect([of("a", "b"), of("a", "c")]).toEqual([false, true]);
  });
  it("sends each blind what it understands", () => {
    const { h, calls } = make({
      full: ["open", 15, 100],
      simple: ["open", 3],
      slider: ["open", 4, 100],
      off: ["unavailable", 15],
    });
    moveBlinds(h, ["full", "simple", "slider", "off"], 0, 1000);
    expect(calls).toEqual([
      ["close_cover", {}, ["full", "simple"]],
      ["set_cover_position", { position: 0 }, ["slider"]],
    ]);
    for (const id of ["full", "simple", "slider"]) wishes.drop(id);
  });
  it("does not call a blind open while it is still opening", () => {
    const { h } = make({ a: ["opening", 11], b: ["unknown", 11] });
    expect(blindOf(h, "a")).toMatchObject({ pos: 0, goal: 100, moves: true });
    expect(blindOf(h, "b")).toMatchObject({ gone: false, unsure: true });
  });
});

it("knows every action that could open a door", () => {
  const does = (perform_action: string, more: object = {}) => ({ action: "perform-action", perform_action, ...more });
  const lock = { target: { entity_id: ["lock.door"] } };
  expect(opensDoor(does("lock.lock", lock), "lock.door")).toBe(false);
  expect(opensDoor({ action: "more-info" }, "lock.door")).toBe(false);
  for (const a of [
    does("lock.unlock", lock),
    does("lock.open", lock),
    does("homeassistant.turn_off", lock),
    does("script.door", { data: { entity: "lock.door" } }),
  ])
    expect(opensDoor(a, "sensor.door"), a.perform_action).toBe(true);
  expect(opensDoor({ action: "toggle" }, "lock.door")).toBe(true);
});

it("finds rooms again when devices arrive after entities", () => {
  const entities = { h: { entity_id: "sensor.h", device_id: "d" }, t: { entity_id: "sensor.t", device_id: "d" } };
  const kind = (device_class: string) => ({ state: "1", attributes: { device_class } });
  const states = { "sensor.h": kind("humidity"), "sensor.t": kind("temperature") };
  const h = { entities, states } as unknown as Hass;
  expect(findRooms(h)).toEqual([]);
  const full = { ...h, devices: { d: { area_id: "bath" } }, areas: { bath: { area_id: "bath", name: "Bath" } } };
  expect(findRooms(full)).toEqual([{ name: "Bath", humidity: "sensor.h", temperature: "sensor.t" }]);
});

describe("light", () => {
  it("puts the real sunrise at 6 and the real sunset at 20, in summer and in winter", () => {
    for (const [rise, set] of [
      [5, 21.8],
      [8.6, 16.3],
    ] as const) {
      expect(lightHour(rise, rise, set)).toBeCloseTo(6);
      expect(lightHour((rise + set) / 2, rise, set)).toBeCloseTo(13);
      expect(lightHour(set, rise, set)).toBeCloseTo(20);
      expect(light(lightHour(set + 2, rise, set)).dark).toBe(true);
    }
  });
  it("keeps text readable at every hour", () => {
    const rgb = (s: string) =>
      s
        .match(/[\d.]+/g)!
        .slice(0, 3)
        .map(Number);
    const lum = (s: string) => {
      const [r, g, b] = rgb(s).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    for (let t = 0; t < 24; t += 0.1) {
      const { vars: v } = light(t);
      for (const ink of [v.ink!, v.soft!])
        for (const under of [v.paper!, v.paperlo!, v.sk1!, v.sk2!, v.sk3!]) {
          const [a, b] = [lum(ink), lum(under)].sort((x, y) => y - x);
          expect((a! + 0.05) / (b! + 0.05), `${t.toFixed(1)}: ${ink} on ${under}`).toBeGreaterThan(4.5);
        }
    }
  });
});

it("warns below 30, from 60 and from 70 percent humidity", () => {
  expect([29.9, 30, 59.9, 60, 69.9, 70].map((h) => air(h))).toEqual(["dry", "ok", "ok", "damp", "damp", "wet"]);
});

describe("chart", () => {
  it("holds a value until the next one and leaves a gap where nothing is known", () => {
    expect(
      resample(
        [
          [20, 1],
          [60, null],
          [80, 3],
        ],
        0,
        100,
        6,
      ),
    ).toEqual([null, 1, 1, null, 3, 3]);
  });
  it("finds round limits that contain zero", () => {
    expect(scale(-1.1, 4.6)).toEqual({ min: -2, max: 6, ticks: [-2, 0, 2, 4, 6] });
    expect(scale(0, 11.4).ticks).toEqual([0, 5, 10, 15]);
  });
});

describe("agenda", () => {
  const now = new Date(2026, 5, 12, 13);
  const event = (title: string, start: Date, end: Date) => ({ title, start, end });
  it("always shows today, then only days that have something", () => {
    const days = byDay([event("bins", new Date(2026, 5, 15), new Date(2026, 5, 16))], now, 7);
    expect(days.map((d) => [d.day.getDate(), d.events.length])).toEqual([
      [12, 0],
      [15, 1],
    ]);
  });
  it("counts an event that began earlier as today, and drops one that ended before", () => {
    const days = byDay(
      [
        event("trip", new Date(2026, 5, 10), new Date(2026, 5, 14)),
        event("old", new Date(2026, 5, 11), new Date(2026, 5, 12)),
      ],
      now,
      7,
    );
    expect(days.map((d) => d.events.map((e) => e.title))).toEqual([["trip"]]);
  });
});

it("takes every distance and corner from the design system", () => {
  const bad: string[] = [];
  for (const f of readdirSync("src/css").filter((f) => f != "tokens.css"))
    for (const line of readFileSync(`src/css/${f}`, "utf8").split("\n"))
      if (/^\s*(padding|margin|gap|row-gap|column-gap|border-radius)[\w-]*:.*\d(px|rem)/.test(line))
        bad.push(`${f}: ${line.trim()}`);
  expect(bad).toEqual([]);
});
