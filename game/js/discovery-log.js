/* Perihelion Drift — the discovery log panel (bottom-left).
   Every find, warning and course change lands here with a mission-clock
   stamp, so the story of the route is always on screen. */
window.PD = window.PD || {};

PD.Log = (function () {
  'use strict';
  var listEl = null;
  var MAX = 5; /* five full entries fit the panel, no half-line */

  function fmtTime(t) {
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function init() { listEl = document.getElementById('log-list'); }

  function clear() { if (listEl) listEl.innerHTML = ''; }

  /* kind: '' | good | warn | anomaly */
  function add(time, title, text, kind) {
    if (!listEl) init();
    var li = document.createElement('li');
    if (kind) li.className = kind;
    var stamp = document.createElement('span');
    stamp.className = 't';
    stamp.textContent = fmtTime(time);
    var head = document.createElement('b');
    head.textContent = title;
    li.appendChild(stamp);
    li.appendChild(head);
    li.appendChild(document.createTextNode(' — ' + text));
    listEl.insertBefore(li, listEl.firstChild);
    while (listEl.children.length > MAX) listEl.removeChild(listEl.lastChild);
  }

  function seedBriefing(stormLabel) {
    clear();
    add(0, 'Survey begun', 'orbit established outside Vespera. Gravity is your engine; fuel is for corrections. Taps nudge, held burns push.', '');
    add(0, 'Route note', 'scan order matters: an outer world first resolves the comet early; staying inner hears the wreck beacon first.', '');
    add(0, 'Signal trace', 'the Umbra data core is pinging faintly at the system edge. The core alone opens the gate — samples make it a full survey. Storm at ' + (stormLabel || '15:00') + '.', 'anomaly');
  }

  return { init: init, add: add, clear: clear, seedBriefing: seedBriefing, fmtTime: fmtTime };
})();
