# Cards and options

## A board

The board fills a tablet in landscape. It is drawn for 1366 x 1024 points and scales as a whole on other sizes; on narrow screens the columns are stacked. Put it alone into a view of type `panel`.

```yaml
views:
  - title: Home
    type: panel
    cards:
      - type: custom:paper-board-card
        protect: [always_on]
        columns:
          - width: 246
            lines: true
            sheet: false
            cards:
              - type: custom:paper-clock-card
                weather: weather.home
              - type: custom:paper-agenda-card
                calendars: [calendar.family]
                grow: true
          - width: 346
            lines: true
            cards:
              - type: custom:paper-blind-card
                groups:
                  - { name: Downstairs, entities: [cover.window, cover.door] }
                  - { name: Upstairs, entities: [cover.bedroom] }
              - type: custom:paper-moments-card
                moments:
                  - { name: Morning, icon: sun, from: sunrise, to: "11:00", position: 100, blinds: [cover.window, cover.door] }
                  - { name: Evening, from: sunset-00:30, to: "22:00", position: 0, blinds: [cover.window, cover.door] }
          - width: 400
            lines: true
            cards:
              - type: custom:paper-lamps-card
                groups:
                  - { name: Living room, entities: [light.floor, switch.shelf] }
              - type: custom:paper-door-card
                entity: lock.back_door
          - lines: true
            cards:
              - type: custom:paper-air-card
              - type: custom:paper-energy-card
                home: sensor.home_power
                grow: true
```

**Lines.** With `lines: true` a column is one sheet, and its cards draw rows on a grid of 44 points. 22 lines fill an iPad Pro 12.9. `sheet: false` puts the rows straight on the sky. Everything is operated in its row, without popups. Without `lines` a column is made of tiles, as before.

**Protected plugs.** `protect` is a list of label ids of Home Assistant. What has such a label, by itself, through its device or area, or as a member of a group, is shown but has no key, and the commands and dialogs of the cards on the board do not reach it. Two things are beyond the board: a script it starts has to leave such plugs out itself, and a card of somebody else may talk to Home Assistant on its own.

`grow: true` gives a card the free height of its column, `row` puts cards side by side, and `wave: false` on the board turns off the wave of a scene. Any other card of Home Assistant can be on the board as well.

`kiosk: true` on the board fills the whole screen and covers the sidebar and the title bar, for a tablet on the wall. To edit such a dashboard, add `?edit=1` to its address. On narrow screens the bars stay, so a phone can still navigate.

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
| `paper-blind-card` | **`entities`**, or **`groups`** (`name`, `entities`), `name`, `timeout` (default 30). On lines also `favourite` (height of the middle key, default 70) and `airing` |
| `paper-lamps-card` | **`entities`**, or **`groups`** (`name`, `entities`, `switch: false` hides the switch of the group); entities have `entity`, `name`, `icon`, `slider`. `name` |
| `paper-door-card` | **`entity`** (a lock), `name`, `title`, `contact` (on when the door stands open), `battery`, `days_left`, `tap_action` (how to open), `timeout` (default 20) |
| `paper-choice-card` | **`entity`**, **`options`** (`name`, `state`, `tap_action`), `name`, `title`, `icon`, `since`, `tap_action`, `timeout` |
| `paper-moments-card` | **`moments`**, `name`, `timeout` (default 30) |

The last four always draw lines. Every other card does so with `lines: true`, and then also takes `name` (agenda, climate) or `title` (watch) as its heading.

### Scenes by the hour

A moment has a **`name`** and **`blinds`** with a `position` (100 is open), or an **`entity`** (script or scene), or both. `from` and `to` are times such as `06:30`, `sunrise`, `sunset` or `sunset-01:00`; the dark key then offers the moment that fits now, with `icon` and, for an entity, `label`. `choices` are helpers (`input_boolean`) that the script reads; they are always visible. Nothing starts by itself.

### Airing

A key opens a blind, and Home Assistant closes it again, also when the tablet sleeps. Each entry of `airing` needs **`entity`**, **`name`**, **`script`** and **`timer`**. The card starts the script, shows what the timer has left, finishes the timer on a second tap, and cancels it when the blind is moved by hand.

```yaml
script:
  air_bedroom:
    mode: restart
    sequence:
      - action: cover.open_cover
        target: { entity_id: cover.bedroom }
      - action: timer.start
        target: { entity_id: timer.air_bedroom }
        data: { duration: "00:07:00" }
      - wait_for_trigger:
          - { trigger: event, event_type: timer.finished, event_data: { entity_id: timer.air_bedroom }, id: done }
          - { trigger: event, event_type: timer.cancelled, event_data: { entity_id: timer.air_bedroom } }
      - condition: "{{ wait.trigger.id == 'done' }}"
      - action: cover.close_cover
        target: { entity_id: cover.bedroom }
```

### How Paper waits

A card never claims that something worked. It shows what you asked for, waits until Home Assistant reports it, and says so when nothing answers within `timeout` seconds (default 10). A blind that stays silent is asked again after 5 and 15 seconds, unless it was moved in the meantime; a lock never is.

Switches show this by themselves. In a popup the pane sinks in and a glint runs round it; on a board with lines light slides part of the way in behind the glass. They settle when the answer comes. The switch of a group waits only for what would turn the whole group on or off.

Anything done to a lock except locking it asks first, in every card. In `paper-door-card` holding the key for about a second is the answer; letting go earlier does nothing. If the lock needs a code and Home Assistant has no default for it, Home Assistant asks for it. In `paper-watch-card`, the `tap_action` of a lock is used for opening; locking is always `lock.lock`.
