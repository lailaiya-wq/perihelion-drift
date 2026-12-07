/* Perihelion Drift — boot and main loop.
   Fixed-step simulation (warp multiplies steps, never step size), event
   presentation (log / card / toast / audio) and the slingshot detector.
   Particles live in particle-system.js, camera in camera-control.js. */
window.PD = window.PD || {};

(function () {
  'use strict';
  var S = PD.System, G = PD.Game, state = G.state;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var STEP = 1 / 60;
  var accumulator = 0, lastTs = 0;
  var scanTickAt = 0;
  var slingCooldownUntil = 0, prevSpeed = 0, nearPlanet = null;

  PD.Log.init();
  PD.Hud.init();
  PD.Log.seedBriefing(G.stormLabel());
  var saveTimer = 0;
  function autosave() { if (PD.Save) PD.Save.save(state); }

  /* ---------- overlays ---------- */
  var ovStart = document.getElementById('overlay-start');
  var ovHelp = document.getElementById('overlay-help');
  var ovEnd = document.getElementById('overlay-end');
  var pausedTag = document.getElementById('paused-tag');

  function launch() {
    PD.Audio.init();
    if (state.mode === 'menu') {
      if (PD.Save) PD.Save.clear(); /* fresh survey replaces the save */
      G.reset();
      state.mode = 'flying';
      state.mode = 'flying';
      /* The menu backdrop turns, but every survey launches from the same
         fixed phase — deterministic starts, stable screenshots. */
      state.time = 0;
      S.updatePlanets(0); S.updateAsteroids(0);
      S.gatePosAt(0, S.gate); S.cometPosAt(0, S.comet); S.wreckPosAt(0, S.wreck);
      PD.Camera.snapToShip(state, 0.62);
      PD.Log.seedBriefing(G.stormLabel());
      ovStart.classList.add('hidden');
      PD.Hud.toast('SURVEY UNDERWAY — GOOD HUNTING');
    }
  }
  function restart() {
    if (PD.Save) PD.Save.clear();
    if (PD.DraftUi) PD.DraftUi.hide();
    G.reset();
    state.mode = 'flying';
    ovStart.classList.add('hidden');
    ovEnd.classList.add('hidden');
    ovHelp.classList.add('hidden');
    pausedTag.classList.add('hidden');
    PD.Hud.hideCard();
    PD.Log.seedBriefing(G.stormLabel());
    PD.Audio.init();
    PD.Hud.toast('NEW SURVEY — FRESH TANKS, SAME SKY');
  }
  document.getElementById('btn-launch').addEventListener('click', launch);
  /* Continue (v6): restore the autosaved survey from localStorage. */
  var btnContinue = document.getElementById('btn-continue');
  function refreshContinue() {
    if (!btnContinue || !PD.Save) return;
    var d = PD.Save.load();
    btnContinue.classList.toggle('hidden', !d);
    if (d) btnContinue.textContent = '↻  ' + PD.Save.describe(d);
  }
  refreshContinue();
  if (btnContinue) btnContinue.addEventListener('click', function () {
    var d = PD.Save && PD.Save.load();
    if (!d) { refreshContinue(); return; }
    PD.Audio.init();
    G.reset();
    PD.Save.apply(state, d);
    state.mode = 'flying';
    S.updatePlanets(state.time); S.updateAsteroids(state.time);
    S.gatePosAt(state.time, S.gate); S.cometPosAt(state.time, S.comet);
    S.wreckPosAt(state.time, S.wreck);
    PD.Camera.snapToShip(state, 0.62);
    ovStart.classList.add('hidden');
    PD.Log.seedBriefing(G.stormLabel());
    PD.Log.add(state.time, 'Survey restored',
      'autosave loaded — ' + G.discoveriesFound() + '/' +
      S.DISCOVERY_TOTAL + ' discoveries, build intact.', 'good');
    PD.Hud.toast('SURVEY RESTORED — WELCOME BACK, PILOT');
  });
  /* Upgrade draft (v6): pick by click or keys 1-3. */
  function pickDraft(id) {
    var def = G.pickUpgrade(id);
    if (!def) return;
    PD.DraftUi.hide();
    PD.Audio.discovery();
    burst(state.ship.x, state.ship.y, '255,226,138', 46, 80);
    shockwave(state.ship.x, state.ship.y, '255,226,138', 64);
    PD.Hud.toast(def.icon + ' ' + def.name.toUpperCase() + ' INSTALLED');
    PD.Log.add(state.time, 'Upgrade installed',
      def.name + ' ×' + PD.Upgrades.count(state, id) + ' — ' + def.desc, 'good');
    autosave();
  }
  if (PD.DraftUi) PD.DraftUi.init({ onPick: pickDraft });
  document.getElementById('btn-again').addEventListener('click', restart);
  /* Difficulty picker (menu): fuel + storm clock, two tiers. */
  var diffNote = document.getElementById('diff-note');
  function pickDifficulty(key) {
    G.setDifficulty(key);
    var d = G.DIFFICULTIES[state.difficulty];
    document.querySelectorAll('.diff-btn').forEach(function (b) {
      b.classList.toggle('selected', b.getAttribute('data-diff') === state.difficulty);
    });
    if (diffNote) diffNote.textContent =
      d.label + ' · ' + d.fuel + ' fuel · storm closes the gate at ' + G.stormLabel();
    PD.Log.seedBriefing(G.stormLabel());
  }
  document.querySelectorAll('.diff-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      PD.Audio.init();
      pickDifficulty(b.getAttribute('data-diff'));
    });
  });
  pickDifficulty(state.difficulty);
  document.getElementById('btn-help-close').addEventListener('click', function () {
    state.help = false;
    ovHelp.classList.add('hidden');
  });

  /* ---------- input ----------
     Keyboard/mouse (input-controls.js) and touch (touch-controls.js,
     v7) funnel into the same press/click handlers, so a SCAN button
     and the E key can never drift apart. */
  function handlePress(key) {
    PD.Audio.init();
    if (state.mode === 'menu') {
      if (key === '1') pickDifficulty('standard');
      else if (key === '2') pickDifficulty('perihelion');
      else if (key === 'enter' || key === ' ') launch();
      return;
    }
    if (state.upgradePending && ['1', '2', '3'].indexOf(key) >= 0) {
      pickDraft(state.draft[Number(key) - 1]);
      return;
    }
    if (key === 'r') { restart(); return; }
    if (state.mode !== 'flying') return;
    if (key === 'e') G.tryAction();
    else if (key === 't') cycleWarp(1, true);
    else if (key === '+' || key === '=') cycleWarp(1);
    else if (key === '-' || key === '_') cycleWarp(-1);
    else if (key === 'p' || key === 'escape') togglePause();
    else if (key === 'h') toggleHelp();
    else if (key === 'm') {
      var muted = PD.Audio.toggleMute();
      PD.Hud.toast(muted ? 'AUDIO MUTED' : 'AUDIO ON');
    }
  }
  function handleClick(sx, sy) {
    PD.Audio.init();
    if (state.mode !== 'flying') return;
    var w = PD.Render.screenToWorld(state, sx, sy);
    var candidates = S.PLANETS.slice();
    if (S.comet.revealed) candidates.push(S.comet);
    if (S.wreck.revealed) candidates.push(S.wreck);
    candidates.push(S.gate);
    var best = null, bestD = 90 / state.cam.zoom;
    candidates.forEach(function (b) {
      var d = Math.hypot(b.x - w.x, b.y - w.y);
      if (d < bestD) { best = b; bestD = d; }
    });
    if (best) {
      state.target = best;
      state.tutorial.lock = true;
      PD.Audio.lock();
      PD.Log.add(state.time, 'Target locked', best.name + ' — ' + best.kind + '.', '');
    }
  }
  PD.Input.init(canvas, {
    onPress: handlePress,
    onClick: handleClick,
    onWheel: function (deltaY) { PD.Camera.zoomBy(state, deltaY); }
  });
  /* Touch (v7): stick vector merges into the step below; SCAN/PULSE
     buttons are the E press; a tap locks like a click. Hidden until
     the first touch, so the desktop HUD is unchanged. */
  if (PD.Touch) PD.Touch.init(canvas, {
    onAction: function (kind) {
      handlePress(kind === 'warp' ? 't' : kind === 'pause' ? 'p' : 'e');
    },
    onTap: handleClick
  });

  function cycleWarp(dir, wrap) {
    var levels = [1, 2, 4, 8];
    var i = levels.indexOf(state.warp);
    i = Math.max(0, Math.min(levels.length - 1, i + dir));
    if (wrap && dir > 0 && state.warp === 8) i = 0;
    state.warp = levels[i];
    PD.Hud.toast('TIME WARP ×' + state.warp);
  }
  function togglePause() {
    state.paused = !state.paused;
    pausedTag.classList.toggle('hidden', !state.paused);
  }
  function toggleHelp() {
    state.help = !state.help;
    ovHelp.classList.toggle('hidden', !state.help);
  }

  /* ---------- events → presentation ---------- */
  function yieldText(y) {
    var parts = [];
    if (y.samples) parts.push('◆ +' + y.samples + ' sample' + (y.samples > 1 ? 's' : ''));
    if (y.cores) parts.push('⬢ +1 DATA CORE');
    if (y.fuel) parts.push('⛽ +' + y.fuel + ' fuel');
    return parts.join('   ·   ');
  }
  function handleEvents() {
    G.drainEvents().forEach(function (ev) {
      var b = ev.data.body;
      if (ev.type === 'scan-start') {
        PD.Audio.scanStart();
      } else if (ev.type === 'discovery') {
        PD.Audio.discovery();
        burst(b.x, b.y, '140,255,190', 72, 85);
        shockwave(b.x, b.y, '140,255,190', (b.scanRing || 80) * 1.15);
        shockwave(state.ship.x, state.ship.y, '255,240,200', 46);
        PD.Hud.showCard('DISCOVERY — ' + b.kind.toUpperCase(), b.name, b.lore, yieldText(b.yield));
        PD.Log.add(state.time, b.name + ' scanned',
          yieldText(b.yield).replace(/[◆⬢⛽]/g, '').trim() +
          '. Discovery ' + G.discoveriesFound() + '/' + S.DISCOVERY_TOTAL + '.', 'good');
        if (b.yield.cores) PD.Hud.toast('DATA CORE RECOVERED');
        if (state.upgradePending && PD.DraftUi)
          PD.DraftUi.show(state, b.name);
        autosave();
      } else if (ev.type === 'wreck') {
        PD.Audio.anomaly();
        PD.Hud.toast('DRIFTING WRECK DETECTED — KESTREL-9');
        PD.Log.add(state.time, 'Wreck beacon',
          'Kestrel-9 adrift near the belt. Salvage: +45 fuel, but slow. Click her to lock.', 'warn');
      } else if (ev.type === 'flare') {
        if (ev.data.phase === 'warning') {
          PD.Audio.alarm();
          PD.Hud.toast('☀ SOLAR FLARE INBOUND — 25s');
          PD.Log.add(state.time, 'Flare warning',
            'solar wind will blow outward. Plan the burn around it.', 'warn');
        } else if (ev.data.phase === 'active') {
          PD.Hud.toast('☀ FLARE WIND BLOWING OUTWARD');
          PD.Log.add(state.time, 'Flare active',
            'ride the wind outward free, or pay to fight inward.', 'warn');
        } else {
          PD.Log.add(state.time, 'Flare passed', 'the wind dies. Normal gravity rules resume.', '');
        }
      } else if (ev.type === 'fuel-empty') {
        PD.Audio.alarm();
        PD.Hud.toast('⚠ TANKS EMPTY — MINE, SALVAGE, OR DRIFT HOME');
        PD.Log.add(state.time, 'Tanks empty',
          'no thrust. Belt rocks, ice worlds and the wreck still work.', 'warn');
      } else if (ev.type === 'anomaly') {
        PD.Audio.anomaly();
        PD.Hud.toast(ev.data.early
          ? '⚠ OUTER SIGNAL RESOLVED EARLY — HALO COMET'
          : '⚠ ANOMALOUS SIGNAL RESOLVED — HALO COMET');
        PD.Log.add(state.time, 'Anomaly signal',
          ev.data.early
            ? 'scanning the outer system first resolved it early: a beacon in a comet tail, diving now. The wreck beacon is still buried in noise.'
            : 'a beacon in a comet tail. New target available — click the Halo Comet.', 'anomaly');
        state.target = S.comet;
      } else if (ev.type === 'core-route') {
        PD.Hud.toast('CORE ABOARD — GATE OPEN: EXPRESS, OR FINISH THE SAMPLES');
        PD.Log.add(state.time, 'Route fork',
          'the core alone opens the gate. Depart now for an express ending, or gather ' +
          G.NEED_SAMPLES + ' samples for the full survey.', 'anomaly');
        state.target = S.gate;
      } else if (ev.type === 'cargo-ready') {
        PD.Hud.toast('CARGO COMPLETE — THE GATE IS OPEN');
        PD.Log.add(state.time, 'Cargo complete', 'samples + core aboard. Route to the jump gate.', 'good');
        state.target = S.gate;
      } else if (ev.type === 'scan-pulse') {
        if (ev.data.hit) {
          PD.Audio.scanTick(1);
          burst(state.ship.x, state.ship.y, '255,226,138', 26, 70);
          PD.Hud.toast('✦ SCAN PULSE — SURGE +6 FUEL');
        } else PD.Hud.toast('PULSE MISTIMED — WAIT FOR THE GREEN BAND');
      } else if (ev.type === 'shield-save') {
        PD.Audio.crash();
        burst(state.ship.x, state.ship.y, '140,220,255', 70, 110);
        shockwave(state.ship.x, state.ship.y, '140,220,255', 90);
        PD.Hud.toast('⛡ AEGIS SHIELD SAVED THE SHIP — ' +
          ev.data.left + ' CHARGE' + (ev.data.left === 1 ? '' : 'S') + ' LEFT');
        PD.Log.add(state.time, 'Shield save',
          'impact absorbed and thrown clear. That charge is spent.', 'warn');
      } else if (ev.type === 'storm-front') {
        PD.Audio.alarm();
        PD.Hud.toast('⚠ OUTSIDE THE STORM FRONT — FUEL DRAINING');
        PD.Log.add(state.time, 'Storm front',
          'charged wind outside the wall eats fuel. Get inside it.', 'warn');
      } else if (ev.type === 'mined') {
        PD.Audio.mined();
        burst(ev.data.rock.x, ev.data.rock.y, '255,205,130', 34, 60);
        shockwave(ev.data.rock.x, ev.data.rock.y, '255,205,130', 52);
        PD.Log.add(state.time, 'Asteroid mined', '+20 fuel from the belt.', 'good');
      } else if (ev.type === 'storm-warn') {
        PD.Audio.alarm();
        var left = Math.ceil(ev.data.left);
        PD.Hud.toast('⚠ SOLAR STORM IN ' + Math.floor(left / 60) + ':' +
          ('0' + (left % 60)).slice(-2) + ' — GATE LANE CLOSING');
        PD.Log.add(state.time, 'Storm warning',
          'the gate lane closes at ' + G.stormLabel() + '. Finish the route.', 'warn');
      } else if (ev.type === 'gate-locked') {
        PD.Audio.alarm();
        PD.Hud.toast('GATE LOCKED — CARGO INCOMPLETE');
        PD.Log.add(state.time, 'Gate refused',
          'it answers to the Umbra data core. Samples decide the ending, the core decides the door.', 'warn');
      } else if (ev.type === 'won') {
        if (PD.Save) PD.Save.clear();
        PD.Audio.win();
        burst(state.ship.x, state.ship.y, '160,255,210', 90, 110);
        showEnd(true);
      } else if (ev.type === 'lost') {
        if (PD.Save) PD.Save.clear();
        if (PD.DraftUi) PD.DraftUi.hide();
        PD.Audio.crash();
        burst(state.ship.x, state.ship.y, '255,160,90', 90, 130);
        showEnd(false, ev.data);
      }
    });
  }

  function showEnd(won, data) { PD.EndScreen.show(state, won, data); }

  /* ---------- particles (particle-system.js) ---------- */
  function burst(x, y, rgb, count, speed) {
    PD.Particles.burst(state, x, y, rgb, count, speed);
  }
  function shockwave(x, y, rgb, maxR) {
    PD.Particles.shockwave(state, x, y, rgb, maxR);
  }

  /* ---------- slingshot detector ----------
     Close pass by a planet + real speed gain without burning = the
     signature move of the game. Celebrate it, count it, log it. */
  function detectSlingshot() {
    var sh = state.ship;
    var speed = Math.hypot(sh.vx, sh.vy);
    var closest = null, closestD = 1e9;
    S.PLANETS.forEach(function (p) {
      var d = Math.hypot(sh.x - p.x, sh.y - p.y);
      if (d < closestD) { closestD = d; closest = p; }
    });
    if (closestD < closest.size * PD.Physics.SLING_RADIUS_MULT) {
      if (nearPlanet !== closest) { nearPlanet = closest; prevSpeed = speed; }
      else if (!sh.thrusting && !sh.braking &&
               PD.Physics.slingshotWindow(closestD, closest.size, speed - prevSpeed) &&
               state.time > slingCooldownUntil) {
        state.slingshots++;
        slingCooldownUntil = state.time + 20;
        PD.Audio.slingshot();
        PD.Hud.toast('✦ SLINGSHOT OFF ' + closest.name.toUpperCase() + ' — FREE SPEED');
        var sailFuel = PD.Upgrades ? PD.Upgrades.sailFuel(state) : 0;
        if (sailFuel)
          state.fuel = Math.min(state.fuelMax, state.fuel + sailFuel);
        PD.Log.add(state.time, 'Slingshot',
          closest.name + ' threw you onward. That velocity cost no fuel.' +
          (sailFuel ? ' Solar Sail scooped +' + sailFuel + ' fuel.' : ''), 'good');
        burst(sh.x, sh.y, '140,225,255', 40, 90);
        shockwave(sh.x, sh.y, '140,225,255', 70);
        prevSpeed = speed;
      }
      if (speed < prevSpeed) prevSpeed = speed;
    } else nearPlanet = null;
  }

  /* ---------- simulation ---------- */
  function simulate(dtReal) {
    if (state.mode === 'menu') {
      /* Menu backdrop: the system turns slowly behind the title. */
      state.time += dtReal * 0.6;
      S.updatePlanets(state.time);
      S.updateAsteroids(state.time);
      S.gatePosAt(state.time, S.gate);
      S.cometPosAt(state.time, S.comet);
      S.wreckPosAt(state.time, S.wreck);
      PD.Camera.menuDrift(state, dtReal);
      return;
    }
    if (state.paused || state.help || state.upgradePending) return;

    accumulator += dtReal * state.warp;
    var guard = 0;
    while (accumulator >= STEP && guard < 40) {
      accumulator -= STEP; guard++;
      if (state.mode === 'flying') {
        /* Merge keyboard (digital) with the touch stick (analog):
           whichever hand is actually pushing wins, brake is either. */
        var input = PD.Input.thrustVector();
        if (PD.Touch) {
          var tv = PD.Touch.vector();
          if (Math.hypot(tv.x, tv.y) > Math.hypot(input.x, input.y)) {
            input.x = tv.x; input.y = tv.y;
          }
          input.brake = input.brake || tv.brake;
        }
        PD.Physics.stepShip(state, STEP, input);
      }
      state.time += STEP;
      S.updatePlanets(state.time);
      S.updateAsteroids(state.time);
      S.gatePosAt(state.time, S.gate);
      S.cometPosAt(state.time, S.comet);
      S.wreckPosAt(state.time, S.wreck);
      G.updateRules(STEP);
      if (state.mode !== 'flying') { accumulator = 0; break; }
    }
    PD.Audio.setThrust(state.mode === 'flying' &&
      (state.ship.thrusting || state.ship.braking)
      ? Math.max(0.35, state.ship.thrustLevel || 0) : 0);
    if (state.mode === 'flying') {
      detectSlingshot();
      if (state.scan && state.time - scanTickAt > 0.3) {
        scanTickAt = state.time;
        PD.Audio.scanTick(state.scan.progress / state.scan.needed);
      }
    }
    PD.Particles.update(state, dtReal);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dtReal * 26);

    if (state.ship.thrusting) state.tutorial.thrust = true;
    /* Autosave every few seconds of flight (v6 continue). */
    if (state.mode === 'flying') {
      saveTimer += dtReal;
      if (saveTimer > 4) { saveTimer = 0; autosave(); }
    }
    PD.Camera.follow(state, dtReal);
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dtReal = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    simulate(dtReal);
    handleEvents();
    var prediction = state.mode === 'flying' ? PD.Predict.compute(state) : null;
    PD.Render.draw(ctx, state, prediction);
    PD.Hud.update(state, dtReal);
  }
  requestAnimationFrame(frame);

  /* Small public handle: handy in devtools, and lets tooling ask where a
     body is on screen. Not a cheat menu — just coordinates. */
  PD.debugScreenPos = function (name) {
    var bodies = S.PLANETS.concat([S.comet, S.wreck, S.gate]);
    for (var i = 0; i < bodies.length; i++) {
      if (bodies[i].name === name)
        return PD.Render.worldToScreen(state, bodies[i].x, bodies[i].y);
    }
    return null;
  };
})();
