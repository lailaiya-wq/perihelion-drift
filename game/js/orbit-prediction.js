/* Perihelion Drift — the dashed future.
   Integrates a ghost ship forward under the same gravity the real ship
   feels (planets placed at their future positions), so a slingshot bend
   shows up on the line before the player commits to the pass. */
window.PD = window.PD || {};

PD.Predict = (function () {
  'use strict';
  var S = PD.System;

  var STEPS = 150;       /* ghost samples */
  var DT = 0.14;         /* seconds per sample → ~21 s of future */
  var points = [];
  var _acc = { x: 0, y: 0 };
  var _body = { x: 0, y: 0, vx: 0, vy: 0 };

  function compute(state) {
    var sh = state.ship;
    var x = sh.x, y = sh.y, vx = sh.vx, vy = sh.vy, t = state.time;
    points.length = 0;
    var hit = null;
    for (var i = 0; i < STEPS; i++) {
      PD.Physics.accelAt(x, y, t, _acc);
      vx += _acc.x * DT; vy += _acc.y * DT;
      x += vx * DT; y += vy * DT; t += DT;
      points.push({ x: x, y: y });
      /* Mark a predicted impact so the line can end in a warning cross. */
      if (x * x + y * y < (S.STAR.r + 6) * (S.STAR.r + 6)) { hit = 'star'; break; }
      for (var j = 0; j < S.PLANETS.length; j++) {
        var p = S.PLANETS[j];
        S.planetPosAt(p, t, _body); /* where the planet will be, not is */
        var dx = x - _body.x, dy = y - _body.y;
        if (dx * dx + dy * dy < (p.size + 4) * (p.size + 4)) { hit = p.name; break; }
      }
      if (hit) break;
      if (x * x + y * y > 2600 * 2600) break; /* escaping the system */
    }
    return { points: points, hit: hit };
  }

  return { compute: compute };
})();
