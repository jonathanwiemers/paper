import { expect, test, type Page } from "@playwright/test";
import type { Home } from "../../site/home";

declare const home: Home;
declare const start: () => void;

const open = async (page: Page, query = "") => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("board.html?tiles&t=12" + query);
  await expect(page.locator("paper-blind-card .win")).toBeVisible();
  return errors;
};
/** Everything a finger or an eye needs, with its place on the screen. */
const places = (page: Page) =>
  page.evaluate(() => {
    const out: Record<string, number[]> = {};
    const walk = (root: ParentNode, path: string) => {
      root.querySelectorAll<HTMLElement>("*").forEach((e, i) => {
        if (e.matches(".s,.g,.win,.index,input") && !e.matches(".pill,.cat .tap") && e.offsetWidth) {
          const r = e.getBoundingClientRect();
          out[`${path} ${i} ${e.className}`] = [r.left, r.top, r.width, r.height].map(Math.round);
        }
        if (e.shadowRoot) walk(e.shadowRoot, path + "/" + i + e.localName);
      });
    };
    walk(document, "");
    return out;
  });

test("every card renders, in both languages, without errors or sideways scrolling", async ({ page }) => {
  for (const lang of ["&lang=en", "&lang=de"]) {
    const errors = await open(page, lang);
    expect(errors).toEqual([]);
    const size = await page.evaluate(() => [
      document.documentElement.scrollWidth - innerWidth,
      document.documentElement.scrollHeight - innerHeight,
    ]);
    expect(size).toEqual([0, 0]);
  }
  await expect(page.locator("paper-lamp-card .v").first()).toHaveText("An");
});

test("no text is cut off on tablets", async ({ page }) => {
  for (const [width, height] of [
    [1366, 1024],
    [1366, 944],
    [1194, 834],
  ] as const) {
    await page.setViewportSize({ width, height });
    await open(page, "&lang=de");
    const cut = await page.evaluate(() => {
      const bad: string[] = [];
      const walk = (root: ParentNode) =>
        root.querySelectorAll<HTMLElement>("*").forEach((e) => {
          if (e.matches(".n,.v,.fig,time,.key") && e.offsetWidth && e.scrollWidth > e.clientWidth + 1)
            bad.push(`${e.className}: ${e.textContent}`);
          if (e.shadowRoot) walk(e.shadowRoot);
        });
      walk(document);
      return bad;
    });
    expect(cut, `${width} x ${height}`).toEqual([]);
  }
});

test("nothing moves when values change", async ({ page }) => {
  await open(page);
  const before = await places(page);
  await page.evaluate(() =>
    home.set({
      "sensor.bath_humidity": { state: "82" },
      "media_player.bedroom": { state: "paused" },
      "sensor.home_power": { state: "11.4" },
    }),
  );
  expect(await places(page)).toEqual(before);
});

test("cards wait with blanks, then show their values", async ({ page }) => {
  await open(page, "&wait");
  const climate = page.locator("paper-air-card .fig").first();
  await expect(climate).toBeEmpty();
  await page.evaluate(() => start());
  await expect(climate).toHaveText("21.4°");
});

test("a lamp glows only after it has answered", async ({ page }) => {
  await open(page);
  const lamp = page.locator("paper-lamp-card .lamp", { hasText: "Office" });
  await lamp.click();
  await expect(lamp.locator(".v")).toHaveText("Turning on");
  await expect(lamp).not.toHaveAttribute("data-on");
  await expect(lamp).toHaveAttribute("data-on");
  await expect(lamp.locator(".v")).toHaveText("On");
});

test("a lamp that does not answer says so and can be tried again", async ({ page }) => {
  await page.clock.install();
  await open(page);
  await page.evaluate(() => void home.deaf.add("light.office"));
  const lamp = page.locator("paper-lamp-card .lamp", { hasText: "Office" });
  await lamp.click();
  await page.clock.runFor(11_000);
  await expect(lamp.locator(".v")).toHaveText("No answer");
  await expect(lamp).not.toHaveAttribute("data-on");
  await page.evaluate(() => void home.deaf.clear());
  await lamp.click();
  await page.clock.runFor(1_000);
  await expect(lamp).toHaveAttribute("data-on");
});

test("the brightness is sent once, when the finger lets go", async ({ page }) => {
  await open(page);
  const slider = page.locator("paper-lamp-card input").first();
  const r = (await slider.boundingBox())!;
  await page.mouse.move(r.x + r.width * 0.8, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.5, r.y + r.height / 2, { steps: 5 });
  expect(await page.evaluate(() => home.calls.length)).toBe(0);
  await page.mouse.up();
  const calls = await page.evaluate(() => home.calls.map((c) => c.service));
  expect(calls).toEqual(["light.turn_on"]);
});

