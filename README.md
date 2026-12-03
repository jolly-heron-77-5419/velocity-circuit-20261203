# Velocity Circuit

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/jolly-heron-77-5419/velocity-circuit-20261203/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/jolly-heron-77-5419/velocity-circuit-20261203/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down circuit racer that runs offline in a desktop browser from its own
files. Three laps around a lakeside circuit against three rivals — brake late
into the hairpin, ride the glowing boost pads, keep it on the asphalt, and
take the chequered flag first.

## How to play

- **Steer:** Arrow keys or WASD (Up/W = throttle, Down/S = brake/reverse)
- **Start / restart:** Space (R restarts mid-race), **P** pauses
- **Mouse/touch:** click to start; hold to accelerate, drag left/right to steer

The HUD shows your speed in km/h, lap (of 3), race position, live lap time,
last lap and best lap, plus a minimap of the whole circuit with a dot per car.
Grass slows you down, boost pads shove you forward, and the results screen
lists every finisher with their total time.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or run the hand-in directly:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How it is built

Plain static files under `game/` — no library, no network request:

- `game/src/track.js` — the circuit as a Catmull-Rom spline with progress,
  curvature and racing-line lookups
- `game/src/world.js` — arcade car physics, rival AI, laps, positions,
  boost pads and collisions
- `game/src/render.js` — canvas drawing: track, scenery, cars, HUD, minimap
- `game/src/shots.js` — an autopilot that stages the screenshot scenes
  (`?shot=start|play|end&seed=N`, deterministic per seed)
- `game/src/input.js`, `game/src/audio.js`, `game/src/random.js`,
  `game/src/config.js` — input, synthesised engine sound, seeded RNG, tuning

---

<sub>Entered on [make.fun](https://make.fun/?ref=app9czp7&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
