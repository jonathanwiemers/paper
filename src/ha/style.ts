import fields from "../css/fields.css?inline";
import font from "../css/font.css?inline";
import kit from "../css/index.css?inline";
import cards from "../css/cards.css?inline";
import { lightSheet } from "./sun";

const sheet = new CSSStyleSheet();
sheet.replaceSync(kit + cards);
/** In this order: the light overrides the resting values of the tokens. */
export const sheets = [sheet, lightSheet];

/* Fonts and animated properties only work when the document itself knows them. */
if (!document.getElementById("paper-document")) {
  const s = document.createElement("style");
  s.id = "paper-document";
  s.textContent = fields + font;
  document.head.append(s);
}
