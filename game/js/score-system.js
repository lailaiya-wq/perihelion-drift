/* Perihelion Drift — scoring (v5, split out in v6).
   Express speed and full-survey thoroughness both pay: samples, core,
   discoveries, slingshots, mining, fuel left, time to spare and the
   ending itself, with Perihelion difficulty multiplying the total.
   Pure function of state, so the HUD shows a live score and the end
   screen itemizes the same numbers. Grades S/A/B/C on a win. */
window.PD = window.PD || {};

PD.Score = (function () {
  'use strict';

  function breakdown(state) {
    var S = PD.System, G = PD.Game;
    var won = state.mode === 'won';
    var found = G.discoveriesFound();
    var rows = [
      { label: 'Samples (' + state.samples + ')',
        pts: Math.min(state.samples, 6) * 400 },
      { label: 'Data core',
        pts: state.cores >= G.NEED_CORES ? 1000 : 0 },
      { label: 'Discoveries (' + found + '/' + S.DISCOVERY_TOTAL + ')',
        pts: found * 250 },
      { label: 'Slingshots (' + state.slingshots + ')',
        pts: state.slingshots * 150 },
      { label: 'Asteroids mined (' + state.mined + ')',
        pts: Math.min(state.mined, 10) * 50 },
      { label: 'Fuel remaining (' + Math.floor(Math.max(0, state.fuel)) + ')',
        pts: Math.floor(Math.max(0, state.fuel)) * 6 },
      { label: 'Time bonus',
        pts: won ? Math.max(0, Math.round(state.stormAt - state.time)) * 2 : 0 },
      { label: state.ending === 'express' ? 'Express ending' : 'Full-survey ending',
        pts: won ? (state.ending === 'express' ? 800 : 1500) : 0 }
    ];
    var subtotal = rows.reduce(function (a, r) { return a + r.pts; }, 0);
    var mult = G.DIFFICULTIES[state.difficulty].scoreMult;
    var total = Math.round(subtotal * mult);
    var grade = !won ? '—'
      : total >= 7600 ? 'S' : total >= 6000 ? 'A' : total >= 4400 ? 'B' : 'C';
    return { rows: rows, subtotal: subtotal, mult: mult,
             total: total, grade: grade };
  }

  return { breakdown: breakdown };
})();
