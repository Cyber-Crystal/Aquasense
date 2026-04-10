/* ─────────────────────────────────────────────────────────────
   alarm.js  —  Environmental Alarm & Sensor module
   Handles: NH3, H2S, humidity, temperature, flood, exhaust,
   LED indicators, odour meter, alert log
───────────────────────────────────────────────────────────── */

window.ALARM = {
  nh3:      12,   // ppm  threshold 25
  h2s:       4,   // ppm  threshold 10
  humid:    66,   // %    threshold 85
  temp:     28,   // °C   threshold 38
  flood:  false,
  exhaust: false,
  alertCount: 0,
};
const A = window.ALARM;

/* ── Alert log ────────────────────────────────────────────── */
window.addAlert = function(msg, type = 'info') {
  const log  = document.getElementById('alert-log');
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const div  = document.createElement('div');
  div.className = `alert-entry ${type}`;
  div.style.animation = 'fadeIn 0.3s ease';
  div.innerHTML = `
    <span class="ae-dot"></span>
    <span class="ae-time mono">${time}</span>
    <span class="ae-msg">${msg}</span>
  `;
  log.insertBefore(div, log.firstChild);
  // Keep max 30
  while (log.children.length > 30) log.removeChild(log.lastChild);

  if (type === 'danger' || type === 'warn') {
    A.alertCount++;
    updateGlobalStats();
  }
};

/* ── Sensor value updater (called externally) ─────────────── */
window.setSensorValues = function(vals) {
  if (vals.nh3   !== undefined) A.nh3   = vals.nh3;
  if (vals.h2s   !== undefined) A.h2s   = vals.h2s;
  if (vals.humid !== undefined) A.humid = vals.humid;
  if (vals.temp  !== undefined) A.temp  = vals.temp;
  if (vals.flood !== undefined) {
    A.flood = vals.flood;
    SIM.floodDetected = vals.flood;
  }
  updateAlarmPanel();
};

/* ── Exhaust toggle ───────────────────────────────────────── */
window.toggleExhaust = function(on) {
  A.exhaust    = on;
  SIM.exhaustOn = on;
  updateAlarmPanel();
  addAlert(on ? 'Exhaust fan manually activated' : 'Exhaust fan deactivated', on ? 'info' : 'info');
};

/* ── Level classifier ─────────────────────────────────────── */
function classify(val, warn, danger) {
  if (val >= danger) return 'danger';
  if (val >= warn)   return 'warn';
  return 'ok';
}

/* ── Update DOM ───────────────────────────────────────────── */
window.updateAlarmPanel = function() {
  const sensors = [
    { id: 'nh3',    val: A.nh3,   unit: ' ppm', max: 25,  warn: 18,  danger: 25  },
    { id: 'h2s',    val: A.h2s,   unit: ' ppm', max: 10,  warn:  7,  danger: 10  },
    { id: 'humid',  val: A.humid, unit: '%',     max: 85,  warn: 70,  danger: 85  },
    { id: 'temp',   val: A.temp,  unit: '°C',    max: 38,  warn: 32,  danger: 38  },
  ];

  let overallLevel = 'ok';

  sensors.forEach(s => {
    const level = classify(s.val, s.warn, s.danger);
    if (level === 'danger' && overallLevel !== 'danger') overallLevel = 'danger';
    if (level === 'warn'   && overallLevel === 'ok')     overallLevel = 'warn';

    const pct = Math.min((s.val / s.max) * 100, 100);
    document.getElementById('val-' + s.id).textContent = s.val + s.unit;
    const bar = document.getElementById('bar-' + s.id);
    bar.style.width = pct + '%';
    bar.className = 'sc-bar' + (level === 'danger' ? ' danger-bar' : level === 'warn' ? ' warn-bar' : '');

    const led  = document.getElementById('led-' + s.id);
    led.className = 'led' + (level === 'danger' ? ' danger' : level === 'warn' ? ' warn' : ' green');

    const card = document.getElementById('sc-' + s.id);
    card.className = 'sensor-card' + (level === 'danger' ? ' danger-card' : level === 'warn' ? ' warn-card' : '');
  });

  // Flood
  const floodLed  = document.getElementById('led-flood');
  const floodCard = document.getElementById('sc-flood');
  document.getElementById('val-flood').textContent = A.flood ? '⚠ FLOOD!' : 'Dry';
  floodLed.className  = 'led' + (A.flood ? ' danger' : ' green');
  floodCard.className = 'sensor-card' + (A.flood ? ' danger-card' : '');
  document.getElementById('bar-flood').style.width = A.flood ? '100%' : '0%';
  if (A.flood) overallLevel = 'danger';

  // Exhaust
  const exhaustOn = A.exhaust;
  document.getElementById('val-exhaust').textContent = exhaustOn ? 'RUNNING' : 'OFF';
  document.getElementById('led-exhaust').className   = 'led' + (exhaustOn ? '' : ' off');
  document.getElementById('bar-exhaust').style.width = exhaustOn ? '100%' : '0%';

  // Overall alarm status pill
  const pill = document.getElementById('alarm-status-pill');
  pill.textContent = overallLevel === 'danger' ? 'ALERT!'
                   : overallLevel === 'warn'   ? 'WARNING'
                   : 'ALL CLEAR';
  pill.className = 'panel-status' + (
    overallLevel === 'danger' ? ' danger' :
    overallLevel === 'warn'   ? ' warn'   : ' green');
};

/* ── Odour meter updater ──────────────────────────────────── */
window.updateOdourMeter = function(lvl) {
  const pct = Math.round(lvl * 100);
  document.getElementById('odour-pct').textContent = pct + '%';
  document.getElementById('odour-needle').style.left = pct + '%';

  // Auto-exhaust trigger
  if (lvl > 0.65 && !A.exhaust) {
    A.exhaust = true;
    SIM.exhaustOn = true;
    document.getElementById('exhaustSwitch').checked = true;
    addAlert('⚠ Odour index critical — exhaust fan auto-activated', 'warn');
    updateAlarmPanel();
  }
};

/* ── Passive sensor drift (simulates real IoT noise) ─────── */
function drift(val, min, max, step = 0.3) {
  return +Math.min(max, Math.max(min, val + (Math.random() - 0.5) * step)).toFixed(1);
}

setInterval(() => {
  A.nh3   = drift(A.nh3,   4, 35, 0.6);
  A.h2s   = drift(A.h2s,   1, 14, 0.3);
  A.humid = drift(A.humid, 40, 92, 0.8);
  A.temp  = drift(A.temp,  22, 40, 0.3);
  updateAlarmPanel();
}, 2500);
