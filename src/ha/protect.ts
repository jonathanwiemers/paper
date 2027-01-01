/* Plugs that must not be switched from here. Labels of Home Assistant say which ones. */
import { free, type Action, type Hass } from "./types";

type Ids = string | string[] | undefined;
type Target = Partial<Record<"entity_id" | "device_id" | "area_id" | "floor_id" | "label_id", Ids>>;
const list = (v: Ids): string[] =>
  [v ?? []]
    .flat()
    .flatMap((x) => String(x).split(","))
    .map((x) => x.trim().toLowerCase());
/** Entities named anywhere in a text. Home Assistant does not care about upper case. */
const ENTITY = /[a-z_]+\.[a-z0-9_]+/gi;

/** True when an entity has one of the labels, by itself, through its device or area, or as a member of a group. */
export function isProtected(h: Hass, labels: string[], id: string, seen: string[] = []): boolean | undefined {
  /* The registry arrives a moment after the states. Until then nobody knows. */
  if (!h.entities || !Object.keys(h.entities).length) return undefined;
  const e = h.entities[id];
  const d = e?.device_id ? h.devices?.[e.device_id] : undefined;
  if (e?.device_id && !d) return undefined;
  const area = e?.area_id ?? d?.area_id;
  const a = area ? h.areas?.[area] : undefined;
  if (area && !a) return undefined;
  if ([e, d, a].some((x) => x?.labels?.some((l) => labels.includes(l)))) return true;
  const members = h.states[id]?.attributes.entity_id;
  if (!Array.isArray(members) || seen.includes(id)) return false;
  const all = members.map((m) => isProtected(h, labels, String(m), [...seen, id]));
  return all.includes(true) || (all.includes(undefined) ? undefined : false);
}

/** True when a target would reach an entity without naming it. */
function reaches(h: Hass, t: Target, id: string): boolean {
  const e = h.entities?.[id];
  const d = e?.device_id ? h.devices?.[e.device_id] : undefined;
  const area = e?.area_id ?? d?.area_id ?? "";
  const a = h.areas?.[area];
  return (
    list(t.device_id).includes(e?.device_id ?? "-") ||
    list(t.area_id).includes(area || "-") ||
    list(t.floor_id).includes(a?.floor_id ?? "-") ||
    list(t.label_id).some((l) => [e, d, a].some((x) => x?.labels?.includes(l)))
  );
}

/** A target that reaches more than it names. */
const WIDE = /"(area|device|floor|label)_id"|"all"/;
/** True when a command names a room, a device or everything, and that holds something protected. */
function hits(h: Hass, domain: string, ...targets: Target[]): boolean {
  const all = targets.some((t) => list(t.entity_id).includes("all"));
  if (!all && !targets.some((t) => t.device_id || t.area_id || t.floor_id || t.label_id)) return false;
  /* light.turn_off for a room does not reach its plugs. An integration has no entities of its own name, and may reach any. */
  const ids = Object.keys(h.states);
  const own = ids.filter((id) => id.startsWith(domain + "."));
  return (domain == "homeassistant" || !own.length ? ids : own).some((id) => {
    const s = h.shield!(id);
    return s === undefined || (s && (all || targets.some((t) => reaches(h, t, id))));
  });
}

