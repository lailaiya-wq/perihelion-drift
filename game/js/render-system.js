/* Perihelion Drift — render orchestration (v5).
   The 747-line v4 renderer is split by responsibility:
     effects-renderer.js  nebula/starfield, orbits, belt, prediction, FX
     planet-renderer.js   star, planets (+moons/rings), comet, wreck, gate
     overlay-renderer.js  ship, target marker, off-screen arrow
   This file only composes the layers in painter's order. */
window.PD = window.PD || {};

PD.Render = (function () {
  'use strict';
  var S = PD.System, U = PD.RenderUtil, W = U.W, H = U.H;

  function draw(ctx, state, prediction) {
    var cam = state.cam, t = state.time;
    var shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    var shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;

    PD.Effects.background(ctx, state);

    ctx.save();
    ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    PD.Effects.orbits(ctx, state);
    PD.Effects.stormFront(ctx, state, t);
    PD.Effects.belt(ctx, state);
    PD.Effects.prediction(ctx, state, prediction);
    PD.Effects.trail(ctx, state);
    PD.Bodies.gate(ctx, state, t);
    if (S.comet.revealed) PD.Bodies.comet(ctx, state, t);
    if (S.wreck.revealed) PD.Bodies.wreck(ctx, state, t);
    S.PLANETS.forEach(function (p) { PD.Bodies.planet(ctx, state, p, t); });
    PD.Bodies.star(ctx, state, t);
    PD.Effects.particles(ctx, state);
    PD.Effects.shockwaves(ctx, state);
    if (state.mode !== 'lost') PD.Overlay.ship(ctx, state, t);
    PD.Overlay.targetMarker(ctx, state, t);

    ctx.restore();
    PD.Overlay.offscreen(ctx, state);
    PD.Effects.vignette(ctx);
  }

  return { draw: draw, worldToScreen: U.worldToScreen,
           screenToWorld: U.screenToWorld, W: W, H: H };
})();
