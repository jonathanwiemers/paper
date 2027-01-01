/* Switching lamps. Used by the lamp card and by the list of lights and plugs. */
import type { Entity, Hass } from "./types";
import { wishes } from "./wish";

export const isOn = (e?: Entity) => e?.state == "on";
export const canDim = (e?: Entity) =>
  !!e?.entity_id.startsWith("light.") &&
  ((e.attributes.supported_color_modes as string[] | undefined) ?? []).some((m) => m != "onoff" && m != "unknown");
/** Brightness in percent, 0 when off. */
export const level = (e?: Entity) =>
  isOn(e) ? Math.max(1, Math.round(((e!.attributes.brightness ?? 255) / 255) * 100)) : 0;

/** Turn on, off, or to a brightness, and wait until the lamp says so. */
export function setLamp(h: Hass, id: string, goal: boolean | number, ms?: number) {
  const on = goal !== false && goal !== 0;
  const dim = typeof goal == "number" && on;
  return wishes.ask(id, {
    goal,
    ms,
    /* A lamp that never reports its state can only be told. */
    enough: h.states[id]?.state == "unknown",
    met: (n) => {
      const e = n.states[id];
      return isOn(e) == on && !!e && e.state != "unavailable" && (!dim || Math.abs(level(e) - goal) <= 2);
    },
    act: () =>
      dim
        ? h.callService("light", "turn_on", { brightness_pct: goal }, { entity_id: id })
        : h.callService("homeassistant", on ? "turn_on" : "turn_off", {}, { entity_id: id }),
  });
}

/** What a switch for one or more lamps shows: the truth, whether the opposite was asked, and whether nobody answered. */
export function switched(h: Hass | undefined, ids: string[]) {
  const is = (id: string) => isOn(h?.states[id]);
  const silent = (id: string, goal: boolean) => {
    const w = wishes.get(id);
    return w?.phase == "failed" && !!w.goal == goal;
  };
  const on = ids.some(is);
  const wanted = ids.some((id) => {
    const w = wishes.get(id);
    return w && w.phase != "failed" ? !!w.goal : is(id);
  });
  const wait = wanted != on;
  const fail = !wait && (on ? ids.filter(is).every((id) => silent(id, false)) : ids.some((id) => silent(id, true)));
  return { on, wanted, wait, fail };
}
export type Switched = ReturnType<typeof switched>;
/** The same in a word, or nothing while there is nothing to add to on and off. */
export const switching = (s: Switched) =>
  s.fail ? "silent" : s.wait ? (s.wanted ? "turningOn" : "turningOff") : undefined;