const known = new WeakMap<Hass, Map<string, Hass>>();
/** The same home, but commands leave protected entities out, and those that name nothing else are refused. */
export function protect(h: Hass, labels: string[] | undefined): Hass;
export function protect(h: Hass | undefined, labels: string[] | undefined): Hass | undefined;
export function protect(h: Hass | undefined, labels: string[] | undefined) {
  if (!h || !labels?.length) return h;
  const key = labels.join();
  const done = known.get(h) ?? known.set(h, new Map()).get(h)!;
  const old = done.get(key);
  if (old) return old;
  const shield = (id: string) => isProtected(h, labels, id.toLowerCase());
  const isNamed = (x: unknown) =>
    (JSON.stringify(x ?? "").match(ENTITY) ?? []).some((id) => h.states[id.toLowerCase()] && shield(id) !== false);
  const refuse = async (): Promise<never> => {
    throw new Error("Protected, not switched");
  };
  const callService = (domain: string, service: string, data: object = {}, target: object = {}, ...rest: unknown[]) => {
    const d = data as Target;
    const t = target as Target;
    const ids = [...list(d.entity_id), ...list(t.entity_id)];
    if (hits({ ...h, shield }, domain, d, t)) return refuse();
    const ok = (v: Ids) =>
      list(v).filter((id) => id == "all" || ((h.states[id] || h.entities?.[id]) && shield(id) === false));
    if (ids.length && !ok(ids).length) return refuse();
    const clean = (x: Target) =>
      x.entity_id == null || ok(x.entity_id).length == list(x.entity_id).length
        ? x
        : { ...x, entity_id: ok(x.entity_id) };
    const more = clean(d);
    /* Scripts get entities under other names. */
    if (isNamed({ ...more, entity_id: undefined })) return refuse();
    return (h.callService as (...a: unknown[]) => Promise<unknown>)(domain, service, more, clean(t), ...rest);
  };
  /* The other ways to act. They are not taken apart: what names a protected entity, or a whole area, is refused. */
  const acts = /^(call_service|execute_script|fire_event)$/;
  const bad = (msg: unknown) => isNamed(msg) || WIDE.test(JSON.stringify(msg));
  const stops = (msg: object) => acts.test((msg as { type?: string }).type ?? "") && bad(msg);
  /* A template only reads. */
  const barred = (method: string, path: string, body: unknown) =>
    method.toUpperCase() != "GET" &&
    !/^\/?(api\/)?template$/.test(path) &&
    (isNamed([path, body]) || WIDE.test(typeof body == "string" ? body : JSON.stringify(body ?? "")));
  const callWS: Hass["callWS"] = (msg) => (stops(msg) ? refuse() : h.callWS(msg));
  const sendWS = (msg: object) => void (stops(msg) || h.sendWS?.(msg));
  const callApi = <T>(method: string, path: string, ...rest: unknown[]) =>
    barred(method, path, rest) ? refuse() : (h.callApi as (...a: unknown[]) => Promise<T>)(method, path, ...rest);
  const callApiRaw = (method: string, path: string, ...rest: unknown[]) =>
    barred(method, path, rest) ? refuse() : h.callApiRaw!(method, path, ...rest);
  const fetchWithAuth = (path: string, init?: RequestInit) =>
    barred(init?.method ?? "GET", path, init?.body) ? refuse() : h.fetchWithAuth!(path, init);
  const safe: Hass = {
    ...h,
    shield,
    callService,
    callWS,
    callApi,
    ...(h.sendWS && { sendWS }),
    ...(h.callApiRaw && { callApiRaw }),
    ...(h.fetchWithAuth && { fetchWithAuth }),
  };
  done.set(key, safe);
  return safe;
}

/** Home Assistant itself answers these with a dialog or an action, and knows nothing of protection. */
export function guard(box: HTMLElement, home: () => Hass | undefined) {
  const block = (e: Event) => {
    const h = home();
    if (h?.shield && !allowed(h, e.type, (e as CustomEvent).detail)) e.stopImmediatePropagation();
  };
  for (const t of ["hass-action", "hass-more-info"]) box.addEventListener(t, block);
}
/** Only the action that runs counts, not what else its card could do. */
export function allowed(h: Hass, type: string, detail: unknown): boolean {
  const names = (x: unknown) =>
    (JSON.stringify(x ?? "").match(ENTITY) ?? [])
      .map((id) => id.toLowerCase())
      .some((id) => h.states[id] && !free(h, id));
  const d = detail as { action?: string; config?: Record<string, unknown> } | undefined;
  if (type != "hass-action" || !d?.config || !d.action) return !names(detail);
  const a = d.config[d.action + "_action"] as (Action & Target) | undefined;
  if (["navigate", "url", "none"].includes(a?.action ?? "")) return true;
  if (names([d.config.entity, d.config.entity_id, d.config.camera_image, a])) return false;
  const service = a?.perform_action ?? a?.service;
  return !service || !hits(h, service.split(".")[0]!, a!.data ?? {}, a!.service_data ?? {}, a!.target ?? {});
}
/** A list that is not understood must never mean that nothing is protected. */
export function checkLabels(labels: unknown, card: string) {
  if (labels != null && !(Array.isArray(labels) && labels.every((l) => l && typeof l == "string")))
    throw new Error(`protect in ${card} must be a list of label ids`);
}
