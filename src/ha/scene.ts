/* Starting a script, a scene, an automation or a button. */
import type { Hass } from "./types";
import { wishes } from "./wish";

export function startScene(h: Hass, id: string) {
  const domain = id.split(".")[0]!;
  const service =
    domain == "button" || domain == "input_button" ? "press" : domain == "automation" ? "trigger" : "turn_on";
  /* An automation answers only when it is through, but shows at once that it was triggered. */
  const sign = (n: Hass) => `${n.states[id]?.state}|${n.states[id]?.attributes.last_triggered}`;
  const was = sign(h);
  return wishes.ask(id, {
    goal: "start",
    enough: true,
    met: (n) => sign(n) != was,
    act: () => h.callService(domain, service, {}, { entity_id: id }),
  });
}
