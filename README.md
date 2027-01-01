# Paper

Paper and glass cards for Home Assistant, lit by one sun.

Paper is for reading, glass is for touching. Shadows, tints and highlights follow the real time of day, whatever is switched on glows, and every wait has its own state. Made for wall tablets first.

**Status: design phase.** There is nothing to install yet. The first installable version is described in [docs/specs/first-dashboard.spec.md](docs/specs/first-dashboard.spec.md).

## Look at the design system

Open `design/index.html` in a browser. Drag the time of day, use the components, and press Measure to see every gap and padding.

| File | What it holds |
| --- | --- |
| `design/paper.css` | Tokens, materials, components, waiting states |
| `design/paper.js` | Light engine, icons, motion, blind and climate tile |
| `design/index.html` | The live component sheet |

## Rules

- No framework and no CSS library. Everything is drawn for Paper.
- Every distance, corner, line and duration is a token in `paper.css`.
- Nothing needs an animation to be seen or used. Reduced motion is respected.
- All names and numbers in this repository are samples.
