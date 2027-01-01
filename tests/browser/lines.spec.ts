import { expect, test, type Locator, type Page } from "@playwright/test";
import type { Home } from "../../site/home";

declare const home: Home;

const open = async (page: Page, query = "") => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("board.html?t=12" + query);
  await expect(page.locator("paper-lamps-card .count")).toHaveText(/\d/);
  return errors;
};
const calls = (page: Page) => page.evaluate(() => home.calls.map((c) => [c.service, c.target]));
const services = async (page: Page) => (await calls(page)).map((c) => c[0]);
const middle = async (l: Locator) => {
  const r = (await l.boundingBox())!;
  return [r.x + r.width / 2, r.y + r.height / 2] as const;
};
const blind = (page: Page, name: string) => page.locator("paper-blind-card .line[data-id]", { hasText: name });

test("every row of every column stands on the same lines", async ({ page }) => {
  for (const lang of ["&lang=en", "&lang=de"]) {
    expect(await open(page, lang)).toEqual([]);
    const off = await page.evaluate(() => {
      const bad: string[] = [];
      const board = document.querySelector("paper-board-card")!.shadowRoot!;
      const columns = [...board.querySelectorAll("section")];
      for (const c of columns)
        for (const card of c.children)
          for (const e of card.shadowRoot!.querySelectorAll(".line,.twice,.three,.door")) {
            const top = e.getBoundingClientRect().top - 28;
            if (Math.abs(top / 44 - Math.round(top / 44)) > 0.02) bad.push(`${card.localName} ${e.className} ${top}`);
          }
      return bad;
    });
    expect(off).toEqual([]);
  }
});

