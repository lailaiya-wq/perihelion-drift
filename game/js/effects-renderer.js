/* Perihelion Drift — render utilities + background/effects layer (v5 split
   from render-system.js): nebula depth, parallax starfield with sparkle
   stars, orbit lanes, asteroid belt, prediction line, trail, particles,
   shockwaves, scan arc, vignette. Bodies live in planet-renderer.js,
   ship/markers in overlay-renderer.js, orchestration in render-system.js. */
window.PD = window.PD || {};

PD.RenderUtil = (function () {
  'use strict';
  var W = 1280, H = 720;
  function worldToScreen(state, x, y) {
    return { x: (x - state.cam.x) * state.cam.zoom + W / 2,
             y: (y - state.cam.y) * state.cam.zoom + H / 2 };
  }
  function screenToWorld(state, x, y) {
    return { x: (x - W / 2) / state.cam.zoom + state.cam.x,
             y: (y - H / 2) / state.cam.zoom + state.cam.y };
  }
  function label(ctx, text, x, y, color, size) {
    ctx.font = '700 ' + size + 'px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
  }
  function hexA(hex, alpha) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }
  function lighten(hex, amt) {
    var n = parseInt(hex.slice(1), 16), a = amt || 90;
    return 'rgb(' + Math.min(255, (n >> 16) + a) + ',' +
      Math.min(255, ((n >> 8) & 255) + a) + ',' + Math.min(255, (n & 255) + a) + ')';
  }
  return { W: W, H: H, worldToScreen: worldToScreen, screenToWorld: screenToWorld,
           label: label, hexA: hexA, lighten: lighten };
})();

