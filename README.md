# Antling Hollow

A friendly, ad-free ant colony game. Gather food, feed the queen, carry her eggs to the nursery, hatch helpers, dig open new rooms and shoo off a few bugs on the way to the frost burrow.

Play at https://jmitchell238.github.io/antling-hollow/

No ads, no purchases, no accounts, no tracking. The colony is saved on the device only.

## Controls

| Action | Touch or mouse | Keyboard |
|--------|----------------|----------|
| Move | Drag anywhere | WASD or arrows |
| Everything else | Walk up to it | Walk up to it |
| Feed the queen | Stop beside her | Stop beside her |

The yellow arrow always points at the next useful thing. Hold the gear button for the grown-up panel (save copy, load, start over).

## Music and sounds

The speaker button (top bar and start screen) has separate Music and Sounds switches and the Credits. Songs (`public/audio/music`, listed in `src/audio/songs.ts`) are fetched after the first tap into their own cache, `antling-hollow-music-v1`, and are not part of the install. Effects (`public/audio/sfx`) are. Licences are in [CREDITS.md](CREDITS.md).

## Development

```text
npm install
npm run dev     # http://localhost:5173/antling-hollow/
npm test
npm run build
```

- `src/sim/` is the whole game with no drawing in it: map, rules, helpers, saving, time away.
- `src/render/` draws it. Creatures and food come from `public/art/atlas.png`; ground and buttons are drawn in code.
- Ants are drawn from the side up on the surface and from above in the tunnels.
- `tools/sprite-svg.js` is the source of every sprite and animation frame. `node tools/build-sheet.mjs sheet.svg` writes the sheet, which is uploaded to the "Antling Hollow sprites" Figma file and exported as `atlas.png`.
- `src/platform/` is input, sound, storage, updates. `src/ui/` is the buttons and panels.
- `tools/art.ts` draws the app icon and Arcade Hub cover from the game's sprites.

Pushing to `main` tests, builds and deploys to GitHub Pages. Bump `public/js/config.js` on every release. Work is tracked with beads (`bd ready`).

## License

All rights reserved. See [LICENSE](LICENSE). The music is by others and keeps its own licence: see [CREDITS.md](CREDITS.md).
