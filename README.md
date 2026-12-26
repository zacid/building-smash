# Building Smash

Walk, drive and fly round a brick city and knock it down. A browser game for a young player,
with keyboard and mouse.

**Play it: https://zacid.github.io/building-smash/**

F11 makes it full screen. To put the player's name in the game, add it to the link once,
like `.../building-smash/#name=Sam`. The browser remembers it; it is not sent to the server.

## Controls

| | |
|---|---|
| W A S D or arrows | walk, drive, fly |
| Click (hold) | fire |
| 1–6 or mouse wheel | change weapon |
| Space / Shift | jump or fly up / fly down |
| E | get in or out of the monster truck, race car or jet |
| V | map view or first person |
| Q R, + − | turn and zoom the map |
| H, M, N, P | honk, music, new city, pause |

## Working on it

    npm install
    npm run dev      # live editing, http://localhost:5300/
    npm test         # the rules of the game, no browser
    npm run e2e      # plays the game in a headless browser (needs npm run dev), screenshots in shots/
    node tools/soak.mjs ; node tools/sfx.mjs

A push to `main` runs the tests, builds and publishes to GitHub Pages.

The rules live in `src/game` and `src/world` (no graphics), drawing in `src/render`,
music and effects are generated in `src/audio/audio.js`.
