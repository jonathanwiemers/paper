/* A view is what one insight card shows. The card brings the sheet, the light, the numbers and the size. */
import type { Raw } from "../ha/html";
import type { Hass } from "../ha/types";
import type { ProbeOptions } from "../kit/probe";
import type { Say, Word } from "../kit/words";
import type { Source } from "./data";

export interface Named {
  entity: string;
  name?: string;
  /** Other words for states. */
  text?: Record<string, string>;
  /** More sensors that say the same when all is well. The first one that says something else is shown. */
  also?: string[];
}
export interface InsightConfig {
  show: string;
  source?: Source;
  name?: string;
  entities?: (string | Named)[];
  /** How many plugs are listed by name. */
  max?: number;
  /** Temperature outside. */
  outside?: string;
  contract?: {
    used: string;
    max: string | number;
    target?: string;
    forecast?: string;
    /** Month and day of its first day. */
    start: string;
    /** How the use spreads over January to December. */
    weights?: number[] | { entity: string; attribute: string };
  };
  /** Which number a figure shows. */
  value?: string;
  entity?: string;
  digits?: number;
  note?: string;
}
/** What a view knows of its card. Everything is read when it is used, so it is always current. */
export interface Frame {
  readonly box: HTMLElement;
  readonly hass: Hass;
  readonly config: InsightConfig;
  readonly source: Source;
  readonly say: Say;
  readonly lang: string;
  /** True on a dashboard with pages, where the frame already says how much the home uses. */
  readonly paged: boolean;
  /** The graph and its size, or null while it has none. */
  plot(): { svg: SVGSVGElement; w: number; h: number } | null;
  /** Says that there is nothing to draw. */
  none(): void;
  $<T extends HTMLElement = HTMLElement>(s: string): T;
  /** Draws again. */
  redraw(): void;
  /** Loads again. */
  reload(): void;
  /** Goes to the page about a thing, or opens the details of its sensor. */
  door(to: Door): void;
}
export const DOORS = ["solar", "grid", "battery"] as const;
export type Door = (typeof DOORS)[number];
export interface View {
  /** Instead of the name of the kind. */
  title?: () => string;
  /** The view draws the whole sheet, without a title line. */
  bare?: boolean;
  /** Beside the title. */
  more?: () => Raw | string;
  /** Without this it is one graph. */
  body?: () => Raw;
  uses(): (string | undefined)[];
  load?(fresh: boolean): Promise<void>;
  /** True when Home Assistant has no numbers for this. Then the card says so instead of showing zeros. */
  empty?(): boolean;
  draw(): void;
  probe?: { label: Word; on?: string } & ProbeOptions;
  ready?(): void;
  start?(): void;
  stop?(): void;
}
export interface Kind {
  title: Word;
  /** Columns of six, and rows of three lines. */
  size: [columns: number, rows: number];
  /** Names what the configuration lacks. */
  lacks?(c: InsightConfig, s: Source): string | false | undefined;
  make(f: Frame): View;
}
export const named = (e: string | Named): Named => (typeof e == "string" ? { entity: e } : e);
/** A card on pages gets its source from the frame, and may not have it yet when it is checked. */
export const wants = (s: Source, ...k: (keyof Source)[]) => {
  const not = k.filter((x) => s[x] == null);
  return not.length ? `source with ${not.join(" and ")}` : undefined;
};
