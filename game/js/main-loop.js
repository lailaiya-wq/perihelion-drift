/* Perihelion Drift — boot and main loop.
   Fixed-step simulation (warp multiplies steps, never step size), event
   presentation (log / card / toast / audio), camera, particles, and the
   slingshot detector that rewards a good gravity pass. */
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
  PD.Log.seedBriefing();

  /* ---------- overlays ---------- */
  var ovStart = document.getElementById('overlay-start');
  var ovHelp = document.getElementById('overlay-help');
  var ovEnd = document.getElementById('overlay-end');
  var pausedTag = document.getElementById('paused-tag');

  function launch() {
    PD.Audio.init();
    if (state.mode === 'menu') {
      state.mode = 'flying';
      /* The menu backdrop turns, but every survey launches from the same
         fixed phase — deterministic starts, stable screenshots. */
      state.time = 0;
      S.updatePlanets(0); S.updateAsteroids(0);
      S.gatePosAt(0, S.gate); S.cometPosAt(0, S.comet); S.wreckPosAt(0, S.wreck);
      state.cam.x = state.ship.x; state.cam.y = state.ship.y;
      state.cam.zoom = 0.62;
      ovStart.classList.add('hidden');
      PD.Hud.toast('SURVEY UNDERWAY — GOOD HUNTING');
    }
  }
  function restart() {
    G.reset();
    state.mode = 'flying';
    ovStart.classList.add('hidden');
    ovEnd.classList.add('hidden');
    ovHelp.classList.add('hidden');
    pausedTag.classList.add('hidden');
    PD.Hud.hideCard();
    PD.Log.seedBriefing();
    PD.Audio.init();
    PD.Hud.toast('NEW SURVEY — FRESH TANKS, SAME SKY');
  }
  document.getElementById('btn-launch').addEventListener('click', launch);
  document.getElementById('btn-again').addEventListener('click', restart);
  document.getElementById('btn-help-close').addEventListener('click', function () {
    state.help = false;
    ovHelp.classList.add('hidden');
  });

  /* ---------- input ---------- */
  PD.Input.init(canvas, {
    onPress: function (key) {
      PD.Audio.init();
      if (state.mode === 'menu') {
        if (key === 'enter' || key === ' ') launch();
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
    },
    onClick: function (sx, sy) {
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
        PD.Audio.lock();
        PD.Log.add(state.time, 'Target locked', best.name + ' — ' + best.kind + '.', '');
      }
    },
    onWheel: function (deltaY) {
      var z = state.cam.zoom * (deltaY < 0 ? 1.12 : 0.89);
      state.cam.zoom = Math.max(0.32, Math.min(1.7, z));
    }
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
          yieldText(b.yield).replace(/[◆⬢⛽]/g, '').trim() + '.', 'good');
        if (b.yield.cores) PD.Hud.toast('DATA CORE RECOVERED');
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
        PD.Hud.toast('⚠ ANOMALOUS SIGNAL RESOLVED — HALO COMET');
        PD.Log.add(state.time, 'Anomaly signal',
          'a beacon in a comet tail. New target available — click the Halo Comet.', 'anomaly');
        state.target = S.comet;
      } else if (ev.type === 'cargo-ready') {
        PD.Hud.toast('CARGO COMPLETE — THE GATE IS OPEN');
        PD.Log.add(state.time, 'Cargo complete', 'samples + core aboard. Route to the jump gate.', 'good');
        state.target = S.gate;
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
          'the gate lane closes at 15:00. Finish the route.', 'warn');
      } else if (ev.type === 'gate-locked') {
        PD.Audio.alarm();
        PD.Hud.toast('GATE LOCKED — CARGO INCOMPLETE');
        PD.Log.add(state.time, 'Gate refused',
          'it wants ' + G.NEED_SAMPLES + ' samples and the data core first.', 'warn');
      } else if (ev.type === 'won') {
        PD.Audio.win();
        burst(state.ship.x, state.ship.y, '160,255,210', 90, 110);
        showEnd(true);
      } else if (ev.type === 'lost') {
        PD.Audio.crash();
        burst(state.ship.x, state.ship.y, '255,160,90', 90, 130);
        showEnd(false, ev.data);
      }
    });
  }

  function showEnd(won, data) {
    document.getElementById('toast').classList.remove('show');
    var kicker = document.getElementById('end-kicker');
    var title = document.getElementById('end-title');
    var body = document.getElementById('end-body');
    var stats = document.getElementById('end-stats');
    if (won) {
      kicker.textContent = 'SURVEY COMPLETE';
      title.textContent = 'Through the Gate ✦';
      body.textContent = 'The gate folds the dark around you and lets go. ' +
        'Samples, core, and one good story arrive home together.';
    } else {
      kicker.textContent = 'SURVEY LOST';
      if (data.cause === 'star') {
        title.textContent = 'Into Solace';
        body.textContent = 'The prediction line warned you. The star keeps what it catches.';
      } else if (data.cause === 'planet') {
        title.textContent = 'Down on ' + (data.body ? data.body.name : 'a planet');
        body.textContent = 'Scan from the ring, not the surface. Gravity always collects its toll.';
      } else if (data.cause === 'storm') {
        title.textContent = 'The Storm Arrives';
        body.textContent = 'At 15:00 the gate lane drowns in charged wind. The survey waits for a calmer sky — and a faster route.';
      } else {
        title.textContent = 'Adrift';
        body.textContent = 'Empty tanks, slow drift, no rock in reach. Next time, mine the belt or ride a slingshot.';
      }
    }
    stats.innerHTML =
      '<div><b>' + PD.Log.fmtTime(state.time) + '</b>mission time</div>' +
      '<div><b>' + state.scansDone + '</b>discoveries</div>' +
      '<div><b>' + state.slingshots + '</b>slingshots</div>' +
      '<div><b>' + Math.ceil(state.fuel) + '</b>fuel left</div>';
    setTimeout(function () { ovEnd.classList.remove('hidden'); }, won ? 900 : 1100);
  }

  /* ---------- particles & trail ---------- */
  function burst(x, y, rgb, count, speed) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = (0.25 + Math.random() * 0.75) * speed;
      state.particles.push({
        x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.7 + Math.random() * 0.9, maxLife: 1.6,
        size: 1.4 + Math.random() * 2.4, rgb: rgb
      });
    }
  }
  /* Expanding ring feedback for scans, mining and slingshots. */
  function shockwave(x, y, rgb, maxR) {
    state.shockwaves.push({ x: x, y: y, r: 6, maxR: maxR, life: 0.85, rgb: rgb });
  }
  function updateParticles(dt) {
    for (var w = state.shockwaves.length - 1; w >= 0; w--) {
      var sw = state.shockwaves[w];
      sw.life -= dt;
      sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 5.5);
      if (sw.life <= 0) state.shockwaves.splice(w, 1);
    }
    var sh = state.ship;
    if ((sh.thrusting || sh.braking) && state.mode === 'flying') {
      for (var i = 0; i < 3; i++) {
        var back = sh.angle + Math.PI + (Math.random() - 0.5) * 0.5;
        var v = 55 + Math.random() * 45;
        state.particles.push({
          x: sh.x - Math.cos(sh.angle) * 12,
          y: sh.y - Math.sin(sh.angle) * 12,
          vx: sh.vx * 0.35 + Math.cos(back) * v,
          vy: sh.vy * 0.35 + Math.sin(back) * v,
          life: 0.35 + Math.random() * 0.4, maxLife: 0.75,
          size: 1.6 + Math.random() * 2.2, rgb: '255,190,110'
        });
      }
    }
    for (var j = state.particles.length - 1; j >= 0; j--) {
      var p = state.particles[j];
      p.life -= dt;
      if (p.life <= 0) { state.particles.splice(j, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= (1 - dt * 0.7); p.vy *= (1 - dt * 0.7);
    }
    state.trail.push({ x: sh.x, y: sh.y });
    if (state.trail.length > 90) state.trail.shift();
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
    if (closestD < closest.size * 5) {
      if (!nearPlanet) { nearPlanet = closest; prevSpeed = speed; }
      else if (nearPlanet === closest && !sh.thrusting && !sh.braking &&
               speed - prevSpeed > 8 && state.time > slingCooldownUntil) {
        state.slingshots++;
        slingCooldownUntil = state.time + 20;
        PD.Audio.slingshot();
        PD.Hud.toast('✦ SLINGSHOT OFF ' + closest.name.toUpperCase() + ' — FREE SPEED');
        PD.Log.add(state.time, 'Slingshot',
          closest.name + ' threw you onward. That velocity cost no fuel.', 'good');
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
      state.cam.x += (0 - state.cam.x) * dtReal * 0.5;
      state.cam.y += (0 - state.cam.y) * dtReal * 0.5;
      state.cam.zoom += (0.44 - state.cam.zoom) * dtReal * 0.5;
      return;
    }
    if (state.paused || state.help) return;

    accumulator += dtReal * state.warp;
    var guard = 0;
    while (accumulator >= STEP && guard < 40) {
      accumulator -= STEP; guard++;
      if (state.mode === 'flying') {
        var input = PD.Input.thrustVector();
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
      (state.ship.thrusting || state.ship.braking));
    if (state.mode === 'flying') {
      detectSlingshot();
      if (state.scan && state.time - scanTickAt > 0.3) {
        scanTickAt = state.time;
        PD.Audio.scanTick(state.scan.progress / state.scan.needed);
      }
    }
    updateParticles(dtReal);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dtReal * 26);

    /* Camera: follow with velocity lookahead so the future is on screen. */
    var sh = state.ship;
    var tx = sh.x + sh.vx * 1.15, ty = sh.y + sh.vy * 1.15;
    var k = Math.min(1, dtReal * 2.6);
    state.cam.x += (tx - state.cam.x) * k;
    state.cam.y += (ty - state.cam.y) * k;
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
