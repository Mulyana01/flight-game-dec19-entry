# Ringrunner Skies

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) [![rank](https://make.fun/badge/best-flight-game-20261219-1200/Mulyana01/flight-game-dec19-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) [![reward](https://make.fun/badge/best-flight-game-20261219-1200/Mulyana01/flight-game-dec19-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A browser flight game: pilot a little red-and-white prop plane around a
sunny island — sea, beaches, pine forest, twin mountain peaks, a coastal
town with a lighthouse, and a proper runway — and thread **12 glowing
rings** in order, as fast and as cleanly as you can.

Everything is drawn by a hand-rolled software-3D renderer on a 2D canvas:
no library, no build step, no network requests, no image or audio files.
The island, town, trees, clouds and course are generated deterministically
from a seed, and every sound (engine, ring chime, fanfare) is synthesized
with WebAudio.

## How to play

| Control | Action |
| --- | --- |
| `←` `→` or `A` / `D` | Roll into banked turns |
| `↑` `↓` or `W` / `S` | Pitch up / down |
| Mouse | Steer (move away from centre) |
| `Shift` / `Ctrl` | Throttle up / down |
| `P` | Pause |
| `R` | Restart the course |
| `M` | Mute |

- The **gold ring** is next; cyan rings are ahead, green ones are done.
  A beacon pillar and an on-screen arrow always point you at the target.
- Each ring scores 100, plus up to 50 for passing dead centre. Finishing
  adds a time bonus; your rating runs from C (Sunday Flyer) to S
  (Ringrunner).
- Flying is forgiving but honest: bank to turn, trade speed for height,
  watch the stall warning at low speed, and mind the mountains.
- The runway is real — touch down gently and aligned and you roll out;
  full throttle takes you back into the air. Terrain and sea are not so
  forgiving.
- The glass HUD shows altitude, speed, heading, a compass tape, an
  artificial horizon, throttle, and a live island minimap.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Node 22+, standard library only. Or open `game/index.html` through any
static file server.

Screenshot poses (deterministic): `?shot=title`, `?shot=flight`,
`?shot=ring`, `?shot=finish`.

## Layout

| Path | What |
| --- | --- |
| `game/index.html` | Page shell |
| `game/src/config.js` | Tuning constants shared by model, renderer, HUD |
| `game/src/world.js` | Seeded island: heightfield, town, trees, clouds, ring course |
| `game/src/plane.js` | Flight model: banked turns, energy, stall, runway touchdown |
| `game/src/render.js` | Software 3D: projection, painter's algorithm, plane model |
| `game/src/hud.js` | Instruments, compass, minimap, title / pause / end screens |
| `game/src/audio.js` | WebAudio engine hum, chimes, fanfare |
| `game/src/main.js` | Game loop, input, ring detection, screenshot poses |
| `main.ts` / `serve.ts` | make.fun hand-in and local static server |
| `vendor/makefun-game.ts` | Vendored make.fun dossier library (unmodified) |
| `screenshots/` | Four 1280×800 captures of the real game |

## License

MIT — see `LICENSE`.
