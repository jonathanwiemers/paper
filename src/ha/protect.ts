/* Plugs that must not be switched from here. Labels of Home Assistant say which ones. */
import type { Hass } from "./types";

type Ids = string | string[] | undefined;
type Target = Partial<Record<"entity_id" | "device_id" | "area_id" | "floor_id" | "label_id", Ids>>;
const list = (v: Ids): string[] =>
  [v ?? []]
    .flat()
    .flatMap((x) => String(x).split(","))
    .map((x) => x.trim());

/** True when an entity has one of the labels, by itself, through its device or area, or as a member of a group. */
export function isProtected(h: Hass, labels: string[], id: string, seen: string[] = []): boolean | undefined {
  /* The registry arrives a moment after the states. Until then nobody knows. */
  if (!h.entities || !Object.keys(h.entities).length) return undefined;
  const e = h.entities[id];
  const d = e?.device_id ? h.devices?.[e.device_id] : undefined;
  if (e?.device_id && !d) return undefined;
  const a = h.areas?.[e?.area_id ?? d?.area_id ?? ""];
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
  const shield = (id: string) => isProtected(h, labels, id);
  const refuse = async () => {
    throw new Error("Protected, not switched");
  };
  const callService: Hass["callService"] = (domain, service, data = {}, target = {}) => {
    const d = data as Target;
    const t = target as Target;
    const wide = [d, t].some((x) => x.device_id || x.area_id || x.floor_id || x.label_id);
    const ids = [...list(d.entity_id), ...list(t.entity_id)];
    const all = ids.includes("all");
    if (wide || all) {
      const every = Object.keys(h.states).filter((id) => shield(id) !== false);
      if (all ? every.length : every.some((id) => reaches(h, d, id) || reaches(h, t, id))) return refuse();
    }
    const ok = (v: Ids) => list(v).filter((id) => shield(id) === false);
    if (ids.length && !ok(ids).length) return refuse();
    const clean = (x: Target) =>
      x.entity_id == null || ok(x.entity_id).length == list(x.entity_id).length
        ? x
        : { ...x, entity_id: ok(x.entity_id) };
    const more = clean(d);
    const to = clean(t);
    /* Scripts get entities under other names. */
    const words = JSON.stringify({ ...more, entity_id: undefined }).match(/[a-z_]+\.[a-z0-9_]+/g) ?? [];
    if (words.some((id) => h.states[id] && shield(id) !== false)) return refuse();
    return h.callService(domain, service, more, to);
  };
  const safe: Hass = { ...h, shield, callService };
  done.set(key, safe);
  return safe;
}
