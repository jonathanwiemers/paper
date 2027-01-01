import "../src/paper";
import { light } from "../src/kit/light";
import { glide } from "../src/kit/motion";
import { tab, turn, type Turned } from "../src/kit/tab";
import { sheets } from "../src/ha/style";
import type { CardConfig, Hass } from "../src/ha/types";
import { cards, create, lines, sampleHome } from "./sample";

document.adoptedStyleSheets = sheets;
const home = sampleHome();
const main = document.querySelector("main")!;
type Card = HTMLElement & { hass: Hass };
let shown: Card[] = [];
let mode = "Everyday";

/* One of each. The width is in twelfths of the page. */
const all: Record<string, CardConfig> = {
  ...cards,
  ...lines,
  blinds: cards.blinds!,
  rows: { ...lines.blinds, lines: true },
};
const list: [key: string, width: number, title: string, text: string][] = [
  ["clock", 4, "Clock", "Time, date, weather and the next days."],
  ["agenda", 4, "Agenda", "Calendars. What is over steps back."],
  ["watch", 4, "Watch", "Locks, leaks and batteries. Opening a door always asks first."],
  ["climate", 12, "Climate", "Water rises with humidity. Too dry, damp and wet each look different."],
  ["energy", 12, "Energy", "Power now, the energy of today and the last 12 hours."],
  ["budget", 6, "Budget", "A yearly amount, with a mark where today should be."],
  ["music", 6, "Music", "One player."],
  ["lamp", 3, "Lamp", "Glows as brightly as it shines."],
  ["living", 3, "Lamp without a slider", "For plugs and groups."],
  ["tile", 3, "Tile", "One state. Lit means yes."],
  ["switches", 3, "Switches", "Opens the list of lights and plugs."],
  ["blinds", 6, "Blinds", "Five heights, or pull the grip. One by one opens every single blind."],
  ["scene", 6, "Scene", "Asks what to do, then starts it."],
  ["rows", 6, "Blinds on lines", "Any card can draw lines. Pull a small window to any height."],
  ["lamps", 6, "Lamps", "One small key each. A plug with a protected label would have none."],
  ["door", 6, "Door", "Hold to open. Locking is one tap."],
  ["moments", 6, "Moments", "The dark key offers what fits the hour."],
  ["choice", 6, "Choice", "One line, two keys."],
];
/* Both switches in every state. These only show; the live ones are in the cards. */
const looks: [string, Turned][] = [
  ["Off", { on: false }],
  ["Turning on", { on: false, wait: true }],
  ["On", { on: true }],
  ["No answer", { on: false, fail: true }],
  ["Not reachable", { on: false, gone: true }],
  ["Loading", { on: false }],
];
function states() {
  const s = document.createElement("section");
  s.style.setProperty("--n", "12");
  s.innerHTML = `<h2>Switches, in every state</h2><p>They settle only when the device has answered.</p><div class="s looks" inert></div>`;
  s.lastElementChild!.append(
    ...looks.map(([name, t]) => {
      const e = document.createElement("figure");
      if (name == "Loading") e.setAttribute("aria-busy", "true");
      e.innerHTML = `${tab("press", name).s}<span class="line">${tab("window", name).s}</span><figcaption>${name}</figcaption>`;
      for (const b of e.querySelectorAll("button")) turn(b, t);
      return e;
    }),
  );
  return s;
}
function build(wait = false) {
  shown = [];
  main.replaceChildren(
    ...list.map(([key, n, title, text]) => {
      const s = document.createElement("section");
      s.style.setProperty("--n", String(n));
      s.innerHTML = `<h2>${title}</h2><p>${text}</p>`;
      const c = create(all[key]!) as Card;
      s.append(c);
      shown.push(c);
      return s;
    }),
  );
  main.append(states());
  if (!wait) for (const c of shown) c.hass = home.hass;
}
home.show((h) => {
  if (mode != "Loading") for (const c of shown) c.hass = h;
});

const tabs = document.getElementById("mode")!;
const draw = () =>
  (tabs.innerHTML = ["Everyday", "Loading", "Alarm", "Offline"]
    .map(
      (m) =>
        `<button type="button" role="tab" aria-selected="${m == mode}" class="${m == mode ? "g" : ""}">${m}</button>`,
    )
    .join(""));
tabs.onclick = (ev) => {
  const b = (ev.target as Element).closest("button");
  if (!b || b.textContent == mode) return;
  const before = mode;
  const next = b.textContent!;
  glide(tabs, () => {
    mode = next;
    draw();
  });
  if (mode == "Loading" || before == "Loading") build(mode == "Loading");
  home.set({ "binary_sensor.leak": { state: mode == "Alarm" ? "on" : "off" } }, { connected: mode != "Offline" });
};

const slider = document.querySelector<HTMLInputElement>("#t")!;
const time = () => {
  const t = Number(slider.value);
  slider.style.setProperty("--p", (t / 24) * 100 + "%");
  for (const [k, v] of Object.entries(light(t).vars)) document.documentElement.style.setProperty("--" + k, v);
  home.sun(t);
};
slider.value = matchMedia("(prefers-color-scheme: dark)").matches ? "21.5" : "9.7";
slider.oninput = time;
draw();
build();
time();
