import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byDay } from "../src/ha/agenda";
import { blindOf, moveBlinds, stopBlinds, sumUp } from "../src/ha/blind";
import { resample, scale } from "../src/ha/chart";
import { opensDoor } from "../src/ha/act";
import { wishes, Wishes } from "../src/ha/wish";
import { findRooms } from "../src/ha/rooms";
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
