/* ─────────────────────────────────────────────────────────────
   pedal.js  —  Smart Foot Pedal module
   Handles: mode selection, flow timer, auto-cutoff,
   water-saving calculation, session log
───────────────────────────────────────────────────────────── */

window.PEDAL = {
  mode:       'smart',   // 'smart' | 'standard' | 'off'
  cutoff:     10,        // seconds
  flowing:    false,
  timer:      0,
  flowRate:   8,         // L/min  (standard tap reference)
  smartRate:  5,         // L/min  (smart pedal rate)
  sessionUsed: 0,
  totalSaved: 0,
  totalSessions: 0,
  _interval:  null,
};

const P = window.PEDAL;

/* ── Mode selection ───────────────────────────────────────── */
window.setPedalMode = function(mode) {
  if (P.flowing) stopFlow();
  P.mode = mode;
  ['smart','standard','off'].forEach(m => {
    document.getElementById('mode-' + m).classList.toggle('active', m === mode);
  });
  document.getElementById('cutoff-row').style.display = (mode === 'smart') ? 'flex' : 'none';
  const pill = document.getElementById('pedal-status-pill');
  pill.textContent = mode === 'off' ? 'DISABLED' : 'STANDBY';
  pill.className = 'panel-status' + (mode === 'off' ? ' danger' : '');
  document.getElementById('pedal-hint').textContent =
    mode === 'off' ? 'Pedal disabled' : 'Hold to activate';
};

window.updateCutoff = function(val) {
  P.cutoff = +val;
  document.getElementById('cutoff-val').textContent = val + 's';
};

/* ── Flow start / stop ────────────────────────────────────── */
window.startFlow = function(e) {
  if (e) e.preventDefault();
  if (P.mode === 'off' || P.flowing) return;
  P.flowing    = true;
  P.timer      = 0;
  P.sessionUsed = 0;
  SIM.tapActive[0] = true;

  document.getElementById('pedalBtn').classList.add('pressing');
  document.getElementById('pedal-status-pill').textContent = 'FLOWING';
  document.getElementById('pedal-status-pill').className   = 'panel-status active';
  document.getElementById('pedal-hint').textContent = 'Releasing water…';

  P._interval = setInterval(() => {
    P.timer++;
    const rate = (P.mode === 'smart' ? P.smartRate : P.flowRate) / 60; // L/s
    P.sessionUsed = +(P.sessionUsed + rate).toFixed(3);

    // Progress bar
    const pct = P.mode === 'smart'
      ? Math.min((P.timer / P.cutoff) * 100, 100)
      : Math.min(P.timer * 4, 100);
    document.getElementById('flow-bar').style.width = pct + '%';
    document.getElementById('flow-bar').style.background =
      pct >= 90 ? 'var(--danger)' : 'var(--accent)';

    // Stats
    document.getElementById('flow-time').textContent = P.timer + 's';
    document.getElementById('flow-used').textContent = P.sessionUsed.toFixed(2) + ' L';

    const stdUsed = +(P.timer * (P.flowRate / 60)).toFixed(3);
    const saved   = +(stdUsed - P.sessionUsed).toFixed(3);
    if (P.mode === 'smart' && saved > 0) {
      document.getElementById('flow-saved').textContent = '+' + saved.toFixed(2) + ' L';
    }

    // Auto-cutoff
    if (P.mode === 'smart' && P.timer >= P.cutoff) {
      stopFlow();
    }
  }, 1000);
};

window.stopFlow = function() {
  if (!P.flowing) return;
  P.flowing = false;
  SIM.tapActive[0] = false;
  clearInterval(P._interval);

  document.getElementById('pedalBtn').classList.remove('pressing');
  document.getElementById('pedal-status-pill').textContent = 'STANDBY';
  document.getElementById('pedal-status-pill').className   = 'panel-status';
  document.getElementById('pedal-hint').textContent = 'Hold to activate';

  // Calculate savings
  const stdUsed = +(P.timer * (P.flowRate / 60)).toFixed(3);
  const saved   = P.mode === 'smart' ? Math.max(+(stdUsed - P.sessionUsed).toFixed(3), 0) : 0;

  if (P.timer > 0) {
    P.totalSaved += saved;
    P.totalSessions++;
    logPedalSession(P.sessionUsed, saved, P.mode);
    updateGlobalStats();
    addAlert(
      `Pedal session: ${P.sessionUsed.toFixed(2)}L used, ${saved.toFixed(2)}L saved (${P.mode} mode)`,
      saved > 0 ? 'good' : 'info'
    );
  }

  document.getElementById('flow-bar').style.width = '0%';
};

/* ── Session log ──────────────────────────────────────────── */
function logPedalSession(used, saved, mode) {
  const tbody = document.getElementById('pedal-log-body');
  const row   = document.createElement('tr');
  const t     = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  row.innerHTML = `
    <td class="mono" style="color:var(--text3)">${t}</td>
    <td style="color:var(--accent)">${mode}</td>
    <td class="mono">${used.toFixed(2)}L</td>
    <td class="mono" style="color:var(--good)">+${saved.toFixed(2)}L</td>
  `;
  tbody.insertBefore(row, tbody.firstChild);
  // Keep max 6 rows
  while (tbody.rows.length > 6) tbody.deleteRow(tbody.rows.length - 1);
}
