/* Records docs/img/paper.gif from the sample board. Needs ffmpeg.
   pnpm site && pnpm exec vite preview --mode site --port 4747, then: node docs/img/record.mjs */
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "paper-"));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 1024 } });
const clock = (h) => page.clock.setFixedTime(new Date(2026, 5, 12, Math.floor(h), Math.round((h % 1) * 60)));
const wait = (ms) => page.waitForTimeout(ms);
/** Moves the whole home to an hour of the day. */
const hour = async (h) => {
  await clock(h);
  await page.evaluate((h) => {
    home.sun(h);
    home.set(power());
    document.dispatchEvent(new Event("visibilitychange"));
    // Put back in its place, the chart reads its past again.
    const chart = document.querySelector("paper-board-card").shadowRoot.querySelector("paper-energy-card");
    chart.parentNode.insertBefore(chart, chart.nextSibling);
  }, h);
};

await clock(13.5);
await page.goto("http://localhost:4747/board.html?lang=en&wait");
await page.evaluate(() => {
  const dot = document.createElement("i");
  dot.id = "finger";
  dot.style.cssText =
    "position:fixed;left:-60px;top:-60px;width:44px;height:44px;margin:-22px;border-radius:50%;z-index:9;pointer-events:none;" +
    "background:#1b1d3355;border:2px solid #fff;opacity:0;transition:opacity .2s,scale .2s;scale:1.4;box-sizing:border-box";
  // The top layer, so that it is also seen over an open pane.
  dot.popover = "manual";
  document.body.append(dot);
  addEventListener("pointermove", (e) => ((dot.style.left = e.clientX + "px"), (dot.style.top = e.clientY + "px")), true);
  addEventListener("pointerdown", () => (dot.hidePopover(), dot.showPopover(), (dot.style.opacity = 1), (dot.style.scale = 1)), true);
  addEventListener("pointerup", () => setTimeout(() => ((dot.style.opacity = 0), (dot.style.scale = 1.4)), 180), true);
  dot.showPopover();
});
await hour(13.5);

const frames = [];
const cdp = await page.context().newCDPSession(page);
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  const file = join(dir, `${String(frames.length).padStart(5, "0")}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  frames.push({ file, t: metadata.timestamp });
  void cdp.send("Page.screencastFrameAck", { sessionId });
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 96 });

const tap = async (target) => {
  const r = await target.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await wait(110);
  await page.mouse.up();
};
await wait(700);
await page.evaluate(() => start());
await wait(1500);
// The picture starts with a full board. Loading comes last, and leads back to the start.
const first = frames.length;
await wait(700);
const blind = (name) => page.locator("paper-blind-card .line[data-id]", { hasText: name }).first();
const at = async (l) => {
  const r = await l.boundingBox();
  return [r.x + r.width / 2, r.y + r.height / 2];
};
// Pull a small window halfway down.
const [x, y] = await at(blind("Kitchen").locator(".look"));
await page.mouse.move(x, y);
await page.mouse.down();
for (let i = 1; i <= 12; i++) {
  await page.mouse.move(x, y + i * 5);
  await wait(40);
}
await page.mouse.up();
await wait(900);
for (let h = 13.5; h <= 21.5; h += 0.25) {
  await hour(h);
  await wait(50);
}
await wait(300);
await tap(page.getByRole("button", { name: "Porch" }));
await wait(1300);
const [dx, dy] = await at(page.locator("paper-door-card .hold"));
await page.mouse.move(dx, dy);
await page.mouse.down();
await wait(1300);
await page.mouse.up();
await wait(1800);
await tap(page.locator("paper-moments-card .now"));
await wait(3400);
await cdp.send("Page.stopScreencast");
await browser.close();

const length = frames.map((f, i) => (frames[i + 1]?.t ?? f.t + 0.3) - f.t);
const order = [...frames.keys()].map((i) => (i + first) % frames.length);
const list = order.map((i) => `file '${frames[i].file}'\nduration ${length[i].toFixed(4)}`).join("\n");
writeFileSync(join(dir, "list.txt"), list + "\n");
execFileSync("ffmpeg", [
  ...["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt")],
// One colour of the palette is kept for the battery line, which is too thin to get one by itself.
  ...["-filter_complex", "fps=10,scale=760:-1:flags=lanczos,split[a][b];[a]drawbox=w=120:h=60:t=fill:c=0x3f9f8c[c];[c]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle"],
  ...["-loop", "0", "docs/img/paper.gif"],
]);
console.log(frames.length, "frames from", dir);
