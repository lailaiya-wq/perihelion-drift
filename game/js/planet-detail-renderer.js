/* Perihelion Drift — planet surface detail layer (v6):
   night-side city lights on inhabited worlds, aurora ribbons over the
   magnetic poles, and the ring's shadow cast across the disc. Split
   from planet-renderer.js so each file stays one job. All detail is
   seeded per planet — cities never move, aurora only breathes. */
window.PD = window.PD || {};

PD.PlanetDetail = (function () {
  'use strict';
  var S = PD.System;

  /* Seeded city clusters: points biased into a few bright knots the
     way settlement actually looks from orbit. */
  var CITIES = S.PLANETS.map(function (p, idx) {
    var seed = 555001 + idx * 999331;
    function rnd() {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    }
    var pts = [];
    for (var c = 0; c < 7; c++) {
      var ca = rnd() * Math.PI * 2, cd = Math.sqrt(rnd()) * 0.62;
      var cx = Math.cos(ca) * cd, cy = Math.sin(ca) * cd * 0.8;
      var n = 5 + Math.floor(rnd() * 7);
      for (var i = 0; i < n; i++) {
        var dx = cx + (rnd() - 0.5) * 0.22, dy = cy + (rnd() - 0.5) * 0.16;
        if (dx * dx + dy * dy < 0.72)
          pts.push({ dx: dx, dy: dy, r: 0.012 + rnd() * 0.02,
                     warm: rnd() < 0.8 });
      }
    }
    return pts;
  });

  /* City lights: only the night side glows. Brightness follows how
     deep into the dark each cluster sits (dot with the star dir). */
  function cityLights(ctx, p, R, toStar) {
    if (!p.cities) return;
    var sx = Math.cos(toStar), sy = Math.sin(toStar);
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.clip();
    CITIES[S.PLANETS.indexOf(p)].forEach(function (pt) {
      var lit = pt.dx * sx + pt.dy * sy; /* >0 dayside, <0 night */
      if (lit > -0.08) return;
      var a = Math.min(0.95, (-lit - 0.08) * 1.9);
      ctx.fillStyle = pt.warm
        ? 'rgba(255,205,120,' + a + ')'
        : 'rgba(190,225,255,' + a + ')';
      ctx.beginPath();
      ctx.arc(p.x + pt.dx * R, p.y + pt.dy * R,
              Math.max(0.9, pt.r * R), 0, Math.PI * 2);
      ctx.fill();
    });
    /* One soft amber wash so the inhabited night reads at a glance. */
    var nx = p.x - sx * R * 0.55, ny = p.y - sy * R * 0.55;
    var wash = ctx.createRadialGradient(nx, ny, 0, nx, ny, R * 0.8);
    wash.addColorStop(0, 'rgba(255,190,100,0.16)');
    wash.addColorStop(1, 'rgba(255,190,100,0)');
    ctx.fillStyle = wash;
    ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
    ctx.restore();
  }

  /* Aurora: three breathing ribbons over each pole, green core with
     a violet fringe. Stronger on the night side, like the real thing. */
  function aurora(ctx, p, R, toStar, t) {
    if (!p.aurora) return;
    var night = 0.55 + 0.45 * Math.abs(Math.sin(toStar));
    [-1, 1].forEach(function (side) {
      for (var k = 0; k < 3; k++) {
        var baseY = p.y + side * R * (0.78 + k * 0.10);
        var alpha = (0.34 - k * 0.09) * night *
          (0.75 + 0.25 * Math.sin(t * 1.6 + k * 1.7 + side));
        ctx.strokeStyle = k === 2
          ? 'rgba(170,120,255,' + alpha + ')'
          : 'rgba(90,255,180,' + alpha + ')';
        ctx.lineWidth = R * (0.075 - k * 0.016);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (var i = 0; i <= 16; i++) {
          var fx = -0.72 + (1.44 * i) / 16;
          var fy = baseY + Math.sin(fx * 5.2 + t * 2.1 + k * 1.3) * R * 0.045
                 + side * Math.pow(Math.abs(fx), 2) * R * 0.16;
          var px = p.x + fx * R;
          if (i === 0) ctx.moveTo(px, fy); else ctx.lineTo(px, fy);
        }
        ctx.stroke();
      }
    });
    ctx.lineCap = 'butt';
  }

  /* The ring's shadow: a soft dark band thrown across the disc,
     tilted with the ring plane. Drawn inside the disc clip. */
  function ringShadow(ctx, p, R) {
    if (!p.ringBands) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-0.35);
    var g = ctx.createLinearGradient(0, -R * 0.02, 0, R * 0.30);
    g.addColorStop(0, 'rgba(0,0,12,0)');
    g.addColorStop(0.35, 'rgba(0,0,12,0.42)');
    g.addColorStop(0.75, 'rgba(0,0,12,0.30)');
    g.addColorStop(1, 'rgba(0,0,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-R, -R * 0.02, R * 2, R * 0.32);
    ctx.restore();
  }

  return { cityLights: cityLights, aurora: aurora, ringShadow: ringShadow };
})();
