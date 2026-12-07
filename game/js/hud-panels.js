/* Perihelion Drift — HUD panels: resources, target telemetry, minimap,
   context prompt, toasts and the discovery card. Pure presentation;
   reads state, never changes the rules. */
window.PD = window.PD || {};

PD.Hud = (function () {
  'use strict';
  var S = PD.System, G = PD.Game;
  var el = {};
  var toastTimer = 0, cardTimer = 0;

  function init() {
    ['fuel-fill', 'fuel-num', 'samples-pips', 'samples-num', 'core-pips',
     'core-num', 'disc-pips', 'disc-num', 'score-num', 'log-count',
     'clock', 'warp', 'vel', 'objective', 'target-name',
     'target-dist', 'target-relvel', 'target-fuel', 'target-brake',
     'target-window',
     'minimap', 'prompt', 'toast', 'card', 'card-title', 'card-body',
     'card-yield', 'card-kicker', 'upgrades-row', 'tutorial',
     'tut-thrust', 'tut-lock', 'tut-scan', 'tut-draft'].forEach(function (id) {
      el[id] = document.getElementById(id);
    });
  }

  function pips(have, need, glyph) {
    var s = '';
    for (var i = 0; i < need; i++)
      s += i < have ? glyph : '<span class="off">' + glyph + '</span>';
    return s;
  }

  function toast(text) {
    el['toast'].textContent = text;
    el['toast'].classList.add('show');
    toastTimer = 3.2;
  }

  function showCard(kicker, title, body, yieldText) {
    el['card-kicker'].textContent = kicker;
    el['card-title'].textContent = title;
    el['card-body'].textContent = body;
    el['card-yield'].textContent = yieldText;
    el['card'].classList.remove('hidden');
    /* Restart the entrance animation for each new card. */
    el['card'].style.animation = 'none';
    void el['card'].offsetWidth;
    el['card'].style.animation = '';
    cardTimer = 9;
  }
  function hideCard() { el['card'].classList.add('hidden'); cardTimer = 0; }

  function update(state, dt) {
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) el['toast'].classList.remove('show');
    }
    if (cardTimer > 0) {
      cardTimer -= dt;
      if (cardTimer <= 0) hideCard();
    }

    var fuelPct = Math.max(0, state.fuel / (state.fuelMax || G.FUEL_MAX) * 100);
    el['fuel-fill'].style.width = fuelPct + '%';
    el['fuel-fill'].className = state.fuel < 28 ? 'low' : '';
    el['fuel-num'].textContent = Math.ceil(state.fuel) +
      ' / ' + (state.fuelMax || G.FUEL_MAX);
    el['samples-pips'].innerHTML = pips(Math.min(state.samples, G.NEED_SAMPLES), G.NEED_SAMPLES, '◆');
    el['samples-num'].textContent = state.samples + ' / ' + G.NEED_SAMPLES;
    el['core-pips'].innerHTML = pips(Math.min(state.cores, G.NEED_CORES), G.NEED_CORES, '⬢');
    el['core-num'].textContent = state.cores + ' / ' + G.NEED_CORES;
    var found = G.discoveriesFound();
    el['disc-pips'].innerHTML = pips(found, S.DISCOVERY_TOTAL, '✦');
    el['disc-num'].textContent = found + ' / ' + S.DISCOVERY_TOTAL;
    el['score-num'].textContent = G.scoreBreakdown().total.toLocaleString('en-US');
    el['log-count'].textContent = found + ' / ' + S.DISCOVERY_TOTAL + ' found';
    el['clock'].textContent = PD.Log.fmtTime(state.time);
    el['warp'].textContent = '×' + state.warp;
    var sp = Math.sqrt(state.ship.vx * state.ship.vx + state.ship.vy * state.ship.vy);
    el['vel'].textContent = Math.round(sp);
    el['objective'].textContent = G.objectiveText();
    updateUpgrades(state);
    updateTutorial(state);

    updateTarget(state);
    drawMinimap(state);

    if (state.prompt) {
      var isAction = state.prompt.indexOf('Scan ') === 0 || state.prompt.indexOf('Mine ') === 0 ||
        state.prompt.indexOf('Salvage ') === 0;
      el['prompt'].innerHTML = (isAction ? '<span class="key">E</span>' : '') +
        state.prompt.replace(/</g, '&lt;');
      el['prompt'].classList.add('show');
    } else el['prompt'].classList.remove('show');
  }

  var chipsCache = '';
  function updateUpgrades(state) {
    if (!el['upgrades-row'] || !PD.Upgrades) return;
    var chips = PD.Upgrades.chips(state);
    var key = chips.map(function (c) { return c.label; }).join('|');
    if (key === chipsCache) return;
    chipsCache = key;
    el['upgrades-row'].innerHTML = chips.length
      ? chips.map(function (c) {
          return '<span class="chip" title="' + c.title + '">' +
            c.label + '</span>';
        }).join('')
      : '<span class="chip none">no upgrades yet — scan a world</span>';
  }

  /* First-flight coach: four steps that tick off as the pilot does
     them, then the panel retires itself. */
  function updateTutorial(state) {
    var box = el['tutorial'];
    if (!box) return;
    var tut = state.tutorial || {};
    var drafted = PD.Upgrades && PD.Upgrades.totalPicked(state) > 0;
    var steps = [
      ['tut-thrust', tut.thrust], ['tut-lock', tut.lock],
      ['tut-scan', tut.scan], ['tut-draft', drafted]
    ];
    var all = true;
    steps.forEach(function (st) {
      if (el[st[0]]) el[st[0]].classList.toggle('done', !!st[1]);
      if (!st[1]) all = false;
    });
    box.classList.toggle('hidden',
      state.mode !== 'flying' || all);
  }

  function updateTarget(state) {
    var t = state.target;
    if (!t) { el['target-name'].textContent = '— none —'; return; }
    var dx = t.x - state.ship.x, dy = t.y - state.ship.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var rvx = state.ship.vx - (t.vx || 0), rvy = state.ship.vy - (t.vy || 0);
    var relVel = Math.sqrt(rvx * rvx + rvy * rvy);
    /* Closing speed: is the window opening or shutting? */
    var closing = dist > 1 ? (dx * rvx + dy * rvy) / dist : 0;
    el['target-name'].textContent = t.name + (t.scanned ? ' ✓' : '');
    el['target-dist'].textContent = Math.round(dist) + ' km';
    el['target-relvel'].textContent = Math.round(relVel) + ' km/s';
    /* Crude honest estimate: match its velocity + nudge along the way. */
    var est = relVel * 0.14 + dist * 0.02;
    el['target-fuel'].textContent = '≈ ' + Math.max(1, Math.round(est)) + ' fuel';
    /* Brake-stop readout (v7): room a full retro burn needs to match
       the target's velocity, and the margin left against the actual
       distance — negative (red) means braking now still overshoots. */
    if (el['target-brake'] && PD.Physics) {
      var stop = PD.Physics.stoppingDistance(relVel);
      var margin = dist - stop;
      el['target-brake'].textContent = '≈ ' + Math.round(stop) + ' km · ' +
        (margin >= 0 ? '+' : '−') + Math.abs(Math.round(margin));
      el['target-brake'].className = margin < 0 ? 'closing' : 'open';
    }
    var w = el['target-window'];
    if (dist < (t.scanRing || 60)) { w.textContent = 'IN RANGE'; w.className = 'open'; }
    else if (closing > 4) { w.textContent = 'OPEN ▲'; w.className = 'open'; }
    else if (closing < -4) { w.textContent = 'CLOSING ▼'; w.className = 'closing'; }
    else { w.textContent = 'HOLDING'; w.className = ''; }
  }

  /* Whole-system chart: orbits, planets, gate, ship, target ring. */
  function drawMinimap(state) {
    var c = el['minimap'], ctx = c.getContext('2d');
    var W = c.width, H = c.height, cx = W / 2, cy = H / 2;
    var scale = (H / 2 - 6) / 1280;
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(110,180,255,.16)';
    ctx.lineWidth = 1;
    S.PLANETS.forEach(function (p) {
      ctx.beginPath();
      ctx.arc(cx, cy, p.orbit * scale, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(255,205,130,.13)';
    ctx.lineWidth = (S.BELT.outer - S.BELT.inner) * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, (S.BELT.inner + S.BELT.outer) / 2 * scale, 0, Math.PI * 2);
    ctx.stroke();
    /* star */
    ctx.fillStyle = '#ffd98f';
    ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
    S.PLANETS.forEach(function (p) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(cx + p.x * scale, cy + p.y * scale, Math.max(2.4, p.size * scale * 3.0), 0, Math.PI * 2);
      ctx.fill();
      if (p.scanned) {
        ctx.strokeStyle = 'rgba(111,227,165,.8)';
        ctx.stroke();
      }
    });
    if (S.comet.revealed) {
      ctx.fillStyle = '#c792ff';
      ctx.beginPath();
      ctx.arc(cx + S.comet.x * scale, cy + S.comet.y * scale, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (S.wreck.revealed && !S.wreck.scanned) {
      ctx.fillStyle = '#ffb45e';
      ctx.fillRect(cx + S.wreck.x * scale - 2.2, cy + S.wreck.y * scale - 2.2, 4.4, 4.4);
    }
    /* storm front wall (v6): orange ring sweeping inward */
    if (state.stormFrontR && state.stormFrontR < 1700) {
      ctx.strokeStyle = state.inStormFront
        ? 'rgba(255,110,70,.95)' : 'rgba(255,150,80,.65)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, state.stormFrontR * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    /* gate diamond */
    var gx = cx + S.gate.x * scale, gy = cy + S.gate.y * scale;
    var gs = G.gateState();
    ctx.strokeStyle = gs === 'full' ? '#6fe3a5' : gs === 'express' ? '#7fd4ff' : '#ffb45e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx, gy - 5); ctx.lineTo(gx + 5, gy); ctx.lineTo(gx, gy + 5); ctx.lineTo(gx - 5, gy);
    ctx.closePath(); ctx.stroke();
    /* target ring */
    if (state.target) {
      ctx.strokeStyle = 'rgba(255,210,138,.95)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx + state.target.x * scale, cy + state.target.y * scale, 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    /* ship triangle */
    var sx = cx + state.ship.x * scale, sy = cy + state.ship.y * scale;
    ctx.fillStyle = '#ffffff';
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(state.ship.angle);
    ctx.beginPath();
    ctx.moveTo(5, 0); ctx.lineTo(-3.5, 3); ctx.lineTo(-3.5, -3);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  return { init: init, update: update, toast: toast, showCard: showCard, hideCard: hideCard };
})();
