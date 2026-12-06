/* Perihelion Drift — celestial bodies renderer (v5 split from
   render-system.js): star with corona/granulation, planets drawn large
   with atmosphere halo, terminator, surface texture, cloud bands, polar
   caps, ring strata and moons, plus comet, wreck and jump gate.
   Visual radius = 1.42x collision size so worlds read big at game zoom;
   physics/scan rings are unchanged. All detail is seeded, never shimmers. */
window.PD = window.PD || {};

PD.Bodies = (function () {
  'use strict';
  var S = PD.System, G = PD.Game, U = PD.RenderUtil;
  var VIS = 1.42; /* visual planet scale vs collision size */

  /* Deterministic surface detail per planet (craters / cloud knots),
     generated once from a fixed seed so surfaces never shimmer. */
  var SPOTS = S.PLANETS.map(function (p, idx) {
    var seed = 1234567 + idx * 7654321;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    var spots = [];
    for (var i = 0; i < 22; i++) {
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
                   amp: 0.03 + rnd() * 0.05, alpha: 0.16 + rnd() * 0.16 });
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
    for (var i = 0; i < 170; i++) {
      var a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 0.90;
      cells.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d,
                   r: 0.035 + rnd() * 0.075, light: rnd() < 0.55,
                   alpha: 0.05 + rnd() * 0.09 });
    }
    return cells;
  })();

  function star(ctx, state, t) {
    var r = S.STAR.r;
    var flare = state.flare === 'active';
    var warning = state.flare === 'warning';
    var glowR = r * (flare ? 8.5 : 6.2);
    var glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, glowR);
    glow.addColorStop(0, flare ? 'rgba(255,226,160,0.75)' : 'rgba(255,214,140,0.68)');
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
    U.label(ctx, 'Solace', 0, r + 20, '#ffd9a0', 13);
  }

  function planet(ctx, state, p, t) {
    var zoom = state.cam.zoom;
    var R = p.size * VIS; /* drawn big; collision size unchanged */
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
    var halo = ctx.createRadialGradient(p.x, p.y, R * 0.75, p.x, p.y, R * 2.7);
    halo.addColorStop(0, U.hexA(p.color, 0.58));
    halo.addColorStop(0.45, U.hexA(p.color, 0.22));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(p.x, p.y, R * 2.7, 0, Math.PI * 2); ctx.fill();

    /* Ring bands, far half first so the body occludes them. */
    if (p.ringBands) ringBands(ctx, p, R, Math.PI, Math.PI * 2);

    /* Body lit from the star: gradient centre pushed starward, so the
       far side falls into night. */
    var toStar = Math.atan2(-p.y, -p.x);
    var lx = p.x + Math.cos(toStar) * R * 0.55;
    var ly = p.y + Math.sin(toStar) * R * 0.55;
    var g = ctx.createRadialGradient(lx, ly, R * 0.1, p.x, p.y, R * 1.25);
    g.addColorStop(0, U.lighten(p.color, 130));
    g.addColorStop(0.45, p.color);
    g.addColorStop(0.82, p.dark);
    g.addColorStop(1, '#05070f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.fill();

    /* Surface bands + seeded craters/cloud knots, clipped to the disc,
       then a bright atmosphere rim on the star-lit limb. */
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    for (var i = -2; i <= 2; i++) {
      ctx.fillRect(p.x - R, p.y + i * R * 0.38 - R * 0.09,
                   R * 2, R * 0.16);
    }
    var spots = SPOTS[S.PLANETS.indexOf(p)];
    spots.forEach(function (sp) {
      ctx.fillStyle = sp.dark ? 'rgba(0,0,0,0.30)' : 'rgba(255,255,255,0.24)';
      ctx.beginPath();
      ctx.ellipse(p.x + sp.dx * R, p.y + sp.dy * R,
                  sp.r * R, sp.r * R * 0.72, sp.dx * 2, 0, Math.PI * 2);
      ctx.fill();
    });
    /* Layered cloud bands: seeded wavy strata over the spots. */
    var detail = BANDS[S.PLANETS.indexOf(p)];
    detail.bands.forEach(function (b) {
      ctx.fillStyle = 'rgba(255,255,255,' + b.alpha + ')';
      ctx.beginPath();
      for (var bx = -1; bx <= 1.001; bx += 0.125) {
        var by = b.y + Math.sin(bx * 3.1 + b.phase) * b.amp;
        var px = p.x + bx * R, py = p.y + by * R;
        if (bx === -1) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      for (var bx2 = 1; bx2 >= -1.001; bx2 -= 0.125) {
        var by2 = b.y + b.h + Math.sin(bx2 * 3.1 + b.phase) * b.amp;
        ctx.lineTo(p.x + bx2 * R, p.y + by2 * R);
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
          var px2 = p.x + cx * R;
          var py2 = p.y + side * edge * R;
          if (ci === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
        }
        ctx.lineTo(p.x + 0.62 * R, p.y + side * R);
        ctx.lineTo(p.x - 0.62 * R, p.y + side * R);
        ctx.closePath(); ctx.fill();
      });
    }
    /* Ring shadow cast across the disc (v6 detail layer). */
    if (PD.PlanetDetail) PD.PlanetDetail.ringShadow(ctx, p, R);
    /* Terminator shadow deepening the night side */
    var term = ctx.createLinearGradient(
      p.x + Math.cos(toStar) * R, p.y + Math.sin(toStar) * R,
      p.x - Math.cos(toStar) * R, p.y - Math.sin(toStar) * R);
    term.addColorStop(0.45, 'rgba(0,0,0,0)');
    term.addColorStop(1, 'rgba(0,0,8,0.68)');
    ctx.fillStyle = term;
    ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
    ctx.restore();
    /* Night-side city lights + polar aurora (v6 detail layer). */
    if (PD.PlanetDetail) {
      PD.PlanetDetail.cityLights(ctx, p, R, toStar);
      PD.PlanetDetail.aurora(ctx, p, R, toStar, t);
    }
    ctx.strokeStyle = U.hexA(p.color, 0.85);
    ctx.lineWidth = 2.2 / Math.max(0.6, zoom);
    ctx.beginPath();
    ctx.arc(p.x, p.y, R + 0.8, toStar - 1.15, toStar + 1.15);
    ctx.stroke();
    ctx.strokeStyle = U.hexA(p.color, 0.38);
    ctx.lineWidth = 4.5 / Math.max(0.6, zoom);
    ctx.beginPath();
    ctx.arc(p.x, p.y, R + 3.2, toStar - 1.3, toStar + 1.3);
    ctx.stroke();
    /* Specular glint on the star-lit limb. */
    var gx2 = p.x + Math.cos(toStar) * R * 0.62, gy2 = p.y + Math.sin(toStar) * R * 0.62;
    var spec = ctx.createRadialGradient(gx2, gy2, 0, gx2, gy2, R * 0.55);
    spec.addColorStop(0, 'rgba(255,255,255,0.42)');
    spec.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spec;
    ctx.beginPath(); ctx.arc(gx2, gy2, R * 0.55, 0, Math.PI * 2); ctx.fill();
    /* Moon on its own little orbit (Thalassa / Boreas / Nocturne). */
    if (p.moon) {
      var ma = p.moon.phase + t * p.moon.speed;
      var mx = p.x + Math.cos(ma) * p.moon.dist, my = p.y + Math.sin(ma) * p.moon.dist * 0.42;
      ctx.strokeStyle = 'rgba(200,225,255,0.22)';
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.moon.dist, p.moon.dist * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      var mg = ctx.createRadialGradient(mx - 2, my - 2, 0, mx, my, p.moon.size * 1.5);
      mg.addColorStop(0, '#ffffff');
      mg.addColorStop(0.55, p.moon.color);
      mg.addColorStop(1, 'rgba(20,30,50,0.9)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(mx, my, p.moon.size * 1.5, 0, Math.PI * 2); ctx.fill();
    }

    if (p.ringBands) ringBands(ctx, p, R, 0, Math.PI);
    if (p.scanned) {
      ctx.fillStyle = '#6fe3a5';
      ctx.font = 'bold ' + (15 / zoom) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓', p.x, p.y - R - 16 / zoom);
    }
    U.label(ctx, p.name, p.x, p.y + R + 17 / zoom,
          state.target === p ? '#ffe2ae' : '#cfe2f5', 15 / Math.max(0.55, zoom));
    /* Scan progress arc */
    if (state.scan && state.scan.body === p) PD.Effects.scanArc(ctx, state, p);
  }

  /* Concentric ring strata (Aureline wears three, Boreas one faint).
     Drawn in two halves around the body for a real over/under read. */
  function ringBands(ctx, p, R, a0, a1) {
    var bands = [
      { r: 1.42, w: 0.11, alpha: 0.62 },
      { r: 1.68, w: 0.18, alpha: 0.85 },
      { r: 1.98, w: 0.08, alpha: 0.5 }
    ];
    for (var i = 0; i < (p.ringBands || 0); i++) {
      var b = bands[i];
      ctx.strokeStyle = 'rgba(232,214,160,' + b.alpha + ')';
      ctx.lineWidth = Math.max(1.1, R * b.w);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, R * b.r, R * b.r * 0.30, -0.35, a0, a1);
      ctx.stroke();
    }
  }



  function comet(ctx, state, t) {
    var c = S.comet;
    /* Tail streams away from the star. */
    var away = Math.atan2(c.y, c.x);
    for (var i = 0; i < 3; i++) {
      var spread = (i - 1) * 0.13;
      var len = 195 - i * 36;
      var lg = ctx.createLinearGradient(c.x, c.y,
        c.x + Math.cos(away + spread) * len, c.y + Math.sin(away + spread) * len);
      lg.addColorStop(0, 'rgba(199,146,255,0.72)');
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
    U.label(ctx, 'Halo Comet', c.x, c.y + c.size + 18 / state.cam.zoom, '#e2c6ff', 13.5);
    if (state.scan && state.scan.body === c) PD.Effects.scanArc(ctx, state, c);
  }

  function gate(ctx, state, t) {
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
    ctx.save();
    ctx.translate(gpos.x, gpos.y);
    ctx.rotate(-t * 0.55);
    ctx.fillStyle = gs === 'full' ? '#6fe3a5' : gs === 'express' ? '#7fd4ff' : '#ffb45e';
    for (var ci2 = 0; ci2 < 8; ci2++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(R * 0.62, -4 / state.cam.zoom);
      ctx.lineTo(R * 0.78, 0);
      ctx.lineTo(R * 0.62, 4 / state.cam.zoom);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    U.label(ctx, gs === 'full' ? 'JUMP GATE — OPEN'
            : gs === 'express' ? 'JUMP GATE — CORE RUN' : 'JUMP GATE',
          gpos.x, gpos.y + R + 30 / state.cam.zoom,
          gs === 'full' ? '#6fe3a5' : gs === 'express' ? '#a8e2ff' : '#ffd9a0', 14);
  }

  /* The Kestrel-9: a broken freighter hull tumbling slowly, beacon
     blinking amber, salvage ring dashed like a planet's. */
  function wreck(ctx, state, t) {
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
    U.label(ctx, w.scanned ? 'Kestrel-9 (salvaged)' : 'Kestrel-9 Wreck',
          w.x, w.y + 30 / state.cam.zoom, '#ffd9a0', 13);
    if (state.scan && state.scan.body === w) PD.Effects.scanArc(ctx, state, w);
  }


  return { star: star, planet: planet, comet: comet, gate: gate, wreck: wreck };
})();
