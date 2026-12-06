/* Perihelion Drift — dynamic mission events (v6).
   The sky no longer runs on a memorised clock: flare windows roll per
   run, a storm front wall sweeps inward over the last five minutes,
   scanning has a timing ring to hit, and an Aegis Shield can throw
   the ship clear of an impact. Pure helpers over state — game-state
   owns when they fire and what gets emitted to the HUD. */
window.PD = window.PD || {};

PD.Dynamic = (function () {
  'use strict';

  /* Two flare windows rolled per run: first somewhere in 3:30-5:00,
     second in 8:30-10:20, each 18 s of outward wind after a 25 s
     warning. Riding it outward is free speed; fighting it is a tax. */
  function rollFlares() {
    var a = 210 + Math.random() * 90;
    var b = 510 + Math.random() * 110;
    return [[a, a + 18], [b, b + 18]];
  }
  function flarePhase(windows, time) {
    var phase = 'none';
    for (var i = 0; i < windows.length; i++) {
      if (time >= windows[i][0] && time < windows[i][1]) phase = 'active';
      else if (time >= windows[i][0] - 25 && time < windows[i][0])
        phase = 'warning';
    }
    return phase;
  }
  function flareCountdown(windows, time) {
    for (var i = 0; i < windows.length; i++)
      if (time < windows[i][0]) return Math.ceil(windows[i][0] - time);
    return 0;
  }

  /* Storm front: in the last 5:00 a charged wall sweeps inward from
     radius 1600 to 1120 — inside the gate lane (1210). Outside it,
     hull stress drains fuel, so the endgame is a closing wall the
     pilot can see coming, not just a clock expiring. */
  function stormFrontRadius(time, stormAt) {
    if (time < stormAt - 300) return 1750;
    var f = Math.min(1, (time - (stormAt - 300)) / 300);
    return 1600 - 480 * f;
  }

  /* Scan timing ring: a ring shrinks toward the green band on a
     1.2 s cycle while scanning. Pressing E inside the band surges
     the scan; one attempt per cycle, rhythm not mashing. */
  var PULSE_CYCLE = 1.2, PULSE_LO = 0.62, PULSE_HI = 0.84;
  function pulsePhase(scan) {
    return (scan.progress / PULSE_CYCLE) % 1;
  }
  function pulseQuality(phase) {
    return phase >= PULSE_LO && phase <= PULSE_HI ? 'hit' : 'miss';
  }

  /* Aegis Shield bounce: consume a charge, reflect the inward
     velocity, throw the ship clear of the surface, brief immunity.
     Returns true when the ship was saved. */
  function shieldBounce(state, cx, cy, surfaceR) {
    var sh = state.ship;
    if (!state.shield || state.time < state.shieldInvulnUntil)
      return false;
    state.shield--;
    state.shieldInvulnUntil = state.time + 2.5;
    var dx = sh.x - cx, dy = sh.y - cy;
    var d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    var nx = dx / d, ny = dy / d;
    sh.x = cx + nx * (surfaceR + 30);
    sh.y = cy + ny * (surfaceR + 30);
    var vn = sh.vx * nx + sh.vy * ny;
    sh.vx += (-2 * vn + 42) * nx;
    sh.vy += (-2 * vn + 42) * ny;
    state.shake = 11;
    state.scan = null;
    return true;
  }

  return { rollFlares: rollFlares, flarePhase: flarePhase,
           flareCountdown: flareCountdown,
           stormFrontRadius: stormFrontRadius,
           pulsePhase: pulsePhase, pulseQuality: pulseQuality,
           PULSE_CYCLE: PULSE_CYCLE, PULSE_LO: PULSE_LO,
           PULSE_HI: PULSE_HI, shieldBounce: shieldBounce };
})();
