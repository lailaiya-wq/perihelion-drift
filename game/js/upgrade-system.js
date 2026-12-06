/* Perihelion Drift — upgrade draft (v6).
   Every discovery offers a choice of three ship upgrades; the pick is
   permanent for the run and stacks, so two surveys of the same sky
   diverge: a fast engine build, a scanner build that chain-scans the
   inner worlds, a tank build that ignores the belt, a shield build
   that grazes planets on purpose. This file owns the pool, the draft
   and the derived multipliers; physics / rules / HUD only read them. */
window.PD = window.PD || {};

PD.Upgrades = (function () {
  'use strict';

  var POOL = [
    { id: 'engine',  icon: '⚙', name: 'Ion Engine',
      desc: '+18% thrust. Burns and corrections bite harder; slingshot windows get easier to hit.' },
    { id: 'scanner', icon: '◉', name: 'Wide Scanner',
      desc: 'Scans finish 30% faster and the scan ring reaches 18% farther. Chain discoveries.' },
    { id: 'tank',    icon: '⛽', name: 'Aux Tank',
      desc: '+40 fuel capacity, filled now. Skip a belt stop, take the long route.' },
    { id: 'shield',  icon: '⛡', name: 'Aegis Shield',
      desc: 'Survive one planet or star impact: the shield throws you clear instead. Stacks.' },
    { id: 'brake',   icon: '❄', name: 'Cryo Brakes',
      desc: '+35% brake force at 40% less brake fuel. Docking stops stop being scary.' },
    { id: 'sail',    icon: '☀', name: 'Solar Sail',
      desc: 'Flare wind pushes 2.2x harder, and every slingshot scoops +10 fuel.' }
  ];
  var BY_ID = {};
  POOL.forEach(function (u) { BY_ID[u.id] = u; });

  function count(state, id) {
    return (state && state.upgrades && state.upgrades[id]) || 0;
  }
  /* Derived multipliers — the single place upgrade math lives, so the
     physics step, the scan rules and the HUD can never disagree. */
  function thrustMult(state)  { return 1 + 0.18 * count(state, 'engine'); }
  function scanTimeMult(state) { return Math.pow(0.70, count(state, 'scanner')); }
  function scanRingMult(state) { return 1 + 0.18 * count(state, 'scanner'); }
  function brakeMult(state)   { return 1 + 0.35 * count(state, 'brake'); }
  function brakeBurnMult(state) { return Math.pow(0.60, count(state, 'brake')); }
  function flareMult(state)   { return 1 + 1.2 * count(state, 'sail'); }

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
    state.upgrades[id] = count(state, id) + 1;
    if (id === 'tank') {
      state.fuelMax = (state.fuelMax || 160) + 40;
      state.fuel = Math.min(state.fuelMax, state.fuel + 40);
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
           brakeBurnMult: brakeBurnMult, flareMult: flareMult };
})();
