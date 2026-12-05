/* Perihelion Drift — particles, shockwaves and the ship's trail.
   Split out of main-loop in v4 (pure move): event code asks for a burst
   or a ring, this file owns how they live and die. Exhaust output
   follows the thrust spool, so a tap puffs and a held burn streams. */
window.PD = window.PD || {};

PD.Particles = (function () {
  'use strict';

  function burst(state, x, y, rgb, count, speed) {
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
  function shockwave(state, x, y, rgb, maxR) {
    state.shockwaves.push({ x: x, y: y, r: 6, maxR: maxR, life: 0.85, rgb: rgb });
  }

  function update(state, dt) {
    for (var w = state.shockwaves.length - 1; w >= 0; w--) {
      var sw = state.shockwaves[w];
      sw.life -= dt;
      sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 5.5);
      if (sw.life <= 0) state.shockwaves.splice(w, 1);
    }
    var sh = state.ship;
    if ((sh.thrusting || sh.braking) && state.mode === 'flying') {
      var level = sh.thrustLevel || 0;
      var n = 2 + Math.round(2 * level); /* graded exhaust */
      for (var i = 0; i < n; i++) {
        var back = sh.angle + Math.PI + (Math.random() - 0.5) * 0.5;
        var v = (38 + 42 * level) + Math.random() * 45;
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

  return { burst: burst, shockwave: shockwave, update: update };
})();
