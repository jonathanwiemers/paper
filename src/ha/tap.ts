import { act, names, opensDoor, switches } from "./act";
import { openPane } from "./pane";
import type { Action, Hass } from "./types";
import { wishes } from "./wish";

export interface TapOptions {
  ms?: number;
  title: string;
  yes: string;
  no: string;
  /** The state to wait for. */
  goal?: string;
  /** Wait until the entity changes, whatever the action sends. */
  change?: boolean;
}
/** Runs a tap action, then waits for an answer. Asks first when the action says so, and always before a door opens. */
export function tap(from: HTMLElement, h: Hass, id: string, a: Action, o: TapOptions) {
  const phase = wishes.get(id)?.phase;
  if (phase && phase != "failed") return;
  const run = () => {
    if (!switches(a)) {
      void act(from, h, a, id);
      return;
    }
    /* The question may have been open for a while, so the state is read now. */
    const state = (n: Hass) => `${n.states[id]?.state}|${n.states[id]?.last_changed}`;
    const before = state((from as { hass?: Hass }).hass ?? h);
    /* An action for something else says nothing about this entity. Then it is enough that it was carried out. */
    const own = o.change || a.action == "toggle" || names(a, id + '"');
    void wishes.ask(id, {
      goal: o.goal,
      ms: o.ms,
      met: (n) => (o.goal ? n.states[id]?.state === o.goal : state(n) !== before),
      enough: !o.goal && !own,
      act: () => act(from, h, a, id),
    });
  };
  if (!a.confirmation && !opensDoor(a, id)) return run();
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
