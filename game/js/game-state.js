/* Perihelion Drift — central game state and the rules of the survey:
   scanning, mining, the anomaly event, winning and losing. Rendering and
   input live elsewhere; this file only decides what is true. */
window.PD = window.PD || {};

PD.Game = (function () {
  'use strict';
  var S = PD.System;

  var NEED_SAMPLES = 4, NEED_CORES = 1, FUEL_MAX = 160;
  var STORM_AT = 900; /* 15:00 — the solar storm closes the gate lane */
  /* Solar flares: warned 25 s ahead, then 18 s of outward solar wind.
     Riding it outward is free speed; fighting it inward is a tax. */
  var FLARE_WINDOWS = [[240, 258], [545, 563]];

  var state = {
    mode: 'menu',            // menu | flying | won | lost
    paused: false, help: false,
    time: 0, warp: 1,
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: 0, thrusting: false, braking: false },
    fuel: 120, samples: 0, cores: 0,
    scansDone: 0, mined: 0, slingshots: 0,
    target: null,            // locked planet / comet / gate object
    scan: null,              // { body, progress } while scanning
    prompt: '',              // context prompt text ('' = none)
    promptBody: null,
    anomalyFired: false,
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
    state.fuel = 120; state.samples = 0; state.cores = 0;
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

  /* Nearest body the player could scan right now (planet or comet). */
  function scannableBody() {
    var sh = state.ship, best = null, bestD = 1e9;
    S.PLANETS.forEach(function (p) {
      if (p.scanned) return;
      var d = dist(sh.x, sh.y, p.x, p.y);
      if (d < p.scanRing && d < bestD) { best = p; bestD = d; }
    });
    if (S.comet.revealed && !S.comet.scanned) {
      var dc = dist(sh.x, sh.y, S.comet.x, S.comet.y);
      if (dc < S.comet.scanRing && dc < bestD) { best = S.comet; bestD = dc; }
    }
    if (S.wreck.revealed && !S.wreck.scanned) {
      var dw = dist(sh.x, sh.y, S.wreck.x, S.wreck.y);
      if (dw < S.wreck.scanRing && dw < bestD) best = S.wreck;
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
    state.fuel = Math.min(FUEL_MAX, state.fuel + y.fuel);
    emit('discovery', { body: body });
    /* First scan also picks up the Kestrel-9's drifting beacon. */
    if (state.scansDone === 1 && !S.wreck.revealed) {
      S.wreck.revealed = true;
      emit('wreck', { body: S.wreck });
    }
    /* Discovery changes the route: after the second scan, a signal that
       was hiding in the noise resolves into the Halo Comet. */
    if (state.scansDone === 2 && !state.anomalyFired) {
      state.anomalyFired = true;
      S.comet.revealed = true;
      emit('anomaly', { body: S.comet });
    }
    if (cargoReady()) emit('cargo-ready', {});
  }

  function tryAction() {
    if (state.mode !== 'flying' || state.scan) return;
    var body = scannableBody();
    if (body) {
      /* Salvage is slow work: the wreck takes 6 s, planets 2.4 s. */
      state.scan = { body: body, progress: 0, needed: body === S.wreck ? 6 : 2.4 };
      emit('scan-start', { body: body });
      return;
    }
    var rock = mineableAsteroid();
    if (rock) {
      rock.mined = true;
      state.mined++;
      state.fuel = Math.min(FUEL_MAX, state.fuel + 20);
      emit('mined', { rock: rock });
    }
  }

  /* Per-frame rule checks, called after physics with sim dt. */
  function updateRules(dt) {
    var sh = state.ship;
    if (state.mode !== 'flying') return;

    /* Scanning: stay inside the ring; drifting out pauses (not cancels)
       progress — forgiving on purpose, gravity is opponent enough. */
    if (state.scan) {
      var b = state.scan.body;
      var d = dist(sh.x, sh.y, b.x, b.y);
      if (d < b.scanRing * 1.25) {
        state.scan.progress += dt;
        if (state.scan.progress >= state.scan.needed) finishScan(b);
      }
    }

    /* Context prompt */
    if (state.scan) {
      state.prompt = (state.scan.body === S.wreck ? 'Salvaging ' : 'Scanning ') +
        state.scan.body.name + '… hold position in the ring';
      state.promptBody = state.scan.body;
    } else {
      var sb = scannableBody();
      if (sb === S.wreck) { state.prompt = 'Salvage ' + sb.name + ' (+45 fuel, slow)'; state.promptBody = sb; }
      else if (sb) { state.prompt = 'Scan ' + sb.name + ' (' + sb.kind + ')'; state.promptBody = sb; }
      else if (mineableAsteroid()) { state.prompt = 'Mine asteroid (+20 fuel)'; state.promptBody = null; }
      else { state.prompt = ''; state.promptBody = null; }
    }

    /* Solar flare state machine: warning → active wind → clear. */
    var flareNow = 'none';
    for (var fi = 0; fi < FLARE_WINDOWS.length; fi++) {
      var w0 = FLARE_WINDOWS[fi][0], w1 = FLARE_WINDOWS[fi][1];
      if (state.time >= w0 && state.time < w1) flareNow = 'active';
      else if (state.time >= w0 - 25 && state.time < w0) flareNow = 'warning';
    }
    if (flareNow !== state.flare) {
      state.flare = flareNow;
      emit('flare', { phase: flareNow });
    }

    /* The mission clock bites: a solar storm closes the gate lane at
       15:00, so waiting out a bad window is a real trade-off. */
    if (state.time >= STORM_AT) return lose('storm');
    if (state.time >= 780 && state.stormWarned < 2) {
      state.stormWarned = 2; emit('storm-warn', { left: STORM_AT - state.time });
    } else if (state.time >= 600 && state.stormWarned < 1) {
      state.stormWarned = 1; emit('storm-warn', { left: STORM_AT - state.time });
    }

    /* Collisions: star and planet surfaces are fatal. Scan rings sit well
       outside surfaces, so a careful pilot never has to graze. */
    if (dist(sh.x, sh.y, 0, 0) < S.STAR.r + 4) return lose('star');
    for (var i = 0; i < S.PLANETS.length; i++) {
      var p = S.PLANETS[i];
      if (dist(sh.x, sh.y, p.x, p.y) < p.size + 3) return lose('planet', p);
    }

    /* The gate: cargo aboard = victory; without it, a locked door. */
    var gd = dist(sh.x, sh.y, S.gate.x, S.gate.y);
    if (gd < S.gate.size + 14) {
      if (cargoReady()) return win();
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

  function win() {
    state.mode = 'won';
    emit('won', {});
  }
  function lose(cause, body) {
    if (state.mode !== 'flying') return;
    state.mode = 'lost';
    state.shake = 14;
    emit('lost', { cause: cause, body: body || null });
  }

  function objectiveText() {
    if (cargoReady()) return 'Cargo aboard — ride gravity out to the Jump Gate and go home.';
    var parts = [];
    if (state.samples < NEED_SAMPLES)
      parts.push('gather samples (' + state.samples + '/' + NEED_SAMPLES + ')');
    if (state.cores < NEED_CORES) parts.push('recover the data core on Umbra');
    var t = 'Objective: scan planets to ' + parts.join(' and ') + ', then reach the jump gate.';
    if (S.comet.revealed && !S.comet.scanned)
      t += ' The Halo Comet signal is live — worth a detour.';
    else if (S.wreck.revealed && !S.wreck.scanned)
      t += ' Kestrel-9 wreck drifting: salvage trades time for fuel.';
    if (state.flare === 'warning')
      t += ' ⚠ Solar flare inbound — wind will blow outward.';
    else if (state.flare === 'active')
      t += ' ☀ Flare wind blowing outward — ride it or shelter behind a planet.';
    if (state.time >= 600) {
      var left = Math.max(0, STORM_AT - state.time);
      t += ' Solar storm closes the gate in ' +
        Math.floor(left / 60) + ':' + ('0' + Math.floor(left % 60)).slice(-2) + '.';
    }
    return t;
  }

  reset();
  return {
    state: state, reset: reset, updateRules: updateRules,
    tryAction: tryAction, drainEvents: drainEvents,
    cargoReady: cargoReady, objectiveText: objectiveText,
    NEED_SAMPLES: NEED_SAMPLES, NEED_CORES: NEED_CORES, FUEL_MAX: FUEL_MAX,
    STORM_AT: STORM_AT, FLARE_WINDOWS: FLARE_WINDOWS
  };
})();
