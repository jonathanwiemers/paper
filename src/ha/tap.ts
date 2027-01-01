import { act, switches } from "./act";
import { openPane } from "./pane";
import type { Action, Hass } from "./types";
import { wishes } from "./wish";

export interface TapOptions {
  ms?: number;
  title: string;
  yes: string;
  no: string;
  /** The state to wait for. Without it, any change counts as an answer. */
  goal?: string;
}
/** Runs a tap action. Asks first when the action says so, then waits for the entity to answer. */
export function tap(from: HTMLElement, h: Hass, id: string, a: Action, o: TapOptions) {
  const phase = wishes.get(id)?.phase;
  if (phase && phase != "failed") return;
  const run = () => {
    if (!switches(a)) {
      void act(from, h, a, id);
      return;
    }
    const before = h.states[id]?.state;
    void wishes.ask(id, {
      goal: o.goal,
      ms: o.ms,
      met: (n) => (o.goal ? n.states[id]?.state === o.goal : n.states[id]?.state !== before),
      act: () => act(from, h, a, id),
    });
  };
  if (!a.confirmation) return run();
  const pane = openPane({
    title: (typeof a.confirmation == "object" && a.confirmation.text) || o.title,
    small: true,
    keys: [
      [
        o.yes,
        () => {
          pane.close();
          run();
        },
      ],
      [o.no, null],
    ],
  });
}
