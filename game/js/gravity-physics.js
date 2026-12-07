/* Perihelion Drift — gravity and ship motion.
   Semi-implicit Euler at small fixed steps: stable orbits, honest
   slingshots. Thrust spools up progressively — a tap is a fine nudge
   for docking, a held burn reaches full strength — so newcomers stop
   overshooting while a committed burn stays strong.
   v7 retune: spool reaches full in 0.62 s (was 0.85) from a finer
   30% first touch (was 38%), and the retro brake is segmented —
   firm at cruise speed, easing through approach speed, gentle in
   the settle band — so stops land closer to the STOP marker. */
window.PD = window.PD || {};

PD.Physics = (function () {
  'use strict';
  var S = PD.System;

  var THRUST = 46;        /* world units / s^2 at full spool */
  var BRAKE = 44;
  var SPOOL_UP = 0.62;    /* seconds of held thrust to full strength */
  var SPOOL_DOWN = 0.18;  /* release decays fast, taps stay taps */
  /* Slingshot window (widened in v4: gentler passes count too). */
  var SLING_RADIUS_MULT = 6.5, SLING_MIN_GAIN = 5;

  /* Progressive curve: 30% at first touch (fine docking taps),
     easing to 100% held; the shallower exponent plus the shorter
     spool means a committed burn bites sooner than in v6. */
  function thrustFactor(level) {
    var l = Math.max(0, Math.min(1, level || 0));
    return 0.30 + 0.70 * Math.pow(l, 1.15);
  }
  /* Segmented brake damping (v7): full force at cruise speed
     (>=50), a linear approach band (20-50), and a gentle settle
     band (<20) that eases into the stop instead of oscillating
     through zero. Piecewise-linear so there are no force steps. */
  function brakeFactor(speed) {
    var sp = Math.max(0, speed || 0);
    if (sp >= 50) return 1;
    if (sp >= 20) return 0.80 + 0.20 * (sp - 20) / 30;
    return 0.52 + 0.28 * (sp / 20);
  }
  /* Room a full retro burn needs to kill `speed`: the segmented
     curve above integrates to an effective ~38.5 u/s^2 over a stop
     (self-test pins hint vs simulated stop within 12% at three
     speeds). Drives the brake hint, HUD margin and STOP marker. */
  function stoppingDistance(speed) {
    return speed * speed / (2 * 38.5);
  }
  function slingshotWindow(dist, size, gain) {
    return dist < size * SLING_RADIUS_MULT && gain > SLING_MIN_GAIN;
  }
  var BURN = 6.0;         /* fuel per second of full thrust — a full tank
                             is ~20 s of burn, so route choices cost */
  var SOFT = 900;         /* softening^2, keeps close passes finite */

  var _tmp = { x: 0, y: 0, vx: 0, vy: 0 };

  /* Total gravitational acceleration at (x,y) at mission time t.
     Planets are placed at time t (not "now") so the predictor and the
     ship agree about where a planet will be. */
  function accelAt(x, y, t, out) {
    var ax = 0, ay = 0;
    var dx = -x, dy = -y;
    var d2 = dx * dx + dy * dy + SOFT;
    var inv = S.STAR.mu / (d2 * Math.sqrt(d2));
    ax += dx * inv; ay += dy * inv;
    for (var i = 0; i < S.PLANETS.length; i++) {
      var p = S.PLANETS[i];
      S.planetPosAt(p, t, _tmp);
      dx = _tmp.x - x; dy = _tmp.y - y;
      d2 = dx * dx + dy * dy + 500;
      /* Planet gravity fades beyond its neighbourhood so distant worlds
         never tug the prediction line into noise. */
      if (d2 > 340 * 340) continue;
      inv = p.mu / (d2 * Math.sqrt(d2));
      ax += dx * inv; ay += dy * inv;
    }
    out.x = ax; out.y = ay;
    return out;
  }

  var _acc = { x: 0, y: 0 };

  /* Advance the ship one step. input = {x, y, brake} with x/y in [-1,1].
     Returns fuel burned this step. */
  function stepShip(state, dt, input) {
    var sh = state.ship;
    accelAt(sh.x, sh.y, state.time, _acc);
    var ax = _acc.x, ay = _acc.y;
    /* Solar flare wind: a steady outward push, stronger near the star.
       Free outward speed if you ride it, a tax if you fight inward. */
    if (state.flare === 'active') {
      var r = Math.max(180, Math.sqrt(sh.x * sh.x + sh.y * sh.y));
      /* Solar Sail upgrade rides the wind 2.2x harder per stack. */
      var wind = 2600 / r * (PD.Upgrades ? PD.Upgrades.flareMult(state) : 1);
      ax += (sh.x / r) * wind;
      ay += (sh.y / r) * wind;
    }
    var burn = 0;
    sh.thrusting = false; sh.braking = false;

    var mag = Math.sqrt(input.x * input.x + input.y * input.y);
    if (typeof sh.thrustLevel !== 'number') sh.thrustLevel = 0;
    if (mag > 0.01 && state.fuel > 0) {
      sh.thrustLevel = Math.min(1, sh.thrustLevel + dt / SPOOL_UP);
      var nx = input.x / Math.max(1, mag), ny = input.y / Math.max(1, mag);
      var f = thrustFactor(sh.thrustLevel);
      var tm = PD.Upgrades ? PD.Upgrades.thrustMult(state) : 1;
      ax += nx * THRUST * f * tm; ay += ny * THRUST * f * tm;
      /* Fine taps are cheap too: burn follows the spool. */
      burn = BURN * (0.45 + 0.55 * sh.thrustLevel) * Math.min(1, mag) * dt;
      sh.thrusting = true;
      sh.thrustDir = Math.atan2(ny, nx);
    } else {
      sh.thrustLevel = Math.max(0, sh.thrustLevel - dt / SPOOL_DOWN);
    }
    if (input.brake && state.fuel > 0) {
      var sp = Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy);
      if (sp > 1.5) {
        /* Segmented brake (v7): cruise / approach / settle bands. */
        var brakeAcc = BRAKE * brakeFactor(sp) *
          (PD.Upgrades ? PD.Upgrades.brakeMult(state) : 1);
        ax += (-sh.vx / sp) * brakeAcc;
        ay += (-sh.vy / sp) * brakeAcc;
        burn += BURN * dt *
          (PD.Upgrades ? PD.Upgrades.brakeBurnMult(state) : 1);
        sh.braking = true;
        sh.thrustDir = Math.atan2(sh.vy, sh.vx);
        sh.thrustLevel = Math.max(sh.thrustLevel, 0.55);
      }
    }
    burn = Math.min(burn, state.fuel);
    state.fuel -= burn;

    sh.vx += ax * dt; sh.vy += ay * dt;
    sh.x += sh.vx * dt; sh.y += sh.vy * dt;

    /* Nose follows thrust when burning, velocity when drifting. */
    var targetAngle = sh.thrusting || sh.braking
      ? sh.thrustDir
      : Math.atan2(sh.vy, sh.vx);
    var diff = targetAngle - sh.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    sh.angle += diff * Math.min(1, dt * 7);
    return burn;
  }

  return { accelAt: accelAt, stepShip: stepShip, THRUST: THRUST, BURN: BURN,
           BRAKE: BRAKE, SPOOL_UP: SPOOL_UP,
           thrustFactor: thrustFactor, brakeFactor: brakeFactor,
           stoppingDistance: stoppingDistance,
           slingshotWindow: slingshotWindow,
           SLING_RADIUS_MULT: SLING_RADIUS_MULT, SLING_MIN_GAIN: SLING_MIN_GAIN };
})();