test("blinds of a group move, show where they are, and stop", async ({ page }) => {
  await open(page);
  const blind = page.locator("paper-blind-card");
  await blind.getByRole("tab", { name: "Cellar" }).click();
  await blind.getByRole("button", { name: "Down" }).click();
  await expect(blind.locator(".row .v")).toHaveText("Sent");
  await expect(blind.locator(".row .v")).toHaveText(/^Closing, \d+\s%$/);
  await blind.getByRole("button", { name: "Stop" }).click();
  await expect(blind.locator(".row .v")).toHaveText(/^\d+\s% open$|^Open$/);
  const calls = await page.evaluate(() => home.calls);
  expect(calls.map((c) => c.service)).toEqual(["cover.close_cover", "cover.stop_cover"]);
  expect(calls[0]!.target).toEqual({ entity_id: ["cover.laundry"] });
});

test("pulling the grip sends one position", async ({ page }) => {
  await open(page);
  const win = page.locator("paper-blind-card .win");
  const r = (await win.boundingBox())!;
  await page.mouse.move(r.x + 50, r.y + r.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(r.x + 50, r.y + r.height * 0.54, { steps: 6 });
  await expect(page.locator("paper-blind-card .row .v")).toHaveText("To 50 %");
  await page.mouse.up();
  const calls = await page.evaluate(() => home.calls);
  expect(calls.map((c) => [c.service, c.data])).toEqual([["cover.set_cover_position", { position: 50 }]]);
});

test("every single blind has up, down and a height", async ({ page }) => {
  await open(page);
  await page.locator("paper-blind-card").getByRole("button", { name: "One by one" }).click();
  const pane = page.getByRole("dialog");
  await expect(pane.locator(".cov")).toHaveCount(6);
  await pane.getByRole("button", { name: "Kitchen down" }).click();
  await expect(pane.getByRole("button", { name: "Stop Kitchen" })).toBeVisible();
  await pane.getByRole("slider", { name: "Window, height" }).fill("40");
  const calls = await page.evaluate(() => home.calls.map((c) => [c.service, c.target]));
  expect(calls).toEqual([
    ["cover.close_cover", { entity_id: ["cover.kitchen"] }],
    ["cover.set_cover_position", { entity_id: ["cover.window"] }],
  ]);
  await pane.getByRole("button", { name: "Close" }).click();
  await expect(pane).toHaveCount(0);
});

test("a door opens only after a yes", async ({ page }) => {
  await open(page);
  const key = page.locator("paper-watch-card").getByRole("button", { name: "Unlock Back door" });
  await key.click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  expect(await page.evaluate(() => home.calls.length)).toBe(0);
  await key.click();
  await page.getByRole("dialog").getByRole("button", { name: "Unlock" }).click();
  await expect(page.locator("paper-watch-card")).toContainText("Open since");
  await page.locator("paper-watch-card").getByRole("button", { name: "Lock Back door" }).click();
  await expect(page.locator("paper-watch-card")).toContainText("Locked");
});

test("a leak raises a note until it was seen", async ({ page }) => {
  await open(page);
  const note = page.getByRole("alert");
  await expect(note).toBeHidden();
  await page.evaluate(() => home.set({ "binary_sensor.leak": { state: "on" } }));
  await expect(note).toContainText("Wet, please check");
  await note.getByRole("button", { name: "Seen" }).click();
  await expect(note).toBeHidden();
  await expect(page.locator("paper-watch-card .bad")).toContainText("Wet, please check");
});

test("a scene asks for its choices, starts once, and leaves nothing behind", async ({ page }) => {
  await open(page);
  await page.locator("paper-scene-card button").click();
  const pane = page.getByRole("dialog");
  await pane.getByRole("switch", { name: "All plugs off" }).click();
  await expect(pane.getByRole("switch", { name: "All plugs off" })).toBeChecked();
  await pane.getByRole("button", { name: "Start" }).click();
  await expect(page.locator("paper-scene-card")).toContainText("Sleep well");
  expect(await page.evaluate(() => home.calls.map((c) => c.service))).toEqual([
    "homeassistant.turn_on",
    "script.turn_on",
  ]);
  await expect(page.locator("paper-board-card .wave")).toHaveCount(0);
});

test("a switch in a popup waits, says when nobody answers, and can be tried again", async ({ page }) => {
  await page.clock.install();
  await open(page);
  await alone(page, { type: "custom:paper-switches-card", entities: ["switch.tree", "switch.porch"] });
  await page.evaluate(() => void home.deaf.add("switch.tree"));
  await page.locator("#alone button").click();
  const pane = page.getByRole("dialog");
  const tree = pane.getByRole("switch", { name: "Tree" });
  const word = pane.locator(".item", { hasText: "Tree" }).locator(".v");
  await tree.click();
  await expect(tree).toHaveAttribute("data-wait");
  await expect(tree).not.toBeChecked();
  await expect(word).toHaveText("Turning on");
  await page.clock.runFor(11_000);
  await expect(word).toHaveText("No answer");
  await expect(tree).not.toHaveAttribute("data-wait");
  await page.evaluate(() => void home.deaf.clear());
  await tree.click();
  await page.clock.runFor(1_000);
  await expect(tree).toBeChecked();
  await page.evaluate(() => home.set({ "switch.porch": { state: "unavailable" } }));
  await expect(pane.getByRole("switch", { name: "Porch" })).toBeDisabled();
});

test("an open popup cannot be used without a connection", async ({ page }) => {
  await open(page);
  await page.locator("paper-scene-card button").click();
  const choice = page.getByRole("dialog").locator('.tab[aria-label="All plugs off"]');
  /* The popup unfolds. A click that is forced below would otherwise land beside it. */
  await choice.click({ trial: true });
  await page.evaluate(() => home.set({}, { connected: false }));
  await choice.click({ force: true });
  await expect(choice).not.toHaveAttribute("data-wait");
  expect(await page.evaluate(() => home.calls.length)).toBe(0);
  await page.evaluate(() => home.set({}, { connected: true }));
  await choice.click();
  await expect(choice).toBeChecked();
});

test("a second tap on a choice that waits takes it back", async ({ page }) => {
  await open(page);
  await page.evaluate(() => void home.deaf.add("input_boolean.plugs_off"));
  await page.locator("paper-scene-card button").click();
  const choice = page.getByRole("dialog").getByRole("switch", { name: "All plugs off" });
  await choice.click();
  await expect(choice).toHaveAttribute("data-wait");
  await choice.click();
  await expect(choice).not.toHaveAttribute("data-wait");
  expect(await page.evaluate(() => home.calls.map((c) => c.service))).toEqual([
    "homeassistant.turn_on",
    "homeassistant.turn_off",
  ]);
});

test("without a connection the last values stay and nothing can be switched", async ({ page }) => {
  await open(page);
  await page.evaluate(() => home.set({}, { connected: false }));
  await expect(page.locator("paper-clock-card .wx")).toContainText("No connection");
  await expect(page.locator("paper-air-card .fig").first()).toHaveText("21.4°");
  await page.locator("paper-lamp-card .lamp").first().click({ force: true });
  expect(await page.evaluate(() => home.calls.length)).toBe(0);
});

test("names are text, never markup", async ({ page }) => {
  await open(page);
  await page.evaluate(() =>
    home.set({
      "media_player.bedroom": { attributes: { friendly_name: "<img src=x>", media_title: "<b>x</b>" } },
      "lock.back_door": { attributes: { friendly_name: '"><img src=x>' } },
    }),
  );
  await expect(page.locator("paper-media-card")).toContainText("<b>x</b>");
  await expect(page.locator("paper-watch-card")).toContainText('"><img src=x>');
  await expect(page.locator("img")).toHaveCount(0);
});

test("the page shows every card once", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("");
    await expect(page.locator("main section")).toHaveCount(19);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
  for (const mode of ["Loading", "Alarm", "Offline", "Everyday"]) await page.getByRole("tab", { name: mode }).click();
  await expect(page.locator("paper-air-card .fig").first()).toHaveText("21.4°");
  expect(errors).toEqual([]);
});

