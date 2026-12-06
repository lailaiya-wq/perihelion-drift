/* Perihelion Drift — end screen (split from main-loop.js in v6):
   express vs full-survey epilogue, loss causes, mission stats and
   the itemized S/A/B/C score breakdown. Presentation only. */
window.PD = window.PD || {};

PD.EndScreen = (function () {
  'use strict';

  function show(state, won, data) {
    document.getElementById('toast').classList.remove('show');
    var kicker = document.getElementById('end-kicker');
    var title = document.getElementById('end-title');
    var body = document.getElementById('end-body');
    var stats = document.getElementById('end-stats');
    if (won && state.ending === 'express') {
      kicker.textContent = 'CORE RECOVERED — EXPRESS DEPARTURE · ' +
        PD.Game.DIFFICULTIES[state.difficulty].label;
      title.textContent = 'Home Early ✦';
      body.textContent = 'The gate folds the dark around you and lets go. ' +
        'The core arrives home; ' + state.samples + ' of ' + PD.Game.NEED_SAMPLES +
        ' samples stay out there, patient as geology. A faster route — ' +
        'the full survey is still waiting.';
    } else if (won) {
      kicker.textContent = 'SURVEY COMPLETE — FULL ENDING · ' +
        PD.Game.DIFFICULTIES[state.difficulty].label;
      title.textContent = 'Through the Gate ✦';
      body.textContent = 'The gate folds the dark around you and lets go. ' +
        'Samples, core, and one good story arrive home together.';
    } else {
      kicker.textContent = 'SURVEY LOST';
      if (data.cause === 'star') {
        title.textContent = 'Into Solace';
        body.textContent = 'The prediction line warned you. The star keeps what it catches.';
      } else if (data.cause === 'planet') {
        title.textContent = 'Down on ' + (data.body ? data.body.name : 'a planet');
        body.textContent = 'Scan from the ring, not the surface. Gravity always collects its toll.';
      } else if (data.cause === 'storm') {
        title.textContent = 'The Storm Arrives';
        body.textContent = 'At ' + PD.Game.stormLabel() + ' the gate lane drowns in charged wind. The survey waits for a calmer sky — and a faster route.';
      } else {
        title.textContent = 'Adrift';
        body.textContent = 'Empty tanks, slow drift, no rock in reach. Next time, mine the belt or ride a slingshot.';
      }
    }
    stats.innerHTML =
      '<div><b>' + PD.Log.fmtTime(state.time) + '</b>mission time</div>' +
      '<div><b>' + PD.Game.discoveriesFound() + '/' + PD.System.DISCOVERY_TOTAL + '</b>discoveries</div>' +
      '<div><b>' + state.slingshots + '</b>slingshots</div>' +
      '<div><b>' + Math.ceil(state.fuel) + '</b>fuel left</div>';
    /* Itemized score + grade: express speed vs full-survey depth. */
    var sc = PD.Game.scoreBreakdown();
    var gradeEl = document.getElementById('end-grade');
    gradeEl.innerHTML = won
      ? '<span class="grade grade-' + sc.grade + '">' + sc.grade + '</span>' +
        '<span class="grade-score">' + sc.total.toLocaleString('en-US') + ' pts</span>'
      : '<span class="grade-score">' + sc.total.toLocaleString('en-US') + ' pts</span>';
    var rows = sc.rows.filter(function (r) { return r.pts > 0; }).map(function (r) {
      return '<div class="score-row"><span>' + r.label + '</span><b>+' +
        r.pts.toLocaleString('en-US') + '</b></div>';
    }).join('');
    if (sc.mult !== 1)
      rows += '<div class="score-row mult"><span>Perihelion difficulty</span><b>×' +
        sc.mult + '</b></div>';
    document.getElementById('end-score').innerHTML = rows +
      '<div class="score-row total"><span>TOTAL</span><b>' +
      sc.total.toLocaleString('en-US') + '</b></div>';
    setTimeout(function () { document.getElementById('overlay-end').classList.remove('hidden'); }, won ? 900 : 1100);
  }

  return { show: show };
})();
