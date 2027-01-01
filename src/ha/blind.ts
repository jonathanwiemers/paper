/* Blinds of Home Assistant. Position 100 is open. Blinds without a position only know open and closed. */
import type { BlindState } from "../kit/blind";
import { away, free, type Entity, type Hass } from "./types";
import { wishes } from "./wish";

const OPEN = 1;
const CLOSE = 2;
const SET_POSITION = 4;
const STOP = 8;
/** A motor rarely stops exactly where it was told to. */
export const NEAR = 3;
/** A command can get lost on its way by radio. */
const AGAIN = [5_000, 15_000];

export interface One {
  pos: number;
  goal: number;
  moves: boolean;
  sent: boolean;
  fail: boolean;
  gone: boolean;
  /** 1 up, -1 down, 0 when Home Assistant does not say. */
  way: number;
  /** The position is a number, not only open or closed. */
  exact: boolean;
  /** Nobody knows where it is. It can still be moved. */
  unsure: boolean;
  stops: boolean;
}
const way = (e: Entity) => (e.state == "opening" ? 1 : e.state == "closing" ? -1 : 0);
const exact = (e: Entity) => e.attributes.current_position != null;
const unsure = (e: Entity) => !exact(e) && e.state == "unknown";
/* Without a position, a blind that opens was closed, and the other way round. */
const position = (e: Entity) =>
  exact(e)
    ? Number(e.attributes.current_position)
    : unsure(e)
      ? 50
      : e.state == "closed" || e.state == "opening"
        ? 0
        : 100;
const has = (e: Entity | undefined, bit: number) => !!((e?.attributes.supported_features ?? 0) & bit);

export function blindOf(h: Hass, id: string): One {
  const e = h.states[id];
  const none = { pos: 0, goal: 0, moves: false, sent: false, fail: false, way: 0, exact: false, unsure: false };
  if (!e || away(e)) return { ...none, gone: true, stops: false };
  const wish = wishes.get(id);
  const w = way(e);
  /* A blind that moves has answered, even if it says nothing more for a while. */
  const fail = wish?.phase == "failed" && !w;
  const pos = position(e);
  /* Somebody else may move it. Then the goal is not known, only the direction. */
  const goal = wish && wish.phase != "failed" ? Number(wish.goal) : w > 0 ? 100 : w < 0 ? 0 : pos;
  return {
    pos,
    goal,
    moves: goal != pos,
    sent: wish?.phase == "sent" && !w,
    fail,
    gone: false,
    way: w,
    exact: exact(e),
    unsure: unsure(e),
    stops: has(e, STOP),
  };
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
    stops: !waits.length || waits.some((b) => b.stops),
    rough: known.some((b) => !b.exact),
    unsure: known.length > 0 && known.every((b) => b.unsure),
  };
}

/** Where a blind ends up. Without a position it takes the nearer end. */
export const reach = (e: Entity | undefined, goal: number) => (has(e, SET_POSITION) ? goal : goal >= 50 ? 100 : 0);
export function moveBlinds(h: Hass, ids: string[], goal: number, ms: number) {
  const ready = ids.filter((id) => free(h, id) && !away(h.states[id]));
  /* Ends need no position, so every blind understands them. Between them, a simple blind takes the nearer end. */
  const calls = new Map<string, string[]>();
  const goals = new Map<string, number>();
  for (const id of ready) {
    const e = h.states[id];
    const g = reach(e, goal);
    const end = g == 100 ? "open_cover" : g == 0 ? "close_cover" : "";
    const only = has(e, SET_POSITION) && !has(e, g ? OPEN : CLOSE);
    const service = end && !only ? end : "set_cover_position";
    goals.set(id, g);
    calls.set(service, [...(calls.get(service) ?? []), id]);
  }
  for (const [service, list] of calls) {
    const send = (entity_id: string[]) =>
      h.callService("cover", service, service == "set_cover_position" ? { position: goal } : {}, { entity_id });
    const sent = send(list);
    for (const id of list) {
      const g = goals.get(id)!;
      const before = h.states[id]!.last_updated;
      void wishes.ask(id, {
        goal: g,
        ms,
        met: (n) => {
          const e = n.states[id];
          return !!e && !away(e) && !unsure(e) && way(e) == 0 && Math.abs(position(e) - g) <= NEAR;
        },
        trace: (n) => `${n.states[id]?.state}|${n.states[id]?.attributes.current_position}`,
        busy: (n) => !!n.states[id] && way(n.states[id]) != 0,
        enough: unsure(h.states[id]!),
        act: () => sent,
        again: { after: AGAIN, quiet: (n) => n.states[id]?.last_updated === before, act: () => send([id]) },
      });
    }
  }
}

/** One blind that cannot stop would make Home Assistant refuse the command for all of them. */
export async function stopBlinds(h: Hass, ids: string[]) {
  const list = ids.filter((id) => free(h, id) && !away(h.states[id]) && has(h.states[id], STOP));
  if (!list.length) return;
  /* At once: the stop may take a moment, and no repeat may come after it. */
  list.forEach((id) => wishes.hush(id));
  const old = new Map(list.map((id) => [id, wishes.get(id)]));
  try {
    await h.callService("cover", "stop_cover", {}, { entity_id: list });
  } catch {
    return; /* They still move, and the card keeps showing that. */
  }
  /* A new command may have been given in the meantime. */
  for (const id of list) if (wishes.get(id) === old.get(id)) wishes.drop(id);
}
