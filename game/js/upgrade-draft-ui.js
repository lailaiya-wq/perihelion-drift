/* Perihelion Drift — upgrade draft overlay (v6).
   On every discovery the survey pauses and three upgrade cards rise
   over the still-visible system: click one, or press 1 / 2 / 3. The
   card shows the stack you already own, so the build choice is
   informed. Presentation only — rules live in upgrade-system.js and
   game-state.js (pickUpgrade). */
window.PD = window.PD || {};

PD.DraftUi = (function () {
  'use strict';
  var root = null, cardsEl = null, titleEl = null, onPick = null;

  function init(handlers) {
    root = document.getElementById('upgrade-draft');
    cardsEl = document.getElementById('draft-cards');
    titleEl = document.getElementById('draft-title');
    onPick = handlers && handlers.onPick;
  }

  function show(state, bodyName) {
    if (!root) init({});
    var U = PD.Upgrades;
    titleEl.textContent = 'DISCOVERY UPGRADE — ' +
      (bodyName ? bodyName.toUpperCase() + ' SURVEYED · ' : '') +
      'CHOOSE 1 OF 3';
    cardsEl.innerHTML = '';
    state.draft.forEach(function (id, i) {
      var def = U.BY_ID[id];
      var owned = U.count(state, id);
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'draft-card';
      card.setAttribute('data-upgrade', id);
      card.innerHTML =
        '<span class="draft-key">' + (i + 1) + '</span>' +
        '<span class="draft-icon">' + def.icon + '</span>' +
        '<span class="draft-name">' + def.name + '</span>' +
        '<span class="draft-desc">' + def.desc + '</span>' +
        '<span class="draft-owned">' +
          (owned ? 'owned ×' + owned + ' — stacks' : 'new system') +
        '</span>';
      card.addEventListener('click', function () {
        if (onPick) onPick(id);
      });
      cardsEl.appendChild(card);
    });
    root.classList.remove('hidden');
  }

  function hide() {
    if (root) root.classList.add('hidden');
  }
  function isOpen() {
    return !!root && !root.classList.contains('hidden');
  }

  return { init: init, show: show, hide: hide, isOpen: isOpen };
})();
