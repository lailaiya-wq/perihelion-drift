// Perihelion Drift — entry point for make.fun's "Make the best space exploration game"
// (best-space-exploration-game-20261204-1200).
//
// The game itself is the static site in game/: plain HTML/CSS/classic scripts, no
// libraries, no network requests, playable offline in a desktop browser by opening
// game/index.html. You pilot a survey ship around a star and nine planets (eleven discoveries with the Halo Comet and the wreck) under real
// N-body gravity, ride a live trajectory prediction line, slingshot past planets to save
// fuel, and choose your route: scan order decides whether the Halo Comet or the wreck
// beacon resolves first, and the gate accepts either a core-only express run or the
// full survey of four samples plus the Umbra data core, before the solar storm closes
// the lane. Every discovery pauses the survey for a draft of three upgrade cards —
// six stackable systems (ion engine, wide scanner, aux tank, aegis shield, cryo
// brakes, solar sail) — so the same sky supports a different build and route each
// run. Flare windows are rolled per run with a live countdown, and in the last five
// minutes a storm front wall sweeps inward, draining fuel from any ship caught
// outside it. Scanning has a timing ring: pulse on the green band for progress and
// fuel. The run autosaves to localStorage and the menu offers Continue with a
// summary; a four-step first-flight coach teaches thrust, lock, pulse and draft.
// Two difficulty grades trade fuel against the storm clock; thrust spools up
// progressively so taps nudge and holds burn. Every run is scored — samples, discoveries, slingshots, fuel and time left — and graded S/A/B/C, with the full survey outscoring an express run at equal pace.
// Touch controls join keyboard and mouse: an analog virtual stick plus scan,
// pulse, brake, warp and pause buttons appear on first touch and drive the same
// thrust curve. The spool is quicker (0.62 s to full, gentler first touch) and
// the brake damps in speed bands; the target panel shows the brake-stop distance
// and its margin to the locked world. Repeat upgrades taper (each extra layer
// worth 0.85 of the last), night-side city lights glow visibly at survey zoom,
// and auroras crown every inhabited world.
//
// This file hands the entry in: it copies game/ and screenshots/ next to itself into the
// output directory (/output in the grader, $MAKEFUN_OUTPUT_DIR locally) and writes
// dossier.json there with the vendored make.fun library. The output is deterministic:
// two runs over the same tree produce byte-identical dossier.json.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Local play: node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the scorer's gate for this competition: at most 4 screenshots of 256 KiB,
// at most 993 entries under game/ totalling 48 MiB, no game/ path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) {
  cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`Perihelion Drift: dossier.json written (${Buffer.byteLength(dossier)} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Perihelion Drift: buildDossier refused this entry: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