test("no text is cut off and nothing leaves its sheet, on tablets", async ({ page }) => {
  for (const [width, height] of [
    [1366, 1024],
    [1366, 1000],
    [1194, 834],
  ] as const) {
    await page.setViewportSize({ width, height });
    await open(page, "&lang=de");
    const bad = await page.evaluate(() => {
      const bad: string[] = [];
      const board = document.querySelector("paper-board-card")!.shadowRoot!;
      for (const c of board.querySelectorAll("section")) {
        const end = c.getBoundingClientRect().bottom;
        for (const card of c.children) {
          if (card.getBoundingClientRect().bottom > end + 1) bad.push("too long: " + card.localName);
          for (const e of card.shadowRoot!.querySelectorAll<HTMLElement>(".n,.v,.fig,.k > span,time"))
            /* A long event may end in dots. */
            if (e.offsetWidth && !e.closest(".ev") && e.scrollWidth > e.clientWidth + 1)
              bad.push(`${card.localName}: ${e.textContent}`);
        }
      }
      return bad;
    });
    expect(bad, `${width} x ${height}`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
  }
});

test("keys look small and are felt a finger high, without getting in each other's way", async ({ page }) => {
  await open(page);
  const bad = await page.evaluate(() => {
    const bad: string[] = [];
    const board = document.querySelector("paper-board-card")!.shadowRoot!;
    for (const card of board.querySelectorAll("section > *"))
      for (const e of card.shadowRoot!.querySelectorAll<HTMLElement>(".k,.sg button,.tab")) {
        if (!e.offsetWidth) continue;
        const r = e.getBoundingClientRect();
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        const name = `${card.localName} ${e.getAttribute("aria-label") ?? e.textContent?.trim()}`;
        const hit = (dx: number, dy: number) =>
          (card.shadowRoot!.elementFromPoint(x + dx, y + dy) as Element | null)?.closest("button");
        for (const dy of [-21, 0, 21])
          for (const dx of [-17, 17]) if (hit(dx, dy) != e) bad.push(`${name} at ${dx}, ${dy}`);
      }
    return bad;
  });
  expect(bad).toEqual([]);
});

test("a blind is opened, stopped and sent to its favourite height in its own line", async ({ page }) => {
  await open(page);
  const row = blind(page, "Kitchen");
  await row.getByRole("button", { name: "Kitchen down" }).click();
  await expect(row.locator(".v")).toHaveText("Sent");
  await row.getByRole("button", { name: "Stop Kitchen" }).click();
  await row.getByRole("button", { name: "Kitchen to 70" }).click();
  expect(await calls(page)).toEqual([
    ["cover.close_cover", { entity_id: ["cover.kitchen"] }],
    ["cover.stop_cover", { entity_id: ["cover.kitchen"] }],
    ["cover.set_cover_position", { entity_id: ["cover.kitchen"] }],
  ]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a small window is pulled to any height and sent once", async ({ page }) => {
  await open(page);
  const row = blind(page, "Kitchen");
  const [x, y] = await middle(row.locator(".look"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 30, { steps: 4 });
  await page.mouse.move(x, y + 60, { steps: 4 });
  await expect(row.locator(".v")).toHaveText("To 50 %");
  expect(await services(page)).toEqual([]);
  await page.mouse.up();
  expect(await page.evaluate(() => home.calls.map((c) => c.data))).toEqual([{ position: 50 }]);
});

test("touching a small window without pulling sends nothing", async ({ page }) => {
  await open(page);
  await blind(page, "Bedroom").locator(".look").click();
  expect(await services(page)).toEqual([]);
});

test("a lost command is sent again, and not after the blind has moved", async ({ page }) => {
  await page.clock.install();
  await open(page);
  await page.evaluate(() => void home.deaf.add("cover.kitchen"));
  await page.getByRole("button", { name: "Kitchen down" }).click();
  await page.clock.runFor(6_000);
  expect(await services(page)).toEqual(["cover.close_cover", "cover.close_cover"]);
  await page.evaluate(() => home.set({ "cover.kitchen": { attributes: { current_position: 90 } } }));
  await page.clock.runFor(12_000);
  expect(await services(page)).toHaveLength(2);
});

test("airing opens a blind, counts down, and moving the blind by hand ends it", async ({ page }) => {
  await open(page);
  const key = page.locator("paper-blind-card [data-air]").first();
  await key.click();
  await expect(key).toHaveText("Closes in 7 min");
  await expect(blind(page, "Bedroom").locator(".v")).toHaveText("Airing, closes in 7 min", { timeout: 9_000 });
  await page.getByRole("button", { name: "Bedroom to 70" }).click();
  await expect(key).toHaveText("Bedroom 7 min");
  expect(await services(page)).toEqual(["script.turn_on", "timer.cancel", "cover.set_cover_position"]);
});

test("a lamp key glows after the answer, and a group has one switch", async ({ page }) => {
  await open(page);
  const lamps = page.locator("paper-lamps-card");
  const desk = lamps.getByRole("button", { name: "Desk" });
  await desk.click();
  await expect(desk).not.toHaveAttribute("data-on");
  await expect(desk).toHaveAttribute("data-on");
  await lamps.getByRole("switch", { name: "Living room, all" }).click();
  await expect(lamps.getByRole("button", { name: "Shelf" })).not.toHaveAttribute("data-on");
  await expect(lamps.getByRole("switch", { name: "Living room, all" })).not.toBeChecked();
});

test("the switch of a group waits for its lamps, and only for what would change it", async ({ page }) => {
  await page.clock.install();
  await open(page);
  const lamps = page.locator("paper-lamps-card");
  const group = lamps.getByRole("switch", { name: "Living room, all" });
  const row = lamps.locator(".line.sub", { has: page.getByRole("switch", { name: "Living room, all" }) });
  /* Others stay on, so the group stays on. */
  await lamps.getByRole("button", { name: "Shelf" }).click();
  await expect(group).not.toHaveAttribute("data-wait");
  await page.clock.runFor(1_000);

  await page.evaluate(() => void home.deaf.add("switch.tv"));
  await group.click();
  await expect(row).toContainText("Turning off");
  await page.clock.runFor(1_000);
  await expect(group).toHaveAttribute("data-wait");
  await expect(group).toBeChecked();
  await page.clock.runFor(10_000);
  await expect(row).toContainText("No answer");
  await expect(group).toBeChecked();

  await page.evaluate(() => void home.deaf.clear());
  await group.click();
  await page.clock.runFor(1_000);
  await expect(group).not.toBeChecked();
  await expect(row).not.toContainText("No answer");
});

test("a lamp that kept silent is forgotten once its group was switched off", async ({ page }) => {
  await page.clock.install();
  await open(page);
  const lamps = page.locator("paper-lamps-card");
  const group = lamps.getByRole("switch", { name: "Living room, all" });
  await group.click();
  await page.clock.runFor(1_000);
  await page.evaluate(() => void home.deaf.add("switch.tv"));
  await group.click();
  await page.clock.runFor(11_000);
  await expect(group).toBeChecked();
  await expect(lamps.getByRole("button", { name: "TV lamp" })).toHaveAttribute("data-fail");
  await group.click();
  await page.clock.runFor(1_000);
  await expect(group).not.toBeChecked();
  await expect(group).not.toHaveAttribute("data-fail");
});

test("no switch glows without a connection", async ({ page }) => {
  await open(page);
  const group = page.locator("paper-lamps-card").getByRole("switch", { name: "Living room, all" });
  await expect(group).toHaveCSS("box-shadow", /255, 196, 120|255 196 120/);
  await page.evaluate(() => home.set({}, { connected: false }));
  await expect(group).not.toHaveCSS("box-shadow", /255, 196, 120|255 196 120/);
});

test("no switch is left when the labels arrive and every lamp is protected", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const e = document.createElement("paper-lamps-card") as any;
    e.id = "alone";
    e.setConfig({ groups: [{ name: "Cold", entities: ["switch.freezer"] }] });
    document.body.append(e);
    e.hass = { ...home.hass, shield: () => undefined };
  });
  const group = page.locator("#alone").getByRole("switch");
  await expect(group).toBeDisabled();
  await page.evaluate(() => {
    const h = home.hass;
    (document.querySelector("#alone") as any).hass = { ...h, entities: { ...h.entities }, shield: () => true };
  });
  await expect(group).toHaveCount(0);
});

