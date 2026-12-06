/* Perihelion Drift — central game state and the rules of the survey:
   scanning, mining, the anomaly event, winning and losing. Rendering and
   input live elsewhere; this file only decides what is true. */
window.PD = window.PD || {};

PD.Game = (function () {
  'use strict';
  var S = PD.System;

  var NEED_SAMPLES = 4, NEED_CORES = 1, FUEL_MAX = 160;
  var STORM_AT = 900; /* standard 15:00 — storm closes the gate lane */
  /* Two difficulty tiers: starting fuel + storm clock. Standard keeps
     the v3 balance; Perihelion trades tanks and time for bragging rights. */
  var DIFFICULTIES = {
    standard:   { label: 'STANDARD',   fuel: 120, stormAt: 900, scoreMult: 1.0 },
    perihelion: { label: 'PERIHELION', fuel: 95,  stormAt: 780, scoreMult: 1.35 }
  };
  /* Solar flares: warned 25 s ahead, then 18 s of outward solar wind.
     Riding it outward is free speed; fighting it inward is a tax.
     v6: the two windows are rolled per run (no more memorised clock) —
     first flare somewhere in 3:30-5:00, second in 8:30-10:20. */
  var FLARE_WINDOWS = [[240, 258], [545, 563]]; /* fallback / docs */
  /* Dynamic-event math lives in dynamic-events.js (PD.Dynamic). */
  var rollFlares = PD.Dynamic.rollFlares;
  var stormFrontRadius = PD.Dynamic.stormFrontRadius;

  var state = {
    mode: 'menu',            // menu | flying | won | lost
    paused: false, help: false,
    time: 0, warp: 1,
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: 0, thrusting: false, braking: false },
    fuel: 120, fuelMax: FUEL_MAX, samples: 0, cores: 0,
    upgrades: {}, shield: 0,          /* v6 upgrade draft build */
    upgradePending: false, draft: [], /* survey pauses while choosing */
    flareWindows: FLARE_WINDOWS.slice(),
    stormFrontR: 1750, inStormFront: false, shieldInvulnUntil: 0,
    tutorial: { thrust: false, lock: false, scan: false },
    scansDone: 0, mined: 0, slingshots: 0,
    target: null,            // locked planet / comet / gate object
    scan: null,              // { body, progress } while scanning
    prompt: '',              // context prompt text ('' = none)
    promptBody: null,
    anomalyFired: false,
    difficulty: 'standard', stormAt: STORM_AT,
    ending: null,            // null | 'express' (core only) | 'full'
    outerFirst: false,       // first scan was an outer world (route fork)
    cargoAnnounced: false, coreAnnounced: false,
    stormWarned: 0,
    flare: 'none',           /* none | warning | active */
    fuelWarned: false,
    strandedTimer: 0,
    gateWarnedAt: -99,
    cam: { x: 0, y: 0, zoom: 0.62 },
    particles: [],
    shockwaves: [],
    trail: [],
    shake: 0,
    message: ''
  };

  function reset() {
    S.reset();
    state.mode = 'menu'; state.paused = false; state.help = false;
    state.time = 0; state.warp = 1;
    /* Start in a clean circular orbit just outside Vespera's lane, already
       moving — the player feels gravity and drift from the first second. */
    var r = 368, a = 2.62;
    var v = Math.sqrt(S.STAR.mu / r);
    state.ship.x = Math.cos(a) * r;
    state.ship.y = Math.sin(a) * r;
    state.ship.vx = -Math.sin(a) * v;
    state.ship.vy = Math.cos(a) * v;
    state.ship.angle = Math.atan2(state.ship.vy, state.ship.vx);
    state.ship.thrusting = false; state.ship.braking = false;
    state.ship.thrustLevel = 0;
    state.fuel = DIFFICULTIES[state.difficulty].fuel;
    state.fuelMax = FUEL_MAX;
    state.upgrades = {}; state.shield = 0;
    state.upgradePending = false; state.draft = [];
    state.flareWindows = rollFlares();
    state.stormFrontR = 1750; state.inStormFront = false;
    state.shieldInvulnUntil = 0;
    state.tutorial = { thrust: false, lock: false, scan: false };
    state.stormAt = DIFFICULTIES[state.difficulty].stormAt;
    state.ending = null; state.outerFirst = false;
    state.cargoAnnounced = false; state.coreAnnounced = false;
    state.samples = 0; state.cores = 0;
    state.scansDone = 0; state.mined = 0; state.slingshots = 0;
    state.target = S.PLANETS[1]; /* Vespera, close and generous */
    state.scan = null; state.prompt = ''; state.promptBody = null;
    state.anomalyFired = false; state.stormWarned = 0;
    state.flare = 'none'; state.fuelWarned = false; state.strandedTimer = 0;
    state.gateWarnedAt = -99;
    state.cam.x = state.ship.x; state.cam.y = state.ship.y; state.cam.zoom = 0.62;
    state.particles.length = 0; state.shockwaves.length = 0;
    state.trail.length = 0; state.shake = 0;
  }

  function dist(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function cargoReady() {
    return state.samples >= NEED_SAMPLES && state.cores >= NEED_CORES;
  }
  /* The gate answers to the core alone. Samples decide which ending:
     core-only = express departure, samples+core = the full survey. */
  function gateState() {
    if (cargoReady()) return 'full';
    if (state.cores >= NEED_CORES) return 'express';
    return 'locked';
  }
  function setDifficulty(key) {
    if (!DIFFICULTIES[key]) return state.difficulty;
    state.difficulty = key;
    state.stormAt = DIFFICULTIES[key].stormAt;
    if (state.mode === 'menu') state.fuel = DIFFICULTIES[key].fuel;
    return key;
  }
  function stormLabel() {
    var t = state.stormAt;
    return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
  }

  /* Nearest body the player could scan right now (planet or comet). */
  function ringOf(body) {
    return body.scanRing *
      (PD.Upgrades ? PD.Upgrades.scanRingMult(state) : 1);
  }
  function scannableBody() {
    var sh = state.ship, best = null, bestD = 1e9;
    S.PLANETS.forEach(function (p) {
      if (p.scanned) return;
      var d = dist(sh.x, sh.y, p.x, p.y);
      if (d < ringOf(p) && d < bestD) { best = p; bestD = d; }
    });
    if (S.comet.revealed && !S.comet.scanned) {
      var dc = dist(sh.x, sh.y, S.comet.x, S.comet.y);
      if (dc < ringOf(S.comet) && dc < bestD) { best = S.comet; bestD = dc; }
    }
    if (S.wreck.revealed && !S.wreck.scanned) {
      var dw = dist(sh.x, sh.y, S.wreck.x, S.wreck.y);
      if (dw < ringOf(S.wreck) && dw < bestD) best = S.wreck;
    }
    return best;
  }
  function mineableAsteroid() {
    var sh = state.ship, best = null, bestD = 62;
    for (var i = 0; i < S.asteroids.length; i++) {
      var a = S.asteroids[i];
      if (a.mined || !a.rich) continue;
      var d = dist(sh.x, sh.y, a.x, a.y);
      if (d < bestD) { best = a; bestD = d; }
    }
    return best;
  }

  /* Events are queued for the HUD/audio layer to present. */
  var events = [];
  function emit(type, data) { events.push({ type: type, data: data }); }
  function drainEvents() { var e = events; events = []; return e; }

  function finishScan(body) {
    body.scanned = true;
    state.scan = null;
    state.scansDone++;
    var y = body.yield;
    state.samples += y.samples;
    state.cores += y.cores;
    state.fuel = Math.min(state.fuelMax, state.fuel + y.fuel);
    emit('discovery', { body: body });
    /* v6: every discovery drafts an upgrade; the survey pauses until
       the pilot picks (keys 1-3 / click). Build choice is the game. */
    if (PD.Upgrades) {
      state.draft = PD.Upgrades.draftFor(state.scansDone);
      state.upgradePending = true;
    }
    /* Route fork: scan order decides which discovery breaks first.
       An outer world first (Boreas and beyond) resolves the comet
       anomaly immediately; an inner start hears the Kestrel-9 beacon
       first. The other signal follows on the second scan either way —
       so pushing outward early buys comet time, staying in buys fuel. */
    if (state.scansDone === 1) {
      state.outerFirst = !!(body.orbit && body.orbit >= 700);
      if (state.outerFirst && !state.anomalyFired) {
        state.anomalyFired = true;
        S.comet.revealed = true;
        emit('anomaly', { body: S.comet, early: true });
      } else if (!S.wreck.revealed) {
        S.wreck.revealed = true;
        emit('wreck', { body: S.wreck });
      }
    } else if (state.scansDone === 2) {
      if (!state.anomalyFired) {
        state.anomalyFired = true;
        S.comet.revealed = true;
        emit('anomaly', { body: S.comet, early: false });
      } else if (!S.wreck.revealed) {
        S.wreck.revealed = true;
        emit('wreck', { body: S.wreck });
      }
    }
    if (cargoReady() && !state.cargoAnnounced) {
      state.cargoAnnounced = true;
      emit('cargo-ready', {});
    } else if (state.cores >= NEED_CORES && !state.coreAnnounced) {
      /* Core aboard, samples short: the gate is already open. Staying
         for the full survey is now a choice, not a requirement. */
      state.coreAnnounced = true;
      emit('core-route', {});
    }
  }

  /* Scan timing ring (v6): while scanning, a ring shrinks toward the
     green target band on a 1.2 s cycle. Pressing E as it crosses the
     band surges the scan (+35% progress, +6 fuel); mistiming costs a
     beat. One attempt per cycle — rhythm, not mashing. */
  var PULSE_CYCLE = PD.Dynamic.PULSE_CYCLE;
  var pulsePhase = PD.Dynamic.pulsePhase;
  var pulseQuality = PD.Dynamic.pulseQuality;
  function tryScanPulse() {
    var scan = state.scan;
    if (!scan) return null;
    var cycle = Math.floor(scan.progress / PULSE_CYCLE);
    if (scan.pulseCycle === cycle) return null;
    scan.pulseCycle = cycle;
    if (pulseQuality(pulsePhase(scan)) === 'hit') {
      scan.progress += scan.needed * 0.35;
      scan.pulseHits = (scan.pulseHits || 0) + 1;
      state.fuel = Math.min(state.fuelMax, state.fuel + 6);
      emit('scan-pulse', { body: scan.body, hit: true });
      if (scan.progress >= scan.needed) finishScan(scan.body);
      return 'hit';
    }
    scan.progress = Math.max(0, scan.progress - 0.18);
    emit('scan-pulse', { body: scan.body, hit: false });
    return 'miss';
  }

  function pickUpgrade(id) {
    if (!state.upgradePending || state.draft.indexOf(id) < 0) return null;
    var def = PD.Upgrades.apply(state, id);
    state.upgradePending = false;
    state.draft = [];
    emit('upgrade-picked', { def: def });
    return def;
  }

  function tryAction() {
    if (state.mode !== 'flying' || state.upgradePending) return;
    if (state.scan) { tryScanPulse(); return; }
    var body = scannableBody();
    if (body) {
      /* Salvage is slow work: the wreck takes 6 s, planets 2.4 s;
         the Wide Scanner upgrade cuts both. */
      var base = body === S.wreck ? 6 : 2.4;
      state.scan = { body: body, progress: 0, pulseHits: 0, pulseCycle: -1,
        needed: base * (PD.Upgrades ? PD.Upgrades.scanTimeMult(state) : 1) };
      state.tutorial.scan = true;
      emit('scan-start', { body: body });
      return;
    }
    var rock = mineableAsteroid();
    if (rock) {
      rock.mined = true;
      state.mined++;
      state.fuel = Math.min(state.fuelMax, state.fuel + 20);
      emit('mined', { rock: rock });
    }
  }

  /* Per-frame rule checks, called after physics with sim dt. */
  function updateRules(dt) {
    var sh = state.ship;
    if (state.mode !== 'flying' || state.upgradePending) return;

    /* Scanning: stay inside the ring; drifting out pauses (not cancels)
       progress — forgiving on purpose, gravity is opponent enough. */
    if (state.scan) {
      var b = state.scan.body;
      var d = dist(sh.x, sh.y, b.x, b.y);
      if (d < ringOf(b) * 1.25) {
        state.scan.progress += dt;
        if (state.scan.progress >= state.scan.needed) finishScan(b);
      }
    }

    /* Context prompt */
    if (state.scan) {
      state.prompt = (state.scan.body === S.wreck ? 'Salvaging ' : 'Scanning ') +
        state.scan.body.name + '… press E as the ring hits green (+scan, +fuel)';
      state.promptBody = state.scan.body;
    } else {
      var sb = scannableBody();
      if (sb === S.wreck) { state.prompt = 'Salvage ' + sb.name + ' (+45 fuel, slow)'; state.promptBody = sb; }
      else if (sb) { state.prompt = 'Scan ' + sb.name + ' (' + sb.kind + ')'; state.promptBody = sb; }
      else if (mineableAsteroid()) { state.prompt = 'Mine asteroid (+20 fuel)'; state.promptBody = null; }
      else if (state.target && PD.Physics) {
        /* Brake damping hint: closing fast on the lock, show the room
           a full retro burn needs so the stop is planned, not panicked. */
        var tg = state.target;
        var dx = tg.x - sh.x, dy = tg.y - sh.y;
        var dd = Math.sqrt(dx * dx + dy * dy);
        var rvx = sh.vx - (tg.vx || 0), rvy = sh.vy - (tg.vy || 0);
        var rel = Math.sqrt(rvx * rvx + rvy * rvy);
        var closing = dd > 1 ? (dx * rvx + dy * rvy) / dd : 0;
        if (rel > 30 && dd < 540 && closing > 12) {
          state.prompt = 'Closing at ' + Math.round(rel) + ' — Space brake needs ≈' +
            Math.round(PD.Physics.stoppingDistance(rel)) + ' km to stop';
          state.promptBody = null;
        } else { state.prompt = ''; state.promptBody = null; }
      }
      else { state.prompt = ''; state.promptBody = null; }
    }

    /* Solar flare state machine: warning → active wind → clear. */
    var flareNow = 'none';
    var wins = state.flareWindows || FLARE_WINDOWS;
    for (var fi = 0; fi < wins.length; fi++) {
      var w0 = wins[fi][0], w1 = wins[fi][1];
      if (state.time >= w0 && state.time < w1) flareNow = 'active';
      else if (state.time >= w0 - 25 && state.time < w0) flareNow = 'warning';
    }
    if (flareNow !== state.flare) {
      state.flare = flareNow;
      emit('flare', { phase: flareNow });
    }

    /* The mission clock bites: a solar storm closes the gate lane at
       15:00, so waiting out a bad window is a real trade-off. */
    if (state.time >= state.stormAt) return lose('storm');
    if (state.time >= state.stormAt - 120 && state.stormWarned < 2) {
      state.stormWarned = 2; emit('storm-warn', { left: state.stormAt - state.time });
    } else if (state.time >= state.stormAt - 300 && state.stormWarned < 1) {
      state.stormWarned = 1; emit('storm-warn', { left: state.stormAt - state.time });
    }

    /* Storm front: outside the closing wall, charged wind eats fuel. */
    state.stormFrontR = stormFrontRadius(state.time, state.stormAt);
    var shipR = Math.sqrt(sh.x * sh.x + sh.y * sh.y);
    var outsideFront = state.time >= state.stormAt - 300 &&
      shipR > state.stormFrontR;
    if (outsideFront) {
      state.fuel = Math.max(0, state.fuel - 1.2 * dt);
      state.shake = Math.max(state.shake, 2.2);
      if (!state.inStormFront) {
        state.inStormFront = true;
        emit('storm-front', {});
      }
    } else state.inStormFront = false;

    /* Collisions: star and planet surfaces are fatal — unless an
       Aegis Shield charge throws the ship clear (v6). Scan rings sit
       well outside surfaces, so a careful pilot never has to graze. */
    if (dist(sh.x, sh.y, 0, 0) < S.STAR.r + 4) {
      if (!shieldSave(0, 0, S.STAR.r)) return lose('star');
    }
    for (var i = 0; i < S.PLANETS.length; i++) {
      var p = S.PLANETS[i];
      if (dist(sh.x, sh.y, p.x, p.y) < p.size + 3) {
        if (!shieldSave(p.x, p.y, p.size)) return lose('planet', p);
        break;
      }
    }

    /* The gate: core aboard = departure (express or full by samples);
       without the core, a locked door. */
    var gd = dist(sh.x, sh.y, S.gate.x, S.gate.y);
    if (gd < S.gate.size + 14) {
      if (gateState() !== 'locked') return win();
      if (state.time - state.gateWarnedAt > 6) {
        state.gateWarnedAt = state.time;
        emit('gate-locked', {});
      }
    }

    /* Stranded: empty tanks are not instant death — drift, mine, or ride
       gravity to a harvest. Warn once the moment tanks hit empty, then
       only a slow, hopeless drift (10 s, no salvage in reach) ends it. */
    if (state.fuel <= 0) {
      if (!state.fuelWarned) {
        state.fuelWarned = true;
        emit('fuel-empty', {});
      }
      var speed = Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy);
      if (speed < 20 && !mineableAsteroid() && !scannableBody()) {
        state.strandedTimer += dt;
        if (state.strandedTimer > 10) return lose('stranded');
      } else state.strandedTimer = Math.max(0, state.strandedTimer - dt);
    } else { state.strandedTimer = 0; state.fuelWarned = false; }
  }

  /* Aegis Shield save: bounce math in dynamic-events.js. */
  function shieldSave(cx, cy, surfaceR) {
    if (!PD.Dynamic.shieldBounce(state, cx, cy, surfaceR)) return false;
    emit('shield-save', { left: state.shield });
    return true;
  }

  function win() {
    state.mode = 'won';
    state.ending = cargoReady() ? 'full' : 'express';
    emit('won', { ending: state.ending });
  }
  function lose(cause, body) {
    if (state.mode !== 'flying') return;
    state.mode = 'lost';
    state.shake = 14;
    emit('lost', { cause: cause, body: body || null });
  }

  function objectiveText() { return PD.Objective.text(state); }

  function discoveriesFound() {
    var n = 0;
    S.PLANETS.forEach(function (pl) { if (pl.scanned) n++; });
    if (S.comet.scanned) n++;
    if (S.wreck.scanned) n++;
    return n;
  }
  /* Scoring lives in score-system.js (PD.Score). */
  function scoreBreakdown() { return PD.Score.breakdown(state); }

  reset();
  return {
    state: state, reset: reset, updateRules: updateRules,
    tryAction: tryAction, drainEvents: drainEvents,
    cargoReady: cargoReady, gateState: gateState,
    objectiveText: objectiveText, setDifficulty: setDifficulty,
    stormLabel: stormLabel, DIFFICULTIES: DIFFICULTIES,
    scoreBreakdown: scoreBreakdown, discoveriesFound: discoveriesFound,
    pickUpgrade: pickUpgrade, ringOf: ringOf,
    pulsePhase: pulsePhase, pulseQuality: pulseQuality,
    tryScanPulse: tryScanPulse, stormFrontRadius: stormFrontRadius,
    rollFlares: rollFlares,
    NEED_SAMPLES: NEED_SAMPLES, NEED_CORES: NEED_CORES, FUEL_MAX: FUEL_MAX,
    STORM_AT: STORM_AT, FLARE_WINDOWS: FLARE_WINDOWS
  };
})();
