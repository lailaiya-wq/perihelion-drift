/* Perihelion Drift — localStorage save / continue (v6).
   The survey autosaves in this browser (on every discovery and every
   few seconds of flight); the launch screen offers Continue with a
   one-line summary. Winning or losing clears the save — a finished
   survey is finished. Everything is wrapped: storage may be denied
   (private mode, file:// policy) and the game must never care. */
window.PD = window.PD || {};

PD.Save = (function () {
  'use strict';
  var S = PD.System;
  var KEY = 'perihelion-drift-save-v6';

  function storage() {
    try {
      var ls = window.localStorage;
      ls.setItem(KEY + ':probe', '1');
      ls.removeItem(KEY + ':probe');
      return ls;
    } catch (e) { return null; }
  }

  function save(state) {
    var ls = storage();
    if (!ls || state.mode !== 'flying') return false;
    var data = {
      v: 6, time: state.time, difficulty: state.difficulty,
      stormAt: state.stormAt, fuel: state.fuel, fuelMax: state.fuelMax,
      samples: state.samples, cores: state.cores,
      scansDone: state.scansDone, mined: state.mined,
      slingshots: state.slingshots, shield: state.shield || 0,
      upgrades: state.upgrades || {},
      ship: { x: state.ship.x, y: state.ship.y,
              vx: state.ship.vx, vy: state.ship.vy, angle: state.ship.angle },
      scanned: S.PLANETS.filter(function (p) { return p.scanned; })
                        .map(function (p) { return p.name; }),
      minedRocks: S.asteroids.map(function (a, i) { return a.mined ? i : -1; })
                             .filter(function (i) { return i >= 0; }),
      comet: { revealed: S.comet.revealed, scanned: S.comet.scanned },
      wreck: { revealed: S.wreck.revealed, scanned: S.wreck.scanned },
      flareWindows: state.flareWindows,
      outerFirst: state.outerFirst, anomalyFired: state.anomalyFired,
      cargoAnnounced: state.cargoAnnounced,
      coreAnnounced: state.coreAnnounced,
      targetName: state.target ? state.target.name : null
    };
    try { ls.setItem(KEY, JSON.stringify(data)); return true; }
    catch (e) { return false; }
  }

  function load() {
    var ls = storage();
    if (!ls) return null;
    try {
      var raw = ls.getItem(KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || d.v !== 6 || typeof d.time !== 'number' || !d.ship) return null;
      return d;
    } catch (e) { return null; }
  }
  function has() { return !!load(); }
  function clear() {
    var ls = storage();
    if (ls) try { ls.removeItem(KEY); } catch (e) { /* ignore */ }
  }

  /* Restore into a freshly reset state. Caller repositions the bodies
     at state.time and flips mode to flying. */
  function apply(state, d) {
    state.time = d.time;
    state.difficulty = d.difficulty || 'standard';
    state.stormAt = d.stormAt || state.stormAt;
    state.fuel = d.fuel; state.fuelMax = d.fuelMax || 160;
    state.samples = d.samples; state.cores = d.cores;
    state.scansDone = d.scansDone; state.mined = d.mined;
    state.slingshots = d.slingshots; state.shield = d.shield || 0;
    state.upgrades = d.upgrades || {};
    state.ship.x = d.ship.x; state.ship.y = d.ship.y;
    state.ship.vx = d.ship.vx; state.ship.vy = d.ship.vy;
    state.ship.angle = d.ship.angle || 0;
    state.flareWindows = d.flareWindows || state.flareWindows;
    state.outerFirst = !!d.outerFirst;
    state.anomalyFired = !!d.anomalyFired;
    state.cargoAnnounced = !!d.cargoAnnounced;
    state.coreAnnounced = !!d.coreAnnounced;
    state.tutorial = { thrust: true, lock: true, scan: true };
    S.PLANETS.forEach(function (p) {
      p.scanned = (d.scanned || []).indexOf(p.name) >= 0;
    });
    (d.minedRocks || []).forEach(function (i) {
      if (S.asteroids[i]) S.asteroids[i].mined = true;
    });
    S.comet.revealed = !!(d.comet && d.comet.revealed);
    S.comet.scanned = !!(d.comet && d.comet.scanned);
    S.wreck.revealed = !!(d.wreck && d.wreck.revealed);
    S.wreck.scanned = !!(d.wreck && d.wreck.scanned);
    var bodies = S.PLANETS.concat([S.comet, S.wreck, S.gate]);
    state.target = bodies.filter(function (b) {
      return b.name === d.targetName;
    })[0] || S.PLANETS[1];
    return state;
  }

  function describe(d) {
    if (!d) return '';
    var found = (d.scanned || []).length +
      (d.comet && d.comet.scanned ? 1 : 0) +
      (d.wreck && d.wreck.scanned ? 1 : 0);
    var m = Math.floor(d.time / 60), s = Math.floor(d.time % 60);
    return 'CONTINUE SURVEY — ' + m + ':' + ('0' + s).slice(-2) + ' · ' +
      found + '/' + S.DISCOVERY_TOTAL + ' discoveries · ' +
      Math.ceil(d.fuel) + ' fuel';
  }

  return { save: save, load: load, has: has, clear: clear,
           apply: apply, describe: describe, KEY: KEY };
})();
