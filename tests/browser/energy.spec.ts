import { expect, test, type Page } from "@playwright/test";

const open = async (page: Page, query = "", time = "2027-01-01T14:20:00+01:00") => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.stack ?? e.message));
  page.on("console", (m) => m.type() == "error" && errors.push(m.text()));
  await page.clock.install({ time: new Date(time) });
  await page.goto("energy.html?t=12" + query);
  await expect(page.getByRole("tab")).not.toHaveCount(0);
  return errors;
};
const names = ["Now", "Sun", "Battery", "Costs", "System"];
const tab = (page: Page, name: string) => page.getByRole("tab", { name });
const go = async (page: Page, name: string) => {
  await tab(page, name).click();
  await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => page.evaluate(front)).toBe(names.indexOf(name));
};
/** The page that is really in front. */
const front = () => {
  const l = document.querySelector("paper-pages-card")!.shadowRoot!.querySelector(".leaves")!;
  return l.scrollLeft / l.clientWidth;
};
const ready = (page: Page) => expect(page.locator("paper-insight-card [aria-busy=true]")).toHaveCount(0);

for (const lang of ["en", "de"])
  for (const [i, name] of names.entries())
    test(`the page ${name} draws in ${lang}, without errors and without cut text`, async ({ page }) => {
      const errors = await open(page, "&lang=" + lang);
      await ready(page);
      await page.getByRole("tab").nth(i).click();
      await expect.poll(() => page.evaluate(front)).toBe(i);
      const cut = await page.evaluate((n) => {
        const out: string[] = [];
        const leaf = document.querySelector("paper-pages-card")!.shadowRoot!.querySelectorAll(".leafpage")[n]!;
        for (const c of leaf.children) {
          if (!c.shadowRoot!.querySelector(".box")!.childElementCount) out.push("empty card");
          for (const e of c.shadowRoot!.querySelectorAll<HTMLElement>(".n,.v,.fig,.num"))
            if (e.offsetWidth && e.scrollWidth > e.clientWidth + 1) out.push(e.textContent!.trim());
        }
        return out;
      }, i);
      expect(cut).toEqual([]);
      expect(errors).toEqual([]);
    });

test("all rows of a page stand on the lines of the board", async ({ page }) => {
  await open(page);
  await ready(page);
  const off = await page.evaluate(() => {
    const out: number[] = [];
    for (const leaf of document.querySelector("paper-pages-card")!.shadowRoot!.querySelectorAll(".leafpage")) {
      const top = leaf.firstElementChild!.getBoundingClientRect().top;
      for (const c of leaf.children) out.push((c.getBoundingClientRect().top - top) % 132);
    }
    return out.filter((v) => Math.min(Math.abs(v), 132 - Math.abs(v)) > 1);
  });
  expect(off).toEqual([]);
});

for (const name of names)
  test(`every graph on the page ${name} can be read with the keys, and with a mouse it shows its line`, async ({
    page,
  }) => {
    await open(page);
    await ready(page);
    await go(page, name);
    const graphs = page.locator(`#p${names.indexOf(name)} .probed`);
    for (const g of await graphs.all()) {
      await g.scrollIntoViewIfNeeded();
      await expect(g).toHaveAttribute("aria-valuetext", /\d/);
      const r = (await g.boundingBox())!;
      await page.mouse.move(r.x + r.width * 0.5, r.y + r.height / 2);
      if (!(await g.evaluate((e) => e.classList.contains("roofs")))) {
        await expect(g.locator(".tip dd").first()).toHaveText(/\d/);
        const t = (await g.locator(".tip").boundingBox())!;
        expect(t.x).toBeGreaterThanOrEqual(r.x - 1);
        expect(t.x + t.width).toBeLessThanOrEqual(r.x + r.width + 1);
      }
      await page.mouse.move(3, 3);
      await g.focus();
      await page.keyboard.press("End");
      const last = await g.getAttribute("aria-valuetext");
      await page.keyboard.press("ArrowLeft");
      await expect(g).not.toHaveAttribute("aria-valuetext", last!);
      await page.keyboard.press("Escape");
    }
  });

