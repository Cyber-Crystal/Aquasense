/* ─────────────────────────────────────────────────────────────
   main.js  —  AquaSense entry point
   Wires up: clock, global stats footer, cross-module linkage
───────────────────────────────────────────────────────────── */

/* ── Live clock ───────────────────────────────────────────── */
function updateClock() {
  document.getElementById('clock').textContent =
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
updateClock();
setInterval(updateClock, 1000);

/* ── Global stats footer ──────────────────────────────────── */
window.updateGlobalStats = function() {
  document.getElementById('stat-saved').textContent =
    (PEDAL.totalSaved).toFixed(2);
  document.getElementById('stat-sessions').textContent =
    PEDAL.totalSessions;
  document.getElementById('stat-flushes').textContent =
    TOILET.ecoFlushCount;
  document.getElementById('stat-alerts').textContent =
    ALARM.alertCount;
  // Rough CO2 offset: 1L water saved ≈ 0.0003 kg CO2 (pumping + heating)
  document.getElementById('stat-co2').textContent =
    (PEDAL.totalSaved * 0.0003).toFixed(4);
};

/* ── Initial render ───────────────────────────────────────── */
updateAlarmPanel();
updateGlobalStats();
addAlert('AquaSense system online — all sensors active.', 'info');
