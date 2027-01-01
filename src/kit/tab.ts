/* Tab: the switch. It settles when the device has answered, never before. */
import { html, type Raw } from "../ha/html";

export interface Turned {
  on: boolean;
  /** The opposite was asked and nobody has answered yet. */
  wait?: boolean;
  /** Nobody answered. */
  fail?: boolean;
  /** Cannot be reached. */
  gone?: boolean;
  /** Must not be used right now, for another reason. */
  locked?: boolean;
}
/** Window for a group between lamp keys, press where no other glass lies near. */
export const tab = (kind: "press" | "window", name: string, more: Raw | "" = "") =>
  html`<button type="button" class="tab ${kind}" role="switch" aria-checked="false" aria-label="${name}" ${more}>
    <i class="light"></i><i class="mark"></i>
  </button>`;

export function turn(b: HTMLButtonElement, { on, wait = false, fail = false, gone = false, locked = false }: Turned) {
  b.setAttribute("aria-checked", String(on));
  b.toggleAttribute("data-wait", wait && !gone);
  b.toggleAttribute("data-fail", fail && !gone);
  b.classList.toggle("gone", gone);
  b.disabled = gone || locked;
}