test("a protected plug shows its state, has no key, and nothing switches it", async ({ page }) => {
  await open(page);
  const lamps = page.locator("paper-lamps-card");
  await expect(lamps.getByText("Freezer")).toBeVisible();
  await expect(lamps.getByRole("button", { name: "Freezer" })).toHaveCount(0);
  await lamps.getByRole("button", { name: "All off" }).click();
  await expect(lamps.getByRole("button", { name: "Star" })).not.toHaveAttribute("data-on");
  expect(JSON.stringify(await calls(page))).not.toContain("freezer");
  /* Holding it would open the details of Home Assistant, which have a switch. */
  await page.evaluate(() => {
    Object.assign(window, { more: 0 });
    addEventListener("hass-more-info", () => (window as any).more++);
  });
  const [x, y] = await middle(lamps.getByText("Freezer"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  expect(await page.evaluate(() => (window as any).more)).toBe(0);
});

test("lamps wait while nobody knows which ones are protected", async ({ page }) => {
  await open(page);
  await page.evaluate(() => home.set({}, { entities: undefined }));
  await page.locator("paper-lamps-card [data-lamp]").first().click({ force: true });
  await expect(page.locator("paper-lamps-card button:enabled")).toHaveCount(0);
  expect(await services(page)).toEqual([]);
});

test("the door opens only for a finger that stays", async ({ page }) => {
  await open(page);
  const door = page.locator("paper-door-card");
  const [x, y] = await middle(door.locator(".hold"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
  await page.waitForTimeout(900);
  expect(await services(page)).toEqual([]);

  /* A finger that slides away has changed its mind. */
  await page.mouse.down();
  await page.mouse.move(x, y + 80, { steps: 3 });
  await page.waitForTimeout(1300);
  await page.mouse.up();
  expect(await services(page)).toEqual([]);

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(1400);
  await page.mouse.up();
  await expect(door).toContainText("Unlocked since");
  expect(await calls(page)).toEqual([["lock.unlock", { entity_id: "lock.back_door" }]]);

  await door.getByRole("button", { name: "Back door, Lock" }).click();
  await expect(door).toContainText("Locked");
  expect(await services(page)).toEqual(["lock.unlock", "lock.lock"]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the door does not open when it changes or the connection ends during the hold", async ({ page }) => {
  await open(page);
  const [x, y] = await middle(page.locator("paper-door-card .hold"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.evaluate(() => home.set({}, { connected: false }));
  await page.waitForTimeout(1200);
  await page.mouse.up();
  await page.evaluate(() => home.set({}, { connected: true }));
  expect(await services(page)).toEqual([]);
});

test("a door that was unlocked elsewhere during the hold is not locked by lifting the finger", async ({ page }) => {
  await open(page);
  const [x, y] = await middle(page.locator("paper-door-card .hold"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.evaluate(() => home.set({ "lock.back_door": { state: "unlocked" } }));
  await page.waitForTimeout(100);
  await page.mouse.up();
  expect(await services(page)).toEqual([]);
});

test("a lock with a code is left to Home Assistant", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    Object.assign(window, { more: [] });
    addEventListener("hass-more-info", (e) => (window as any).more.push((e as CustomEvent).detail.entityId));
    home.set({ "lock.back_door": { attributes: { code_format: "^\\\\d+$" } } });
  });
  await page.getByRole("button", { name: "Back door, Open with code" }).click();
  expect(await page.evaluate(() => (window as any).more)).toEqual(["lock.back_door"]);
  expect(await services(page)).toEqual([]);
});

test("no dialog of Home Assistant opens for a protected plug, whoever asks for it", async ({ page }) => {
  await open(page);
  const heard = await page.evaluate(() => {
    const heard: string[] = [];
    addEventListener("hass-more-info", (e) => heard.push((e as CustomEvent).detail.entityId));
    const card = document.querySelector("paper-board-card")!.shadowRoot!.querySelector("paper-air-card")!;
    for (const entityId of ["switch.freezer", "switch.star"])
      card.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
    return heard;
  });
  expect(heard).toEqual(["switch.star"]);
});

test("on a phone a swipe over a name moves no blind", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const name = blind(page, "Kitchen").locator(".n");
  await name.scrollIntoViewIfNeeded();
  const [x, y] = await middle(name);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 60, { steps: 4 });
  await page.mouse.up();
  expect(await services(page)).toEqual([]);
});

test("a choice is sent once and shows what was asked", async ({ page }) => {
  await open(page);
  await page.evaluate(() => (home.hass.entities!["x"] = undefined));
  const row = page.locator("paper-choice-card").first();
  await row.getByRole("button", { name: "Inside" }).click();
  expect(await services(page)).toEqual([]);
  await row.getByRole("button", { name: "Outside" }).click();
  await expect(row.getByRole("button", { name: "Outside" })).toHaveAttribute("aria-pressed", "true");
  expect(await services(page)).toEqual(["homeassistant.turn_off"]);
});

test("the dark key offers what fits the hour and only moves blinds that are not there", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-06-12T07:30:00+02:00") });
  await open(page);
  const key = page.locator("paper-moments-card .now");
  await expect(key).toHaveText("4 blinds up");
  await key.click();
  const ids = await page.evaluate(() => home.calls[0]!.target);
  expect(ids).toEqual({ entity_id: ["cover.window", "cover.door_left", "cover.hall", "cover.bath"] });
  await expect(key).toHaveText("Blinds are moving");
  await page.clock.runFor(12_000);
  await expect(key).toHaveText("Blinds are done");
  await expect(key).toBeDisabled();
});

test("the night starts without a question, and its choices are always there", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-06-12T22:30:00+02:00") });
  await open(page);
  const card = page.locator("paper-moments-card");
  await card.getByRole("button", { name: "Plugs off" }).click();
  await page.clock.runFor(1_000);
  await expect(card.getByRole("button", { name: "Plugs off" })).toHaveAttribute("aria-pressed", "true");
  await expect(card.locator(".now")).toHaveText("Good night");
  await card.locator(".now").dblclick();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await services(page)).toEqual(["homeassistant.turn_on", "script.turn_on"]);
});

test("a leak turns its line red without moving anything", async ({ page }) => {
  await open(page);
  const row = page.locator("paper-watch-card .line", { hasText: "Boiler room" });
  const before = await row.boundingBox();
  await page.evaluate(() => home.set({ "binary_sensor.leak": { state: "on" } }));
  await expect(row).toHaveClass(/alarm/);
  expect((await row.boundingBox())!.y).toBe(before!.y);
  await row.getByRole("button", { name: "Seen" }).click();
  await expect(row).not.toHaveClass(/alarm/);
  await expect(row).toContainText("Wet, please check");
});
