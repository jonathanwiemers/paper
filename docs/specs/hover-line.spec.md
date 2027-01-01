# A line that reads a graph

Status: approved 2027-01-01, released together with [energy-pages.spec.md](energy-pages.spec.md)

## Problem

The graph of the energy card shows a shape. What the power was at a certain time cannot be read from it.

## Goals

- A line across every graph with a time axis, and beside it the time and the values of that moment.
- One part for all graphs, those of today and those to come.

## Non-goals

- Zooming, and choosing a range.

## Approach

`src/kit/probe.ts` lies over a graph. The graph says how many moments it has and what each one shows, so the line reads the same numbers that were drawn.

| Input | What happens |
| --- | --- |
| Mouse | The line follows, and goes when the mouse leaves |
| Finger | Touch or drag sideways. The values stay for 4 seconds, since the finger hid them. Up and down still scrolls |
| Keys | Arrows one step, page keys twelve, Home and End, Escape closes |

The values stand on the side that has room. Where neither has, they move down until they cover no dot. A screen reader hears the time and the values.

## Affected files

- New `src/kit/probe.ts` and `src/css/probe.css`
- `src/cards/energy.ts`, the only card with a graph over time today

## Risks

- **Safari.** Checked in WebKit by CI, and on the tablet before it is used.

## Test plan

- Browser, Chromium and WebKit: mouse, finger and keys, values inside the graph at both ends.
- By eye: by day and at night.

## Delivery

One pull request, together with the energy pages, released as 0.5.0.
