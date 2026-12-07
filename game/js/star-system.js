/* Perihelion Drift — the star system: star, planets, belt, comet, gate.
   Everything is deterministic (fixed seed / phases) so a fresh run and a
   screenshot always start from the same sky. Positions are pure functions
   of mission time, which lets the orbit predictor ask "where will this
   planet be in 12 seconds?" without simulating the whole system. */
window.PD = window.PD || {};

PD.System = (function () {
  'use strict';

  /* Seeded RNG (mulberry32) — same belt / starfield on every load. */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rand = rng(20261204);

  var STAR = { name: 'Solace', x: 0, y: 0, r: 46, mu: 2200000 };

  /* orbit = orbital radius (world units), size = drawn radius,
     mu = planet gravity strength, phase = starting angle (radians).
     yield = what a completed scan hands the player. */
  var PLANETS = [
    { name: 'Pyrrhos',  orbit: 205, size: 15, mu: 9000,  phase: 4.55,
      color: '#e2703a', dark: '#7c3312', kind: 'Ember world',
      yield: { samples: 1, fuel: 0, cores: 0 },
      lore: 'Basalt plains still glow at the terminator. Your sampler scoops glassy regolith that rings like a bell.' },
    { name: 'Vespera',  orbit: 330, size: 21, mu: 17000, phase: 2.95,
      color: '#e8b26a', dark: '#8a5a24', kind: 'Amber cloud giant', clouds: 4, cities: true, aurora: true,
      yield: { samples: 1, fuel: 22, cores: 0 },
      lore: 'Amber storm bands hide a harvestable haze of hydrocarbons. The scoop drinks deep and the tanks sigh full.' },
    { name: 'Thalassa', orbit: 465, size: 20, mu: 16000, phase: 0.85,
      color: '#3f9fd8', dark: '#144a75', kind: 'Ocean world', clouds: 3, caps: 0.55, cities: true, aurora: true,
      moon: { dist: 54, size: 5.5, speed: 0.85, phase: 1.1, color: '#cfe6f5' },
      yield: { samples: 2, fuel: 0, cores: 0 },
      lore: 'A world-girdling sea under thin ice. Something vast moves below the scan line, patient and unbothered.' },
    { name: 'Serein',   orbit: 525, size: 16, mu: 10000, phase: 3.00,
      color: '#35c99a', dark: '#0f5c46', kind: 'Rain world', clouds: 3, caps: 0.3, cities: true, aurora: true,
      yield: { samples: 1, fuel: 10, cores: 0 },
      lore: 'Warm rain falls upward off the dayside seas and lands as snow on the night side. Your sampler catches both.' },
    { name: 'Aureline', orbit: 585, size: 17, mu: 12000, phase: 5.55,
      color: '#d8c56a', dark: '#7d6c22', kind: 'Gilded desert', ring: true, ringBands: 3,
      yield: { samples: 1, fuel: 14, cores: 0 },
      lore: 'Dune seas of pale gold, ringed by dust. Buried conduits hum in a pattern too regular to be geology.' },
    { name: 'Boreas',   orbit: 745, size: 23, mu: 21000, phase: 3.65,
      color: '#a8d8e8', dark: '#3d6d85', kind: 'Ice giant', clouds: 2, caps: 0.9, ringBands: 1, aurora: true,
      moon: { dist: 68, size: 6.5, speed: 0.55, phase: 4.0, color: '#e8f4fa' },
      yield: { samples: 0, fuel: 42, cores: 0 },
      lore: 'Cracked methane ice over a dark ocean. The harvester chews a bright trench and fuel floods back in.' },
    { name: 'Vantia',   orbit: 895, size: 18, mu: 13000, phase: 1.75,
      color: '#9a7fd4', dark: '#46306e', kind: 'Violet highlands', caps: 0.4, cities: true, aurora: true,
      yield: { samples: 2, fuel: 0, cores: 0 },
      lore: 'Violet mesas under a thin, sweet atmosphere. Fossil forests stand in stone rows, all leaning starward.' },
    { name: 'Nocturne', orbit: 970, size: 18, mu: 11000, phase: 0.40,
      color: '#d86fa8', dark: '#6e2450', kind: 'Twilight world', clouds: 2, caps: 0.25, cities: true, aurora: true,
      moon: { dist: 58, size: 5, speed: 0.7, phase: 2.6, color: '#f2d7e6' },
      yield: { samples: 1, fuel: 6, cores: 0 },
      lore: 'A rose dusk that never ends: the planet is tide-locked, and life crowds the terminator in a single bright ribbon.' },
    { name: 'Umbra',    orbit: 1045, size: 19, mu: 15000, phase: 5.95,
      color: '#5a6b8a', dark: '#1c2438', kind: 'Dark vault world',
      yield: { samples: 1, fuel: 0, cores: 1 },
      lore: 'No weather, no quakes — a vault of a planet. In a crater of black glass sits the survey data core, waiting.' }
  ];

  /* Angular speed from Kepler: w = sqrt(mu / r^3). Outer worlds crawl,
     inner worlds hurry — that difference is the whole routing game. */
  PLANETS.forEach(function (p) {
    p.omega = Math.sqrt(STAR.mu / Math.pow(p.orbit, 3));
    p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.scanned = false;
    p.scanRing = p.size * 3.4 + 30;
  });

  function planetPosAt(p, t, out) {
    var a = p.phase + p.omega * t;
    out.x = Math.cos(a) * p.orbit;
    out.y = Math.sin(a) * p.orbit;
    out.vx = -Math.sin(a) * p.omega * p.orbit;
    out.vy = Math.cos(a) * p.omega * p.orbit;
    return out;
  }
  function updatePlanets(t) {
    for (var i = 0; i < PLANETS.length; i++) planetPosAt(PLANETS[i], t, PLANETS[i]);
  }

  /* Asteroid belt between Aureline and Boreas: mineable fuel rocks. */
  var BELT = { inner: 648, outer: 700 };
  var asteroids = [];
  for (var i = 0; i < 150; i++) {
    var r = BELT.inner + rand() * (BELT.outer - BELT.inner);
    asteroids.push({
      orbit: r, phase: rand() * Math.PI * 2,
      omega: Math.sqrt(STAR.mu / Math.pow(r, 3)),
      size: 2 + rand() * 4.5, spin: rand() * Math.PI * 2,
      rich: rand() < 0.30, mined: false, x: 0, y: 0
    });
  }
  function updateAsteroids(t) {
    for (var j = 0; j < asteroids.length; j++) {
      var a = asteroids[j], ang = a.phase + a.omega * t;
      a.x = Math.cos(ang) * a.orbit;
      a.y = Math.sin(ang) * a.orbit;
    }
  }

  /* The Halo Comet: hidden until the anomaly event reveals it. It rides a
     long ellipse, diving through the inner system — a moving bonus that
     rewrites your route mid-flight. */
  var comet = {
    name: 'Halo Comet', kind: 'Anomalous comet', revealed: false, scanned: false,
    a: 780, b: 430, period: 210, phase: 2.2, size: 11, mu: 5000,
    scanRing: 74, x: 0, y: 0, vx: 0, vy: 0,
    yield: { samples: 2, fuel: 18, cores: 0 },
    lore: 'The signal was a beacon frozen in the tail — an old survey buoy, still counting. Its ice is rich and its log is older than the gate.'
  };
  function cometPosAt(t, out) {
    var th = comet.phase + (Math.PI * 2 / comet.period) * t;
    /* Focus offset so perihelion dives inside Vespera's orbit. */
    var fx = -260;
    out.x = fx + Math.cos(th) * comet.a;
    out.y = Math.sin(th) * comet.b;
    var w = Math.PI * 2 / comet.period;
    out.vx = -Math.sin(th) * comet.a * w;
    out.vy = Math.cos(th) * comet.b * w;
    return out;
  }

  /* Jump gate: slow, far, the way home. */
  var gate = {
    name: 'Jump Gate', kind: 'Departure gate', orbit: 1210, phase: -0.55,
    size: 34, x: 0, y: 0, vx: 0, vy: 0
  };
  gate.omega = Math.sqrt(STAR.mu / Math.pow(gate.orbit, 3));
  function gatePosAt(t, out) {
    var a = gate.phase + gate.omega * t;
    out.x = Math.cos(a) * gate.orbit;
    out.y = Math.sin(a) * gate.orbit;
    out.vx = -Math.sin(a) * gate.omega * gate.orbit;
    out.vy = Math.cos(a) * gate.omega * gate.orbit;
    return out;
  }

  /* Background starfield (two parallax layers, seeded). */
  var stars = [];
  for (var s = 0; s < 680; s++) {
    stars.push({
      x: (rand() - 0.5) * 4200, y: (rand() - 0.5) * 3000,
      r: 0.5 + rand() * 1.5, tw: rand() * Math.PI * 2,
      layer: rand() < 0.6 ? 0.25 : 0.5,
      warm: rand() < 0.22, bright: rand() < 0.06
    });
  }

  /* The drifting wreck of the freighter Kestrel-9: revealed by your first
     scan. Salvaging her tanks is +45 fuel for ~6 s of holding position —
     fuel bought with storm-clock time, a genuine either/or. */
  var wreck = {
    name: 'Kestrel-9 Wreck', kind: 'Derelict freighter', revealed: false,
    scanned: false, orbit: 558, phase: 4.05, size: 13, scanRing: 72,
    x: 0, y: 0, vx: 0, vy: 0,
    yield: { samples: 0, fuel: 45, cores: 0 },
    lore: 'The Kestrel-9, twenty years adrift, tanks still half full. Her log ends mid-sentence; her fuel does not care.'
  };
  wreck.omega = Math.sqrt(STAR.mu / Math.pow(wreck.orbit, 3));
  function wreckPosAt(t, out) {
    var a = wreck.phase + wreck.omega * t;
    out.x = Math.cos(a) * wreck.orbit;
    out.y = Math.sin(a) * wreck.orbit;
    out.vx = -Math.sin(a) * wreck.omega * wreck.orbit;
    out.vy = Math.cos(a) * wreck.omega * wreck.orbit;
    return out;
  }

  function reset() {
    PLANETS.forEach(function (p) { p.scanned = false; });
    asteroids.forEach(function (a) { a.mined = false; });
    comet.revealed = false; comet.scanned = false;
    wreck.revealed = false; wreck.scanned = false;
    updatePlanets(0); updateAsteroids(0);
    cometPosAt(0, comet); gatePosAt(0, gate); wreckPosAt(0, wreck);
  }
  reset();

  return {
    STAR: STAR, PLANETS: PLANETS, BELT: BELT, asteroids: asteroids,
    comet: comet, gate: gate, wreck: wreck, stars: stars,
    planetPosAt: planetPosAt, cometPosAt: cometPosAt, gatePosAt: gatePosAt,
    wreckPosAt: wreckPosAt,
    updatePlanets: updatePlanets, updateAsteroids: updateAsteroids,
    DISCOVERY_TOTAL: PLANETS.length + 2, /* 9 worlds + comet + wreck = 11 */
    reset: reset
  };
})();
