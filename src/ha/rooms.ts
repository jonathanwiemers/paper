import { type Hass } from "./types";

export interface Room {
  name?: string;
  temperature?: string;
  humidity?: string;
}
type Place = { entity_id: string; device_id?: string | null; area_id?: string | null };

/** Rooms by area: a humidity sensor, and the temperature sensor of the same device. */
export function findRooms(h: Hass, areas?: string[], names: Record<string, string> = {}): Room[] {
  const kind = (id: string) => h.states[id]?.attributes.device_class;
  const area = (r: Place) => r.area_id ?? (r.device_id ? h.devices?.[r.device_id]?.area_id : null);
  const title = (a: string) => names[a] ?? h.areas?.[a]?.name ?? a;
  const sensors = Object.values(h.entities ?? {}).filter((r): r is Place => !!r?.entity_id.startsWith("sensor."));
  const found = new Map<string, Room>();
  for (const r of sensors) {
    const a = area(r);
    if (!a || found.has(a) || kind(r.entity_id) != "humidity") continue;
    const t = sensors.find(
      (x) => kind(x.entity_id) == "temperature" && (r.device_id ? x.device_id == r.device_id : area(x) == a),
    );
    found.set(a, { name: title(a), humidity: r.entity_id, temperature: t?.entity_id });
  }
  if (areas) return areas.map((a) => found.get(a) ?? { name: title(a) });
  return [...found.values()].sort((a, b) => a.name!.localeCompare(b.name!));
}
