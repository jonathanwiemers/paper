# First dashboard

Status: waiting for approval

## Problem

The design system exists as a web page with sample values. Home Assistant cannot load it, so no real device can be read or switched with it.

## Goals

- Install Paper in Home Assistant through HACS as a custom repository.
- Build one complete wall tablet dashboard (landscape, 1366 × 1024) from Paper cards with real entities.
- Keep every waiting state from the design: blank, wish, moving, no answer, old, missing, offline.

## Non-goals for this release

- Visual card editors. Cards are configured in YAML.
- Phone and portrait layouts, thermostats, cameras.
- Slat angle for blinds. Only the position is supported.
- Listing in the HACS default store.

## Approach

**Plain custom elements.** TypeScript, bundled by esbuild into one file, `dist/paper.js`. No runtime dependencies. The name of the file has to match the repository for HACS.

**One stylesheet.** `paper.css` is built into the bundle and shared by all cards through `adoptedStyleSheets`. The font (Schibsted Grotesk, open licence) is bundled too, so a tablet makes no request to a font service.

**One sun.** The light engine writes its tokens to the page root and follows `sun.sun`. Without that entity it uses the clock.

**One board.** A view type, `custom:paper-board`, places the cards in columns and fills the screen. It owns what crosses cards: the loading beam, the wave of a scene, and the single popup. Every card also works in a normal sections view, without the wave.

**Wish and truth.** All switching goes through one small module. It stores what was asked, shows it at once, and waits for the entity to report it. After 10 s (blinds 30 s) it gives up and offers to try again. Cards never assume that a command worked.

### Cards

| Type | Shows and does |
| --- | --- |
| `paper-clock-card` | Time, date, weather, forecast |
| `paper-agenda-card` | Calendars, today and tomorrow |
| `paper-tile-card` | One state with an icon that lights up, for example a pet or a door |
| `paper-watch-card` | A list of things that should be quiet, locks with confirmation, alert note |
| `paper-air-card` | Climate tiles; rooms chosen by hand or found by area. Limits default to 30, 60 and 70 % |
| `paper-energy-card` | Power now, totals of the day and the last 12 hours in one place |
| `paper-budget-card` | Progress of a yearly amount |
| `paper-media-card` | One player: previous, play, next, volume |
| `paper-scene-card` | Runs a script or scene, with an optional list of choices first |
| `paper-lamp-card` | A light, a group, or a switch used as a lamp |
| `paper-switches-card` | A key that opens the list of lights and plugs |
| `paper-blind-card` | Groups, five levels, pulling the grip, and a popup with up, down and slider for each blind |

All card names start with `paper-` and end with `-card`, which keeps them clear of the old Polymer elements such as `paper-button`.

## Constraints

- The first target is Safari on an iPad Pro 12.9. The generation is not known yet, so features newer than iPadOS 16 need a fallback.
- No entity names, room names or other details of a real home in this repository. Real dashboards live in Home Assistant only.
- Unlocking always asks first.

## Affected files

`src/` (cards, board, light, wish), `design/` (stays the reference), `hacs.json`, `package.json`, `.github/workflows/` (check on every push, build on a tag), `README.md`.

## Risks

- **Speed on the tablet.** Many shadows and one wave across the board. Measured on the device before the release; the wave and the blur can be switched off.
- **Custom view types** are less stable in Home Assistant than cards. The board is kept small, and cards do not depend on it.
- **History for the chart** comes from the recorder. The card loads it once and then adds live values.

## Test plan

- Unit tests: light engine at fixed times, wish module (answer, no answer, changed mind, lost connection), climate limits.
- Browser tests against a fake Home Assistant: every card in every waiting state, nothing moves when values arrive, no clipped text at tablet sizes.
- Screenshots in Chromium and WebKit for visual review.
- On the tablet: one day next to the current dashboard before switching over.

## Delivery

1. **0.1.0**, one pull request: everything above. Installed through HACS, then a new dashboard is created next to the existing ones.
2. **0.2.0**: visual editors, room history popup, energy cost popup.

## Open

- Licence for the public repository.
