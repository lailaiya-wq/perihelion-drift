/* Perihelion Drift — gravity and ship motion.
   Semi-implicit Euler at small fixed steps: stable orbits, honest
   slingshots. Thrust spools up progressively — a tap is a fine nudge
   for docking, a held burn reaches full strength — so newcomers stop
   overshooting while a committed burn stays strong. */
window.PD = window.PD || {};

PD.Physics = (function () {
  'use strict';
  var S = PD.System;

  var THRUST = 46;        /* world units / s^2 at full spool */
  var BRAKE = 40;
  var SPOOL_UP = 0.85;    /* seconds of held thrust to full strength */
  var SPOOL_DOWN = 0.22;  /* release decays fast, taps stay taps */
  /* Slingshot window (widened in v4: gentler passes count too). */
  var SLING_RADIUS_MULT = 6.5, SLING_MIN_GAIN = 5;

  /* Progressive curve: 38% at first touch, easing to 100% held. */
  function thrustFactor(level) {
    var l = Math.max(0, Math.min(1, level || 0));
    return 0.38 + 0.62 * Math.pow(l, 1.35);
  }
  /* Room a full retro burn needs to kill `speed` (damping curve below
     averages ~34 u/s^2). Drives the brake hint and the STOP marker. */
  function stoppingDistance(speed) {
    return speed * speed / (2 * 34);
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
        /* Damped brake: firm at speed, gentle near a stop so it settles
           instead of oscillating through zero. */
        var brakeAcc = BRAKE * (0.62 + 0.38 * Math.min(1, sp / 60)) *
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
           thrustFactor: thrustFactor, stoppingDistance: stoppingDistance,
           slingshotWindow: slingshotWindow,
           SLING_RADIUS_MULT: SLING_RADIUS_MULT, SLING_MIN_GAIN: SLING_MIN_GAIN };
})();
