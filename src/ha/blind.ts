/* Blinds of Home Assistant. Position 100 is open. Blinds without a position only know open and closed. */
import type { BlindState } from "../kit/blind";
import { GONE, type Entity, type Hass } from "./types";
import { wishes } from "./wish";

const SET_POSITION = 4;
/** A motor rarely stops exactly where it was told to. */
const NEAR = 3;

export interface One {
  pos: number;
  goal: number;
  moves: boolean;
  sent: boolean;
  fail: boolean;
  gone: boolean;
  /** 1 up, -1 down, 0 when Home Assistant does not say. */
  way: number;
}
const position = (e: Entity) => Number(e.attributes.current_position ?? (e.state == "closed" ? 0 : 100));
const hasPosition = (e?: Entity) => !!((e?.attributes.supported_features ?? 0) & SET_POSITION);
const way = (e: Entity) => (e.state == "opening" ? 1 : e.state == "closing" ? -1 : 0);

export function blindOf(h: Hass, id: string): One {
  const e = h.states[id];
  if (!e || GONE.has(e.state)) return { pos: 0, goal: 0, moves: false, sent: false, fail: false, gone: true, way: 0 };
  const wish = wishes.get(id);
  const fail = wish?.phase == "failed";
  const pos = position(e);
  const w = way(e);
  /* Somebody else may move it. Then the goal is not known, only the direction. */
  const goal = wish && !fail ? Number(wish.goal) : w > 0 ? 100 : w < 0 ? 0 : pos;
  return { pos, goal, moves: goal != pos, sent: wish?.phase == "sent" && !w, fail, gone: false, way: w };
}

/** Several blinds as one: the slats show the average, and one silent blind is enough to say so. */
export function sumUp(list: One[]): BlindState {
  const known = list.filter((b) => !b.gone);
  const mean = (f: (b: One) => number) => (known.length ? known.reduce((s, b) => s + f(b), 0) / known.length : 0);
  const waits = known.filter((b) => b.moves);
  return {
    pos: mean((b) => b.pos),
    goal: mean((b) => b.goal),
    sent: waits.length > 0 && waits.every((b) => b.sent),
    fail: !waits.length && known.some((b) => b.fail),
  };
}

export function moveBlinds(h: Hass, ids: string[], goal: number, ms: number) {
  const ready = ids.filter((id) => h.states[id] && !GONE.has(h.states[id].state));
  /* Ends need no position, so every blind understands them. Between them, a simple blind takes the nearer end. */
  const calls = new Map<string, string[]>();
  const goals = new Map<string, number>();
  for (const id of ready) {
    const g = hasPosition(h.states[id]) ? goal : goal >= 50 ? 100 : 0;
    const service = g == 100 ? "open_cover" : g == 0 ? "close_cover" : "set_cover_position";
    goals.set(id, g);
    calls.set(service, [...(calls.get(service) ?? []), id]);
  }
  for (const [service, list] of calls) {
    const sent = h.callService("cover", service, service == "set_cover_position" ? { position: goal } : {}, {
      entity_id: list,
    });
    for (const id of list) {
      const g = goals.get(id)!;
      void wishes.ask(id, {
        goal: g,
        ms,
        met: (n) => {
          const e = n.states[id];
          return !!e && !GONE.has(e.state) && way(e) == 0 && Math.abs(position(e) - g) <= NEAR;
        },
        trace: (n) => `${n.states[id]?.state}|${n.states[id]?.attributes.current_position}`,
        act: () => sent,
      });
    }
  }
}

export function stopBlinds(h: Hass, ids: string[]) {
  for (const id of ids) wishes.drop(id);
  return h.callService("cover", "stop_cover", {}, { entity_id: ids }).catch(() => undefined);
}