PD.Effects = (function () {
  'use strict';
  var S = PD.System, U = PD.RenderUtil, W = U.W, H = U.H;

  /* Layered nebula: big soft washes + brighter cores + a diagonal dust
     band, each at its own parallax so the sky has real depth (v5). */
  var NEBS = [
    { x: -700, y: -420, r: 620, par: 0.08, c: 'rgba(72,104,220,0.30)' },
    { x: 820, y: 300, r: 700, par: 0.08, c: 'rgba(140,66,196,0.26)' },
    { x: 240, y: -760, r: 540, par: 0.10, c: 'rgba(32,160,180,0.24)' },
    { x: -980, y: 620, r: 580, par: 0.10, c: 'rgba(210,120,54,0.18)' },
    { x: -260, y: 240, r: 360, par: 0.16, c: 'rgba(90,140,255,0.22)' },
    { x: 520, y: -300, r: 320, par: 0.16, c: 'rgba(255,150,90,0.16)' },
    { x: -520, y: -140, r: 200, par: 0.22, c: 'rgba(120,200,255,0.20)' },
    { x: 640, y: 520, r: 220, par: 0.22, c: 'rgba(199,146,255,0.18)' },
    { x: 60, y: 640, r: 260, par: 0.14, c: 'rgba(53,201,154,0.13)' }
  ];

  function background(ctx, state) {
    var g = ctx.createRadialGradient(W * 0.5, H * 0.42, 60, W * 0.5, H * 0.5, 920);
    g.addColorStop(0, '#0d1a3d');
    g.addColorStop(0.55, '#071026');
    g.addColorStop(1, '#02040c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    NEBS.forEach(function (n) {
      var x = W / 2 + (n.x - state.cam.x * n.par) * state.cam.zoom;
      var y = H / 2 + (n.y - state.cam.y * n.par) * state.cam.zoom;
      var r = n.r * state.cam.zoom + 140;
      var rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, n.c);
      rg.addColorStop(0.55, n.c.replace(/[\d.]+\)$/, '0.07)'));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
    /* Distant galaxy smudges: two tilted ellipses with bright cores. */
    [[210, 120, 0.5], [1080, 600, -0.4], [980, 110, 0.9]].forEach(function (gal, i) {
      var gx = gal[0] - state.cam.x * 0.04 * state.cam.zoom;
      var gy = gal[1] - state.cam.y * 0.04 * state.cam.zoom;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(gal[2]);
      var gg = ctx.createRadialGradient(0, 0, 0, 0, 0, 46 - i * 8);
      gg.addColorStop(0, 'rgba(230,238,255,0.34)');
      gg.addColorStop(0.4, 'rgba(160,180,240,0.13)');
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 52 - i * 9, 15 - i * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    var t = state.time;
    S.stars.forEach(function (s) {
      var x = W / 2 + (s.x - state.cam.x * s.layer) * state.cam.zoom;
      var y = H / 2 + (s.y - state.cam.y * s.layer) * state.cam.zoom;
      x = ((x % (W + 40)) + W + 40) % (W + 40) - 20;
      y = ((y % (H + 40)) + H + 40) % (H + 40) - 20;
      var a = 0.5 + 0.45 * Math.sin(t * 1.7 + s.tw);
      ctx.fillStyle = s.warm ? 'rgba(255,222,178,' + a + ')'
                             : 'rgba(205,228,255,' + a + ')';
      ctx.beginPath();
      ctx.arc(x, y, s.bright ? s.r * 1.7 : s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.bright) { /* four-point sparkle on the brightest stars */
        ctx.strokeStyle = 'rgba(220,238,255,' + (a * 0.55) + ')';
        ctx.lineWidth = 1;
        var L = 7 + 3 * Math.sin(t * 2.3 + s.tw);
        ctx.beginPath();
        ctx.moveTo(x - L, y); ctx.lineTo(x + L, y);
        ctx.moveTo(x, y - L); ctx.lineTo(x, y + L);
        ctx.stroke();
      }
    });
  }

  function orbits(ctx, state) {
    S.PLANETS.forEach(function (p) {
      var isTarget = state.target === p;
      ctx.strokeStyle = isTarget ? 'rgba(255,210,138,0.40)' : 'rgba(120,170,230,0.17)';
      ctx.lineWidth = (isTarget ? 1.8 : 1.1) / state.cam.zoom;
      ctx.beginPath();
      ctx.arc(0, 0, p.orbit, 0, Math.PI * 2);
      ctx.stroke();
    });
    /* Belt annulus shading so the mineable band reads at a glance. */
    ctx.strokeStyle = 'rgba(255,205,130,0.07)';
    ctx.lineWidth = (S.BELT.outer - S.BELT.inner);
    ctx.beginPath();
    ctx.arc(0, 0, (S.BELT.inner + S.BELT.outer) / 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,180,94,0.24)';
    ctx.lineWidth = 1.2 / state.cam.zoom;
    ctx.setLineDash([6 / state.cam.zoom, 9 / state.cam.zoom]);
    ctx.beginPath();
    ctx.arc(0, 0, S.gate.orbit, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /* Storm front wall (v6): a charged orange ring sweeping inward in
     the last five minutes, with a hatched danger band outside it.
     The pilot sees the endgame closing, not just a clock. */
  function stormFront(ctx, state, t) {
    var R = state.stormFrontR;
    if (!R || R >= 1700) return;
    ctx.strokeStyle = 'rgba(255,120,60,0.10)';
    ctx.lineWidth = 260;
    ctx.beginPath(); ctx.arc(0, 0, R + 130, 0, Math.PI * 2); ctx.stroke();
    for (var k = 0; k < 3; k++) {
      ctx.strokeStyle = 'rgba(255,' + (150 - k * 25) + ',70,' +
        (0.75 - k * 0.22) + ')';
      ctx.lineWidth = (3.2 - k * 0.8) / state.cam.zoom;
      ctx.setLineDash([26 / state.cam.zoom, 14 / state.cam.zoom]);
      ctx.lineDashOffset = (t * (30 + k * 18)) / state.cam.zoom;
      ctx.beginPath(); ctx.arc(0, 0, R + k * 16, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.setLineDash([]);
    U.label(ctx, '☀ STORM FRONT', 0, -R - 18 / state.cam.zoom,
            '#ffb45e', 14 / Math.max(0.55, state.cam.zoom));
  }

  function belt(ctx, state) {
    S.asteroids.forEach(function (a) {
      if (a.mined) return;
      ctx.fillStyle = a.rich ? 'rgba(255,205,130,0.98)' : 'rgba(160,172,196,0.62)';
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size * 1.15, 0, Math.PI * 2);
      ctx.fill();
      if (a.rich) {
        ctx.strokeStyle = 'rgba(255,205,130,0.42)';
        ctx.lineWidth = 1.1 / state.cam.zoom;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.size + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
  }

  function prediction(ctx, state, pred) {
    if (!pred || pred.points.length < 2) return;
    var pts = pred.points;
    /* Soft under-glow pass, then the dashed core line. */
    ctx.lineWidth = 5 / state.cam.zoom;
    ctx.strokeStyle = pred.hit ? 'rgba(255,120,90,0.13)' : 'rgba(110,225,255,0.13)';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
    ctx.stroke();
    ctx.lineWidth = 2.2 / state.cam.zoom;
    ctx.setLineDash([7 / state.cam.zoom, 7 / state.cam.zoom]);
    for (var i = 1; i < pts.length; i += 2) {
      var a = 0.9 * (1 - i / pts.length) + 0.1;
      ctx.strokeStyle = pred.hit ? 'rgba(255,120,90,' + a + ')'
                                 : 'rgba(110,225,255,' + a + ')';
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[Math.min(i + 1, pts.length - 1)].x,
                 pts[Math.min(i + 1, pts.length - 1)].y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (pred.hit) {
      var e = pts[pts.length - 1], r = 10 / state.cam.zoom;
      ctx.strokeStyle = '#ff7a5c';
      ctx.lineWidth = 2.6 / state.cam.zoom;
      ctx.beginPath();
      ctx.moveTo(e.x - r, e.y - r); ctx.lineTo(e.x + r, e.y + r);
      ctx.moveTo(e.x + r, e.y - r); ctx.lineTo(e.x - r, e.y + r);
      ctx.stroke();
    }
  }

  function trail(ctx, state) {
    var tr = state.trail;
    if (tr.length < 2) return;
    ctx.lineWidth = 2.4 / state.cam.zoom;
    for (var i = 1; i < tr.length; i++) {
      ctx.strokeStyle = 'rgba(140,200,255,' + (0.38 * i / tr.length) + ')';
      ctx.beginPath();
      ctx.moveTo(tr[i - 1].x, tr[i - 1].y);
      ctx.lineTo(tr[i].x, tr[i].y);
      ctx.stroke();
    }
  }

  function scanArc(ctx, state, body) {
    var frac = state.scan.progress / state.scan.needed;
    ctx.strokeStyle = 'rgba(111,227,165,0.25)';
    ctx.lineWidth = 7 / state.cam.zoom;
    ctx.beginPath();
    ctx.arc(body.x, body.y, body.scanRing + 7 / state.cam.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#6fe3a5';
    ctx.lineWidth = 4 / state.cam.zoom;
    ctx.beginPath();
    ctx.arc(body.x, body.y, body.scanRing + 7 / state.cam.zoom,
            -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(111,227,165,0.55)';
    ctx.lineWidth = 1.8 / state.cam.zoom;
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(body.x, body.y);
    ctx.stroke();
    /* Timing ring (v6): shrinks toward the green band each cycle;
       press E as it crosses the band to surge the scan. */
    if (PD.Dynamic) {
      var phase = PD.Dynamic.pulsePhase(state.scan);
      var ringR = body.scanRing * (1.25 - 0.55 * phase);
      var bandR = body.scanRing * (1.25 - 0.55 * 0.73);
      ctx.strokeStyle = 'rgba(111,227,165,0.9)';
      ctx.lineWidth = 5 / state.cam.zoom;
      ctx.beginPath(); ctx.arc(body.x, body.y, bandR, 0, Math.PI * 2); ctx.stroke();
      var hit = PD.Dynamic.pulseQuality(phase) === 'hit';
      ctx.strokeStyle = hit ? '#ffe28a' : 'rgba(160,220,255,0.85)';
      ctx.lineWidth = (hit ? 4 : 2.4) / state.cam.zoom;
      ctx.beginPath(); ctx.arc(body.x, body.y, ringR, 0, Math.PI * 2); ctx.stroke();
      if (hit) U.label(ctx, 'E — PULSE!', body.x,
        body.y - bandR - 16 / state.cam.zoom, '#ffe28a',
        15 / Math.max(0.55, state.cam.zoom));
    }
  }

  function particles(ctx, state) {
    state.particles.forEach(function (pt) {
      ctx.fillStyle = 'rgba(' + pt.rgb + ',' + Math.max(0, pt.life / pt.maxLife) + ')';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  function shockwaves(ctx, state) {
    state.shockwaves.forEach(function (sw) {
      ctx.strokeStyle = 'rgba(' + sw.rgb + ',' + Math.max(0, sw.life / 0.85) * 0.85 + ')';
      ctx.lineWidth = 3 / state.cam.zoom;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
  function vignette(ctx) {
    var g = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,10,0.40)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  return { background: background, orbits: orbits, belt: belt,
           stormFront: stormFront,
           prediction: prediction, trail: trail, scanArc: scanArc,
           particles: particles, shockwaves: shockwaves, vignette: vignette };
})();
