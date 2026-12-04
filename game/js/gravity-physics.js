/* Perihelion Drift — gravity and ship motion.
   Semi-implicit Euler at small fixed steps: stable orbits, honest
   slingshots. Thrust is deliberately strong and fuel burn modest so
   gravity feels like a tool, not a trap. */
window.PD = window.PD || {};

PD.Physics = (function () {
  'use strict';
  var S = PD.System;

  var THRUST = 46;        /* world units / s^2 — beats local gravity easily */
  var BRAKE = 40;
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
      var wind = 2600 / r; /* ~7 u/s^2 at Vespera, ~2.5 at the gate */
      ax += (sh.x / r) * wind;
      ay += (sh.y / r) * wind;
    }
    var burn = 0;
    sh.thrusting = false; sh.braking = false;

    var mag = Math.sqrt(input.x * input.x + input.y * input.y);
    if (mag > 0.01 && state.fuel > 0) {
      var nx = input.x / Math.max(1, mag), ny = input.y / Math.max(1, mag);
      ax += nx * THRUST; ay += ny * THRUST;
      burn = BURN * Math.min(1, mag) * dt;
      sh.thrusting = true;
      sh.thrustDir = Math.atan2(ny, nx);
    }
    if (input.brake && state.fuel > 0) {
      var sp = Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy);
      if (sp > 1.5) {
        ax += (-sh.vx / sp) * BRAKE;
        ay += (-sh.vy / sp) * BRAKE;
        burn += BURN * dt;
        sh.braking = true;
        sh.thrustDir = Math.atan2(sh.vy, sh.vx);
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

  return { accelAt: accelAt, stepShip: stepShip, THRUST: THRUST, BURN: BURN };
})();
