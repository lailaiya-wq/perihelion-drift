/* Perihelion Drift — touch controls (v7).
   The survey was keyboard+mouse only through v6; this file adds the
   missing hand: an analog thumbstick for thrust (magnitude matters —
   a feathered stick is a docking nudge, a slammed stick is a full
   burn, through the same spool curve the keys use), SCAN and PULSE
   buttons for the E action in its two contexts, a hold-to-brake
   button, and tap-a-planet to lock it, mirroring mouse click.
   The controls stay hidden on desktop: they appear on the first
   touch (or a coarse-pointer device's first touch) and never cover
   the resource panel, target panel or discovery log — in touch mode
   the log and coach lift clear of the thumbs (see hud.css).
   Keyboard and mouse paths are untouched; the main loop merges this
   vector with PD.Input's each step. */
window.PD = window.PD || {};

PD.Touch = (function () {
  'use strict';

  var DEADZONE = 0.12;   /* stick travel ignored around centre */
  var RADIUS = 52;       /* px of stick travel = full deflection */

  var handlers = {};
  var root = null, base = null, knob = null;
  var visible = false;
  var stickId = null;    /* pointerId currently owning the stick */
  var vec = { x: 0, y: 0, brake: false };
  var stats = { actions: 0, brakes: 0, taps: 0 };
  var tapStart = null;   /* canvas tap candidate {id,x,y,t} */

  function el(tag, id, text) {
    var d = document.createElement(tag);
    if (id) d.id = id;
    if (text) d.textContent = text;
    return d;
  }

  /* Build the DOM once; CSS (hud.css, "v7 touch") owns placement. */
  function build() {
    root = el('div', 'touch-ui');
    root.className = 'hidden';
    root.setAttribute('aria-label', 'Touch flight controls');

    base = el('div', 'touch-stick');
    knob = el('div', 'touch-knob');
    base.appendChild(knob);
    var stickLabel = el('div', null, 'THRUST');
    stickLabel.className = 'touch-label';
    base.appendChild(stickLabel);
    root.appendChild(base);

    var buttons = el('div', 'touch-buttons');
    [['warp', 'WARP ×', 'small'], ['pause', '❚❚ PAUSE', 'small'],
     ['scan', '◎ SCAN', ''], ['pulse', '✦ PULSE', ''],
     ['brake', '■ BRAKE', '']]
      .forEach(function (spec) {
        var b = el('button', 'touch-btn-' + spec[0], spec[1]);
        b.type = 'button';
        b.className = 'touch-btn' + (spec[2] ? ' ' + spec[2] : '');
        b.setAttribute('data-touch', spec[0]);
        buttons.appendChild(b);
      });
    root.appendChild(buttons);
    document.body.appendChild(root);
  }

  function show() {
    if (visible) return;
    visible = true;
    if (root) root.classList.remove('hidden');
    document.body.classList.add('touch-mode');
  }
  function isVisible() { return visible; }

  /* Stick geometry: deflection from the base centre, clamped to
     RADIUS, deadzoned, reported as an analog vector in [-1,1]^2
     with screen-up = -y, exactly like PD.Input.thrustVector(). */
  function setStick(clientX, clientY) {
    var r = base.getBoundingClientRect();
    var dx = clientX - (r.left + r.width / 2);
    var dy = clientY - (r.top + r.height / 2);
    var mag = Math.hypot(dx, dy);
    if (mag > RADIUS) { dx *= RADIUS / mag; dy *= RADIUS / mag; mag = RADIUS; }
    knob.style.transform =
      'translate(calc(-50% + ' + dx.toFixed(1) + 'px), calc(-50% + ' +
      dy.toFixed(1) + 'px))';
    var frac = mag / RADIUS;
    if (frac < DEADZONE) { vec.x = 0; vec.y = 0; return; }
    /* Rescale past the deadzone so full travel still means 1. */
    var scaled = (frac - DEADZONE) / (1 - DEADZONE);
    vec.x = (dx / RADIUS) / frac * scaled;
    vec.y = (dy / RADIUS) / frac * scaled;
  }
  function releaseStick() {
    stickId = null;
    vec.x = 0; vec.y = 0;
    if (knob) knob.style.transform = 'translate(-50%, -50%)';
  }

  function bindStick() {
    base.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      show();
      stickId = e.pointerId;
      try { base.setPointerCapture(e.pointerId); } catch (err) {}
      setStick(e.clientX, e.clientY);
    });
    base.addEventListener('pointermove', function (e) {
      if (e.pointerId === stickId) setStick(e.clientX, e.clientY);
    });
    ['pointerup', 'pointercancel'].forEach(function (type) {
      base.addEventListener(type, function (e) {
        if (e.pointerId === stickId) releaseStick();
      });
    });
  }

  function bindButtons() {
    root.querySelectorAll('.touch-btn').forEach(function (b) {
      var kind = b.getAttribute('data-touch');
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        show();
        b.classList.add('pressed');
        if (kind === 'brake') {
          vec.brake = true;
          stats.brakes++;
        } else {
          /* SCAN starts a scan, PULSE fires the timing pulse (both
             are the E action, which already knows its context);
             WARP and PAUSE mirror T and P so a touch pilot can wait
             out windows and stop the clock without a keyboard. */
          stats.actions++;
          if (handlers.onAction) handlers.onAction(kind);
        }
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (type) {
        b.addEventListener(type, function () {
          b.classList.remove('pressed');
          if (kind === 'brake') vec.brake = false;
        });
      });
    });
  }

  /* Canvas taps lock a target, like a mouse click; a press that
     travels or lingers is not a tap. The first touch anywhere also
     reveals the controls. */
  function bindCanvas(canvas) {
    canvas.addEventListener('touchstart', show, { passive: true });
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      show();
      tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY,
                   t: Date.now() };
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!tapStart || e.pointerId !== tapStart.id) return;
      var moved = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y);
      var held = Date.now() - tapStart.t;
      tapStart = null;
      if (moved > 14 || held > 450) return;
      var rect = canvas.getBoundingClientRect();
      stats.taps++;
      if (handlers.onTap)
        handlers.onTap((e.clientX - rect.left) * (canvas.width / rect.width),
                       (e.clientY - rect.top) * (canvas.height / rect.height));
    });
  }

  function init(canvas, h) {
    handlers = h || {};
    build();
    bindStick();
    bindButtons();
    bindCanvas(canvas);
    /* A coarse-pointer device that has already touched (or a browser
       reporting touch points with no fine pointer) gets the controls
       without waiting; a desktop with a touchscreen keeps its clean
       HUD until a finger actually lands. */
    var coarse = window.matchMedia &&
      window.matchMedia('(pointer: coarse)').matches;
    if (coarse && navigator.maxTouchPoints > 0) {
      window.addEventListener('touchstart', show,
        { passive: true, once: true });
    }
  }

  /* Current analog thrust vector + brake, merged by the main loop. */
  function vector() {
    return { x: vec.x, y: vec.y, brake: vec.brake };
  }

  return { init: init, vector: vector, show: show, isVisible: isVisible,
           stats: stats, DEADZONE: DEADZONE };
})();
