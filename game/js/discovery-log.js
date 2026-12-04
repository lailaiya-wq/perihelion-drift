/* Perihelion Drift — the discovery log panel (bottom-left).
   Every find, warning and course change lands here with a mission-clock
   stamp, so the story of the route is always on screen. */
window.PD = window.PD || {};

PD.Log = (function () {
  'use strict';
  var listEl = null;
  var MAX = 6;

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

  function seedBriefing() {
    clear();
    add(0, 'Survey begun', 'orbit established outside Vespera. Gravity is your engine; fuel is for corrections.', '');
    add(0, 'Route note', 'dashed line = predicted path. Bend it past a planet for a free slingshot.', '');
    add(0, 'Signal trace', 'the Umbra data core is pinging faintly at the system edge. Samples first, core last, gate before the 15:00 storm.', 'anomaly');
  }

  return { init: init, add: add, clear: clear, seedBriefing: seedBriefing, fmtTime: fmtTime };
})();