/** Puts one card with its own configuration on the page, next to the board. */
const alone = (page: Page, config: object) =>
  page.evaluate((config: any) => {
    const e = document.createElement(config.type.replace("custom:", "")) as any;
    e.setConfig(config);
    e.id = "alone";
    e.style.cssText = "position:fixed;inset:20px auto auto 20px;width:320px;z-index:5";
    document.body.append(e);
    home.show((h) => (e.hass = h));
  }, config);

test("no card opens a door without asking, whatever its action is", async ({ page }) => {
  await open(page);
  const action = { action: "perform-action", perform_action: "lock.unlock", target: { entity_id: "lock.back_door" } };
  await alone(page, { type: "custom:paper-tile-card", entity: "binary_sensor.leak", tap_action: action });
  await page.locator("#alone button").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.evaluate(() => home.calls.length)).toBe(0);
});

test("an own action of a lock is only for opening", async ({ page }) => {
  await open(page);
  await page.evaluate(() => home.set({ "lock.back_door": { state: "unlocked" } }));
  const action = { action: "perform-action", perform_action: "lock.open", target: { entity_id: "lock.back_door" } };
  await alone(page, { type: "custom:paper-watch-card", rows: [{ entity: "lock.back_door", tap_action: action }] });
  await page.locator("#alone").getByRole("button", { name: "Lock Back door" }).click();
  expect(await page.evaluate(() => home.calls.map((c) => c.service))).toEqual(["lock.lock"]);
});

