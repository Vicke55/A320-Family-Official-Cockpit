// ==UserScript==
// @name         GeoFS A320 Cockpit (Official) 10.17
// @namespace    https://github.com/
// @version      10.17
// @description  GeoFS A320 Cockpit 2 with all cockpit settings controlled through the EFB.
// @match        https://beta.geo-fs.com/geofs.php?a=22*
// @grant        none
// @run-at       document-start
// ==/UserScript==

/*
 * Cockpit model: "A320 Cockpit 2" by davidmarton1987 (https://sketchfab.com/davidmarton1987)
 * https://sketchfab.com/3d-models/a320-cockpit-2-5fb0c671a91042c1a9d8f2cf3e2df021
 * License: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
 * Changes: node animations, instrument screens, levers, lights and sound added for GeoFS; the model may be optimized.
 */

(function () {
  'use strict';

  var MODEL_URL = 'https://sketchfab.com/3d-models/a320-cockpit-2-5fb0c671a91042c1a9d8f2cf3e2df021';
  var LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
  var SCRIPT_VERSION = '10.17';
  var CREATOR = 'davidmarton1987';
  var CREATOR_URL = 'https://sketchfab.com/davidmarton1987';
  var CREDIT = 'Cockpit model "A320 Cockpit 2" by ' + CREATOR + ', licensed under CC BY 4.0. Changes: animations, instrument screens, levers, lights and sound added for GeoFS.';
  // A318 / A319 / A320 / A321 family (ceo and neo)
  var DEFAULT_IDS = ['22', '5156', '2878', '2879', '3140', '5847', '3534', '3011', '2871', '2865', '5086', '2870', '242', '4646'];
  // ex/ey/ez: pilot eye point in the model's own axes (X right, Y up, -Z forward), as shown in the labeler.
  // rx/ry/rz: rotation in degrees; 180/180/270 was found in GeoFS to give the right orientation.
  // dx/dy/dz: extra offset in GeoFS meters (X right, Y forward, Z up).
  var DEFAULT_TUNE = { scale: 3.3, ex: -0.12, ey: 0.18, ez: 0.64, rx: 180, ry: 180, rz: 270, dx: 0, dy: 0, dz: 0 };
  // Screens: positions are model coordinates (same axes as the labeler). cs converts them to GeoFS part
  // coordinates, ss is the panel size, tilt/yaw turn the panel.
  // Child parts sit in the cockpit frame, which is turned -90 degrees around Z compared with the world,
  // so a model point (x, y, z) becomes the part position (z, x, y) * cs, and a panel needs yaw +90 to face the pilot.
  var DEFAULT_SCREENS = { on: true, ss: 0.2, extraSs: 0.13, cs: 3.3, tilt: 16, yaw: 270, pfd1: [-0.134, 0.087, 0.435], pfd2: [0.127, 0.087, 0.435], nav1: [-0.092, 0.1, 0.46], eng: [-0.017, 0.1, 0.46], nav2: [0.054, 0.1, 0.46], nav1Rotation: [16, 0, 270], engRotation: [16, 0, 270], nav2Rotation: [16, 0, 270], nav1Size: 0.18, engSize: 0.19, nav2Size: 0.13 };
  // EFB placement uses the same model coordinates as the cockpit labeler. Adjust it live from the EFB.
  var DEFAULT_EFB = { on: true, position: [-0.2, 0.128, 0.57], rotation: [15, 3, 200], scale: 0.17 };
  // Throttle and flap levers are generated here (the model has none). Positions are model coordinates of the pivot.
  var DEFAULT_LEVERS = { on: true, ls: 0.3, lrot: [0, 0, 0], thrL: [-0.011, -0.012, 0.5256], thrR: [0.011, -0.012, 0.5256], flaps: [0.040, -0.010, 0.545], thrAngle: 40, thrIdle: 8, flapStep: 12 };
  // Two ceiling spotlights in model coordinates, both aiming at "aim". i: strength, r: reach.
  var DEFAULT_LIGHTS = { on: false, i: 1, r: 3.75, l1: [-0.03, -0.84, 0.62], l2: [0.12, 0.31, 0.62], aim: [0.04, 0.03, 0.5] };
  var DEFAULT_SOUND = { on: true, cutoff: 1800, vol: 0.9, wind: 0.6, ac: 0.6, rumble: 3 };

  function lsGet(k) { try { var s = localStorage.getItem('a320cp-' + k); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem('a320cp-' + k, JSON.stringify(v)); } catch (e) {} }
  function log() { var a = ['[A320CP]'].concat([].slice.call(arguments)); console.log.apply(console, a); }
  function merge(def, saved) {
    var o = JSON.parse(JSON.stringify(def)); saved = saved || {};
    Object.keys(saved).forEach(function (k) { o[k] = saved[k]; });
    return o;
  }

  function loadScreenSettings() {
    var current = lsGet('screens17');
    if (current) return merge(DEFAULT_SCREENS, current);
    // Migrate only the PFD/general settings from 10.16. The three new displays use
    // the official 10.17 calibration unless the user has already saved 10.17 values.
    var old = lsGet('screens2') || {}, migrated = {};
    ['on', 'ss', 'cs', 'tilt', 'yaw', 'pfd1', 'pfd2'].forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(old, k) && old[k] !== undefined) migrated[k] = old[k];
    });
    return merge(DEFAULT_SCREENS, migrated);
  }

  var state = {
    url: null,
    ids: DEFAULT_IDS.concat((lsGet('ids') || []).filter(function (x) { return DEFAULT_IDS.indexOf(x) === -1; })),
    tune: merge(DEFAULT_TUNE, lsGet('tune2')),
    screens: loadScreenSettings(),
    efb: merge(DEFAULT_EFB, lsGet('efb11')),
    levers: merge(DEFAULT_LEVERS, lsGet('levers2')),
    lights: merge(DEFAULT_LIGHTS, lsGet('lights10')),
    sound: merge(DEFAULT_SOUND, lsGet('sound')),
    loaded: false, pickLog: false, showOutside: false, reloadOnExit: false, lastMode: null, lastReload: 0
  };
  function saveOpts() { lsSet('tune2', state.tune); lsSet('screens17', state.screens); lsSet('efb11', state.efb); lsSet('levers2', state.levers); lsSet('lights10', state.lights); lsSet('sound', state.sound); }
  // Every script/game start begins with cockpit lighting OFF; keep the other saved light settings.
  state.lights.on = false;
  saveOpts();
  function rad(d) { return d * Math.PI / 180; }

  // ---------- audio: muffle GeoFS sound in the cockpit and add cabin ambience ----------
  // Must run before GeoFS connects its sounds, hence @run-at document-start. Everything GeoFS sends to the
  // speakers goes through one low-pass filter that we control.
  var audioFx = (function () {
    var fx = { chain: null, ctx: null, connect: null, amb: null };
    if (!window.AudioNode || !(window.AudioContext || window.webkitAudioContext)) return fx;
    var chains = new WeakMap(), orig = AudioNode.prototype.connect;
    fx.connect = orig;
    function chainFor(ctx) {
      var c = chains.get(ctx); if (c) return c;
      c = { input: ctx.createGain(), lp: ctx.createBiquadFilter(), out: ctx.createGain() };
      c.lp.type = 'lowpass'; c.lp.frequency.value = 22000; c.lp.Q.value = 0.7;
      orig.call(c.input, c.lp); orig.call(c.lp, c.out); orig.call(c.out, ctx.destination);
      chains.set(ctx, c); fx.chain = c; fx.ctx = ctx;
      return c;
    }
    AudioNode.prototype.connect = function (dest) {
      if (dest && typeof AudioDestinationNode !== 'undefined' && dest instanceof AudioDestinationNode) {
        var c = chainFor(dest.context);
        orig.apply(this, [c.input].concat([].slice.call(arguments, 1)));
        return dest;
      }
      return orig.apply(this, arguments);
    };
    return fx;
  })();

  function buildAmbience(ctx) {
    var o = audioFx.connect, len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), i;
    for (i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    function layer(type, freq, q) {
      var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
      o.call(src, f); o.call(f, g); o.call(g, ctx.destination); src.start();
      return { filter: f, gain: g };
    }
    return { ac: layer('bandpass', 3200, 0.4), wind: layer('lowpass', 900, 0.5), rumble: layer('lowpass', 160, 0.7) };
  }

  function tickAudio() {
    if (!audioFx.chain) return;
    var ctx = audioFx.ctx, now = ctx.currentTime, s = state.sound, v = (window.geofs && geofs.animation && geofs.animation.values) || {};
    var inside = !!(window.geofs && geofs.camera && geofs.camera.currentModeName === 'cockpit');
    var on = !!(s.on && inside);
    if (!audioFx.amb && ctx.state === 'running') { try { audioFx.amb = buildAmbience(ctx); } catch (e) { log('ambience failed', e); } }
    audioFx.chain.lp.frequency.setTargetAtTime(on ? s.cutoff : 22000, now, 0.12);
    audioFx.chain.out.gain.setTargetAtTime(on ? s.vol : 1, now, 0.12);
    var a = audioFx.amb; if (!a) return;
    var kias = Math.max(0, v.kias || 0), air = Math.min(1, kias / 350), eng = v.enginesOn ? 1 : 0, thr = Math.max(0, v.smoothThrottle || v.throttle || 0);
    a.ac.gain.gain.setTargetAtTime(on ? 0.03 * s.ac * (eng ? 1 : 0.4) : 0, now, 0.3);
    a.wind.gain.gain.setTargetAtTime(on ? air * air * 0.12 * s.wind : 0, now, 0.3);
    a.wind.filter.frequency.setTargetAtTime(500 + kias * 3, now, 0.3);
    a.rumble.gain.gain.setTargetAtTime(on ? eng * (0.04 + 0.12 * thr) * s.rumble : 0, now, 0.3);
  }

  // ---------- parts (node names come from the labeling export) ----------
  function rot(axis, value, ratio, extra) { return Object.assign({ type: 'rotate', axis: axis, value: value, ratio: ratio, offset: 0 }, extra || {}); }

  // Merge a GeoFS include (e.g. the Airbus PFD) into a part ourselves so our position, scale and rotation win.
  function includeParts(name, inc, over) {
    var list = window.geofs && geofs.includes && geofs.includes[inc];
    if (!list) { log('include missing:', inc); return []; }
    var main = $.extend(true, {}, list[0], over, { name: name }), out = [main];
    for (var i = 1; i < list.length; i++) { var u = Object.assign({}, list[i], { parent: name }); u.name = name + u.name; out.push(u); }
    return out;
  }
  // Model point (x, y, z) -> part coordinates inside the cockpit frame.
  function partPos(p) { var k = state.screens.cs; return [p[2] * k, p[0] * k, p[1] * k]; }
  var PFD_SCREEN_NAMES = ['a320PFD1', 'a320PFD2'];
  var EXTRA_SCREEN_NAMES = ['a320NAV1', 'a320ENG', 'a320NAV2'];
  var SCREEN_NAMES = PFD_SCREEN_NAMES.concat(EXTRA_SCREEN_NAMES);
  var EFB_NAME = 'a320EFB';

  // GeoFS creates renderer instances from the renderer name stored in the included part.
  // Clone the built-in PFD include so its canvas lifecycle remains GeoFS-managed, but register
  // our own renderer and replace the renderer name without modifying the original PFD include.
  function registerEfbRenderer() {
    if (!window.instruments || !instruments.renderers || !geofs.includes || !geofs.includes['3d-AirbusPFD']) return false;
    instruments.renderers.A320EFB = renderEfb;
    var cloned = $.extend(true, [], geofs.includes['3d-AirbusPFD']);
    function replaceRenderer(o) {
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach(function (k) {
        if (o[k] === 'PFDAirbus') o[k] = 'A320EFB';
        else if (o[k] && typeof o[k] === 'object') replaceRenderer(o[k]);
      });
    }
    replaceRenderer(cloned);
    geofs.includes['3d-A320EFB'] = cloned;
    return true;
  }

  // Register three independent GeoFS-managed displays. Each gets its own renderer name and canvas:
  // NAV 1 and NAV 2 use GeoFS's native ND renderer; ENG uses GeoFS's native ECAM N1 renderer.
  // The physical glassPanel model and its child parts are cloned from the built-in Airbus PFD include.
  function registerExtraDisplayIncludes() {
    if (!window.instruments || !instruments.renderers || !instruments.ND || !instruments.ND.render ||
        !instruments.ECAM || !instruments.ECAM.render || !geofs.includes || !geofs.includes['3d-AirbusPFD']) return false;

    function makeDisplay(name, renderFn, rendererOptions) {
      instruments.renderers[name] = renderFn;
      var cloned = $.extend(true, [], geofs.includes['3d-AirbusPFD']);
      var found = false;
      function walk(o) {
        if (!o || typeof o !== 'object') return;
        Object.keys(o).forEach(function (k) {
          var v = o[k];
          if (k === 'renderer' && v && typeof v === 'object' && v.name === 'PFDAirbus') {
            o[k] = Object.assign({}, v, { name: name, width: 512, height: 512, exportable: true }, rendererOptions);
            found = true;
          } else if (v && typeof v === 'object') walk(v);
        });
      }
      walk(cloned);
      if (!found) { log('could not find PFD renderer definition in include for', name); return false; }
      geofs.includes['3d-' + name] = cloned;
      return true;
    }

    var ok1 = makeDisplay('A320NAV1', function (t) { instruments.ND.render(t); }, { style: 'airbus' });
    var ok2 = makeDisplay('A320ENG', function (t) { instruments.ECAM.render(t); }, { primary: 'N1', engines: 2 });
    var ok3 = makeDisplay('A320NAV2', function (t) { instruments.ND.render(t); }, { style: 'airbus' });
    return ok1 && ok2 && ok3;
  }

  // EFB v10.17: all cockpit setup controls are operated directly on the physical EFB display.
  var efbUi = { page: 'home', selectedDisplay: 'nav1' };
  var efbCalibration = { installed: false, dragging: null };
  function roundedRect(ctx, x, y, w, h, r, fill, stroke) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  }
  function efbButton(ctx, x, y, w, h, label, active) {
    roundedRect(ctx, x, y, w, h, 8, active ? '#245b49' : '#263943', '#54717e');
    ctx.fillStyle = '#f1f6f8'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2);
    ctx.textBaseline = 'alphabetic';
  }
  function efbSlider(ctx, label, y, value, min, max) {
    var x1 = 52, x2 = 460, t = Math.max(0, Math.min(1, (value - min) / (max - min)));
    ctx.textAlign = 'left'; ctx.fillStyle = '#e5edf2'; ctx.font = 'bold 17px sans-serif'; ctx.fillText(label, 28, y - 18);
    ctx.textAlign = 'right'; ctx.fillStyle = '#9edbbd'; ctx.font = '16px sans-serif'; ctx.fillText(Number(value).toFixed(2), 484, y - 18);
    roundedRect(ctx, x1, y - 5, x2 - x1, 10, 5, '#40545f');
    roundedRect(ctx, x1, y - 5, (x2 - x1) * t, 10, 5, '#6bc99b');
    ctx.beginPath(); ctx.arc(x1 + (x2 - x1) * t, y, 12, 0, Math.PI * 2); ctx.fillStyle = '#edf6f4'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#6bc99b'; ctx.stroke();
  }
  function efbHeader(ctx, title) {
    ctx.fillStyle = '#1c2a34'; ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#e8f1f5'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('EFB', 22, 39);
    ctx.fillStyle = '#9fb3bd'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'right'; ctx.fillText(title, 490, 38);
  }
  function efbFormat(v, digits) { return Number(v).toFixed(digits); }
  function efbDrawAdjustPage(ctx, title, obj, posKey, rotKey, sizeKey, selected) {
    efbHeader(ctx, title);
    efbButton(ctx, 18, 76, 86, 34, 'BACK', false);
    if (selected) {
      efbButton(ctx, 118, 76, 92, 34, 'NAV 1', selected === 'nav1');
      efbButton(ctx, 216, 76, 92, 34, 'ENG', selected === 'eng');
      efbButton(ctx, 314, 76, 92, 34, 'NAV 2', selected === 'nav2');
    }
    efbButton(ctx, 420, 76, 74, 34, 'RESET', false);
    var rows = [
      { label: 'POSITION X', value: obj[posKey][0], digits: 3 },
      { label: 'POSITION Y', value: obj[posKey][1], digits: 3 },
      { label: 'POSITION Z', value: obj[posKey][2], digits: 3 },
      { label: 'ROTATION X', value: obj[rotKey][0], digits: 0, suffix: '°' },
      { label: 'ROTATION Y', value: obj[rotKey][1], digits: 0, suffix: '°' },
      { label: 'ROTATION Z', value: obj[rotKey][2], digits: 0, suffix: '°' },
      { label: 'SIZE', value: obj[sizeKey], digits: 2 }
    ];
    rows.forEach(function (r, i) {
      var y = 132 + i * 49;
      if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fillRect(16, y - 5, 480, 43); }
      ctx.textAlign = 'left'; ctx.fillStyle = '#dce7ec'; ctx.font = 'bold 15px sans-serif'; ctx.fillText(r.label, 26, y + 21);
      ctx.textAlign = 'center'; ctx.fillStyle = '#9edbbd'; ctx.font = '17px monospace';
      ctx.fillText(efbFormat(r.value, r.digits) + (r.suffix || ''), 270, y + 21);
      efbButton(ctx, 348, y, 52, 34, '−', false);
      efbButton(ctx, 430, y, 52, 34, '+', false);
    });
    ctx.textAlign = 'center'; ctx.fillStyle = '#8fa8b6'; ctx.font = '12px sans-serif';
    ctx.fillText('Tap − / + to adjust. Position: model coordinates · Rotation: degrees', 256, 490);
  }
  function renderEfb(part) {
    var api = part && part.canvasAPI, ctx = api && api.context;
    if (!ctx) return;
    var w = api.width || (api.canvas && api.canvas.width) || 512;
    var h = api.height || (api.canvas && api.canvas.height) || 512;
    api.clear('#101820');
    ctx.save(); ctx.fillStyle = '#101820'; ctx.fillRect(0, 0, w, h);
    if (efbUi.page === 'home') {
      efbHeader(ctx, 'COCKPIT CONTROL');
      efbButton(ctx, 22, 82, 224, 82, 'COCKPIT LIGHTS  ' + (state.lights.on ? 'ON' : 'OFF'), state.lights.on);
      efbButton(ctx, 266, 82, 224, 82, 'COCKPIT SOUNDS  ' + (state.sound.on ? 'ON' : 'OFF'), state.sound.on);
      efbButton(ctx, 22, 176, 224, 42, 'DISPLAY SETUP', false);
      efbButton(ctx, 266, 176, 224, 42, 'EFB POSITION / SIZE', false);
      efbSlider(ctx, 'LIGHT INTENSITY', 278, state.lights.i, 0.1, 3);
      efbSlider(ctx, 'SOUND VOLUME', 390, state.sound.vol, 0, 1.5);
      ctx.textAlign = 'left'; ctx.fillStyle = '#e5edf2'; ctx.font = '10px sans-serif';
      var cx = 26;
      function credit(text, x, y, linked) {
        ctx.fillStyle = linked ? '#62aaff' : '#e5edf2'; ctx.fillText(text, x, y);
        var width = ctx.measureText(text).width;
        if (linked) { ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x + width, y + 2); ctx.lineWidth = 0.8; ctx.strokeStyle = '#62aaff'; ctx.stroke(); }
        return x + width;
      }
      cx = credit('Cockpit model "A320 Cockpit 2" by ', cx, 458, false);
      cx = credit('davidmarton1987', cx, 458, true);
      cx = credit(' (', cx, 458, false); cx = credit('Sketchfab', cx, 458, true); credit('),', cx, 458, false);
      cx = credit('licensed under ', 26, 472, false); cx = credit('CC BY 4.0', cx, 472, true);
      credit('. Changes: animations, instruments,', cx, 472, false);
      ctx.fillStyle = '#e5edf2'; ctx.fillText('screens, levers, lights and sound added for GeoFS.', 26, 486);
    } else if (efbUi.page === 'displays') {
      var keys = { nav1: ['nav1', 'nav1Rotation', 'nav1Size'], eng: ['eng', 'engRotation', 'engSize'], nav2: ['nav2', 'nav2Rotation', 'nav2Size'] };
      var cfg = keys[efbUi.selectedDisplay] || keys.nav1;
      efbDrawAdjustPage(ctx, 'DISPLAY SETUP', state.screens, cfg[0], cfg[1], cfg[2], efbUi.selectedDisplay);
    } else if (efbUi.page === 'efb') {
      efbDrawAdjustPage(ctx, 'EFB POSITION / SIZE', state.efb, 'position', 'rotation', 'scale', null);
    }
    ctx.restore();
  }
  function efbCanvasToLocal(x, y) {
    // Affine calibration derived from the previously calibrated EFB touch controls.
    return { x: 0.00097100557 * x - 0.00006658462 * y - 0.240555876, z: -0.00002093879 * x - 0.00096798818 * y + 0.255683585 };
  }
  function efbLocalToCanvas(local) {
    var a = 0.00097100557, b = -0.00006658462, c = -0.00002093879, d = -0.00096798818;
    var u = local.x + 0.240555876, v = local.z - 0.255683585, det = a * d - b * c;
    return { x: (u * d - b * v) / det, y: (a * v - u * c) / det };
  }
  function efbHit(pt, x, y, w, h) { return pt.x >= x && pt.x <= x + w && pt.y >= y && pt.y <= y + h; }
  function efbSetSlider(which, local) {
    var pt = efbLocalToCanvas(local), t = Math.max(0, Math.min(1, (pt.x - 52) / 408));
    if (which === 'brightness') { state.lights.i = 0.1 + t * 2.9; updateLights(); }
    else { state.sound.vol = t * 1.5; saveOpts(); }
    var inst = window.geofs && geofs.aircraft && geofs.aircraft.instance, part = inst && inst.parts && inst.parts[EFB_NAME];
    if (part) renderEfb(part);
  }
  function efbAdjustValue(page, display, row, direction) {
    var step = row < 3 ? 0.001 : (row < 6 ? 1 : 0.01);
    if (page === 'displays') {
      var cfg = { nav1: ['nav1', 'nav1Rotation', 'nav1Size'], eng: ['eng', 'engRotation', 'engSize'], nav2: ['nav2', 'nav2Rotation', 'nav2Size'] }[display];
      if (!cfg) return;
      if (row < 3) state.screens[cfg[0]][row] += direction * step;
      else if (row < 6) state.screens[cfg[1]][row - 3] += direction * step;
      else state.screens[cfg[2]] = Math.max(0.02, state.screens[cfg[2]] + direction * step);
    } else {
      if (row < 3) state.efb.position[row] += direction * step;
      else if (row < 6) state.efb.rotation[row - 3] += direction * step;
      else state.efb.scale = Math.max(0.02, state.efb.scale + direction * step);
    }
    saveOpts(); applyScreens();
  }
  function efbResetPage() {
    if (efbUi.page === 'displays') {
      var k = efbUi.selectedDisplay;
      state.screens[k] = DEFAULT_SCREENS[k].slice();
      state.screens[k + 'Rotation'] = DEFAULT_SCREENS[k + 'Rotation'].slice();
      state.screens[k + 'Size'] = DEFAULT_SCREENS[k + 'Size'];
    } else if (efbUi.page === 'efb') {
      state.efb.position = DEFAULT_EFB.position.slice();
      state.efb.rotation = DEFAULT_EFB.rotation.slice();
      state.efb.scale = DEFAULT_EFB.scale;
    }
    saveOpts(); applyScreens();
  }
  function efbLocalFromEvent(ev, scene, model) {
    var screenPos = new Cesium.Cartesian2(ev.clientX, ev.clientY);
    var picked = scene.pick(screenPos);
    if (!picked || picked.primitive !== model) return null;
    var world = scene.pickPosition(screenPos);
    if (!world || !model.modelMatrix) return null;
    var inverse = Cesium.Matrix4.inverse(model.modelMatrix, new Cesium.Matrix4());
    var local = Cesium.Matrix4.multiplyByPoint(inverse, world, new Cesium.Cartesian3());
    return { x: local.x, y: local.y, z: local.z };
  }
  function efbPointerLocal(ev) {
    var inst = window.geofs && geofs.aircraft && geofs.aircraft.instance;
    var part = inst && inst.parts && inst.parts[EFB_NAME];
    var model = part && part['3dmodel'] && part['3dmodel']._model;
    var scene = window.geofs && geofs.api && geofs.api.viewer && geofs.api.viewer.scene;
    if (!model || !scene || !scene.pickPositionSupported) return null;
    var local = efbLocalFromEvent(ev, scene, model);
    return local ? { local: local, part: part } : null;
  }
  function efbHandleTap(hit, ev) {
    var pt = efbLocalToCanvas(hit.local), x = pt.x, y = pt.y, page = efbUi.page;
    if (page === 'home') {
      if (efbHit(pt, 22, 82, 224, 82)) { setLights(!state.lights.on); }
      else if (efbHit(pt, 266, 82, 224, 82)) { state.sound.on = !state.sound.on; saveOpts(); }
      else if (efbHit(pt, 22, 176, 224, 42)) { efbUi.page = 'displays'; }
      else if (efbHit(pt, 266, 176, 224, 42)) { efbUi.page = 'efb'; }
      else if (Math.abs(y - 278) <= 16 && x >= 52 && x <= 460) { efbCalibration.dragging = 'brightness'; efbSetSlider('brightness', hit.local); }
      else if (Math.abs(y - 390) <= 16 && x >= 52 && x <= 460) { efbCalibration.dragging = 'volume'; efbSetSlider('volume', hit.local); }
      else if (efbHit(pt, 0, 448, 512, 18)) {
        if (x >= 100 && x <= 265) window.open(CREATOR_URL, '_blank', 'noopener');
        else if (x >= 320 && x <= 390) window.open(MODEL_URL, '_blank', 'noopener');
      } else if (efbHit(pt, 0, 462, 512, 20) && x >= 80 && x <= 165) window.open(LICENSE_URL, '_blank', 'noopener');
      else return false;
    } else if (page === 'displays' || page === 'efb') {
      if (efbHit(pt, 18, 76, 86, 34)) { efbUi.page = 'home'; }
      else if (page === 'displays' && efbHit(pt, 118, 76, 92, 34)) { efbUi.selectedDisplay = 'nav1'; }
      else if (page === 'displays' && efbHit(pt, 216, 76, 92, 34)) { efbUi.selectedDisplay = 'eng'; }
      else if (page === 'displays' && efbHit(pt, 314, 76, 92, 34)) { efbUi.selectedDisplay = 'nav2'; }
      else if (efbHit(pt, 420, 76, 74, 34)) { efbResetPage(); }
      else {
        var row = Math.round((y - 149) / 49);
        if (row < 0 || row > 6 || Math.abs(y - (132 + row * 49 + 17)) > 22) return false;
        if (efbHit(pt, 348, 132 + row * 49, 52, 34)) efbAdjustValue(page, efbUi.selectedDisplay, row, -1);
        else if (efbHit(pt, 430, 132 + row * 49, 52, 34)) efbAdjustValue(page, efbUi.selectedDisplay, row, 1);
        else return false;
      }
    } else return false;
    saveOpts();
    renderEfb(hit.part);
    ev.preventDefault(); ev.stopPropagation();
    return true;
  }
  function installEfbCalibration() {
    if (efbCalibration.installed) return;
    efbCalibration.installed = true;
    document.addEventListener('pointerdown', function (ev) {
      try { var hit = efbPointerLocal(ev); if (hit) efbHandleTap(hit, ev); }
      catch (e) { log('EFB control click failed', e); }
    }, true);
    document.addEventListener('pointermove', function (ev) {
      if (!efbCalibration.dragging) return;
      try {
        var hit = efbPointerLocal(ev);
        if (hit) efbSetSlider(efbCalibration.dragging, hit.local);
        ev.preventDefault(); ev.stopPropagation();
      } catch (e) { log('EFB slider drag failed', e); }
    }, true);
    document.addEventListener('pointerup', function () { efbCalibration.dragging = null; }, true);
    document.addEventListener('pointercancel', function () { efbCalibration.dragging = null; }, true);
    log('EFB controls installed: lighting, sound, display calibration and EFB placement.');
  }

  function screenOver(p, size, rotation) {
    var s = state.screens, ss = Math.max(0.02, size == null ? (s.ss || 0.2) : size);
    return { parent: 'cockpit', type: 'none', position: partPos(p), rotation: (rotation || [s.tilt, 0, s.yaw]).map(rad), scale: [ss, ss, ss] };
  }

  // ---------- generated levers (a tiny GLB built in memory) ----------
  // Boxes are [cx, cy, cz, sx, sy, sz] in meters, glTF axes (Y up). The pivot is the origin.
  function buildGLB(nodeName, boxes, color) {
    var pos = [], nor = [], idx = [];
    var faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
    boxes.forEach(function (b) {
      var h = [b[3] / 2, b[4] / 2, b[5] / 2];
      faces.forEach(function (f) {
        var n = f[0], u = f[1], v = f[2], base = pos.length / 3;
        var hn = Math.abs(n[0]) * h[0] + Math.abs(n[1]) * h[1] + Math.abs(n[2]) * h[2];
        var hu = Math.abs(u[0]) * h[0] + Math.abs(u[1]) * h[1] + Math.abs(u[2]) * h[2];
        var hv = Math.abs(v[0]) * h[0] + Math.abs(v[1]) * h[1] + Math.abs(v[2]) * h[2];
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) {
          for (var a = 0; a < 3; a++) pos.push(b[a] + n[a] * hn + u[a] * hu * s[0] + v[a] * hv * s[1]);
          nor.push(n[0], n[1], n[2]);
        });
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
    });
    var P = new Float32Array(pos), N = new Float32Array(nor), I = new Uint16Array(idx);
    var min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], i, a;
    for (i = 0; i < pos.length; i += 3) for (a = 0; a < 3; a++) { min[a] = Math.min(min[a], pos[i + a]); max[a] = Math.max(max[a], pos[i + a]); }
    var idxPad = (4 - I.byteLength % 4) % 4, binLen = P.byteLength + N.byteLength + I.byteLength + idxPad;
    var json = {
      asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: nodeName, mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
      materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [color[0], color[1], color[2], 1], metallicFactor: 0.2, roughnessFactor: 0.6 } }],
      buffers: [{ byteLength: binLen }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: P.byteLength, target: 34962 }, { buffer: 0, byteOffset: P.byteLength, byteLength: N.byteLength, target: 34962 },
        { buffer: 0, byteOffset: P.byteLength + N.byteLength, byteLength: I.byteLength, target: 34963 }],
      accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: min, max: max },
        { bufferView: 1, componentType: 5126, count: nor.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: idx.length, type: 'SCALAR' }]
    };
    var js = JSON.stringify(json); while (js.length % 4) js += ' ';
    var jb = new TextEncoder().encode(js), total = 12 + 8 + jb.length + 8 + binLen, out = new ArrayBuffer(total), dv = new DataView(out), o = 0;
    dv.setUint32(o, 0x46546C67, true); dv.setUint32(o + 4, 2, true); dv.setUint32(o + 8, total, true); o = 12;
    dv.setUint32(o, jb.length, true); dv.setUint32(o + 4, 0x4E4F534A, true); new Uint8Array(out, o + 8, jb.length).set(jb); o += 8 + jb.length;
    dv.setUint32(o, binLen, true); dv.setUint32(o + 4, 0x004E4942, true); o += 8;
    new Uint8Array(out, o, P.byteLength).set(new Uint8Array(P.buffer)); o += P.byteLength;
    new Uint8Array(out, o, N.byteLength).set(new Uint8Array(N.buffer)); o += N.byteLength;
    new Uint8Array(out, o, I.byteLength).set(new Uint8Array(I.buffer));
    return URL.createObjectURL(new Blob([out], { type: 'model/gltf-binary' }));
  }
  var LEVER_NAMES = ['a320ThrottleL', 'a320ThrottleR', 'a320Flaps'];
  var leverUrls = {};
  function leverUrl(name) {
    if (leverUrls[name]) return leverUrls[name];
    var throttle = [[0, 0.05, 0, 0.010, 0.10, 0.010], [0, 0.118, 0, 0.026, 0.044, 0.016]];
    var flaps = [[0, 0.045, 0, 0.010, 0.09, 0.012], [0, 0.105, 0, 0.012, 0.036, 0.034]];
    leverUrls[name] = buildGLB(name, name === 'a320Flaps' ? flaps : throttle, name === 'a320Flaps' ? [0.08, 0.08, 0.09] : [0.1, 0.1, 0.11]);
    return leverUrls[name];
  }
  // The levers swing around the cockpit frame's Y axis (side to side in the aircraft). Positive turns the top aft.
  function leverParts() {
    var L = state.levers, s = [L.ls, L.ls, L.ls];
    function part(name, key, anim, manip) {
      var url = leverUrl(name);
      return { name: name, parent: 'cockpit', type: 'none', shadows: 'SHADOWS_NONE', model: url, forceZup: true, gltf2model: { url: url, forceZup: true },
        position: partPos(L[key]), rotation: L.lrot.map(rad), scale: s, points: {}, animations: [anim], manipulator: manip, clickNodes: [name] };
    }
    return [
      part('a320ThrottleL', 'thrL', rot('Y', 'smoothThrottleLeft', -L.thrAngle, { offset: L.thrIdle, min: 0 }), { control: 'throttleLeft', input: 'iyr', ratio: 2, min: 0.001 }),
      part('a320ThrottleR', 'thrR', rot('Y', 'smoothThrottleRight', -L.thrAngle, { offset: L.thrIdle, min: 0 }), { control: 'throttleRight', input: 'iyr', ratio: 2, min: 0.001 }),
      part('a320Flaps', 'flaps', rot('Y', 'flapsTarget', L.flapStep), { control: 'flapsPositionTarget', input: 'iyr', ratio: 3 })
    ];
  }

  function buildParts(url, inst) {
    var P = function (name, node, animations, extra) { return Object.assign({ name: name, parent: 'cockpit', node: node, animations: animations || [] }, extra || {}); };
    var parts = [
      {
        name: 'cockpit', parent: 'root', type: 'frame', model: url,
        forceZup: true, gltf2model: { url: url, forceZup: true },
        // The cockpit shell must not cast shadows: a dark shadow of it fell on the fuselage after the first cockpit visit.
        shadows: 'SHADOWS_NONE',
        position: cockpitPosition(inst), doNotScalePosition: true,
        rotation: [state.tune.rx, state.tune.ry, state.tune.rz],
        scale: [state.tune.scale, state.tune.scale, state.tune.scale],
        // Visibility is controlled by reassert() so the custom cockpit cannot remain visible externally.
        animations: []
      },
      // Pitch (X) works. Roll moves on Z for the stick; the tiller wheel spins on Y.
      P('stickLeft', 'node27_002_145', [rot('X', 'pitch', -20), rot('Z', 'roll', 20)]),
      P('stickRight', 'node31_002_149', [rot('X', 'pitch', -20), rot('Z', 'roll', 20)]),
      P('tilerLeft', 'node41_001_158', [rot('Y', 'yaw', 30)]),
      P('tilerRight', 'node35_002_152', [rot('Y', 'yaw', 30)]),
      // The modeled pose is the normal (up) position. Positive rotation turns the lever up, negative turns it down.
      // Gear: target 1 = retracted = normal (0 deg), target 0 = extended = down (-40 deg).
      // Engines: enginesOn 1 = ON = normal (0 deg), 0 = OFF = down (-50 deg).
      // clickNodes: the mesh nodes under each animated node. Clicks may report the mesh node, not the animated one.
      P('gearLever', 'node37_002_156', [rot('X', 'gearTarget', 40, { offset: -40 })], { manipulator: { setter: 'setGear' }, clickNodes: ['Object_65', 'Object_214'] }),
      P('engineSwitchLeft', 'node9_002_125', [rot('X', 'enginesOn', 50, { offset: -50 })], { manipulator: { setter: 'toggleEngines' }, clickNodes: ['Object_54', 'Object_180'] }),
      P('engineSwitchRight', 'node11_002_95', [rot('X', 'enginesOn', 50, { offset: -50 })], { manipulator: { setter: 'toggleEngines' }, clickNodes: ['Object_45', 'Object_147'] })
    ];
    if (state.levers.on) parts = parts.concat(leverParts());
    if (state.screens.on) {
      parts = parts.concat(includeParts(PFD_SCREEN_NAMES[0], '3d-AirbusPFD', screenOver(state.screens.pfd1)));
      parts = parts.concat(includeParts(PFD_SCREEN_NAMES[1], '3d-AirbusPFD', screenOver(state.screens.pfd2)));
      if (registerExtraDisplayIncludes()) {
        parts = parts.concat(includeParts(EXTRA_SCREEN_NAMES[0], '3d-A320NAV1', screenOver(state.screens.nav1, state.screens.nav1Size, state.screens.nav1Rotation)));
        parts = parts.concat(includeParts(EXTRA_SCREEN_NAMES[1], '3d-A320ENG', screenOver(state.screens.eng, state.screens.engSize, state.screens.engRotation)));
        parts = parts.concat(includeParts(EXTRA_SCREEN_NAMES[2], '3d-A320NAV2', screenOver(state.screens.nav2, state.screens.nav2Size, state.screens.nav2Rotation)));
      } else log('extra NAV/ENG displays could not be registered; retaining the two PFD screens');
    }
    if (state.efb.on && registerEfbRenderer()) {
      var efbOver = { parent: 'cockpit', type: 'none', position: partPos(state.efb.position), rotation: state.efb.rotation.map(rad), scale: [state.efb.scale * 1.12, state.efb.scale, state.efb.scale] };
      parts = parts.concat(includeParts(EFB_NAME, '3d-A320EFB', efbOver));
    }
    return parts;
  }

  // Rotate a vector: X first, then Y, then Z (degrees). Used for the orientation list.
  function rotateVec(v, rx, ry, rz) {
    var d = Math.PI / 180, x = v[0], y = v[1], z = v[2], c, s, t;
    c = Math.cos(rx * d); s = Math.sin(rx * d); t = y * c - z * s; z = y * s + z * c; y = t;
    c = Math.cos(ry * d); s = Math.sin(ry * d); t = x * c + z * s; z = -x * s + z * c; x = t;
    c = Math.cos(rz * d); s = Math.sin(rz * d); t = x * c - y * s; y = x * s + y * c; x = t;
    return [x, y, z];
  }
  // Place the model so its eye point lands on GeoFS's cockpit camera position.
  // With the orientation that looks right, model (x, y, z) ends up at GeoFS (x, -z, y) * scale.
  function cockpitPosition(inst) {
    var t = state.tune, cam = inst.definition.cameras.cockpit.position, S = t.scale;
    var e = [t.ex * S, -t.ez * S, t.ey * S];
    return [cam[0] - e[0] + t.dx, cam[1] - e[1] + t.dy, cam[2] - e[2] + t.dz];
  }

  function applyTune(inst) {
    inst = inst || geofs.aircraft.instance;
    var p = inst.parts && inst.parts.cockpit;
    if (!p || !p.object3d) return false;
    var S = state.tune.scale;
    p.scale = [S, S, S];
    p.originalScale = [S, S, S];
    p.position = cockpitPosition(inst);
    p.rotation = [state.tune.rx, state.tune.ry, state.tune.rz].map(rad);
    inst.definition.cockpitScaleFix = 1;
    try { inst.fixCockpitScale(1); } catch (e) { log('fixCockpitScale failed', e); }
    try { inst.object3d.compute(inst.llaLocation); inst.placeParts(); inst.render(); } catch (e) { log('place/render failed', e); }
    saveOpts();
    return true;
  }

  // Try to move the cockpit without reloading. GeoFS keeps the base transform in the Object3D
  // (setInitialPosition / setInitialRotation), so the part definition alone is not enough.
  function applyLive() {
    var inst = geofs.aircraft.instance, p = inst.parts && inst.parts.cockpit;
    if (!p || !p.object3d) return;
    p.position = cockpitPosition(inst);
    p.rotation = [state.tune.rx, state.tune.ry, state.tune.rz].map(rad);
    try { p.object3d.setInitialPosition(p.position); p.object3d.setInitialRotation(p.rotation); } catch (e) { log('live placement failed', e); }
    try { inst.object3d.compute(inst.llaLocation); inst.placeParts(); inst.render(); } catch (e) { log('place/render failed', e); }
  }

  function applyScreens() {
    var inst = geofs.aircraft.instance, s = state.screens, L = state.levers;
    [
      [PFD_SCREEN_NAMES[0], s.pfd1, s.ss], [PFD_SCREEN_NAMES[1], s.pfd2, s.ss],
      [EXTRA_SCREEN_NAMES[0], s.nav1, s.nav1Size, s.nav1Rotation], [EXTRA_SCREEN_NAMES[1], s.eng, s.engSize, s.engRotation], [EXTRA_SCREEN_NAMES[2], s.nav2, s.nav2Size, s.nav2Rotation]
    ].forEach(function (d) {
      var p = inst.parts && inst.parts[d[0]]; if (!p || !p.object3d || !d[1]) return;
      var pos = partPos(d[1]), r = (d[3] || [s.tilt, 0, s.yaw]).map(rad);
      var ss = Math.max(0.02, d[2] || 0.2); p.position = pos; p.rotation = r; p.scale = [ss, ss, ss]; p.originalScale = [ss, ss, ss];
      try { p.object3d.setScale(p.scale); p.object3d.setInitialPosition(pos); p.object3d.setInitialRotation(r); } catch (e) { log('screen placement failed', e); }
    });
    var ep = inst.parts && inst.parts[EFB_NAME];
    if (ep && ep.object3d && state.efb) {
      var epos = partPos(state.efb.position), erot = state.efb.rotation.map(rad), es = Math.max(0.02, state.efb.scale || 0.2);
      ep.position = epos; ep.rotation = erot; ep.scale = [es, es, es]; ep.originalScale = [es, es, es];
      try { ep.object3d.setScale(ep.scale); ep.object3d.setInitialPosition(epos); ep.object3d.setInitialRotation(erot); } catch (e) { log('EFB placement failed', e); }
    }
    [['a320ThrottleL', 'thrL'], ['a320ThrottleR', 'thrR'], ['a320Flaps', 'flaps']].forEach(function (d) {
      var p = inst.parts && inst.parts[d[0]]; if (!p || !p.object3d) return;
      var pos = partPos(L[d[1]]), r = L.lrot.map(rad);
      var ls = Math.max(0.02, L.ls || 0.3); p.position = pos; p.rotation = r; p.scale = [ls, ls, ls]; p.originalScale = [ls, ls, ls];
      try { p.object3d.setScale(p.scale); p.object3d.setInitialPosition(pos); p.object3d.setInitialRotation(r); p.object3d.setVisibility(true); } catch (e) { log('lever placement failed', e); }
    });
    try { inst.placeParts(); inst.render(); } catch (e) { log('place/render failed', e); }
    saveOpts();
  }

  // Many A318-A321 variants already carry their own cockpit model and instrument screens. Hide those so only ours shows.
  // A part is "stock cockpit" when it is only visible in the cockpit view, is an instrument renderer / HUD,
  // or is a child of such a part. Our own parts are named "cockpit" or "a320...".
  function isOurPart(n) { return n === 'cockpit' || /^a320/.test(n) || !!(state.ourNames && state.ourNames[n]); }
  function hideStockCockpit(inst) {
    var parts = inst && inst.parts; if (!parts) return;
    var names = Object.keys(parts), hide = {};
    names.forEach(function (n) {
      var p = parts[n]; if (!p || isOurPart(n)) return;
      if (p.__a320hidden) { hide[n] = 1; return; }
      var an = p.animations || [];
      var only = an.some(function (a) { return a.value === 'view' && (((a.type === 'hide' || a.type === 'justhide') && a.notEq === 'cockpit') || ((a.type === 'show' || a.type === 'justshow') && a.eq === 'cockpit')); });
      var instr = an.some(function (a) { return a.type === 'render'; }) || /hud|pfd|ecam|eicas|mcdu/i.test(n);
      // The aircraft's own cockpit parts (joystick, throttle_1, gear_lever...) hang under a part also named 'cockpit'; after ours replaced it they stay visible outside.
      var stockChild = p.parent === 'cockpit';
      if (only || instr || stockChild) hide[n] = 1;
    });
    for (var again = true; again;) {
      again = false;
      names.forEach(function (n) { var p = parts[n]; if (p && !hide[n] && !isOurPart(n) && p.parent && hide[p.parent]) { hide[n] = 1; again = true; } });
    }
    var count = 0;
    Object.keys(hide).forEach(function (n) {
      var p = parts[n]; if (!p || !p.object3d) return;
      if (!p.__a320hidden) {
        p.animations = (p.animations || []).filter(function (a) { return a.type !== 'hide' && a.type !== 'show' && a.type !== 'justshow' && a.type !== 'render'; });
        p.__a320hidden = true; count++;
        try { p.object3d.__a320block = true; } catch (e) {}
      }
      // Some stock models finish loading after we hide them and switch themselves back on, so keep hiding them.
      if (p.object3d.visible !== false) { try { p.object3d.setVisibility(false); p.visible = false; } catch (e) {} }
    });
    if (count) log('hid ' + count + ' stock cockpit/instrument parts');
  }

  // The PFD renderers load asynchronously, so they sometimes came up late or not at all.
  // Re-apply after load, then keep a watchdog that restores visibility and the renderer.
  function reassert() {
    var inst = geofs.aircraft.instance; if (!inst || !inst.parts) return;
    try { hideStockCockpit(inst); } catch (e) {}
    try { if (!state.mfHold) hideStockNodes(inst); } catch (e) {}

    // The custom GLB is placed at the cockpit camera position. Explicitly hide/show
    // the complete model according to the active camera instead of relying on a
    // GeoFS view animation, which can leave the cockpit shell visible externally.
    var inCockpit = !!(geofs.camera && geofs.camera.currentModeName === 'cockpit');
    var showAll = inCockpit || state.showOutside;
    if (state.mfHold) return;
    try {
      var cockpitPart = inst.parts.cockpit;
      if (cockpitPart && cockpitPart.object3d) {
        if (cockpitPart.object3d.visible !== showAll) cockpitPart.object3d.setVisibility(showAll);
        cockpitPart.visible = showAll;
      }
    } catch (e) { log('cockpit visibility update failed', e); }
    // Our screens and levers are separate parts, so they must follow the same rule (otherwise they show as dark panels from outside).
    SCREEN_NAMES.concat([EFB_NAME], LEVER_NAMES).forEach(function (n) {
      var p = inst.parts[n]; if (!p || !p.object3d) return;
      try {
        if (!showAll && p.object3d.visible !== false) { p.object3d.setVisibility(false); p.visible = false; }
        else if (showAll && p.object3d.visible === false && LEVER_NAMES.indexOf(n) !== -1 && state.levers.on) { p.object3d.setVisibility(true); p.visible = true; }
      } catch (e) {}
    });

    SCREEN_NAMES.forEach(function (n) {
      var p = inst.parts[n]; if (!p || !p.object3d) return;
      try {
        if (showAll && p.object3d.visible === false) p.object3d.setVisibility(true);
        if (p.rendererInstance && !p.rendererInstance.exported && p.animations) {
          var a = p.animations.filter(function (x) { return x.type === 'render'; })[0];
          if (a && a.currentValue == null) a.currentValue = undefined;
        }
      } catch (e) {}
    });
  }
  // Hard guarantee: set the Cesium model's own "show" flag every frame. Child node parts (gear indicators etc.) can switch the
  // shared model back on through Object3D.setVisibility, which made the cockpit shell show up outside after a cockpit visit.
  // GeoFS can load the aircraft's own cockpit model (definition.cockpitModel) on its own; it then stays visible outside.
  // Find every Cesium model whose address looks like the stock cockpit and keep it switched off.
  var stockTick = 0;
  function modelUrl(m) { try { return String((m._resource && m._resource.url) || m.basePath || m._url || ''); } catch (e) { return ''; } }
  // Every Cesium model we can reach: scene primitives plus the aircraft's own model list.
  function allModels() {
    var inst = geofs.aircraft && geofs.aircraft.instance, list = [], seen = [];
    function add(m, src) { if (m && seen.indexOf(m) === -1 && typeof m.show !== 'undefined') { seen.push(m); list.push({ m: m, src: src, url: modelUrl(m).slice(-80), cls: (m.constructor && m.constructor.name) || '?' }); } }
    try { var sp = geofs.api.viewer.scene.primitives; for (var k = 0; k < sp.length; k++) add(sp.get(k), 'scene#' + k); } catch (e) {}
    ((inst && inst.models) || []).forEach(function (m, i) { add(m, 'inst.models#' + i); });
    return list;
  }
  function stockCockpitModels() {
    var out = [], inst = geofs.aircraft && geofs.aircraft.instance, def = inst && inst.definition, cm = '';
    try { cm = typeof def.cockpitModel === 'string' ? def.cockpitModel : JSON.stringify(def.cockpitModel || ''); } catch (e) {}
    var all = [];
    try { var sp = geofs.api.viewer.scene.primitives; for (var k = 0; k < sp.length; k++) all.push(sp.get(k)); } catch (e) {}
    ((inst && inst.models) || []).forEach(function (m) { if (all.indexOf(m) === -1) all.push(m); });
    all.forEach(function (m) {
      if (!m || typeof m.show === 'undefined') return;
      var u = modelUrl(m); if (!u || /^blob:/.test(u)) return;
      var tail = u.split('/').pop().split('?')[0];
      if (/cockpit|interior/i.test(u) || (cm && tail && cm.indexOf(tail) !== -1 && !/glassPanel/.test(u) && !/a32\d*\.glb$/i.test(tail))) out.push({ m: m, url: u });
    });
    return out;
  }
  // Hide a model node: "show = false" is not always honoured by GeoFS, so also collapse the node (and everything below it) to nothing.
  var nodeOrig = {};
  function nodeHide(nd, name, on) {
    if (!nd) return;
    try { nd.show = !on; } catch (e) {}
    try {
      var M = Cesium.Matrix4;
      if (!nodeOrig[name]) nodeOrig[name] = M.clone(nd.originalMatrix || nd.matrix);
      if (on) { var cur = nd.matrix; if (!cur || Math.abs(cur[0]) > 1e-4 || Math.abs(cur[5]) > 1e-4 || Math.abs(cur[10]) > 1e-4) nd.matrix = M.multiplyByUniformScale(nodeOrig[name], 1e-6, new M()); }
      else nd.matrix = M.clone(nodeOrig[name]);
    } catch (e) {}
  }
  // Nodes of the aircraft's own model that make up the stock cockpit shell (found with the mask finder on the A320-214).
  var STOCK_BASE = ['Empty.012', 'Empty.013'];
  var _hn = lsGet('hidenodes') || []; if (_hn.length > 30) { _hn = []; lsSet('hidenodes', []); }
  var STOCK_NODES = STOCK_BASE.concat(_hn.filter(function (n) { return STOCK_BASE.indexOf(n) === -1; }));
  function addStockNodes(list) { list.forEach(function (n) { if (STOCK_NODES.indexOf(n) === -1) STOCK_NODES.push(n); }); lsSet('hidenodes', STOCK_NODES.filter(function (n) { return STOCK_BASE.indexOf(n) === -1; })); stockDesc = null; }
  // Cesium may not hide the children of a hidden node, so hide the whole subtree of each stock node explicitly.
  var stockDesc = null;
  function subtreeNames(m, rootNames) {
    var out = [], seen = {};
    try {
      var sg = m._sceneGraph || m.sceneGraph, rn = sg._runtimeNodes || [];
      function walk(i) {
        var r = rn[i]; if (!r || seen[i]) return; seen[i] = 1;
        var nm = r.node && r.node.name; if (nm) out.push(nm);
        (r.children || []).forEach(walk);
      }
      rn.forEach(function (r, i) { if (r && r.node && rootNames.indexOf(r.node.name) !== -1) walk(i); });
    } catch (e) {}
    return out;
  }
  // Names of all nodes in the aircraft model that are still switched on and not hidden by this script.
  function remainingNodes() {
    var inst = geofs.aircraft.instance, r = inst.parts.root, m = (r && r['3dmodel'] && r['3dmodel']._model) || (inst.models && inst.models[0]), out = [];
    if (!m) return out;
    try {
      var sg = m._sceneGraph || m.sceneGraph, hid = {};
      STOCK_NODES.forEach(function (n) { hid[n] = 1; }); if (stockDesc) stockDesc.names.forEach(function (n) { hid[n] = 1; });
      (sg._runtimeNodes || []).forEach(function (rn) {
        var n = rn && rn.node && rn.node.name; if (!n || hid[n]) return;
        var nd = m.getNode(n); if (nd && nd.show !== false) out.push(n);
      });
    } catch (e) {}
    return out;
  }
  function hideStockNodes(inst) {
    var r = inst.parts.root, m = (r && r['3dmodel'] && r['3dmodel']._model) || (inst.models && inst.models[0]); if (!m || !m.getNode) return;
    if (!stockDesc || stockDesc.model !== m || stockDesc.n !== STOCK_NODES.length) { stockDesc = { model: m, n: STOCK_NODES.length, names: subtreeNames(m, STOCK_NODES) }; log('stock cockpit subtree: ' + stockDesc.names.length + ' nodes'); }
    var names = STOCK_NODES.concat(stockDesc.names);
    Object.keys(inst.parts).forEach(function (k) { var p = inst.parts[k]; if (p && p.parent === 'cockpit' && !isOurPart(k)) names.push(p.node || k); });
    names.forEach(function (n) { try { nodeHide(m.getNode(n), n, true); } catch (e) {} });
  }
  var scCache = [], scTick = 0;
  function sceneStockCockpits() {
    if ((scTick++ % 30) === 0) {
      var found = [];
      (function walk(c, d) {
        if (!c || d > 8) return;
        if (c._primitives) { for (var i = 0; i < c._primitives.length; i++) walk(c._primitives[i], d + 1); return; }
        var u = c._resource && c._resource.url;
        if (u && /(^|\/)cp\w*\.glb(\?|$)|stock.?cockpit/i.test(u) && 'show' in c) found.push(c);
      })(geofs.api.viewer.scene.primitives, 0);
      scCache = found;
    }
    return scCache;
  }
  function enforceModelShow() {
    state.enfTicks = (state.enfTicks || 0) + 1;
    if (state.mfHold && state.mfT && Date.now() - state.mfT > 120000) state.mfHold = null; // never leave the finder's hold on
    if (state.mfHold) return;
    try { var ii = geofs.aircraft.instance; if (ii && ii.parts) hideStockNodes(ii); } catch (e) {}
    // the aircraft's own cockpit (e.g. cp3neo.glb) is a separate scene primitive that GeoFS re-shows after a cockpit visit
    try { sceneStockCockpits().forEach(function (m) { if (m.show) m.show = false; }); } catch (e) {}
    if ((stockTick++ % 20) === 0) { try { stockCockpitModels().forEach(function (e) { if (e.m.show) e.m.show = false; }); } catch (e) {} }
    var inst = window.geofs && geofs.aircraft && geofs.aircraft.instance; if (!inst || !inst.parts) return;
    var showAll = state.showOutside || !!(geofs.camera && geofs.camera.currentModeName === 'cockpit');
    ['cockpit'].concat(SCREEN_NAMES, [EFB_NAME], LEVER_NAMES).forEach(function (n) {
      var p = inst.parts[n], m = p && p['3dmodel'] && p['3dmodel']._model; if (!m) return;
      var want = showAll && (n === 'cockpit' || !p.object3d || p.object3d.visible !== false);
      if (!showAll) want = false;
      if (m.show !== want) m.show = want;
    });
  }
  var preRenderHooked = false;
  function hookPreRender() {
    if (preRenderHooked) return;
    log('visibility guards started, version ' + SCRIPT_VERSION);
    setInterval(function () { try { checkExitReload(); } catch (e) {} }, 250);
    try { geofs.api.viewer.scene.preRender.addEventListener(function () { try { enforceModelShow(); } catch (e) { if (!state.errLogged) { state.errLogged = 1; log('enforce error', e); } } }); preRenderHooked = true; } catch (e) { log('preRender hook failed', e); }
  }
  // Workaround for the grey mask on the fuselage that appears after a cockpit visit: reload the aircraft when leaving the cockpit view.
  function checkExitReload() {
    var inst = window.geofs && geofs.aircraft && geofs.aircraft.instance; if (!inst || !geofs.camera) return;
    var mode = geofs.camera.currentModeName, prev = state.lastMode; state.lastMode = mode;
    if (!state.reloadOnExit || prev !== 'cockpit' || mode === 'cockpit' || !inst._cockpitLoaded) return;
    if (Date.now() - state.lastReload < 5000) return;
    state.lastReload = Date.now();
    log('leaving cockpit: reloading aircraft');
    setTimeout(function () {
      try { var i = geofs.aircraft.instance; if (geofs.camera.currentModeName !== 'cockpit') { state.loaded = false; i.change(i.id, null, true); } } catch (e) { log('exit reload failed', e); }
    }, 300);
  }
  var watchdog = null;
  function startWatchdog() {
    if (watchdog) clearInterval(watchdog);
    watchdog = setInterval(function () { try { reassert(); } catch (e) {} try { enforceModelShow(); hookPreRender(); } catch (e) {} }, 1000);
  }
  function scheduleReapply() {
    [0, 400, 1500, 4000].forEach(function (ms) { setTimeout(function () { try { hideStockCockpit(geofs.aircraft.instance); applyScreens(); reassert(); } catch (e) {} }, ms); });
    var inst = geofs.aircraft.instance, p = inst.parts && inst.parts[SCREEN_NAMES[0]];
    var rdy = p && p.object3d && p.object3d.getModel && p.object3d.getModel();
    if (rdy && rdy.readyPromise) rdy.readyPromise.then(function () { applyScreens(); reassert(); }).catch(function () {});
  }

  // ---------- clicks on gear / engine switches / levers ----------
  var clickLog = [], clickEl = null;
  function registerClicks(inst) {
    if (!(window.controls && controls.addNodeClickHandler)) return;
    var done = {};
    (inst.parts ? Object.keys(inst.parts) : []).forEach(function (k) {
      var p = inst.parts[k]; if (!p) return;
      var man = p.manipulator; if (!man) return;
      var names = (p.clickNodes || []).concat(p.node ? [p.node] : []);
      names.forEach(function (nm) {
        if (done[nm]) return; done[nm] = 1;
        try {
          controls.addNodeClickHandler(nm, function () {
            try {
              if (man.setter && typeof geofs.aircraft.instance[man.setter] === 'function') geofs.aircraft.instance[man.setter]();
              else if (man.setter && geofs.aircraft.instance.definition && typeof controls[man.setter] === 'function') controls[man.setter]();
            } catch (e) { log('click failed', e); }
          });
        } catch (e) { log('addNodeClickHandler failed', nm, e); }
      });
    });
  }
  // Log which node is under the mouse so unknown parts can be identified.
  function installPickLog() {
    document.addEventListener('mousedown', function (ev) {
      if (!state.pickLog) return;
      try {
        var v = geofs.api && geofs.api.viewer; if (!v) return;
        var picked = v.scene.pick(new Cesium.Cartesian2(ev.clientX, ev.clientY));
        var nm = picked && picked.node && picked.node.name || (picked && picked.primitive && picked.primitive.constructor && picked.primitive.constructor.name) || 'inget';
        clickLog.push(nm); if (clickLog.length > 20) clickLog.shift();
        if (clickEl) clickEl.textContent = 'Last clicked: ' + clickLog.slice(-5).join(', ');
      } catch (e) {}
    }, true);
  }

  // ---------- cockpit spotlights (custom shader on the cockpit model) ----------
  var lightShader = null, lightMsgEl = null;
  var LIGHT_GLSL =
    'void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) {\n' +
    '  vec3 p = fsInput.attributes.positionMC;\n' +
    '  vec3 v1 = p - u_p1; float a1 = max(0.0, 1.0 - length(v1) / u_r); float c1 = smoothstep(0.15, 0.65, dot(normalize(v1), u_d1));\n' +
    '  vec3 v2 = p - u_p2; float a2 = max(0.0, 1.0 - length(v2) / u_r); float c2 = smoothstep(0.15, 0.65, dot(normalize(v2), u_d2));\n' +
    '  vec3 glow = vec3(1.0, 0.92, 0.78) * (a1 * a1 * c1 + a2 * a2 * c2) * u_i;\n' +
    '  material.emissive += material.diffuse * glow * 3.0;\n' +
    '}';
  function c3(a) { return new Cesium.Cartesian3(a[0], a[1], a[2]); }
  function dir(from, to) {
    var d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], l = Math.hypot(d[0], d[1], d[2]) || 1;
    return [d[0] / l, d[1] / l, d[2] / l];
  }
  function lightMsg(t) { if (lightMsgEl) lightMsgEl.textContent = t; }
  function updateLights() {
    var L = state.lights;
    saveOpts();
    if (!lightShader) return;
    lightShader.setUniform('u_p1', c3(L.l1)); lightShader.setUniform('u_p2', c3(L.l2));
    lightShader.setUniform('u_d1', c3(dir(L.l1, L.aim))); lightShader.setUniform('u_d2', c3(dir(L.l2, L.aim)));
    lightShader.setUniform('u_r', L.r); lightShader.setUniform('u_i', L.i);
  }
  function setLights(on) {
    state.lights.on = on; saveOpts();
    var inst = geofs.aircraft.instance, p = inst.parts && inst.parts.cockpit, m = p && p['3dmodel'] && p['3dmodel']._model;
    if (!m) { lightMsg('Cockpit is not loaded.'); return false; }
    if (!window.Cesium || !Cesium.CustomShader || !('customShader' in m)) { lightMsg('This GeoFS version does not support cockpit lights.'); return false; }
    try {
      if (on) {
        var L = state.lights, U = Cesium.UniformType;
        lightShader = new Cesium.CustomShader({
          uniforms: {
            u_p1: { type: U.VEC3, value: c3(L.l1) }, u_p2: { type: U.VEC3, value: c3(L.l2) },
            u_d1: { type: U.VEC3, value: c3(dir(L.l1, L.aim)) }, u_d2: { type: U.VEC3, value: c3(dir(L.l2, L.aim)) },
            u_r: { type: U.FLOAT, value: L.r }, u_i: { type: U.FLOAT, value: L.i }
          },
          fragmentShaderText: LIGHT_GLSL
        });
        m.customShader = lightShader;
        lightMsg('Lights on.');
      } else {
        m.customShader = undefined; lightShader = null; lightMsg('Lights off.');
      }
    } catch (e) { log('lights failed', e); lightMsg('Error: ' + e.message); return false; }
    return true;
  }

  // ---------- cockpit loader ----------
  function loadOurCockpit(inst) {
    return new Promise(function (resolve) {
      if (inst._cockpitLoaded) { setLights(false); resolve(); return; }
      var parts = buildParts(state.url, inst);
      state.ourNames = {}; parts.forEach(function (q) { if (q && q.name) state.ourNames[q.name] = 1; });
      inst.cockpitSetup = { parts: parts };
      inst._cockpitLoaded = true;
      try {
        // A stale PFD renderer left in GeoFS's registry makes our screens reuse a canvas nobody draws into (frozen display).
        try { var RI = instruments.rendererInstancesByName; if (RI) ['PFDAirbus', 'PFDBoeing', 'A320NAV1', 'A320ENG', 'A320NAV2'].forEach(function (n) { if (RI[n]) delete RI[n]; }); } catch (e) { log('renderer registry reset failed', e); }
        inst.addParts(parts, '', 1, inst.definition.orientation);
        inst.object3d.compute(inst.llaLocation);
        inst.placeParts();
        inst.render();
        applyTune(inst);
        // Apply the correct initial visibility immediately; the watchdog keeps it in sync
        // when the user changes between cockpit and external camera views.
        try { reassert(); } catch (e) { log('initial visibility update failed', e); }
        // Do NOT call inst.loadLivery()/updateEmission() here: re-applying the livery to the whole aircraft can replace the fuselage texture with grey.
        state.loaded = true;
        try { hideStockCockpit(inst); } catch (e) { log('hideStockCockpit failed', e); }
        try { registerClicks(inst); } catch (e) { log('registerClicks failed', e); }
        try { scheduleReapply(); startWatchdog(); hookPreRender(); } catch (e) {}
        lightShader = null;
        setLights(false);
        log('cockpit loaded for', inst.aircraftRecord.id);
      } catch (e) {
        log('cockpit load failed', e);
      }
      setStatus();
      resolve();
    });
  }

  // When the camera leaves the cockpit, GeoFS switches the whole aircraft back on, which also re-shows the stock cockpit parts.
  // Refuse "show" for every stock part we have hidden.
  function installVisibilityBlock() {
    try {
      var O = window.Object3D; if (!O || !O.prototype || O.prototype.__a320patched) return;
      var orig = O.prototype.setVisibility;
      O.prototype.setVisibility = function (v) {
        if (v && this.__a320block) { state.blocked = (state.blocked || 0) + 1; return orig.call(this, false); }
        return orig.apply(this, arguments);
      };
      O.prototype.__a320patched = true;
      log('visibility block installed');
    } catch (e) { log('visibility block failed', e); }
  }
  function install() {
    installVisibilityBlock();
    var inst = geofs.aircraft.instance, proto = Object.getPrototypeOf(inst);
    if (proto.__a320cp) return;
    var orig = proto.loadCockpit;
    proto.loadCockpit = function () {
      var id = String(this.aircraftRecord && this.aircraftRecord.id);
      if (state.url && state.ids.indexOf(id) !== -1) return loadOurCockpit(this);
      return orig.apply(this, arguments);
    };
    proto.__a320cp = true;
    log('loader installed');
  }

  // ---------- recolor sticks (patch the GLB materials before loading) ----------
  var BLACK_NODES = ['Object_61', 'Object_63'];
  function patchGLB(blob) {
    return blob.arrayBuffer().then(function (buf) {
      var dv = new DataView(buf);
      if (dv.getUint32(0, true) !== 0x46546C67) return blob;
      var jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
      var mi = (json.materials = json.materials || []).length;
      mi = json.materials.push({ name: 'a320cp-black', doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.012, 0.012, 0.014, 1], metallicFactor: 0.55, roughnessFactor: 0.16 } }) - 1;
      var n = 0;
      function fix(ni) {
        var nd = json.nodes[ni]; if (!nd) return;
        if (nd.mesh != null) {
          var m = JSON.parse(JSON.stringify(json.meshes[nd.mesh]));
          m.primitives.forEach(function (pr) { pr.material = mi; });
          nd.mesh = json.meshes.push(m) - 1; n++;
        }
        (nd.children || []).forEach(fix);
      }
      json.nodes.forEach(function (nd, i) { if (BLACK_NODES.indexOf(nd.name) !== -1) fix(i); });
      if (!n) return blob;
      var js = JSON.stringify(json); while (js.length % 4) js += ' ';
      var jb = new TextEncoder().encode(js), rest = buf.slice(20 + jl);
      var head = new ArrayBuffer(20), hv = new DataView(head);
      hv.setUint32(0, 0x46546C67, true); hv.setUint32(4, 2, true); hv.setUint32(8, 20 + jb.length + rest.byteLength, true);
      hv.setUint32(12, jb.length, true); hv.setUint32(16, 0x4E4F534A, true);
      return new Blob([head, jb, rest], { type: 'model/gltf-binary' });
    }).catch(function (e) { log('patchGLB failed', e); return blob; });
  }
  function setGlbBlob(b) { return patchGLB(b).then(function (pb) { state.url = URL.createObjectURL(pb); }); }

  // ---------- load cockpit GLB from GitHub ----------
  var GITHUB_GLB_URL = 'https://raw.githubusercontent.com/Vicke55/Assets-A320-cockpit/main/a320_cockpit_2_2k.glb';
  function loadFromGithub() {
    log('downloading cockpit model from GitHub...');
    return fetch(GITHUB_GLB_URL, { cache: 'no-cache' }).then(function (response) {
      if (!response.ok) throw new Error('GitHub returned HTTP ' + response.status);
      return response.blob();
    }).then(function (blob) {
      if (!blob || !blob.size) throw new Error('The downloaded GLB file is empty.');
      return setGlbBlob(blob);
    }).then(function () {
      log('cockpit model downloaded and prepared from GitHub');
      setStatus();
    }).catch(function (e) {
      log('GitHub model download failed:', e);
      if (statusEl) statusEl.textContent = 'Model download failed: ' + e.message;
      throw e;
    });
  }

  // ---------- status (the former COCKPIT menu has been removed in 10.17) ----------
  var statusEl = null;
  function setStatus() {}

  // ---------- start ----------
  var tries = 0;
  var timer = setInterval(function () {
    tries++;
    if (window.geofs && geofs.aircraft && geofs.aircraft.instance && geofs.aircraft.instance.loadCockpit && document.body) {
      clearInterval(timer);
      install();
      loadFromGithub().catch(function () {});
      setInterval(function () { try { tickAudio(); } catch (e) {} }, 200);
      installPickLog();
      installEfbCalibration();
      // Start the visibility guards right away, independent of when the cockpit loads.
      try { startWatchdog(); hookPreRender(); } catch (e) { log('guards failed', e); }
      window.A320CP = { state: state, applyTune: applyTune, diagnostics: diagnostics, audio: audioFx, efbCalibration: efbCalibration, efbUi: efbUi };
    } else if (tries > 240) { clearInterval(timer); }
  }, 500);
})();
