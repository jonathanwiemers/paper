# Energy on pages

Status: approved 2027-01-01, after three mockups

## Problem

The board shows power now and the last 12 hours. What the sun brought this year, what the battery does, what electricity costs, and whether the contract is enough cannot be seen anywhere in Paper. All of it does not fit on one screen.

## Goals

- A dashboard with pages: now, sun, battery, costs, system. Tapped or swiped, and each page scrolls.
- Cards from small to large on one grid, each of them also usable alone.
- Any solar system that Home Assistant knows, not one brand.
- Every graph has the line that shows the values of that moment, see [hover-line.spec.md](hover-line.spec.md).

## Non-goals

- Controlling the inverter or the battery. Nothing on these pages switches anything.
- Income from feeding in, and tariffs that change by the hour.
- A forecast of the sun.

## Approach

**Two new cards.** `paper-pages-card` is the frame: the numbers of now on the left, pages on the right. `paper-insight-card` shows one thing, chosen with `show`. One card with many views keeps waiting, size, light and the line across the graph in one place.

**One source.** `source` names the sensors once, and the frame hands it to every card on its pages.

**Numbers.** Everything comes from the long-term statistics of Home Assistant: changes of energy meters, and averages of power. They are read every five minutes, and cards that need the same numbers share one request. What a meter counted since the last full hour is added from its state now, so today is never an hour behind.

| View | Shows |
| --- | --- |
| `flow`, `period` | Who feeds whom, now or over a period |
| `clock` | The hours of today as a clock with noon on top, by where the power came from |
| `hours` | A punch card of the last eight days |
| `use` | Plugs with their own meter, and the rest |
| `year` | Sun and grid, week by week |
| `roofs`, `split` | Each roof area today, and where its power went |
| `battery`, `level`, `days`, `months` | Charge now, today, per day, and what went in and out per month |
| `cost` | Paid and saved, with the period before |
| `contract` | The contract year against its plan |
| `cold` | Grid against the temperature outside |
| `lines`, `facts`, `figure` | Any sensors as lines, rows, or one small number |

**Periods** are today, and the last 7 days, 30 days and 12 months. The mockup used calendar periods, which are nearly empty on the first day of a month.

**The roof** was first drawn as three overlapping hills. It is now a house of folded paper: the sun runs over it in a groove, each half hour is one ray in the colours of the areas that made it, and reading a moment moves the sun and lets the areas glow with it.

**Before sunrise** the roof areas and the way of the sun show yesterday, and say so.

**Materials.** Glass for what is touched: the list of pages, keys, the three discs of the flow and the knob of the clock. Everything else is paper, and light runs in grooves cut into it. Cards are multiples of three lines high, so all rows stand on the lines of the board. No value appears twice on a page.

**Missing things.** Without a battery, or without solar, that part is left out. A sensor without statistics says that there is no history.

## Affected files

- New `src/energy/` (data, drawing, views), `src/cards/insight.ts`, `src/cards/pages.ts`, `src/css/insight.css`, `src/css/pages.css`
- `src/kit/words.ts`, `icons.ts`, `light.ts` (the three colours of energy, also for the night), `src/css/tokens.css`, `corner.css`
- `src/kit/probe.ts` also works on a board that is scaled
- `src/ha/protect.ts`: what keeps dialogs away from protected plugs is shared with the frame
- `site/energy.html`, the sample home, `docs/cards.md`

## Risks

- **Load.** Opening the dashboard reads a year of statistics. Requests are shared and hourly or coarser, except for today.
- **Meters that jump.** Changes come from Home Assistant, which already handles a reset. A state below the last known one adds nothing.
- **Safari.** Checked in WebKit by CI, and on the tablet before it is used.

## Test plan

- Unit: today completed from the meter, midnight, a reset, a home without its own meter, shares, and the slope of cold days.
- Browser, Chromium and WebKit: every view draws and its line shows values, pages by tap, swipe and the discs of the flow, lines of the grid, no text cut off, waiting, no history, no battery, a phone.
- By eye: every page by day and at night.

## Delivery

One pull request with the line across graphs, released as 0.5.0. Then a new dashboard in Home Assistant; the existing ones stay as they are.
