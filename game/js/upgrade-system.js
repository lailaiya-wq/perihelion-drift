/* Perihelion Drift — upgrade draft (v6, balance pass in v7).
   Every discovery offers a choice of three ship upgrades; the pick is
   permanent for the run and stacks, so two surveys of the same sky
   diverge: a fast engine build, a scanner build that chain-scans the
   inner worlds, a tank build that ignores the belt, a shield build
   that grazes planets on purpose. This file owns the pool, the draft
   and the derived multipliers; physics / rules / HUD only read them.
   v7: stacking tapers — each extra layer of the same upgrade pays
   0.85x the previous layer's gain, so an 11-discovery run that
   drafts the same card repeatedly bends toward breadth instead of
   snowballing past the storm clock. First layers are unchanged. */
window.PD = window.PD || {};

PD.Upgrades = (function () {
  'use strict';

  var POOL = [
    { id: 'engine',  icon: '⚙', name: 'Ion Engine',
      desc: '+18% thrust. Burns and corrections bite harder; slingshot windows get easier to hit. Extra layers taper x0.85.' },
    { id: 'scanner', icon: '◉', name: 'Wide Scanner',
      desc: 'Scans finish 30% faster and the scan ring reaches 18% farther. Chain discoveries. Extra layers taper x0.85.' },
    { id: 'tank',    icon: '⛽', name: 'Aux Tank',
      desc: '+40 fuel capacity, filled now. Skip a belt stop, take the long route. Extra tanks taper x0.85 (+34, +29...).' },
    { id: 'shield',  icon: '⛡', name: 'Aegis Shield',
      desc: 'Survive one planet or star impact: the shield throws you clear instead. Each charge is spent once, so charges never taper.' },
    { id: 'brake',   icon: '❄', name: 'Cryo Brakes',
      desc: '+35% brake force at 40% less brake fuel. Docking stops stop being scary. Extra layers taper x0.85.' },
    { id: 'sail',    icon: '☀', name: 'Solar Sail',
      desc: 'Flare wind pushes 2.2x harder, and every slingshot scoops +10 fuel. Extra layers taper x0.85.' }
  ];
  var BY_ID = {};
  POOL.forEach(function (u) { BY_ID[u.id] = u; });

  function count(state, id) {
    return (state && state.upgrades && state.upgrades[id]) || 0;
  }
  /* Diminishing stacks (v7): layer k pays TAPER^(k-1) of the first
     layer's gain, so n layers are worth stackWeight(n) first-layers:
     1, 1.85, 2.57, 3.19... approaching a 6.67 ceiling. Breadth
     beats depth late in a run; the first pick is untouched. */
  var TAPER = 0.85;
  function stackWeight(n) {
    if (n <= 0) return 0;
    return (1 - Math.pow(TAPER, n)) / (1 - TAPER);
  }
  /* Derived multipliers — the single place upgrade math lives, so the
     physics step, the scan rules and the HUD can never disagree. */
  function thrustMult(state)  { return 1 + 0.18 * stackWeight(count(state, 'engine')); }
  function scanTimeMult(state) { return Math.pow(0.70, stackWeight(count(state, 'scanner'))); }
  function scanRingMult(state) { return 1 + 0.18 * stackWeight(count(state, 'scanner')); }
  function brakeMult(state)   { return 1 + 0.35 * stackWeight(count(state, 'brake')); }
  function brakeBurnMult(state) { return Math.pow(0.60, stackWeight(count(state, 'brake'))); }
  function flareMult(state)   { return 1 + 1.2 * stackWeight(count(state, 'sail')); }
  /* Fuel a slingshot scoops with the sail fitted (tapered total). */
  function sailFuel(state) {
    return Math.round(10 * stackWeight(count(state, 'sail')));
  }

  /* Draft of three distinct cards. Seeded by discovery number so a
     screenshot / self-test sees the same offer, but successive
     discoveries rotate through the pool — no two drafts alike. */
  function draftFor(discoveryNumber) {
    var seed = (discoveryNumber * 2654435761) >>> 0;
    function rnd() {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    }
    var ids = POOL.map(function (u) { return u.id; });
    for (var i = ids.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp;
    }
    return ids.slice(0, 3);
  }

  /* Apply a pick. Instant effects (tank fill, shield charge) land
     here; passive effects flow through the multipliers above. */
  function apply(state, id) {
    var def = BY_ID[id];
    if (!def) return null;
    state.upgrades = state.upgrades || {};
    var already = count(state, id);
    state.upgrades[id] = already + 1;
    if (id === 'tank') {
      /* Tapered capacity: +40, then +34, +29, +25... (v7). */
      var gain = Math.round(40 * Math.pow(TAPER, already));
      state.fuelMax = (state.fuelMax || 160) + gain;
      state.fuel = Math.min(state.fuelMax, state.fuel + gain);
    }
    if (id === 'shield') state.shield = (state.shield || 0) + 1;
    return def;
  }

  /* HUD chips: one per owned upgrade, with stack count. */
  function chips(state) {
    return POOL.filter(function (u) { return count(state, u.id) > 0; })
      .map(function (u) {
        var n = count(state, u.id);
        var label = u.icon + ' ' + u.name.split(' ')[1] || u.name;
        if (u.id === 'shield') label += ' ×' + (state.shield || 0);
        else if (n > 1) label += ' ×' + n;
        return { id: u.id, label: label, title: u.name + ' — ' + u.desc };
      });
  }
  function totalPicked(state) {
    return POOL.reduce(function (a, u) { return a + count(state, u.id); }, 0);
  }

  return { POOL: POOL, BY_ID: BY_ID, count: count, draftFor: draftFor,
           apply: apply, chips: chips, totalPicked: totalPicked,
           thrustMult: thrustMult, scanTimeMult: scanTimeMult,
           scanRingMult: scanRingMult, brakeMult: brakeMult,
           brakeBurnMult: brakeBurnMult, flareMult: flareMult,
           TAPER: TAPER, stackWeight: stackWeight, sailFuel: sailFuel };
})();
