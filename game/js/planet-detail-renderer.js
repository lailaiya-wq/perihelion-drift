/* Perihelion Drift — planet surface detail layer (v7):
   night-side city lights on inhabited worlds, aurora ribbons over the
   magnetic poles, and the ring's shadow cast across the disc. Split
   from planet-renderer.js so each file stays one job. All detail is
   seeded per planet — cities never move, aurora only breathes.
   v7: the v6 lights were honest but invisible at survey zoom (sub-
   pixel cores), so settlements now render in three layers — a warm
   cluster glow, a halo around each town, and a bright core — sized
   to read at the default 0.62 zoom, and aurora covers every
   inhabited world, not just three of them. */
window.PD = window.PD || {};

PD.PlanetDetail = (function () {
  'use strict';
  var S = PD.System;

  /* Glow tuning, exported so the self-test can pin the numbers that
     make the night side readable instead of trusting eyeballs. */
  var CITY_GLOW = {
    clusters: 10,          /* settlement knots per inhabited world */
    coreMin: 2.4,          /* world units; ~1.5 px at default zoom */
    haloMult: 3.8,         /* halo radius / core radius */
    clusterGlowR: 0.46,    /* cluster wash radius, fraction of R */
    clusterGlowA: 0.46,    /* cluster wash peak alpha */
    washAlpha: 0.40,       /* whole-night amber wash peak alpha */
    limbHaloA: 0.40        /* night-limb scatter halo peak alpha */
  };

  /* Seeded city clusters: points biased into bright knots the way
     settlement actually looks from orbit, plus each knot's centre so
     the cluster glow pass can pool light where towns gather. */
  var CITIES = S.PLANETS.map(function (p, idx) {
    var seed = 555001 + idx * 999331;
    function rnd() {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    }
    var pts = [], knots = [];
    for (var c = 0; c < CITY_GLOW.clusters; c++) {
      var ca = rnd() * Math.PI * 2, cd = Math.sqrt(rnd()) * 0.60;
      var cx = Math.cos(ca) * cd, cy = Math.sin(ca) * cd * 0.8;
      knots.push({ dx: cx, dy: cy, big: 0.7 + rnd() * 0.6 });
      var n = 8 + Math.floor(rnd() * 9);
      for (var i = 0; i < n; i++) {
        var dx = cx + (rnd() - 0.5) * 0.26, dy = cy + (rnd() - 0.5) * 0.19;
        if (dx * dx + dy * dy < 0.74)
          pts.push({ dx: dx, dy: dy, r: 0.020 + rnd() * 0.030,
                     warm: rnd() < 0.82 });
      }
    }
    return { pts: pts, knots: knots };
  });

  /* How deep into the night a disc point sits: 0 at the terminator,
     1 at the anti-star limb. Dayside points return 0. */
  function nightDepth(dx, dy, sx, sy) {
    var lit = dx * sx + dy * sy; /* >0 dayside, <0 night */
    return Math.max(0, Math.min(1, (0.04 - lit) * 1.55));
  }

  /* City lights: only the night side glows, in three layers so an
     inhabited world reads as inhabited from survey distance — pooled
     cluster glow first, then a soft halo per town, then the bright
     core. Terminator towns already switch on (depth starts at the
     day/night line, not deep inside the dark). */
  function cityLights(ctx, p, R, toStar) {
    if (!p.cities) return;
    var sx = Math.cos(toStar), sy = Math.sin(toStar);
    var city = CITIES[S.PLANETS.indexOf(p)];
    /* Layer 0: light scattered past the night limb. At survey zoom
       the disc is ~35 px, so this warm crescent halo is what makes
       an inhabited world read as inhabited in the cover shot; the
       clipped layers below carry the detail when zoomed in. */
    var lx = p.x - sx * R * 0.70, ly = p.y - sy * R * 0.70;
    var limb = ctx.createRadialGradient(lx, ly, R * 0.15, lx, ly, R * 1.12);
    limb.addColorStop(0, 'rgba(255,196,110,' + CITY_GLOW.limbHaloA + ')');
    limb.addColorStop(0.55, 'rgba(255,170,80,' +
      (CITY_GLOW.limbHaloA * 0.45).toFixed(3) + ')');
    limb.addColorStop(1, 'rgba(255,160,70,0)');
    ctx.fillStyle = limb;
    ctx.beginPath(); ctx.arc(lx, ly, R * 1.12, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.clip();

    /* Layer 1: pooled amber glow over each settlement knot. */
    city.knots.forEach(function (k) {
      var depth = nightDepth(k.dx, k.dy, sx, sy);
      if (depth <= 0.02) return;
      var kx = p.x + k.dx * R, ky = p.y + k.dy * R;
      var kr = R * CITY_GLOW.clusterGlowR * k.big;
      var g = ctx.createRadialGradient(kx, ky, 0, kx, ky, kr);
      g.addColorStop(0, 'rgba(255,196,110,' +
        (CITY_GLOW.clusterGlowA * depth).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(255,170,80,' +
        (CITY_GLOW.clusterGlowA * 0.45 * depth).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,160,70,0)');
      ctx.fillStyle = g;
      ctx.fillRect(kx - kr, ky - kr, kr * 2, kr * 2);
    });

    /* Layers 2+3: halo, then core, per town. */
    city.pts.forEach(function (pt) {
      var depth = nightDepth(pt.dx, pt.dy, sx, sy);
      if (depth <= 0.02) return;
      var px = p.x + pt.dx * R, py = p.y + pt.dy * R;
      var core = Math.max(CITY_GLOW.coreMin, pt.r * R);
      var halo = core * CITY_GLOW.haloMult;
      var rgb = pt.warm ? '255,205,120' : '190,225,255';
      var hg = ctx.createRadialGradient(px, py, 0, px, py, halo);
      hg.addColorStop(0, 'rgba(' + rgb + ',' + (0.70 * depth).toFixed(3) + ')');
      hg.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(px, py, halo, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(' + rgb + ',' +
        Math.min(1, 0.35 + 0.65 * depth).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(px, py, core, 0, Math.PI * 2); ctx.fill();
    });

    /* One amber wash so the whole inhabited night reads at a glance. */
    var nx = p.x - sx * R * 0.55, ny = p.y - sy * R * 0.55;
    var wash = ctx.createRadialGradient(nx, ny, 0, nx, ny, R * 0.95);
    wash.addColorStop(0, 'rgba(255,190,100,' + CITY_GLOW.washAlpha + ')');
    wash.addColorStop(1, 'rgba(255,190,100,0)');
    ctx.fillStyle = wash;
    ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
    ctx.restore();
  }

  /* Aurora: three breathing ribbons over each pole, green core with
     a violet fringe, each stroked twice — a wide faint pass under a
     brighter core pass — so the curtains survive survey zoom.
     Stronger on the night side, like the real thing. Every
     inhabited world (plus Boreas) carries them in v7. */
  function aurora(ctx, p, R, toStar, t) {
    if (!p.aurora) return;
    var night = 0.62 + 0.38 * Math.abs(Math.sin(toStar));
    [-1, 1].forEach(function (side) {
      for (var k = 0; k < 3; k++) {
        var baseY = p.y + side * R * (0.80 + k * 0.11);
        var breathe = 0.78 + 0.22 * Math.sin(t * 1.6 + k * 1.7 + side);
        var alpha = (0.52 - k * 0.13) * night * breathe;
        var rgb = k === 2 ? '170,120,255' : '90,255,180';
        for (var pass = 0; pass < 2; pass++) {
          ctx.strokeStyle = 'rgba(' + rgb + ',' +
            (pass === 0 ? alpha * 0.35 : alpha).toFixed(3) + ')';
          ctx.lineWidth = R * (0.105 - k * 0.020) * (pass === 0 ? 2.1 : 1);
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (var i = 0; i <= 18; i++) {
            var fx = -0.82 + (1.64 * i) / 18;
            var fy = baseY + Math.sin(fx * 5.2 + t * 2.1 + k * 1.3) * R * 0.05
                   + side * Math.pow(Math.abs(fx), 2) * R * 0.17;
            var px = p.x + fx * R;
            if (i === 0) ctx.moveTo(px, fy); else ctx.lineTo(px, fy);
          }
          ctx.stroke();
        }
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

  return { cityLights: cityLights, aurora: aurora, ringShadow: ringShadow,
           CITY_GLOW: CITY_GLOW };
})();

