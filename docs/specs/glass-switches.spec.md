# Two switches of glass

Status: approved 2027-01-01, after mockups with every state

## Problem

Popups have a paper flap that turns over. The board on lines has a plain round switch that looks like every other one. Neither shows that it waits for a device: in a popup only the word beside it changes, and the switch of a group does nothing at all until a lamp reports.

## Goals

- Switches of glass, because glass is for touching. Nothing flaps.
- They show every state: off, on, waiting, no answer, not reachable, loading, no connection.
- They settle only when Home Assistant has reported the new state.

## Non-goals

- Lamp keys stay as they are.
- One look for waiting in all other cards. That is a step of its own.

## Approach

| | Window | Press |
| --- | --- | --- |
| Where | Groups on a board with lines, 64 x 32, felt 44 high | Popups, 88 x 44 |
| Movement | The glass stays. A sheet of light slides in behind it | The pane sinks into the sheet and lights up from within |
| Waiting | The sheet stops before the mark and sways | Half lit, and a glint runs round the edge |

Press would look too much like the lamp keys that lie below the switch of a group. In a popup there are none.

Both carry the same mark: a ring when off, a bar when on. So the state never depends on colour alone, and a window without light does not look like an empty battery.

| State, for both | Look |
| --- | --- |
| No answer | Back to what is true, with a red dotted edge and the words "No answer" |
| Not reachable | Dashed outline, empty |
| Loading | An empty slot. The light that crosses the sheet passes over it |
| No connection | Flat and matt, without a glow. An open popup cannot be used |

**Groups.** A group is on while one of its lamps is on. Its switch waits only while the wishes of its lamps would change that. Switching one lamp of several does not move it. It shows "no answer" when the group kept its state because lamps did not answer, until the next command for the group succeeds. The word stands beside the switch.

**Changed mind.** A tap while it waits asks for the opposite, as lamps already do. This now also holds for the choices of a scene.

**Motion.** Nothing needs the animation: with reduced motion the sheet stands still part of the way, and the pane stays half lit.

## Decisions

- A flap of paper, and one of glass, were tried first. Flapping felt odd, and at night the glass one could hardly be seen when off.
- A lens that slides over a small light was tried and not chosen.

## Affected files

- `src/css/tab.css`, `waiting.css`, `lines.css` (the round switch is removed), `corner.css`, `cards.css`, `tokens.css` (the warm colours get names)
- New `src/kit/tab.ts`, one place for markup and states; `src/ha/light.ts` for the state of one or more lamps
- `src/cards/lamps.ts`, `switches.ts`, `scene.ts`
- `site/` shows all states, `docs/cards.md`

## Risks

- **Room in a line.** The switch is 12 wider than before, and a word can stand beside it. Checked with German words on all tablet sizes.
- **Safari.** Checked in WebKit by CI, and on the tablet before it is used.

## Test plan

- Browser, Chromium and WebKit: a group waits and then settles, one lamp does not move its group, no answer and trying again, changing one's mind, not reachable, touch area, no clipped text.
- By eye: every state by day and at night.

## Delivery

One pull request, released as 0.4.0.
