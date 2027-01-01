/* Lines: the rows every card draws on a board with lines. Name on the left, value or key on the right. */
import { html, raw, type Raw } from "../ha/html";
import { icon } from "./icons";

export const beam = raw('<i class="beam"></i>');
/** The title of a card, with what belongs to all of it. */
export const head = (name: string, more: unknown = "") =>
  html`<div class="line head1"><b class="n">${name}</b>${more}</div>`;
/** The name of a group inside a card. */
export const sub = (name: string, more: unknown = "") =>
  html`<div class="line sub"><b class="n">${name}</b>${more}</div>`;
export const line = (c: string, inside: unknown) => html`<div class="line ${c}">${inside}</div>`;
/** Keys that belong together, joined to one. */
export const joined = (label: string, keys: Raw[], c = "") =>
  html`<span class="g sg ${c}" role="group" aria-label="${label}">${keys}</span>`;
export const ic = (name: string) => raw(icon(name));
