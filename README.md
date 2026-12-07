# perihelion-drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/lailaiya-wq/perihelion-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/lailaiya-wq/perihelion-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Perihelion Drift — A Gravity Route Survey.** An original offline space exploration
game for the desktop browser. Your survey ship flies under real gravity from a star and
nine planets — eleven discoveries counting the Halo Comet and the wreck Kestrel-9, with a live cyan trajectory-prediction line showing where momentum will
carry you. Slingshot past planets to save fuel, click a world to lock it and read its
distance, relative velocity, estimated fuel cost and whether its window is open, scan
planets and a comet for samples, mine the asteroid belt, salvage the drifting wreck
Kestrel-9, ride out solar flares, and recover the Umbra data core — then reach the jump
gate before the solar storm closes the lane at 15:00. Every discovery changes the route:
the second scan wakes an anomaly signal that unlocks the Halo Comet, and the wreck's
fuel costs six stationary seconds against the storm clock. Every discovery pauses the
survey for a draft of three upgrade cards — six stackable systems (ion engine, wide
scanner, aux tank, aegis shield, cryo brakes, solar sail) — so each run builds a
different ship and flies a different route. Flare windows are rolled per run with a
live countdown, a storm front wall sweeps inward over the last five minutes and drains
fuel outside it, and scanning has a timing ring you pulse on the green band for bonus
progress and fuel. The run autosaves and the menu offers Continue; a four-step
first-flight coach covers thrust, lock, pulse and draft. Night-side city lights,
auroras and ring shadows mark the inhabited worlds. The gate accepts a core-only express run or the full survey of four samples plus the core; either way the run is scored (samples, discoveries, slingshots, mining, fuel and time remaining, difficulty multiplier) and graded S/A/B/C on the settlement screen. Touch controls (analog virtual stick
plus scan/pulse/brake/warp/pause buttons) appear on first touch alongside
keyboard + mouse; thrust spools quicker with a gentler first touch, the brake
damps in speed bands with a live brake-stop distance and margin readout,
repeat upgrades taper at 0.85 per extra layer, night-side city lights glow at
survey zoom, and auroras crown every inhabited world. Synthesized WebAudio
sound, no libraries, no network requests, no external assets.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 — or simply open game/index.html in a desktop browser.
# Entry build (writes dossier.json): mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=722hxhpw&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
