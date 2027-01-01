/* The small part of Home Assistant that Paper uses. */
export interface Entity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
  last_changed: string;
  last_updated: string;
}
export interface Place {
  entity_id: string;
  device_id?: string | null;
  area_id?: string | null;
  labels?: string[];
}
export interface Hass {
  states: Record<string, Entity | undefined>;
  connected: boolean;
  language?: string;
  locale?: { language?: string; time_format?: string };
  config?: { currency?: string };
  entities?: Record<string, Place | undefined>;
  devices?: Record<string, { area_id?: string | null; labels?: string[] } | undefined>;
  areas?: Record<string, { area_id: string; name: string; floor_id?: string | null; labels?: string[] } | undefined>;
  /** The state in the language of the person. */
  formatEntityState?(e: Entity): string;
  /** Set by protect(): true when an entity must not be switched, undefined while nobody knows. */
  shield?(id: string): boolean | undefined;
  callService(domain: string, service: string, data?: object, target?: object): Promise<unknown>;
  callApi<T>(method: string, path: string): Promise<T>;
  callWS<T>(msg: object): Promise<T>;
  sendWS?(msg: object): void;
  callApiRaw?(method: string, path: string, ...rest: unknown[]): Promise<Response>;
  fetchWithAuth?(path: string, init?: RequestInit): Promise<Response>;
  connection: { subscribeMessage<T>(cb: (msg: T) => void, msg: object): Promise<() => void> };
}
export interface Action {
  action: string;
  perform_action?: string;
  service?: string;
  data?: object;
  service_data?: object;
  target?: object;
  navigation_path?: string;
  confirmation?: boolean | { text?: string };
}
export interface CardConfig {
  type: string;
  [k: string]: unknown;
}
export const GONE = new Set(["unavailable", "unknown"]);
/** May be switched from here. */
export const free = (h: Hass | undefined, id: string) => !h?.shield || h.shield(id) === false;
/** Cannot be reached. An unknown state is different: the device may still listen. */
export const away = (e?: Entity) => !e || e.state == "unavailable";
export const num = (e: Entity | undefined): number | null => {
  const v = e && !GONE.has(e.state) ? Number(e.state) : NaN;
  return Number.isFinite(v) ? v : null;
};