test("a scene says started only after Home Assistant has taken it", async ({ page }) => {
  await open(page);
  await page.evaluate(() => (home.hass.callService = () => new Promise(() => {})));
  await alone(page, { type: "custom:paper-scene-card", entity: "script.good_night" });
  await page.locator("#alone button").click();
  await expect(page.locator("#alone")).toContainText("Sent");
  await page.waitForTimeout(300);
  await expect(page.locator("#alone")).not.toContainText("Started");
});

test("the forecast comes back when the weather was not ready at first", async ({ page }) => {
  await page.clock.install();
  await open(page);
  await page.evaluate(() => {
    const real = home.hass.connection.subscribeMessage;
    let first = true;
    home.hass.connection.subscribeMessage = ((cb: any, msg: any) => {
      if (!first) return real.call(home.hass.connection, cb, msg);
      first = false;
      return Promise.reject({ code: "invalid_entity_id" });
    }) as typeof real;
  });
  const weather = await page.evaluate(() => Object.keys(home.hass.states).find((e) => e.startsWith("weather."))!);
  await alone(page, { type: "custom:paper-clock-card", weather });
  await expect(page.locator("#alone .fc")).toBeHidden();
  await page.clock.runFor(11_000);
  await expect(page.locator("#alone .fc")).toContainText("°");
});

test("a changed configuration is used at once", async ({ page }) => {
  await open(page);
  const weather = await page.evaluate(() => Object.keys(home.hass.states).find((e) => e.startsWith("weather."))!);
  await alone(page, { type: "custom:paper-clock-card" });
  await expect(page.locator("#alone .fc")).toBeHidden();
  await page.evaluate(
    (weather) => (document.querySelector("#alone") as any).setConfig({ type: "x", weather }),
    weather,
  );
  await expect(page.locator("#alone .fc")).toContainText("°");
});

test("a kiosk covers the bars, and gives them back for editing and on phones", async ({ page }) => {
  await open(page);
  /* The same places and layers as the title bar and the sidebar of Home Assistant. */
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      "afterbegin",
      `<div style="height:56px"></div>
       <div id="title" style="position:fixed;inset:0 0 auto 0;height:56px;z-index:4"></div>
       <div id="side" style="position:fixed;inset:0 auto 0 0;width:200px;z-index:6"></div>`,
    );
    document.body.style.paddingLeft = "200px";
  });
  const set = (kiosk: boolean, preview = false) =>
    page.evaluate(
      ([kiosk, preview]) => {
        const b = document.querySelector("paper-board-card") as any;
        b.setConfig({ type: "custom:paper-board-card", kiosk, columns: [{ cards: [] }] });
        b.preview = preview;
      },
      [kiosk, preview] as const,
    );
  const top = () =>
    page.evaluate(() => [
      document.elementFromPoint(600, 20)?.id || document.elementFromPoint(600, 20)?.localName,
      document.elementFromPoint(20, 400)?.id || document.elementFromPoint(20, 400)?.localName,
    ]);
  const board = ["paper-board-card", "paper-board-card"];
  await set(false);
  await expect.poll(top).toEqual(["title", "side"]);
  await set(true);
  await expect.poll(top).toEqual(board);
  const size = page.viewportSize()!;
  expect(await page.locator("paper-board-card").boundingBox()).toEqual({ x: 0, y: 0, ...size });
  await set(true, true);
  await expect.poll(top).toEqual(["title", "side"]);
  await set(true);
  await page.setViewportSize({ width: 600, height: 900 });
  await expect.poll(async () => (await top())[1]).toBe("side");
});

