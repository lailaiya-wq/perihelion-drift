/* Perihelion Drift — keyboard + mouse input.
   Held keys feed thrust; discrete presses (E, T, P, H, M, R…) go through
   a callback so the main loop owns what they mean. Clicks report canvas
   coordinates; the main loop turns them into target locks. */
window.PD = window.PD || {};

PD.Input = (function () {
  'use strict';
  var keys = {};
  var onPress = null, onClick = null, onWheel = null;

  function init(canvas, handlers) {
    onPress = handlers.onPress;
    onClick = handlers.onClick;
    onWheel = handlers.onWheel;

    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0)
        e.preventDefault();
      if (!keys[k] && onPress) onPress(k, e);
      keys[k] = true;
    });
    window.addEventListener('keyup', function (e) {
      keys[e.key.toLowerCase()] = false;
    });
    window.addEventListener('blur', function () { keys = {}; });

    canvas.addEventListener('mousedown', function (e) {
      var rect = canvas.getBoundingClientRect();
      var x = (e.clientX - rect.left) * (canvas.width / rect.width);
      var y = (e.clientY - rect.top) * (canvas.height / rect.height);
      if (onClick) onClick(x, y);
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (onWheel) onWheel(e.deltaY);
    }, { passive: false });
  }

  /* Current thrust vector in world axes (screen-up = -y). */
  function thrustVector() {
    var x = 0, y = 0;
    if (keys['a'] || keys['arrowleft']) x -= 1;
    if (keys['d'] || keys['arrowright']) x += 1;
    if (keys['w'] || keys['arrowup']) y -= 1;
    if (keys['s'] || keys['arrowdown']) y += 1;
    return { x: x, y: y, brake: !!keys[' '] };
  }

  return { init: init, thrustVector: thrustVector };
})();
