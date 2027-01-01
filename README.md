# Paper

Paper and glass cards for Home Assistant, lit by one sun.

Paper is for reading, glass is for touching. Shadows and colours follow the real sunrise and sunset, whatever is switched on glows, and every wait has its own state. Made for wall tablets first.

**[See every card live](https://jonathanwiemers.github.io/paper/)** or [a whole board](https://jonathanwiemers.github.io/paper/board.html).

## Install

1. In HACS, open the menu, choose **Custom repositories**, add `https://github.com/jonathanwiemers/paper` with the type **Dashboard**, and download **Paper**.
2. Reload the browser.

Without HACS: download `paper.js` from the [latest release](https://github.com/jonathanwiemers/paper/releases/latest) into `config/www/`, and add `/local/paper.js` as a JavaScript module under Settings, Dashboards, Resources.

Paper needs a browser from late 2024 or newer, on an iPad that is iPadOS 18.2.

## A board

The board fills a tablet in landscape. It is drawn for 1366 × 970 points and scales as a whole on other sizes; on narrow screens the columns are stacked. Put it alone into a view of type `panel`.

```yaml
views:
  - title: Home
    type: panel
    cards:
      - type: custom:paper-board-card
        columns:
          - width: 272
            cards:
              - type: custom:paper-clock-card
                weather: weather.home
              - type: custom:paper-agenda-card
                calendars: [calendar.family]
                grow: true
          - cards:
              - type: custom:paper-air-card
              - type: custom:paper-energy-card
                home: sensor.home_power
                grow: true
          - width: 352
            cards:
              - type: custom:paper-scene-card
                entity: script.good_night
              - row:
                  - type: custom:paper-lamp-card
                    entity: light.living_room
                  - type: custom:paper-lamp-card
                    entity: light.office
              - type: custom:paper-blind-card
                entities: [cover.window, cover.door]
                grow: true
```

`grow: true` gives a card the free height of its column, `row` puts cards side by side, and `wave: false` on the board turns off the wave of a scene. Any other card of Home Assistant can be on the board as well.

## Cards

Every card also works in a normal view. **Bold** options are required. Hold a control to open the details of Home Assistant.

Icons are either a drawing of Paper (`up`, `down`, `sofa`, `desk`, `floor`, `shelf`, `pendant`, `bulb`, `plug`, `tv`, `pad`, `star`, `drop`, `moon`, `sun`, `cat`, `lock`, `door`, `bin`, `battery`, `wash`, `robot`, `film`, `load`) or any icon like `mdi:sofa`.

| Card | Options |
| --- | --- |
| `paper-clock-card` | `weather`, `forecast` (days, default 4, 0 hides it) |
| `paper-agenda-card` | **`calendars`** (entities, or `entity`, `icon`, `name`), `max` (events, default 7), `days` (default 14), `rename` (other words for events) |
| `paper-tile-card` | **`entity`**, `name`, `icon`, `text` (words for states), `lit` (states that light the icon), `since` (`true` or an attribute), `tap_action`, `timeout` |
| `paper-watch-card` | **`rows`**, each with **`entity`**, `name`, `icon`, `text`, `alert` (state that raises a note), `battery`, `days_left`, `low` (default 10), `tap_action`; `timeout` (default 20) |
| `paper-air-card` | `rooms` (`name`, `temperature`, `humidity`), or `areas` (ids) and `names`; without both, all areas with a humidity sensor. `limits` (`dry` 30, `damp` 60, `wet` 70), `columns` (default 4) |
| `paper-energy-card` | **`home`**, `solar`, `battery`, `grid` (power); `home_today`, `solar_today`, `grid_today` (energy); `battery_level`; `battery_charging` and `grid_import` (`negative` when your sensor counts the other way round); `name` |
| `paper-budget-card` | **`used`**, **`max`** (entity or number), `target`, `forecast`, `price`, `name` |
| `paper-media-card` | **`entity`** or **`entities`** (the one that plays is shown), `name` |
| `paper-scene-card` | **`entity`** (script, scene, automation or button), `name`, `icon`, `choices` (helpers to set before the start), `confirm`, `done` (words after the start) |
| `paper-lamp-card` | **`entity`**, `name`, `icon`, `slider` (`false` hides it), `tap_action`, `timeout` |
| `paper-switches-card` | **`entities`** (entities, or `entity`, `name`, `icon`), `name`, `icon` |
| `paper-blind-card` | **`entities`**, or **`groups`** (`name`, `entities`), `name`, `timeout` (default 30) |

### How Paper waits

A card never claims that something worked. It shows what you asked for, waits until Home Assistant reports it, and says so when nothing answers within `timeout` seconds (default 10). Opening a lock always asks first.

## Develop

```sh
pnpm install
pnpm dev            # the page with all cards, on a made-up home
pnpm check          # types and formatting
pnpm test           # rules and numbers
pnpm test:browser   # the cards in Chromium and WebKit
pnpm build          # dist/paper.js
```

- No framework and no CSS library. Every distance, corner, line and duration is a token in `src/css/tokens.css`.
- Nothing needs an animation to be seen or used. Reduced motion is respected.
- All names and numbers in this repository are samples.

To release, raise `version` in `package.json`. Once that is on `main` and the checks pass, the release is published.

## Licence

MIT. The bundled font [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) is under the SIL Open Font License 1.1.
