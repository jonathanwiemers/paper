import "../src/paper";
import type { Hass } from "../src/ha/types";
import { power } from "./home";
import { board, create, sampleHome, tiles } from "./sample";

/* ?t=21 sets the light, ?lang=de the language, ?tiles shows the board made of tiles, ?wait keeps the cards waiting for their first values. */
const q = new URLSearchParams(location.search);
const home = sampleHome(q.get("lang") ?? "en");
if (q.has("t")) home.sun(Number(q.get("t")));
const e = create(q.has("tiles") ? tiles : board) as HTMLElement & { hass: Hass };
document.body.append(e);
if (!q.has("wait")) home.show((h) => (e.hass = h));
Object.assign(window, { home, power, start: () => home.show((h) => (e.hass = h)) });
