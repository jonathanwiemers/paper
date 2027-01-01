import type { Action, Hass } from "./types";

export const fire = (from: EventTarget, type: string, detail: object = {}) =>
  from.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
export const moreInfo = (from: EventTarget, entityId: string) => fire(from, "hass-more-info", { entityId });

/** Actions that switch something and are worth waiting for. */
export const switches = (a: Action) => ["toggle", "perform-action", "call-service"].includes(a.action);

export async function act(from: EventTarget, h: Hass, a: Action, entity?: string): Promise<unknown> {
  if (a.action == "toggle") return h.callService("homeassistant", "toggle", { entity_id: entity });
  if (a.action == "perform-action" || a.action == "call-service") {
    const [domain, service] = (a.perform_action ?? a.service ?? "").split(".");
    if (!domain || !service) throw new Error("perform_action needs the form domain.service");
    return h.callService(domain, service, a.data, a.target);
  }
  if (a.action == "more-info") return entity && moreInfo(from, entity);
  if (a.action == "navigate" && a.navigation_path) {
    history.pushState(null, "", a.navigation_path);
    return fire(window, "location-changed", { replace: false });
  }
  return undefined;
}
