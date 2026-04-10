/* ─────────────────────────────────────────────────────────────
   toilet.js  —  IndiaToilet module
   Handles: power, seat, UV-C, spray, flush modes,
   pressure simulation, voice/text commands, terminal log
───────────────────────────────────────────────────────────── */

window.TOILET = {
  powered:       true,
  seatOpen:      false,
  uvActive:      false,
  sprayActive:   false,
  flushing:      false,
  flushMode:     'full',   // 'full' | 'half' | 'eco'
  pressure:      75,
  ecoFlushCount: 0,
  flushVolumes:  { full: 6, half: 3, eco: 2 },
};
const T = window.TOILET;

const TERM = document.getElementById('toilet-terminal');
function log(msg, cls = '') {
  TERM.className = 'terminal' + (cls ? ' ' + cls : '');
  TERM.innerHTML = `<span class="t-prompt">&gt;</span> ${msg}`;
}

/* ── Power ────────────────────────────────────────────────── */
window.togglePower = function(on) {
  T.powered = on;
  const pill = document.getElementById('toilet-status-pill');
  if (!on) {
    pill.textContent = 'BACKUP MODE';
    pill.className = 'panel-status warn';
    log('Power cut — battery backup active. Flush & seat only.', 'warn');
    addAlert('Power cut! IndiaToilet on battery backup. UV & spray disabled.', 'warn');
    // Disable UV and spray buttons
    document.getElementById('uvBtn').disabled = true;
    document.getElementById('sprayBtn').disabled = true;
  } else {
    pill.textContent = 'READY';
    pill.className = 'panel-status green';
    log('Main power restored. All functions nominal.');
    document.getElementById('uvBtn').disabled = false;
    document.getElementById('sprayBtn').disabled = false;
  }
};

/* ── Seat ─────────────────────────────────────────────────── */
window.toggleSeat = function() {
  T.seatOpen = !T.seatOpen;
  const btn = document.getElementById('seatBtn');
  btn.textContent = T.seatOpen ? 'Open' : 'Closed';
  btn.classList.toggle('active', T.seatOpen);
  log(T.seatOpen ? 'Seat raised.' : 'Seat lowered.');
};

/* ── UV-C Pulse ───────────────────────────────────────────── */
window.triggerUV = function() {
  if (!T.powered || T.uvActive) return;
  T.uvActive = true;
  SIM.uvActive = true;
  let count = 5;

  const btn = document.getElementById('uvBtn');
  btn.textContent = `UV-C ${count}s`;
  btn.classList.add('busy');
  log('UV-C sanitization pulse — 5s cycle…', 'warn');

  const iv = setInterval(() => {
    count--;
    btn.textContent = count > 0 ? `UV-C ${count}s` : 'Activate';
    if (count <= 0) {
      clearInterval(iv);
      T.uvActive = false;
      SIM.uvActive = false;
      btn.classList.remove('busy');
      log('UV-C complete — seat sanitized ✓');
      addAlert('UV-C sanitization complete', 'good');
    }
  }, 1000);
};

/* ── Spray Sanitizer ──────────────────────────────────────── */
window.triggerSpray = function() {
  if (!T.powered || T.sprayActive) return;
  T.sprayActive = true;
  const btn = document.getElementById('sprayBtn');
  btn.textContent = 'Spraying…';
  btn.classList.add('busy');
  log('Seat sanitizer spray active…', 'warn');

  setTimeout(() => {
    T.sprayActive = false;
    btn.textContent = 'Activate';
    btn.classList.remove('busy');
    log('Spray complete — seat sanitized ✓');
    addAlert('Seat spray sanitizer complete', 'good');
  }, 2500);
};

/* ── Flush ────────────────────────────────────────────────── */
window.setFlushMode = function(mode) {
  T.flushMode = mode;
  ['full','half','eco'].forEach(m => {
    document.getElementById('fmode-' + m).classList.toggle('active', m === mode);
  });
  log(`Flush mode set: ${mode} (${T.flushVolumes[mode]}L)`);
};

window.doFlush = function() {
  if (T.flushing) return;
  T.flushing = true;
  SIM.toiletFlushing[0] = true;

  const lowPressure = T.pressure < 40;
  const vol = T.flushVolumes[T.flushMode];
  const btn = document.getElementById('flushBtn');
  btn.disabled = true;
  document.getElementById('flush-label').textContent = '🌀 Flushing…';

  const msg = lowPressure
    ? `Gravity-assist flush — low pressure (${T.pressure}%). Valve open, ${vol}L.`
    : `${T.flushMode.charAt(0).toUpperCase() + T.flushMode.slice(1)} flush — ${vol}L`;
  log(msg, lowPressure ? 'warn' : '');

  if (T.flushMode === 'eco') {
    T.ecoFlushCount++;
    updateGlobalStats();
  }

  addAlert(msg, 'info');

  setTimeout(() => {
    T.flushing = false;
    SIM.toiletFlushing[0] = false;
    btn.disabled = false;
    document.getElementById('flush-label').textContent = '🌀 Flush';
    log('Flush complete ✓');
  }, 2500);
};

/* ── Pressure ─────────────────────────────────────────────── */
window.updatePressure = function(val) {
  T.pressure = +val;
  document.getElementById('pressure-val').textContent = val + '%';
  if (val < 40) {
    log(`Low pressure detected (${val}%) — gravity-assist mode enabled.`, 'warn');
  }
};

/* ── Voice / text commands ────────────────────────────────── */
window.sendVoice = function() {
  const input = document.getElementById('voiceInput');
  const cmd   = input.value.trim().toLowerCase();
  input.value = '';

  const commands = {
    'flush':        doFlush,
    'open seat':    () => { if (!T.seatOpen) toggleSeat(); },
    'close seat':   () => { if (T.seatOpen)  toggleSeat(); },
    'sanitize':     triggerSpray,
    'uv':           triggerUV,
    'uv pulse':     triggerUV,
    'eco mode':     () => setFlushMode('eco'),
    'half flush':   () => setFlushMode('half'),
    'full flush':   () => setFlushMode('full'),
  };

  if (commands[cmd]) {
    commands[cmd]();
    log(`Command received: "${cmd}"`);
  } else {
    log(`Unknown command: "${cmd}". Try: flush / open seat / sanitize / uv`, 'warn');
  }
};
