/* Perihelion Drift — ship + screen-space overlay renderer (v5 split from
   render-system.js): the ship with layered engine flame, nav lights and
   velocity vector, the target lock marker, brake STOP marker and the
   off-screen target arrow. */
window.PD = window.PD || {};

PD.Overlay = (function () {
  'use strict';
  var U = PD.RenderUtil, W = U.W, H = U.H;

  function ship(ctx, state, t) {
    var sh = state.ship, zoom = state.cam.zoom;
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.angle);
    var s = 1 / Math.max(0.62, zoom) * 1.38; /* ship stays bold zoomed out */
    ctx.scale(s, s);
    /* Engine glow, graded by spool: idle ember, cruise halo, full burn. */
    var level = sh.thrustLevel || 0;
    var burning = sh.thrusting || sh.braking;
    var glowR = burning ? 12 + 22 * level : 8;
    var eg = ctx.createRadialGradient(-11, 0, 1, -11, 0, glowR);
    eg.addColorStop(0, burning
      ? 'rgba(255,214,150,' + (0.35 + 0.45 * level) + ')'
      : 'rgba(140,200,255,0.20)');
    eg.addColorStop(0.55, burning
      ? 'rgba(255,150,70,' + (0.16 + 0.26 * level) + ')'
      : 'rgba(140,200,255,0.06)');
    eg.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.arc(-11, 0, glowR, 0, Math.PI * 2); ctx.fill();
    /* Tail flame, length follows the spool. */
    if (burning) {
      var flick = 0.8 + Math.random() * 0.45;
      var fl = (16 + 26 * level) * flick;
      var fg = ctx.createLinearGradient(-10, 0, -10 - fl, 0);
      fg.addColorStop(0, 'rgba(255,246,220,0.95)');
      fg.addColorStop(0.35, 'rgba(255,180,80,0.85)');
      fg.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-9, -4.5);
      ctx.lineTo(-10 - fl, 0);
      ctx.lineTo(-9, 4.5);
      ctx.closePath(); ctx.fill();
      /* Inner white-hot core + blue root: a three-layer flame. */
      var fg2 = ctx.createLinearGradient(-10, 0, -10 - fl * 0.62, 0);
      fg2.addColorStop(0, 'rgba(255,255,255,0.98)');
      fg2.addColorStop(0.5, 'rgba(255,220,150,0.9)');
      fg2.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = fg2;
      ctx.beginPath();
      ctx.moveTo(-9, -2.4);
      ctx.lineTo(-10 - fl * 0.62, 0);
      ctx.lineTo(-9, 2.4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(140,210,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(-10.5, 0, 3.2, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    /* Hull: sleek dart with swept wings and a lit canopy. */
    var hullG = ctx.createLinearGradient(0, -13, 0, 13);
    hullG.addColorStop(0, '#ffffff');
    hullG.addColorStop(0.5, '#dfe9f5');
    hullG.addColorStop(1, '#8fa8c4');
    ctx.fillStyle = hullG;
    ctx.beginPath();
    ctx.moveTo(17, 0); ctx.lineTo(4, -4.5); ctx.lineTo(-8, -13);
    ctx.lineTo(-6, -4); ctx.lineTo(-11, 0); ctx.lineTo(-6, 4);
    ctx.lineTo(-8, 13); ctx.lineTo(4, 4.5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffab4a';
    ctx.beginPath();
    ctx.moveTo(17, 0); ctx.lineTo(6, -3.4); ctx.lineTo(6, 3.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath(); ctx.ellipse(5, 0, 4.6, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(6.6, -0.9, 1.7, 0.9, -0.4, 0, Math.PI * 2); ctx.fill();
    /* Blinking nav lights on the wingtips: port red, starboard green. */
    if (Math.sin(t * 5.2) > 0) {
      ctx.fillStyle = '#ff5c5c';
      ctx.beginPath(); ctx.arc(-8, -13, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5cff8a';
      ctx.beginPath(); ctx.arc(-8, 13, 1.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20,40,70,0.4)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(4, -4.5); ctx.lineTo(-6, -4); ctx.lineTo(-6, 4); ctx.lineTo(4, 4.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20,40,70,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(17, 0); ctx.lineTo(4, -4.5); ctx.lineTo(-8, -13);
    ctx.stroke();
    ctx.restore();
    /* While braking, mark where the burn would bring you to a stop. */
    var sp0 = Math.hypot(sh.vx, sh.vy);
    if (sh.braking && sp0 > 8 && PD.Physics) {
      var sd = PD.Physics.stoppingDistance(sp0);
      var sx = sh.x + sh.vx / sp0 * sd, sy = sh.y + sh.vy / sp0 * sd;
      ctx.strokeStyle = 'rgba(255,210,138,0.75)';
      ctx.lineWidth = 1.6 / zoom;
      ctx.setLineDash([5 / zoom, 5 / zoom]);
      ctx.beginPath(); ctx.arc(sx, sy, 10 / zoom, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      U.label(ctx, 'STOP ≈' + Math.round(sd), sx, sy - 16 / zoom, '#ffe2ae', 11 / Math.max(0.6, zoom));
    }
    /* Velocity vector */
    var sp = sp0;
    if (sp > 6) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.6 / zoom;
      var vx = sh.x + sh.vx * 0.55, vy = sh.y + sh.vy * 0.55;
      ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(vx, vy); ctx.stroke();
      var a = Math.atan2(sh.vy, sh.vx), r = 7 / zoom;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      ctx.lineTo(vx - Math.cos(a - 0.45) * r, vy - Math.sin(a - 0.45) * r);
      ctx.moveTo(vx, vy);
      ctx.lineTo(vx - Math.cos(a + 0.45) * r, vy - Math.sin(a + 0.45) * r);
      ctx.stroke();
    }
  }

  function targetMarker(ctx, state, t) {
    var tg = state.target;
    if (!tg) return;
    var r = ((tg.size || 16) + 13 + 3 * Math.sin(t * 3)) / Math.max(0.7, state.cam.zoom);
    ctx.strokeStyle = 'rgba(255,210,138,0.9)';
    ctx.lineWidth = 1.8 / state.cam.zoom;
    for (var i = 0; i < 4; i++) {
      var a0 = i * Math.PI / 2 + t * 0.6;
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, r, a0, a0 + 0.7);
      ctx.stroke();
    }
    /* Faint guide line ship → target */
    ctx.strokeStyle = 'rgba(255,210,138,0.16)';
    ctx.setLineDash([4 / state.cam.zoom, 10 / state.cam.zoom]);
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(tg.x, tg.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* Edge arrow when the target is off-screen. */
  function offscreen(ctx, state) {
    var tg = state.target;
    if (!tg || state.mode === 'menu') return;
    var p = U.worldToScreen(state, tg.x, tg.y);
    if (p.x > 30 && p.x < W - 30 && p.y > 30 && p.y < H - 30) return;
    var cx = W / 2, cy = H / 2;
    var a = Math.atan2(p.y - cy, p.x - cx);
    var ex = Math.max(44, Math.min(W - 44, cx + Math.cos(a) * (W / 2 - 60)));
    var ey = Math.max(44, Math.min(H - 44, cy + Math.sin(a) * (H / 2 - 60)));
    var dist = Math.round(Math.hypot(tg.x - state.ship.x, tg.y - state.ship.y));
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(255,210,138,0.95)';
    ctx.beginPath();
    ctx.moveTo(13, 0); ctx.lineTo(-7, 8); ctx.lineTo(-7, -8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffe2ae';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tg.name + ' · ' + dist, ex, ey + 24);
  }


  return { ship: ship, targetMarker: targetMarker, offscreen: offscreen };
})();