test("a lamp that does not know its state can still be switched", async ({ page }) => {
  await open(page);
  await page.evaluate(() => home.set({ "light.office": { state: "unknown" } }));
  const lamp = page.locator("paper-lamp-card .lamp", { hasText: "Office" });
  await expect(lamp.locator(".v")).toHaveText("Unknown");
  await lamp.click();
  await expect(lamp).toHaveAttribute("data-on");
});

test("rooms appear when their states come late, and stay when states go missing", async ({ page }) => {
  await page.clock.install();
  await open(page);
  const names = await page.evaluate(() => {
    const device = { d1: { area_id: "bath" } };
    const entities = { h: { entity_id: "sensor.bath_humidity", device_id: "d1" } };
    const more = { entities, devices: device, areas: { bath: { area_id: "bath", name: "Late bath" } } };
    const e = document.createElement("paper-air-card") as any;
    e.id = "alone";
    e.setConfig({ type: "x" });
    const states = home.hass.states;
    e.hass = { ...home.hass, ...more, states: {} };
    document.body.append(e);
    Object.assign(window, { late: (on: boolean) => (e.hass = { ...home.hass, ...more, states: on ? states : {} }) });
    return e.shadowRoot.querySelectorAll(".n").length;
  });
  expect(names).toBe(0);
  await page.evaluate(() => (window as any).late(true));
  await page.clock.runFor(6_000);
  await expect(page.locator("#alone")).toContainText("Late bath");
});

test("a brightness that is set by a tile counts as an answer", async ({ page }) => {
  await page.clock.install();
  await open(page);
  const tap_action = {
    action: "perform-action",
    perform_action: "light.turn_on",
    data: { brightness_pct: 30 },
    target: { entity_id: "light.floor" },
  };
  await alone(page, { type: "custom:paper-tile-card", entity: "light.floor", tap_action });
  await page.locator("#alone button").click();
  await page.clock.runFor(11_000);
  await expect(page.locator("#alone .v")).toHaveText("On");
});

test("the line across the energy graph shows the values of that moment, for mouse, finger and keys", async ({
  page,
}) => {
  await open(page);
  const plot = page.locator("paper-energy-card .plot");
  const tip = plot.locator(".tip");
  await expect(plot).toHaveAttribute("aria-busy", "false");
  await expect(tip).toBeHidden();
  const r = (await plot.boundingBox())!;
  const at = (part: number) => [r.x + r.width * part, r.y + r.height / 2] as const;

  await page.mouse.move(...at(0.5));
  await expect(tip.locator("b")).toHaveText(/^\d/);
  await expect(tip.locator("dd")).toHaveText([/kW/, /kW/, /kW/]);
  const line = (await plot.locator(".at").boundingBox())!;
  expect(Math.abs(line.x + line.width / 2 - at(0.5)[0])).toBeLessThan(r.width / 143);
  /* At both ends the values stay inside the graph. */
  for (const part of [0.01, 0.99]) {
    await page.mouse.move(...at(part));
    const t = (await tip.boundingBox())!;
    expect(t.x).toBeGreaterThanOrEqual(r.x - 1);
    expect(t.x + t.width).toBeLessThanOrEqual(r.x + r.width + 1);
  }
  await page.mouse.move(2, 2);
  await expect(tip).toBeHidden();

  /* A finger hides what it touches, so the values stay for a moment. */
  await page.touchscreen.tap(...at(0.3));
  await expect(tip).toBeVisible();

  await plot.focus();
  await page.keyboard.press("End");
  const now = await plot.getAttribute("aria-valuetext");
  await page.keyboard.press("ArrowLeft");
  await expect(plot).not.toHaveAttribute("aria-valuetext", now!);
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
});

test("the energy card has a graph on lines, also when it does not grow", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const old = document.querySelector("paper-energy-card") as HTMLElement & { config: object; hass: unknown };
    const find = (r: ParentNode): typeof old | null =>
      r.querySelector<typeof old>("paper-energy-card") ??
      [...r.querySelectorAll("*")].reduce<typeof old | null>((a, e) => a ?? (e.shadowRoot && find(e.shadowRoot)), null);
    const from = old ?? find(document)!;
    const e = document.createElement("paper-energy-card") as unknown as HTMLElement & {
      setConfig(c: object): void;
      hass: unknown;
    };
    e.id = "single";
    e.setConfig({ ...from.config, lines: true, grow: undefined });
    e.hass = from.hass;
    document.body.append(e);
  });
  await expect.poll(async () => (await page.locator("#single .plot").boundingBox())?.height).toBeGreaterThan(200);
});
