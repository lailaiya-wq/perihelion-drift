/* Perihelion Drift — objective line (split out in v6).
   One sentence that always answers "what now, and what is about to
   hurt me": cargo state, route fork, flare countdown, storm front.
   Pure read of state; the HUD just prints it. */
window.PD = window.PD || {};

PD.Objective = (function () {
  'use strict';

  function text(state) {
    var S = PD.System, G = PD.Game;
    var tag = '[' + G.DIFFICULTIES[state.difficulty].label +
      ' · storm ' + G.stormLabel() + '] ';
    var t;
    if (G.cargoReady())
      t = tag + 'Cargo aboard — ride gravity out to the Jump Gate and go home.';
    else if (state.cores >= G.NEED_CORES)
      t = tag + 'Core aboard — the gate is open for an express departure, ' +
        'or gather samples (' + state.samples + '/' + G.NEED_SAMPLES +
        ') for the full survey.';
    else {
      var parts = [];
      if (state.samples < G.NEED_SAMPLES)
        parts.push('gather samples (' + state.samples + '/' + G.NEED_SAMPLES + ')');
      parts.push('recover the data core on Umbra');
      t = tag + 'Objective: scan planets to ' + parts.join(' and ') +
        ', then reach the jump gate.';
    }
    if (!G.cargoReady() && S.comet.revealed && !S.comet.scanned)
      t += state.outerFirst
        ? ' Outer-first route: the Halo Comet resolved early — catch it while it dives.'
        : ' The Halo Comet signal is live — worth a detour.';
    else if (!G.cargoReady() && S.wreck.revealed && !S.wreck.scanned)
      t += ' Kestrel-9 wreck drifting: salvage trades time for fuel.';
    if (state.flare === 'warning') {
      var cd = PD.Dynamic
        ? PD.Dynamic.flareCountdown(state.flareWindows || [], state.time)
        : 0;
      t += ' ⚠ Solar flare inbound in ' + cd + 's — wind will blow outward.';
    } else if (state.flare === 'active')
      t += ' ☀ Flare wind blowing outward — ride it or shelter behind a planet.';
    if (state.time >= state.stormAt - 300) {
      var left = Math.max(0, state.stormAt - state.time);
      t += ' Solar storm closes the gate in ' +
        Math.floor(left / 60) + ':' + ('0' + Math.floor(left % 60)).slice(-2) + '.';
      t += state.inStormFront
        ? ' ⚠ OUTSIDE THE STORM FRONT — hull stress draining fuel, get inside the wall!'
        : ' The storm front wall is sweeping inward — stay inside it.';
    }
    return t;
  }

  return { text: text };
})();
