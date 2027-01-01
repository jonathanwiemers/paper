# Board on lines

Status: approved 2027-01-01

## Problem

The first board is made of tiles with many sizes. It looks scattered, and the things done by hand most often (single blinds, lamps) are behind popups. The door from the design never reached the library.

## Goals

- One line grid for the whole board, so rows line up across columns.
- Every blind, lamp, door and pet is operated directly on the board. No popups for any of them.
- Smaller keys that are still felt a finger high.
- The door as a paper flap.
- Plugs that must not be switched can never be switched from Paper.

## Non-goals

- Music. The card stays in the library but is not part of this board.
- Visual editors, phone layout, slat angle.
- Scenes that start by themselves. Paper offers, a person taps.

## Approach

**Lines.** A line is 44 high. `lines: true` on a board column puts its cards on one shared sheet, or directly on the sky with `sheet: false`. Cards in such a column draw rows instead of tiles. 22 lines fill an iPad Pro 12.9. New tokens: `--line` (44), `--small` (32, the height of a small key), `--leaf` (24, the corner of a sheet with lines). Without the option every card looks as it does in 0.2.0.

**Small keys.** Keys look 32 high and react 44 high. Keys that belong together are joined.

**No popups.** In a column with lines:

| Instead of | Now |
| --- | --- |
| Popup for one blind | Up, a favourite height and down in the line. Pull the small window for any other height |
| List of lamps | One small key per lamp, three to a line, with a slot beside those that can be dimmed |
| "Really open?" for a lock | Hold the key for about a second. It fills red; letting go earlier does nothing. Locking stays one tap |
| Choices before the night scene | Small keys below the scene, always visible |

Home Assistant still asks for a code where a lock needs one.

**Protected plugs.** `protect: [label]` on the board names labels of Home Assistant. An entity with such a label is shown with its state but never gets a key, and no card sends a command that names it, also not as part of a group. The labels come from the entity registry that Home Assistant already gives to cards. If the registry is missing, lamps and plugs wait instead of guessing.

**Scenes by the hour.** One dark key offers what fits the time and says what it will do, for example "7 blinds down". It counts only blinds that are not there yet and disappears into a quiet text when nothing is left. Times may be fixed or follow sunrise and sunset.

**Airing.** A key opens a blind and closes it again after some minutes. The timer has to live in Home Assistant, because a tablet sleeps. The card calls a script and shows the remaining time from a timer entity.

**Lost commands.** A blind that does not answer is asked again after 5 s and 15 s, unless something else was asked in the meantime. Only then it shows "no answer". Locks are never asked twice.

### Cards

| Type | Change |
| --- | --- |
| `paper-blind-card` | Lines: small window, name, joined keys, keys per group and for all. Option `favourite` (70) |
| `paper-lamps-card` | New: lamps in named groups, a switch per group, everything off |
| `paper-door-card` | New: the flap. Locked, moving, unlocked since, no answer. Wide open only with a door contact |
| `paper-choice-card` | New: one line with two or more joined keys, for example inside and outside |
| `paper-moments-card` | New: scenes by the hour and what belongs to the night |
| `paper-air-card`, `paper-energy-card`, `paper-clock-card`, `paper-agenda-card`, `paper-watch-card`, `paper-budget-card` | Draw lines in a column with lines |

## Affected files

- `src/css/tokens.css`, new `src/css/lines.css`, `src/cards/board.ts`, the cards above
- `src/ha/wish.ts` and `src/ha/blind.ts` for asking again, new `src/ha/protect.ts`
- `site/` sample home and board, `docs/cards.md`, the picture in `README.md`

## Risks

- **Touching by accident.** More keys in less space. Measured on the tablet: every key reacts on at least 36 x 44 points, and areas never overlap.
- **Holding instead of asking** is a change for safety. It is used only in the door card; all other cards keep asking.
- **Protection in the card** guards the board only. Scripts called from the board must leave protected plugs out themselves.
- **Asking again** could move a blind someone stopped at the wall. It is skipped when the blind has reported anything since the first command.

## Test plan

- Unit: protected labels (single, group, missing registry), asking again (answer, stop, changed mind, lock never), scene by hour around sunset and midnight, number of blinds left.
- Browser, Chromium and WebKit: rows share their lines across columns, no clipped text, touch areas, pulling a window, holding and letting go early, no popup opens from the board, protected plug has no key.
- Design system: no distance or corner outside the tokens, contrast at every hour.
- On the tablet before the old kiosk is replaced.

## Delivery

One pull request, released as 0.3.0. The new board is then set up in Home Assistant as a second view, next to the current one.