test("the roof shows each area at the moment that is touched", async ({ page }) => {
  await open(page);
  await go(page, "Sun");
  const g = page.locator(".roofs");
  await ready(page);
  await expect(g.locator("text").filter({ hasText: /kWh/ })).toHaveCount(3);
  const r = (await g.boundingBox())!;
  await page.mouse.move(r.x + r.width * 0.45, r.y + r.height / 2);
  await expect(g.locator("text").filter({ hasText: /\d\s?k?W$/ })).toHaveCount(3);
  await expect(g.locator(".sunny")).toBeVisible();
  await page.mouse.move(3, 3);
  await expect(g.locator("text").filter({ hasText: /kWh/ })).toHaveCount(3);
});

test("before sunrise the sun page shows yesterday and says so", async ({ page }) => {
  await open(page, "", "2027-01-01T05:10:00+01:00");
  await go(page, "Sun");
  await ready(page);
  await expect(page.locator("#p1 .more", { hasText: "Yesterday" })).toHaveCount(2);
});

test("pages change by tab, by key, by swipe and from the flow", async ({ page }) => {
  await open(page);
  await ready(page);
  await tab(page, "Now").focus();
  await page.keyboard.press("ArrowDown");
  await expect(tab(page, "Sun")).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => page.evaluate(front)).toBe(1);
  /* What a swipe does to the pages. */
  await page.evaluate(() => {
    const l = document.querySelector("paper-pages-card")!.shadowRoot!.querySelector(".leaves")!;
    l.scrollTo({ left: l.clientWidth * 2 });
  });
  await expect(tab(page, "Battery")).toHaveAttribute("aria-selected", "true");
  await go(page, "Now");
  await page.locator("#p0 [data-door=grid]").click();
  await expect(tab(page, "Costs")).toHaveAttribute("aria-selected", "true");
});

test("costs and the flow beside them speak of the same period", async ({ page }) => {
  await open(page);
  await go(page, "Costs");
  await ready(page);
  const flow = page.locator("#p3 paper-insight-card").nth(1);
  const paid = page.locator("#p3 .sum .fig").first();
  const today = await paid.textContent();
  await flow.getByRole("button", { name: "Month" }).click();
  await expect(flow.locator(".head1 .n")).toHaveText("Last 30 days");
  await expect(paid).not.toHaveText(today!);
});

test("a moment that was read is forgotten when the card leaves", async ({ page }) => {
  await open(page);
  await go(page, "Costs");
  await ready(page);
  const flow = page.locator("#p3 paper-insight-card").nth(1).locator(".head1 .n");
  const r = (await page.locator("#p3 .plot").first().boundingBox())!;
  await page.touchscreen.tap(r.x + r.width * 0.4, r.y + r.height / 2);
  await expect(flow).not.toHaveText("Today");
  await page.evaluate(() => {
    const e = document.querySelector("paper-pages-card")!;
    e.remove();
    document.body.append(e);
  });
  await expect(flow).toHaveText("Today");
});

test("a period that was looked at long ago is asked for again", async ({ page }) => {
  await open(page);
  await go(page, "Costs");
  await ready(page);
  const week = page.getByRole("button", { name: "Week" });
  await week.click();
  await expect(page.locator("#p3 .head1 .n").nth(1)).toHaveText("Last 7 days");
  await page.getByRole("button", { name: "Day" }).click();
  await page.clock.fastForward("49:00:00");
  await week.click();
  await expect(page.locator("#p3 .head1 .n").nth(1)).toHaveText("Last 7 days");
  /* The days in between are there, not one bar that holds them all. */
  const graph = page.locator("#p3 .probed").first();
  await graph.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await expect(graph).toHaveAttribute("aria-valuetext", /Saturday/);
});

test("a period that cannot be loaded can be left again", async ({ page }) => {
  await open(page);
  await go(page, "Costs");
  await ready(page);
  await page.evaluate(() => {
    const { home } = window as unknown as { home: { stats(m: { period: string }): object } };
    const stats = home.stats;
    home.stats = (m) => {
      if (m.period == "month") throw new Error("busy");
      return stats(m);
    };
  });
  /* Another card may have asked for the same numbers just before. */
  await page.clock.fastForward("06:00");
  const flow = page.locator("#p3 paper-insight-card").nth(1);
  await flow.getByRole("button", { name: "Year" }).click();
  await expect(flow.getByText("No history available")).toBeVisible();
  await expect(flow.getByRole("button", { name: "Year" })).toHaveAttribute("aria-pressed", "true");
  await flow.getByRole("button", { name: "Day" }).click();
  await expect(flow.locator(".head1 .n")).toHaveText("Today");
  await expect(flow.locator(".wire")).toBeVisible();
});

