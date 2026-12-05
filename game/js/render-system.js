/* Perihelion Drift — canvas rendering.
   Layered: nebula + parallax stars, orbit lanes, asteroid belt, the
   dashed prediction, gate, comet, planets with star-lit shading, the
   star's corona, particles, and the ship with its tail flame. */
window.PD = window.PD || {};

PD.Render = (function () {
  'use strict';
  var S = PD.System, G = PD.Game;
  var W = 1280, H = 720;

  /* Deterministic surface detail per planet (craters / cloud knots),
     generated once from a fixed seed so surfaces never shimmer. */
  var SPOTS = S.PLANETS.map(function (p, idx) {
    var seed = 1234567 + idx * 7654321;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    var spots = [];
    for (var i = 0; i < 14; i++) {
      var a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 0.82;
      spots.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d,
                   r: 0.08 + rnd() * 0.20, dark: rnd() < 0.55 });
    }
    return spots;
  });

  /* Seeded cloud bands + polar-cap jitter per planet (v4 detail layer).
     Fixed at load: surfaces gain structure without shimmering. */
  var BANDS = S.PLANETS.map(function (p, idx) {
    var seed = 987654 + idx * 31337;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    var bands = [];
    var n = p.clouds || 0;
    for (var i = 0; i < n; i++) {
      bands.push({ y: -0.72 + (1.44 * (i + 0.5)) / Math.max(1, n) + (rnd() - 0.5) * 0.12,
                   h: 0.10 + rnd() * 0.13, phase: rnd() * 6.28,
                   amp: 0.03 + rnd() * 0.05, alpha: 0.10 + rnd() * 0.10 });
    }
    var capJitter = [];
    for (var j = 0; j < 9; j++) capJitter.push(0.75 + rnd() * 0.5);
    return { bands: bands, capJitter: capJitter };
  });

  /* Star granulation: fixed convection cells across the disc. */
  var GRANULES = (function () {
    var seed = 424242;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    var cells = [];
    for (var i = 0; i < 120; i++) {
      var a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 0.90;
      cells.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d,
                   r: 0.035 + rnd() * 0.075, light: rnd() < 0.55,
                   alpha: 0.05 + rnd() * 0.09 });
    }
    return cells;
  })();

  function worldToScreen(state, x, y) {
    return {
      x: (x - state.cam.x) * state.cam.zoom + W / 2,
      y: (y - state.cam.y) * state.cam.zoom + H / 2
    };
  }
  function screenToWorld(state, x, y) {
    return {
      x: (x - W / 2) / state.cam.zoom + state.cam.x,
      y: (y - H / 2) / state.cam.zoom + state.cam.y
    };
  }

  function draw(ctx, state, prediction) {
    var cam = state.cam, t = state.time;
    var shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    var shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;

    drawBackground(ctx, state);

    ctx.save();
    ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    drawOrbits(ctx, state);
    drawBelt(ctx, state);
    drawPrediction(ctx, state, prediction);
    drawTrail(ctx, state);
    drawGate(ctx, state, t);
    if (S.comet.revealed) drawComet(ctx, state, t);
    if (S.wreck.revealed) drawWreck(ctx, state, t);
    S.PLANETS.forEach(function (p) { drawPlanet(ctx, state, p, t); });
    drawStar(ctx, state, t);
    drawParticles(ctx, state);
    drawShockwaves(ctx, state);
    if (state.mode !== 'lost') drawShip(ctx, state, t);
    drawTargetMarker(ctx, state, t);

    ctx.restore();
    drawOffscreenTarget(ctx, state);
    drawVignette(ctx);
  }

  function drawBackground(ctx, state) {
    var g = ctx.createRadialGradient(W * 0.5, H * 0.42, 60, W * 0.5, H * 0.5, 900);
    g.addColorStop(0, '#0b1633');
    g.addColorStop(0.55, '#060d22');
    g.addColorStop(1, '#02040c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    /* Nebula washes drifting against the camera. */
    var nebs = [
      { x: -700, y: -420, r: 560, c: 'rgba(72,104,220,0.24)' },
      { x: 820, y: 300, r: 640, c: 'rgba(140,66,196,0.20)' },
      { x: 240, y: -760, r: 480, c: 'rgba(32,160,180,0.18)' },
      { x: -980, y: 620, r: 520, c: 'rgba(210,120,54,0.13)' },
      { x: -260, y: 240, r: 300, c: 'rgba(90,140,255,0.15)' },
      { x: 520, y: -300, r: 260, c: 'rgba(255,150,90,0.10)' }
    ];
    nebs.forEach(function (n) {
      var x = W / 2 + (n.x - state.cam.x * 0.12) * state.cam.zoom;
      var y = H / 2 + (n.y - state.cam.y * 0.12) * state.cam.zoom;
      var r = n.r * state.cam.zoom + 120;
      var rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, n.c);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
    /* Parallax starfield with a gentle twinkle. */
    var t = state.time;
    S.stars.forEach(function (s) {
      var x = W / 2 + (s.x - state.cam.x * s.layer) * state.cam.zoom;
      var y = H / 2 + (s.y - state.cam.y * s.layer) * state.cam.zoom;
      x = ((x % (W + 40)) + W + 40) % (W + 40) - 20;
      y = ((y % (H + 40)) + H + 40) % (H + 40) - 20;
      var a = 0.45 + 0.4 * Math.sin(t * 1.7 + s.tw);
      ctx.fillStyle = s.warm
        ? 'rgba(255,222,178,' + a + ')'
        : 'rgba(205,228,255,' + a + ')';
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawOrbits(ctx, state) {
    S.PLANETS.forEach(function (p) {
      var isTarget = state.target === p;
      ctx.strokeStyle = isTarget ? 'rgba(255,210,138,0.34)' : 'rgba(120,170,230,0.15)';
      ctx.lineWidth = (isTarget ? 1.6 : 1) / state.cam.zoom;
      ctx.beginPath();
      ctx.arc(0, 0, p.orbit, 0, Math.PI * 2);
      ctx.stroke();
    });
    /* Gate lane */
    ctx.strokeStyle = 'rgba(255,180,94,0.20)';
    ctx.setLineDash([6 / state.cam.zoom, 9 / state.cam.zoom]);
    ctx.beginPath();
    ctx.arc(0, 0, S.gate.orbit, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawBelt(ctx, state) {
    S.asteroids.forEach(function (a) {
      if (a.mined) return;
      ctx.fillStyle = a.rich ? 'rgba(255,205,130,0.95)' : 'rgba(150,160,180,0.55)';
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size, 0, Math.PI * 2);
      ctx.fill();
      if (a.rich) {
        ctx.strokeStyle = 'rgba(255,205,130,0.35)';
        ctx.lineWidth = 1 / state.cam.zoom;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.size + 3.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
  }

  /* The dashed future — cyan, fading, ending in a cross if it hits. */
  function drawPrediction(ctx, state, prediction) {
    if (!prediction || prediction.points.length < 2) return;
    var pts = prediction.points;
    ctx.lineWidth = 2 / state.cam.zoom;
    ctx.setLineDash([7 / state.cam.zoom, 7 / state.cam.zoom]);
    for (var i = 1; i < pts.length; i += 2) {
      var a = 0.85 * (1 - i / pts.length) + 0.08;
      ctx.strokeStyle = prediction.hit
        ? 'rgba(255,120,90,' + a + ')'
        : 'rgba(110,225,255,' + a + ')';
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[Math.min(i + 1, pts.length - 1)].x,
                 pts[Math.min(i + 1, pts.length - 1)].y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (prediction.hit) {
      var e = pts[pts.length - 1], r = 9 / state.cam.zoom;
      ctx.strokeStyle = '#ff7a5c';
      ctx.lineWidth = 2.4 / state.cam.zoom;
      ctx.beginPath();
      ctx.moveTo(e.x - r, e.y - r); ctx.lineTo(e.x + r, e.y + r);
      ctx.moveTo(e.x + r, e.y - r); ctx.lineTo(e.x - r, e.y + r);
      ctx.stroke();
    }
  }

  function drawTrail(ctx, state) {
    var tr = state.trail;
    if (tr.length < 2) return;
    ctx.lineWidth = 2 / state.cam.zoom;
    for (var i = 1; i < tr.length; i++) {
      ctx.strokeStyle = 'rgba(140,200,255,' + (0.30 * i / tr.length) + ')';
      ctx.beginPath();
      ctx.moveTo(tr[i - 1].x, tr[i - 1].y);
      ctx.lineTo(tr[i].x, tr[i].y);
      ctx.stroke();
    }
  }

  function drawStar(ctx, state, t) {
    var r = S.STAR.r;
    var flare = state.flare === 'active';
    var warning = state.flare === 'warning';
    var glowR = r * (flare ? 7.5 : 5.2);
    var glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, glowR);
    glow.addColorStop(0, flare ? 'rgba(255,226,160,0.75)' : 'rgba(255,214,140,0.55)');
    glow.addColorStop(0.35, flare ? 'rgba(255,150,60,0.34)' : 'rgba(255,160,70,0.20)');
    glow.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, glowR, 0, Math.PI * 2); ctx.fill();
    /* Flare: a bright loop leaping off the limb + streaming wind arcs.
       Warning: the corona pulses amber so the sky itself telegraphs it. */
    if (flare || warning) {
      var pulse = warning ? 0.5 + 0.5 * Math.sin(t * 6) : 1;
      ctx.strokeStyle = 'rgba(255,170,80,' + (0.35 + 0.45 * pulse) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.25 + 0.18 * pulse), t * 0.7, t * 0.7 + 2.4);
      ctx.stroke();
      if (flare) {
        for (var k = 0; k < 5; k++) {
          var a0 = t * 1.9 + k * 1.26;
          ctx.strokeStyle = 'rgba(255,200,120,' + (0.5 - k * 0.08) + ')';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, r * (1.6 + k * 0.55), a0, a0 + 1.1);
          ctx.stroke();
        }
        /* Horizontal lens streak */
        var streak = ctx.createLinearGradient(-r * 6, 0, r * 6, 0);
        streak.addColorStop(0, 'rgba(255,210,140,0)');
        streak.addColorStop(0.5, 'rgba(255,230,180,0.5)');
        streak.addColorStop(1, 'rgba(255,210,140,0)');
        ctx.fillStyle = streak;
        ctx.fillRect(-r * 6, -1.6, r * 12, 3.2);
      }
    }
    /* Corona rays, slowly turning. */
    ctx.save();
    ctx.rotate(t * 0.02);
    for (var i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      var len = r * ((flare ? 2.5 : 1.7) + 0.35 * Math.sin(t * 1.3 + i * 2.1));
      var lg = ctx.createLinearGradient(r, 0, len, 0);
      lg.addColorStop(0, 'rgba(255,205,120,0.5)');
      lg.addColorStop(1, 'rgba(255,160,70,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(r * 0.8, -r * 0.16);
      ctx.lineTo(len, 0);
      ctx.lineTo(r * 0.8, r * 0.16);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    var body = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    body.addColorStop(0, '#fff6dd');
    body.addColorStop(0.55, '#ffd98f');
    body.addColorStop(1, '#ff9a3d');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    /* Granulation cells + limb darkening, clipped to the disc. */
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    GRANULES.forEach(function (c) {
      ctx.fillStyle = c.light
        ? 'rgba(255,252,230,' + c.alpha + ')'
        : 'rgba(214,110,30,' + c.alpha + ')';
      ctx.beginPath();
      ctx.ellipse(c.dx * r, c.dy * r, c.r * r, c.r * r * 0.78, c.dx * 3, 0, Math.PI * 2);
      ctx.fill();
    });
    var limb = ctx.createRadialGradient(0, 0, r * 0.62, 0, 0, r);
    limb.addColorStop(0, 'rgba(0,0,0,0)');
    limb.addColorStop(1, 'rgba(180,70,10,0.38)');
    ctx.fillStyle = limb;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
    label(ctx, 'Solace', 0, r + 20, '#ffd9a0', 13);
  }

  function drawPlanet(ctx, state, p, t) {
    var zoom = state.cam.zoom;
    /* Scan ring: dashed, brighter when the ship is inside it. */
    if (!p.scanned) {
      var d = Math.hypot(state.ship.x - p.x, state.ship.y - p.y);
      var inside = d < p.scanRing;
      ctx.strokeStyle = inside ? 'rgba(111,227,165,0.85)' : 'rgba(140,200,255,0.30)';
      ctx.lineWidth = (inside ? 2 : 1.2) / zoom;
      ctx.setLineDash([8 / zoom, 7 / zoom]);
      ctx.lineDashOffset = -t * 14 / zoom;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.scanRing, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    /* Atmosphere halo */
    var halo = ctx.createRadialGradient(p.x, p.y, p.size * 0.8, p.x, p.y, p.size * 2.1);
    halo.addColorStop(0, hexA(p.color, 0.44));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 2.1, 0, Math.PI * 2); ctx.fill();

    /* Ring bands, far half first so the body occludes them. */
    if (p.ringBands) drawRingBands(ctx, p, Math.PI, Math.PI * 2);

    /* Body lit from the star: gradient centre pushed starward, so the
       far side falls into night. */
    var toStar = Math.atan2(-p.y, -p.x);
    var lx = p.x + Math.cos(toStar) * p.size * 0.55;
    var ly = p.y + Math.sin(toStar) * p.size * 0.55;
    var g = ctx.createRadialGradient(lx, ly, p.size * 0.1, p.x, p.y, p.size * 1.25);
    g.addColorStop(0, lighten(p.color));
    g.addColorStop(0.45, p.color);
    g.addColorStop(0.82, p.dark);
    g.addColorStop(1, '#05070f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();

    /* Surface bands + seeded craters/cloud knots, clipped to the disc,
       then a bright atmosphere rim on the star-lit limb. */
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (var i = -2; i <= 2; i++) {
      ctx.fillRect(p.x - p.size, p.y + i * p.size * 0.38 - p.size * 0.09,
                   p.size * 2, p.size * 0.16);
    }
    var spots = SPOTS[S.PLANETS.indexOf(p)];
    spots.forEach(function (sp) {
      ctx.fillStyle = sp.dark ? 'rgba(0,0,0,0.20)' : 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.ellipse(p.x + sp.dx * p.size, p.y + sp.dy * p.size,
                  sp.r * p.size, sp.r * p.size * 0.72, sp.dx * 2, 0, Math.PI * 2);
      ctx.fill();
    });
    /* Layered cloud bands: seeded wavy strata over the spots. */
    var detail = BANDS[S.PLANETS.indexOf(p)];
    detail.bands.forEach(function (b) {
      ctx.fillStyle = 'rgba(255,255,255,' + b.alpha + ')';
      ctx.beginPath();
      for (var bx = -1; bx <= 1.001; bx += 0.125) {
        var by = b.y + Math.sin(bx * 3.1 + b.phase) * b.amp;
        var px = p.x + bx * p.size, py = p.y + by * p.size;
        if (bx === -1) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      for (var bx2 = 1; bx2 >= -1.001; bx2 -= 0.125) {
        var by2 = b.y + b.h + Math.sin(bx2 * 3.1 + b.phase) * b.amp;
        ctx.lineTo(p.x + bx2 * p.size, p.y + by2 * p.size);
      }
      ctx.closePath(); ctx.fill();
    });
    /* Polar caps with a seeded ragged edge. */
    if (p.caps) {
      [-1, 1].forEach(function (side) {
        ctx.fillStyle = 'rgba(240,250,255,' + (0.34 + 0.4 * p.caps) + ')';
        ctx.beginPath();
        for (var ci = 0; ci <= 8; ci++) {
          var cx = -0.62 + ci * 0.155;
          var edge = 0.80 - 0.10 * p.caps * detail.capJitter[ci] -
            0.16 * Math.pow(Math.abs(cx) / 0.62, 2);
          var px2 = p.x + cx * p.size;
          var py2 = p.y + side * edge * p.size;
          if (ci === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
        }
        ctx.lineTo(p.x + 0.62 * p.size, p.y + side * p.size);
        ctx.lineTo(p.x - 0.62 * p.size, p.y + side * p.size);
        ctx.closePath(); ctx.fill();
      });
    }
    /* Terminator shadow deepening the night side */
    var term = ctx.createLinearGradient(
      p.x + Math.cos(toStar) * p.size, p.y + Math.sin(toStar) * p.size,
      p.x - Math.cos(toStar) * p.size, p.y - Math.sin(toStar) * p.size);
    term.addColorStop(0.45, 'rgba(0,0,0,0)');
    term.addColorStop(1, 'rgba(0,0,8,0.55)');
    ctx.fillStyle = term;
    ctx.fillRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
    ctx.restore();
    ctx.strokeStyle = hexA(p.color, 0.85);
    ctx.lineWidth = 2.2 / Math.max(0.6, zoom);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size + 0.8, toStar - 1.15, toStar + 1.15);
    ctx.stroke();

    if (p.ringBands) drawRingBands(ctx, p, 0, Math.PI);
    if (p.scanned) {
      ctx.fillStyle = '#6fe3a5';
      ctx.font = 'bold ' + (15 / zoom) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓', p.x, p.y - p.size - 16 / zoom);
    }
    label(ctx, p.name, p.x, p.y + p.size + 17 / zoom,
          state.target === p ? '#ffe2ae' : '#cfe2f5', 13.5 / Math.max(0.55, zoom));
    /* Scan progress arc */
    if (state.scan && state.scan.body === p) drawScanArc(ctx, state, p);
  }

  /* Concentric ring strata (Aureline wears three, Boreas one faint).
     Drawn in two halves around the body for a real over/under read. */
  function drawRingBands(ctx, p, a0, a1) {
    var bands = [
      { r: 1.42, w: 0.10, alpha: 0.50 },
      { r: 1.68, w: 0.16, alpha: 0.72 },
      { r: 1.98, w: 0.07, alpha: 0.38 }
    ];
    for (var i = 0; i < (p.ringBands || 0); i++) {
      var b = bands[i];
      ctx.strokeStyle = 'rgba(232,214,160,' + b.alpha + ')';
      ctx.lineWidth = Math.max(1.1, p.size * b.w);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * b.r, p.size * b.r * 0.30, -0.35, a0, a1);
      ctx.stroke();
    }
  }

  function drawScanArc(ctx, state, body) {
    var frac = state.scan.progress / state.scan.needed;
    ctx.strokeStyle = '#6fe3a5';
    ctx.lineWidth = 4 / state.cam.zoom;
    ctx.beginPath();
    ctx.arc(body.x, body.y, body.scanRing + 7 / state.cam.zoom,
            -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    /* Sweep beam from ship to body */
    ctx.strokeStyle = 'rgba(111,227,165,0.5)';
    ctx.lineWidth = 1.6 / state.cam.zoom;
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(body.x, body.y);
    ctx.stroke();
  }

  function drawComet(ctx, state, t) {
    var c = S.comet;
    /* Tail streams away from the star. */
    var away = Math.atan2(c.y, c.x);
    for (var i = 0; i < 3; i++) {
      var spread = (i - 1) * 0.13;
      var len = 150 - i * 28;
      var lg = ctx.createLinearGradient(c.x, c.y,
        c.x + Math.cos(away + spread) * len, c.y + Math.sin(away + spread) * len);
      lg.addColorStop(0, 'rgba(199,146,255,0.55)');
      lg.addColorStop(1, 'rgba(199,146,255,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.cos(away + spread + 0.06) * len,
                 c.y + Math.sin(away + spread + 0.06) * len);
      ctx.lineTo(c.x + Math.cos(away + spread - 0.06) * len,
                 c.y + Math.sin(away + spread - 0.06) * len);
      ctx.closePath(); ctx.fill();
    }
    if (!c.scanned) {
      ctx.strokeStyle = 'rgba(199,146,255,0.55)';
      ctx.lineWidth = 1.4 / state.cam.zoom;
      ctx.setLineDash([8 / state.cam.zoom, 7 / state.cam.zoom]);
      ctx.lineDashOffset = -t * 16 / state.cam.zoom;
      ctx.beginPath(); ctx.arc(c.x, c.y, c.scanRing, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    var g = ctx.createRadialGradient(c.x - 3, c.y - 3, 1, c.x, c.y, c.size);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#cdb4f2');
    g.addColorStop(1, '#5a3d8a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(c.x, c.y, c.size, 0, Math.PI * 2); ctx.fill();
    label(ctx, 'Halo Comet', c.x, c.y + c.size + 18 / state.cam.zoom, '#e2c6ff', 13.5);
    if (state.scan && state.scan.body === c) drawScanArc(ctx, state, c);
  }

  function drawGate(ctx, state, t) {
    var gpos = S.gate, gs = G.gateState(), ready = gs !== 'locked';
    var pulse = 1 + 0.07 * Math.sin(t * 2.4);
    var R = gpos.size * pulse;
    var glow = ctx.createRadialGradient(gpos.x, gpos.y, 4, gpos.x, gpos.y, R * 2.6);
    glow.addColorStop(0, gs === 'full' ? 'rgba(111,227,165,0.40)'
      : gs === 'express' ? 'rgba(127,212,255,0.40)' : 'rgba(255,180,94,0.32)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(gpos.x, gpos.y, R * 2.6, 0, Math.PI * 2); ctx.fill();
    /* Rotating segmented ring */
    ctx.save();
    ctx.translate(gpos.x, gpos.y);
    ctx.rotate(t * 0.35);
    ctx.strokeStyle = gs === 'full' ? '#6fe3a5' : gs === 'express' ? '#7fd4ff' : '#ffb45e';
    ctx.lineWidth = 5 / state.cam.zoom + 1.5;
    for (var i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, R, i * Math.PI / 3 + 0.12, (i + 1) * Math.PI / 3 - 0.12);
      ctx.stroke();
    }
    ctx.restore();
    /* Inner shimmer disc */
    var disc = ctx.createRadialGradient(gpos.x, gpos.y, 2, gpos.x, gpos.y, R * 0.82);
    disc.addColorStop(0, ready ? 'rgba(190,255,220,0.75)' : 'rgba(255,226,174,0.55)');
    disc.addColorStop(1, 'rgba(120,180,255,0.05)');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(gpos.x, gpos.y, R * 0.82, 0, Math.PI * 2); ctx.fill();
    label(ctx, gs === 'full' ? 'JUMP GATE — OPEN'
            : gs === 'express' ? 'JUMP GATE — CORE RUN' : 'JUMP GATE',
          gpos.x, gpos.y + R + 30 / state.cam.zoom,
          gs === 'full' ? '#6fe3a5' : gs === 'express' ? '#a8e2ff' : '#ffd9a0', 14);
  }

  /* The Kestrel-9: a broken freighter hull tumbling slowly, beacon
     blinking amber, salvage ring dashed like a planet's. */
  function drawWreck(ctx, state, t) {
    var w = S.wreck;
    if (!w.scanned) {
      ctx.strokeStyle = 'rgba(255,180,94,0.45)';
      ctx.lineWidth = 1.4 / state.cam.zoom;
      ctx.setLineDash([8 / state.cam.zoom, 7 / state.cam.zoom]);
      ctx.lineDashOffset = -t * 12 / state.cam.zoom;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.scanRing, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(t * 0.11);
    var s = 1 / Math.max(0.7, state.cam.zoom);
    ctx.scale(s, s);
    ctx.fillStyle = '#8a94a8';
    ctx.beginPath(); /* snapped hull, two pieces */
    ctx.moveTo(-22, -5); ctx.lineTo(2, -7); ctx.lineTo(6, 0); ctx.lineTo(1, 6);
    ctx.lineTo(-20, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6d7789';
    ctx.beginPath();
    ctx.moveTo(12, -4); ctx.lineTo(26, -1); ctx.lineTo(24, 6); ctx.lineTo(11, 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb45e'; /* cargo pods */
    ctx.fillRect(-16, -3, 7, 6); ctx.fillRect(-7, -3, 7, 6);
    ctx.strokeStyle = 'rgba(20,28,44,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-22, -5); ctx.lineTo(2, -7); ctx.lineTo(6, 0); ctx.stroke();
    ctx.restore();
    /* Blinking beacon */
    if (Math.sin(t * 4.2) > 0.25) {
      ctx.fillStyle = 'rgba(255,180,94,0.95)';
      ctx.beginPath(); ctx.arc(w.x, w.y - 14 / state.cam.zoom, 3 / state.cam.zoom, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,180,94,0.25)';
      ctx.beginPath(); ctx.arc(w.x, w.y - 14 / state.cam.zoom, 9 / state.cam.zoom, 0, Math.PI * 2); ctx.fill();
    }
    label(ctx, w.scanned ? 'Kestrel-9 (salvaged)' : 'Kestrel-9 Wreck',
          w.x, w.y + 30 / state.cam.zoom, '#ffd9a0', 13);
    if (state.scan && state.scan.body === w) drawScanArc(ctx, state, w);
  }

  function drawShockwaves(ctx, state) {
    state.shockwaves.forEach(function (sw) {
      ctx.strokeStyle = 'rgba(' + sw.rgb + ',' + Math.max(0, sw.life / 0.85) * 0.8 + ')';
      ctx.lineWidth = 2.6 / state.cam.zoom;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  function drawParticles(ctx, state) {
    state.particles.forEach(function (pt) {
      ctx.fillStyle = 'rgba(' + pt.rgb + ',' + Math.max(0, pt.life / pt.maxLife) + ')';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawShip(ctx, state, t) {
    var sh = state.ship, zoom = state.cam.zoom;
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.angle);
    var s = 1 / Math.max(0.62, zoom) * 1.18; /* ship stays bold zoomed out */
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
      var fl = (13 + 19 * level) * flick;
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
    }
    /* Hull: sleek dart with swept wings and a lit canopy. */
    ctx.fillStyle = '#dfe9f5';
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
      label(ctx, 'STOP ≈' + Math.round(sd), sx, sy - 16 / zoom, '#ffe2ae', 11 / Math.max(0.6, zoom));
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

  function drawTargetMarker(ctx, state, t) {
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
  function drawOffscreenTarget(ctx, state) {
    var tg = state.target;
    if (!tg || state.mode === 'menu') return;
    var p = worldToScreen(state, tg.x, tg.y);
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

  function drawVignette(ctx) {
    var g = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,10,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function label(ctx, text, x, y, color, size) {
    ctx.font = '600 ' + size + 'px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(2,6,16,0.65)';
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function hexA(hex, alpha) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }
  function lighten(hex) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, (n >> 16) + 90);
    var g = Math.min(255, ((n >> 8) & 255) + 90);
    var b = Math.min(255, (n & 255) + 90);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  return { draw: draw, worldToScreen: worldToScreen, screenToWorld: screenToWorld, W: W, H: H };
})();
