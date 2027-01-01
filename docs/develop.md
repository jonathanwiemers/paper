# Develop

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

`docs/img/record.mjs` records the animation in the README again.
