export interface Event {
  title: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  icon?: string;
}
export const midnight = (d: Date, add = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add);

/** Today always, then only days that have something. An event that began earlier and still runs belongs to today. */
export function byDay(events: Event[], now: Date, max: number): { day: Date; events: Event[] }[] {
  const today = midnight(now);
  const out = [{ day: today, events: [] as Event[] }];
  const coming = events
    .filter((e) => +e.end > +today)
    .sort((a, b) => +a.start - +b.start || a.title.localeCompare(b.title))
    .slice(0, max);
  for (const e of coming) {
    const d = +e.start < +today ? today : midnight(e.start);
    let g = out.find((x) => +x.day == +d);
    if (!g) out.push((g = { day: d, events: [] }));
    g.events.push(e);
  }
  return out;
}