/** One card alone, with the sample home. */
const alone = (page: Page, config: object) =>
  page.evaluate((c) => {
    type Card = HTMLElement & { setConfig(c: object): void; hass: unknown };
    const e = document.createElement("paper-insight-card") as unknown as Card;
    e.id = "alone";
    e.style.cssText = "position:fixed;inset:0 auto auto 0;width:900px;height:252px;z-index:9";
    e.setConfig(c);
    e.hass = (window as unknown as { home: { hass: unknown } }).home.hass;
    document.body.append(e);
  }, config);

test("many plugs fit into their card, and the rest is one row", async ({ page }) => {
  await open(page);
  const plugs = ["desk", "tv", "fridge", "router", "washer"].map((n) => "sensor.plug_" + n);
  await alone(page, {
    show: "use",
    source: { home: "sensor.home_power" },
    entities: [...plugs, "sensor.plug_desk", "sensor.plug_tv"],
  });
  const card = page.locator("#alone");
  await expect(card.getByText("Other plugs")).toBeVisible();
  await expect(card.locator(".cols2 > *")).toHaveCount(6);
  expect(await card.locator(".box").evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
});

test("a card takes a new configuration while somebody reads it", async ({ page }) => {
  const errors = await open(page);
  const config = { show: "roofs", entities: ["sensor.roof_east", "sensor.roof_south", "sensor.roof_west"] };
  await alone(page, config);
  const g = page.locator("#alone .roofs");
  await expect(g.locator("text").filter({ hasText: /kWh/ })).toHaveCount(3);
  await page.touchscreen.tap(430, 150);
  await expect(g.locator("text").filter({ hasText: /kWh/ })).toHaveCount(0);
  await page.evaluate(
    (c) => {
      (document.querySelector("#alone") as unknown as { setConfig(c: object): void }).setConfig(c);
    },
    { ...config, entities: config.entities.slice(0, 2) },
  );
  await expect(g.locator("text").filter({ hasText: /kWh/ })).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("while nothing is known the cards wait, and then they fill", async ({ page }) => {
  await open(page, "&wait");
  await expect(page.locator("#p0 [aria-busy=true]")).not.toHaveCount(0);
  await expect(page.locator("#p0 .knob2")).toBeHidden();
  await page.evaluate(() => (window as unknown as { start(): void }).start());
  await ready(page);
  await expect(page.locator("#p0 .knob2")).toBeVisible();
});

test("without history the cards say so and show no zeros", async ({ page }) => {
  const errors = await open(page, "&none");
  await ready(page);
  for (const i of [0, 1, 3]) {
    await expect(page.locator(`#p${i}`).getByText("No history available").filter({ visible: true })).not.toHaveCount(0);
    await expect(
      page
        .locator(`#p${i}`)
        .getByText(/€0\.00|\b0\.0\s?kWh/)
        .filter({ visible: true }),
    ).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("a home without sun and battery has neither in its flow", async ({ page }) => {
  const errors = await open(page, "&bare");
  await ready(page);
  await expect(page.getByRole("tab")).toHaveCount(3);
  await expect(page.locator("#p0 [data-door]")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("on a phone the cards are stacked and nothing leaves the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "&lang=de");
  await ready(page);
  for (let i = 0; i < 5; i++) {
    await page.getByRole("tab").nth(i).click();
    await expect.poll(() => page.evaluate(front)).toBe(i);
    const out = await page.evaluate((n) => {
      const leaf = document.querySelector("paper-pages-card")!.shadowRoot!.querySelectorAll(".leafpage")[n]!;
      const bad: string[] = leaf.scrollWidth > leaf.clientWidth ? ["page " + n] : [];
      for (const c of leaf.children)
        for (const e of c.shadowRoot!.querySelectorAll<HTMLElement>(".n,.v,.fig,.num")) {
          const r = e.getBoundingClientRect();
          if (r.width && (r.right > innerWidth + 1 || r.left < -1)) bad.push(e.textContent!.trim());
        }
      return bad;
    }, i);
    expect(out).toEqual([]);
  }
});
