# Building Smash

Walk, drive and fly round a brick city and knock it down. A browser game for a young player,
with keyboard and mouse.

**Play it: https://zacid.github.io/building-smash/**

In the city: a train on a viaduct, a zoo, a big wheel, a stadium, petrol stations (they go off
with a bang), boats on the river and monkeys on bicycles. Animals escape and bounce, never get hurt.

F11 makes it full screen. To put the player's name in the game, add it to the link once,
like `.../building-smash/#name=Sam`. The browser remembers it; it is not sent to the server.

## Controls

| | |
|---|---|
| W A S D or arrows | walk, drive, fly |
| Click (hold) | fire |
| 1–6 or mouse wheel | change weapon |
| Space / Shift | jump or fly up / fly down |
| E | get in or out: monster truck, race car, jet, helicopter, fire engine, dinosaur, bicycle |
| Click in the helicopter | lift a car, animal or train carriage with the magnet, or drop it |
| Click in the fire engine | water cannon |
| L | night or day |
| Space on the dinosaur | big stomp |
| B | build the city back up |
| V | map view or first person |
| Q R, + − | turn and zoom the map |
| H, M, N, P | honk (the dinosaur roars), music, new city, pause |

## Working on it

    npm install
    npm run dev      # live editing, http://localhost:5300/
    npm test         # the rules of the game, no browser
    npm run e2e      # plays the game in a headless browser (needs npm run dev), screenshots in shots/
    node tools/soak.mjs ; node tools/sfx.mjs
    node tools/bench.mjs   # the work each frame costs

In the game, F shows frames a second.

A push to `main` runs the tests, builds and publishes to GitHub Pages.

The rules live in `src/game` and `src/world` (no graphics), drawing in `src/render`,
music and effects are generated in `src/audio/audio.js`.
