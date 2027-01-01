# First dashboard

Status: approved 2027-01-01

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

**Plain custom elements.** TypeScript, built by Vite into one file, `dist/paper.js`. No runtime dependencies. The name of the file has to match the repository for HACS.

**One stylesheet.** Plain CSS, one file per component, bundled and minified by Lightning CSS. No Sass: nesting, variables and colour mixing are part of CSS now, and the tokens have to stay variables because the light changes them while the page is open. All cards share the result through `adoptedStyleSheets`. The font (Schibsted Grotesk, open licence) is bundled too, so a tablet makes no request to a font service.

**One sun.** The light engine writes its tokens to one stylesheet that only Paper cards use, so nothing leaks into Home Assistant or other cards. Sunrise and sunset come from `sun.sun`. Without that entity it uses the clock.

**One board.** `custom:paper-board-card` in a view of type `panel` places the cards in columns and fills the screen. It owns what crosses cards: the size, the loading beam and the wave of a scene. Every card also works in a normal view, without the wave. It was planned as a custom view type; a card is the more stable interface in Home Assistant and does the same.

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

- The first target is Safari on an iPad Pro 12.9. It is the model from 2018 on its newest iPadOS, so features up to Safari 18.2 are used without a fallback.
- No entity names, room names or other details of a real home in this repository. Real dashboards live in Home Assistant only.
- Unlocking always asks first.

## Affected files

- `src/kit` (light, motion, icons, blind, climate), `src/css` (the design system), `src/ha` (waiting, actions, popups, base card), `src/cards`
- `site/`: one simple page with every card, and a whole board, both on a made-up home. Published with GitHub Pages and used by the browser tests. It replaces the long component sheet in `design/`.
- `hacs.json`, `package.json`, `.github/workflows/ci.yml`, `README.md`, `LICENSE`

## Risks

- **Speed on the tablet.** Many shadows and one wave across the board. Measured on the device before the release; the wave and the blur can be switched off.
- **History for the chart** comes from the recorder. The card reads five minute averages every five minutes and adds the live value.

## Test plan

- Unit tests: light engine at fixed times, wish module (answer, no answer, changed mind, lost connection), climate limits.
- Browser tests in Chromium and WebKit against the made-up home: waiting, no answer, switching, stopping, asking before opening a door, no clipped text at tablet sizes, nothing moves when values change.
- Contrast of text at every hour, and no distance or corner outside the design system.
- On the tablet: one day next to the current dashboard before switching over.

## Delivery

1. **0.1.0**, one pull request: everything above. Installed through HACS, then a new dashboard is created next to the existing ones.
2. **0.2.0**, one pull request: what the first day on real data showed. `kiosk: true` on the board covers the sidebar and the title bar, because Home Assistant has no setting that hides both. The board only lies above them and changes nothing in Home Assistant; while a dashboard is edited and on narrow screens it steps back. Numbers stay with their units, and days without times lose the empty column.
3. **0.3.0**, one pull request: the board on lines, see [board-on-lines.spec.md](board-on-lines.spec.md).
4. **0.4.0**, one pull request: two switches of glass, see [glass-switches.spec.md](glass-switches.spec.md).
5. **Later**: visual editors, room history, energy cost.

## Releases

A new `version` in `package.json` on `main` becomes a GitHub release with `paper.js` once all checks pass. The Marketplace of Home Assistant (HACS until 2026.10) offers it as an update.
