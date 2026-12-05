/* Perihelion Drift — camera behaviour.
   Split out of main-loop in v4 (pure move): the menu backdrop drift,
   the velocity-lookahead follow that keeps the future on screen, and
   wheel zoom with its clamps. Rendering reads state.cam; only this
   file (and launch/restart snaps) writes it. */
window.PD = window.PD || {};

PD.Camera = (function () {
  'use strict';

  /* Menu backdrop: ease toward a wide shot of the whole system. */
  function menuDrift(state, dt) {
    state.cam.x += (0 - state.cam.x) * dt * 0.5;
    state.cam.y += (0 - state.cam.y) * dt * 0.5;
    state.cam.zoom += (0.44 - state.cam.zoom) * dt * 0.5;
  }

  /* Follow with velocity lookahead so the prediction line has room. */
  function follow(state, dt) {
    var sh = state.ship;
    var tx = sh.x + sh.vx * 1.15, ty = sh.y + sh.vy * 1.15;
    var k = Math.min(1, dt * 2.6);
    state.cam.x += (tx - state.cam.x) * k;
    state.cam.y += (ty - state.cam.y) * k;
  }

  function zoomBy(state, deltaY) {
    var z = state.cam.zoom * (deltaY < 0 ? 1.12 : 0.89);
    state.cam.zoom = Math.max(0.32, Math.min(1.7, z));
  }

  function snapToShip(state, zoom) {
    state.cam.x = state.ship.x;
    state.cam.y = state.ship.y;
    if (zoom) state.cam.zoom = zoom;
  }

  return { menuDrift: menuDrift, follow: follow, zoomBy: zoomBy, snapToShip: snapToShip };
})();
