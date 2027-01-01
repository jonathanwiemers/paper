import { describe, expect, it } from "vitest";
import type { Hass } from "../src/ha/types";
import { complete, fit, kilo, own, planOf, powerNow, sum, toLedger, yearStart, type Source } from "../src/energy/data";
import { digits, step, upTo } from "../src/energy/draw";
import { dayHours } from "../src/energy/span";

const H = 36e5;
const day = +new Date(2027, 0, 1);
const meters: Source = {
  home_energy: "load",
  solar_energy: "pv",
  import_energy: "buy",
  export_energy: "out",
};
const home = (v: Record<string, number | string>, unit = "kWh") =>
  ({
    states: Object.fromEntries(
      Object.entries(v).map(([k, s]) => [k, { state: String(s), attributes: { unit_of_measurement: unit } }]),
    ),
  }) as unknown as Hass;
const hour = (n: number, change: number, state: number) => ({
  start: day + n * H,
  end: day + (n + 1) * H,
  change,
  state,
});

describe("numbers of today", () => {
  const stats = { buy: [hour(8, 1, 101), hour(9, 2, 103)], load: [hour(8, 1, 201), hour(9, 3, 204)] };
  const l = toLedger(meters, stats, "hour");

  it("adds what the meters counted since the last full hour", () => {
    const r = complete(l, meters, home({ buy: 103.5, load: 205 }), day + 10.5 * H);
    expect(r.map((x) => x.buy)).toEqual([1, 2, 0.5]);
    expect(r.at(-1)).toMatchObject({ start: day + 10 * H, load: 1 });
  });
  it("counts it to the hour before while that one has no statistics yet", () => {
    const r = complete(
      toLedger(meters, { buy: [hour(8, 1, 101)] }, "hour"),
      meters,
      home({ buy: 103 }),
      day + 10.01 * H,
    );
    expect(r.at(-1)).toMatchObject({ start: day + 9 * H, buy: 2 });
  });
  it("does not carry the last hour of a day over midnight", () => {
    const late = toLedger(meters, { buy: [hour(22, 1, 101)] }, "hour");
    const r = complete(late, meters, home({ buy: 102 }), day + 24.01 * H);
    expect(r.at(-1)!.start).toBe(day + 23 * H);
  });
  it("adds nothing when a meter was reset or is gone", () => {
    for (const buy of [0.2, "unavailable"])
      expect(sum(complete(l, meters, home({ buy, load: 204 }), day + 10.5 * H)).buy).toBe(3);
  });
  it("reads meters in other units", () => {
    expect(kilo(home({ buy: 0.1035 }, "MWh"), "buy")).toBeCloseTo(103.5);
  });
  it("works out the use of a home that has no meter for it", () => {
    const s = { ...meters, home_energy: undefined };
    const r = complete(
      toLedger(s, { pv: [hour(8, 5, 5)], buy: [hour(8, 1, 1)], out: [hour(8, 2, 2)] }, "hour"),
      s,
      undefined,
      day + 9 * H,
    );
    expect(r[0]!.load).toBe(4);
  });
  it("credits a meter that was silent at night to the hour it speaks again", () => {
    const night = toLedger(meters, { pv: [hour(-4, 1, 50)] }, "hour");
    const r = complete(night, meters, home({ pv: 51 }), day + 7.9 * H);
    expect(r.at(-1)).toMatchObject({ start: day + 7 * H, pv: 1 });
  });
  it("works out the use when the meter of the home has no statistics", () => {
    const r = complete(toLedger(meters, { buy: [hour(8, 2, 2)] }, "hour"), meters, undefined, day + 9 * H);
    expect(r[0]!.load).toBe(2);
  });
  it("finds the days of a home in another time zone", () => {
    for (const shift of [-6, 7]) {
      const l = toLedger(meters, { buy: [{ start: day + shift * H, change: 4, state: 4 }] }, "day");
      expect(l.rows[0]!.start).toBe(day);
    }
  });
  it("counts both hours when the clock goes back", () => {
    const zone = process.env.TZ;
    process.env.TZ = "Europe/Berlin";
    try {
      const d = new Date(2026, 9, 25);
      const rows = toLedger(
        meters,
        { buy: Array.from({ length: 25 }, (_, i) => ({ start: +d + i * H, change: 1, state: i })) },
        "hour",
      ).rows;
      const l = dayHours(rows, d);
      expect(sum(l).buy).toBe(25);
      expect(l[2]!.buy).toBe(2);
    } finally {
      if (zone == null) delete process.env.TZ;
      else process.env.TZ = zone;
    }
  });
  it("leaves a home without statistics empty", () => {
    expect(complete(toLedger(meters, {}, "hour"), meters, home({ buy: 103, load: 200 }), day + 10 * H)).toEqual([]);
  });
});

describe("power now", () => {
  it("follows the signs of the sensors", () => {
    const s = { home: "h", battery: "b", grid: "g", battery_charging: "negative", grid_import: "negative" } as const;
    expect(powerNow(home({ h: 2, b: -1, g: 3 }, "kW"), s)).toEqual({ pv: 0, out: 3, buy: 0, load: 2, ch: 1, dis: 0 });
  });
  it("takes what is missing from the grid when that has no sensor", () => {
    expect(powerNow(home({ h: 2, s: 0.5 }, "kW"), { home: "h", solar: "s" })).toMatchObject({ buy: 1.5, out: 0 });
  });
  it("is unknown while the sensors are", () => {
    expect(powerNow(home({ h: "unavailable" }), { home: "h" })).toBeNull();
  });
});

it("the own share stays between 0 and 100", () => {
  const f = { pv: 0, out: 0, ch: 0, dis: 0 };
  expect([own({ ...f, load: 10, buy: 2.5 }), own({ ...f, load: 10, buy: 12 }), own({ ...f, load: 0, buy: 0 })]).toEqual(
    [75, 0, 0],
  );
});

describe("contract year", () => {
  it("starts on its day, last year if that is still to come", () => {
    expect(yearStart("11-04", new Date(2027, 0, 1))).toEqual(new Date(2026, 10, 4));
    expect(yearStart("11-04", new Date(2027, 10, 4))).toEqual(new Date(2027, 10, 4));
  });
  it("plans more for months with more weight and ends at its maximum", () => {
    const w = [10, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
    const p = planOf(new Date(2027, 0, 1), 3650, w);
    expect(p).toHaveLength(366);
    expect(p.at(-1)).toBeCloseTo(3650);
    expect(p[31]!).toBeCloseTo((3650 * 10) / 21);
  });
});

it("finds how much more a colder day needs, and nothing in too few days", () => {
  const p = [0, 2, 4, 6, 8].map((t) => [t, 30 - 1.5 * t] as [number, number]);
  expect(fit(p)).toEqual({ a: 30, b: -1.5 });
  expect(fit(p.slice(0, 4))).toBeNull();
});

it("puts round numbers on an axis, with the digits they need", () => {
  expect(upTo(0.97, step(0.97))).toEqual([0.25, 0.5, 0.75]);
  expect([digits(0.25), digits(0.5), digits(20)]).toEqual([2, 1, 0]);
});
