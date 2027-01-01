/* Everything an insight card can show. */
import { battery, days, level, months } from "./battery";
import { cold, contract, cost } from "./cost";
import { facts, figure, lines } from "./more";
import { clock, flow, hours, period, use } from "./now";
import { roofs, split, year } from "./sun";
import type { Kind } from "./view";

export const kinds: Record<string, Kind> = {
  flow,
  clock,
  hours,
  use,
  year,
  roofs,
  split,
  battery,
  level,
  days,
  months,
  cost,
  period,
  contract,
  cold,
  lines,
  facts,
  figure,
};
