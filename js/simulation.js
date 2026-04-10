/* ─────────────────────────────────────────────────────────────
   simulation.js  —  AquaSense Restroom Canvas Renderer
   Draws a top-down public restroom with 3 stalls, 3 sinks,
   smart pedals, an exhaust fan, and real-time sensor overlays.
   All fixture clicks bubble up to the tech modules.
───────────────────────────────────────────────────────────── */

const canvas  = document.getElementById('roomCanvas');
const ctx     = canvas.getContext('2d');

/* ── Shared simulation state ───────────────────────────────── */
window.SIM = {
  occupants:    [false, false, false],   // stalls occupied
  tapActive:    [false, false, false],   // sink taps flowing
  toiletFlushing: [false, false, false],
  exhaustOn:    false,
  uvActive:     false,
  odourLevel:   0.18,                   // 0–1
  floodDetected: false,
  tick:         0,
};

/* ── Room geometry (relative to 520×420 canvas) ──────────────*/
const W = 520, H = 420;

// Stalls: x, y, w, h
const STALLS = [
  { x: 20,  y: 60, w: 130, h: 170 },
  { x: 165, y: 60, w: 130, h: 170 },
  { x: 310, y: 60, w: 130, h: 170 },
];

// Sinks: center x, y
const SINKS = [
  { cx: 80,  cy: 290, r: 24 },
  { cx: 200, cy: 290, r: 24 },
  { cx: 320, cy: 290, r: 24 },
];

// Pedals below each sink
const PEDALS = SINKS.map(s => ({ cx: s.cx, cy: s.cy + 44, w: 36, h: 10 }));

// Exhaust fan top-right
const FAN = { cx: 470, cy: 50, r: 28 };

// Flood sensor bottom-right
const FLOOD_SENSOR = { x: 440, y: 370, w: 60, h: 28 };

/* ── Hit zones for click detection ───────────────────────────*/
const HIT_ZONES = [];

function buildHitZones() {
  HIT_ZONES.length = 0;
  STALLS.forEach((s, i) => {
    HIT_ZONES.push({ type: 'stall', index: i, x: s.x, y: s.y, w: s.w, h: s.h });
  });
  SINKS.forEach((s, i) => {
    HIT_ZONES.push({ type: 'sink', index: i, x: s.cx - s.r, y: s.cy - s.r, w: s.r * 2, h: s.r * 2 });
  });
  PEDALS.forEach((p, i) => {
    HIT_ZONES.push({ type: 'pedal', index: i, x: p.cx - p.w / 2, y: p.cy - p.h / 2, w: p.w, h: p.h });
  });
  HIT_ZONES.push({ type: 'fan', index: 0, x: FAN.cx - FAN.r, y: FAN.cy - FAN.r, w: FAN.r * 2, h: FAN.r * 2 });
}
buildHitZones();

/* ── Canvas click handler ─────────────────────────────────── */
canvas.addEventListener('click', e => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width  / rect.width;
  const scaleY = canvas.height / rect.height;
  const mx = (e.clientX - rect.left) * scaleX;
  const my = (e.clientY - rect.top)  * scaleY;

  for (const z of HIT_ZONES) {
    if (mx >= z.x && mx <= z.x + z.w && my >= z.y && my <= z.y + z.h) {
      handleClick(z.type, z.index);
      return;
    }
  }
});

function handleClick(type, index) {
  switch (type) {
    case 'stall':
      SIM.occupants[index] = !SIM.occupants[index];
      updateOccupancyBadge();
      if (SIM.occupants[index]) addAlert(`Stall ${index + 1} occupied`, 'info');
      else addAlert(`Stall ${index + 1} vacated — UV-C triggered`, 'good');
      break;
    case 'sink':
      SIM.tapActive[index] = !SIM.tapActive[index];
      if (SIM.tapActive[index]) startFlow(); else stopFlow();
      break;
    case 'pedal':
      // highlight the pedal panel
      startFlow();
      setTimeout(stopFlow, 800);
      break;
    case 'fan':
      const cb = document.getElementById('exhaustSwitch');
      cb.checked = !cb.checked;
      toggleExhaust(cb.checked);
      break;
  }
}

/* ── Colours ──────────────────────────────────────────────── */
const C = {
  floor:        '#0d111a',
  tile:         '#111827',
  tileLine:     'rgba(255,255,255,0.04)',
  wall:         '#1f2840',
  wallStroke:   'rgba(0,220,160,0.12)',
  stallFree:    '#131720',
  stallOcc:     '#1a200e',
  stallDoor:    '#1f2840',
  stallOccDoor: '#223318',
  stallStroke:  '#1f2840',
  sinkBase:     '#1a2030',
  sinkBowl:     '#0d111a',
  sinkWater:    '#1a9fff',
  pedal:        '#0d111a',
  pedalActive:  '#00dcA0',
  fanBase:      '#1a2030',
  fanBlade:     '#3e4f65',
  fanActive:    '#ffc233',
  text:         '#3e4f65',
  textBright:   '#7a8fab',
  good:         '#00cc88',
  warn:         '#ffaa00',
  danger:       '#ff3b3b',
  accent:       '#00dcA0',
  accent2:      '#1a9fff',
};

/* ── Drawing helpers ──────────────────────────────────────── */
function tile(x1, y1, x2, y2, sz = 30) {
  ctx.save();
  ctx.strokeStyle = C.tileLine;
  ctx.lineWidth   = 0.5;
  for (let x = x1; x <= x2; x += sz) { ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke(); }
  for (let y = y1; y <= y2; y += sz) { ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); }
  ctx.restore();
}

function roundRect(x, y, w, h, r, fill, stroke, sw = 1) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill)   { ctx.fillStyle   = fill;   ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = sw; ctx.stroke(); }
}

function drawLabel(text, x, y, size = 9, color = C.text) {
  ctx.save();
  ctx.font      = `600 ${size}px 'Syne', sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
  ctx.restore();
}

/* ── Water flow animation ─────────────────────────────────── */
let flowOffset = 0;

function drawFlowLine(x1, y1, x2, y2, active) {
  if (!active) return;
  ctx.save();
  ctx.strokeStyle = C.sinkWater;
  ctx.lineWidth   = 2;
  ctx.lineDashOffset = -flowOffset;
  ctx.setLineDash([3, 3]);
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/* ── Fan blades ───────────────────────────────────────────── */
let fanAngle = 0;

function drawFan() {
  const { cx, cy, r } = FAN;
  const on = SIM.exhaustOn;

  // Base circle
  roundRect(cx - r, cy - r, r * 2, r * 2, r, C.fanBase, on ? C.fanActive : C.stallStroke, 1.5);

  ctx.save();
  ctx.translate(cx, cy);
  if (on) { ctx.rotate(fanAngle); fanAngle += 0.08; }

  const bladeColor = on ? C.fanActive : C.fanBlade;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.5, r * 0.22, r * 0.38, 0, 0, Math.PI * 2);
    ctx.fillStyle = bladeColor;
    ctx.globalAlpha = on ? 0.9 : 0.5;
    ctx.fill();
    ctx.restore();
  }
  // Hub
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fillStyle = on ? C.accent : C.stallStroke;
  ctx.globalAlpha = 1;
  ctx.fill();
  ctx.restore();

  drawLabel('EXHAUST', cx, cy + r + 14, 8, on ? C.fanActive : C.text);

  // Airflow arrows when on
  if (on) {
    ctx.save();
    ctx.strokeStyle = C.fanActive;
    ctx.lineWidth   = 1;
    ctx.globalAlpha = 0.4 + 0.3 * Math.sin(SIM.tick * 0.08);
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 10, cy - r - 4);
      ctx.lineTo(cx + i * 10, cy - r - 12);
      ctx.stroke();
      // arrowhead
      ctx.beginPath();
      ctx.moveTo(cx + i * 10 - 3, cy - r - 9);
      ctx.lineTo(cx + i * 10, cy - r - 14);
      ctx.lineTo(cx + i * 10 + 3, cy - r - 9);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ── Stall drawing ────────────────────────────────────────── */
function drawStall(s, i) {
  const occ  = SIM.occupants[i];
  const flush = SIM.toiletFlushing[i];

  // Stall floor
  roundRect(s.x, s.y, s.w, s.h, 4,
    occ ? 'rgba(0,40,0,0.3)' : 'rgba(13,17,26,0.6)',
    occ ? 'rgba(0,220,160,0.2)' : C.stallStroke, 1.2);

  // Door (left side of stall)
  const doorH = 80;
  const doorY = s.y + (s.h - doorH) / 2;
  roundRect(s.x + 4, doorY, 12, doorH, 2,
    occ ? C.stallOccDoor : C.stallDoor,
    occ ? 'rgba(0,220,160,0.5)' : C.stallStroke, 1);

  // Toilet bowl (oval)
  ctx.save();
  ctx.translate(s.x + s.w * 0.58, s.y + s.h * 0.6);
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 30, 0, 0, Math.PI * 2);
  ctx.fillStyle = flush ? 'rgba(26,159,255,0.3)' : 'rgba(26,32,48,0.9)';
  ctx.strokeStyle = flush ? C.accent2 : '#2a3a55';
  ctx.lineWidth = 1.5;
  ctx.fill(); ctx.stroke();
  // Bowl hole
  ctx.beginPath();
  ctx.ellipse(0, 4, 18, 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#0a0d14';
  ctx.fill();
  // UV glow
  if (SIM.uvActive && !occ) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 32, 0, 0, Math.PI * 2);
    const glowAlpha = 0.2 + 0.15 * Math.sin(SIM.tick * 0.15);
    ctx.fillStyle = `rgba(147,51,234,${glowAlpha})`;
    ctx.fill();
  }
  // Flush water swirl
  if (flush) {
    ctx.strokeStyle = 'rgba(26,159,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.lineDashOffset = -SIM.tick * 0.5;
    ctx.beginPath();
    ctx.arc(0, 4, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // Flush tank (rectangle behind bowl)
  const tx = s.x + s.w * 0.58 - 20;
  const ty = s.y + s.h * 0.3;
  roundRect(tx, ty, 40, 18, 3, '#1a2030', '#2a3a55', 0.8);

  // Occupancy indicator dot
  const dotColor = occ ? C.good : '#3e4f65';
  ctx.beginPath();
  ctx.arc(s.x + s.w - 10, s.y + 10, 5, 0, Math.PI * 2);
  ctx.fillStyle = dotColor;
  if (occ) ctx.shadowColor = C.good, ctx.shadowBlur = 8;
  ctx.fill();
  ctx.shadowBlur = 0;

  drawLabel(`STALL ${i + 1}`, s.x + s.w / 2, s.y + 14, 8, occ ? '#4a8a4a' : C.text);
  drawLabel(occ ? 'OCCUPIED' : 'FREE', s.x + s.w / 2, s.y + s.h - 8, 7,
    occ ? C.warn : C.textBright);
}

/* ── Sink drawing ─────────────────────────────────────────── */
function drawSink(s, i) {
  const active = SIM.tapActive[i];

  // Counter top
  roundRect(s.cx - 34, s.cy - 28, 68, 56, 5, C.sinkBase, '#2a3a55', 1);

  // Sink bowl
  ctx.save();
  ctx.translate(s.cx, s.cy);
  ctx.beginPath();
  ctx.ellipse(0, 0, s.r, s.r * 0.75, 0, 0, Math.PI * 2);
  ctx.fillStyle = C.sinkBowl;
  ctx.strokeStyle = active ? C.accent2 : '#2a3a55';
  ctx.lineWidth = 1.5;
  ctx.fill(); ctx.stroke();
  ctx.restore();

  // Faucet
  ctx.save();
  ctx.translate(s.cx, s.cy - s.r + 2);
  roundRect(-3, -12, 6, 12, 2, '#3e4f65', '#2a3a55', 0.5);
  roundRect(-10, -14, 20, 4, 2, '#3e4f65', '#2a3a55', 0.5);
  ctx.restore();

  // Water stream when active
  drawFlowLine(s.cx, s.cy - s.r + 2, s.cx, s.cy, active);

  // Smart pedal below
  const p = PEDALS[i];
  const pressed = active;
  roundRect(p.cx - p.w / 2, p.cy - p.h / 2, p.w, p.h, 5,
    pressed ? C.pedalActive : C.pedal,
    pressed ? C.accent : '#2a3a55', 1);
  if (pressed) {
    ctx.fillStyle = '#0c0f14';
    ctx.font = '600 6px Syne';
    ctx.textAlign = 'center';
    ctx.fillText('●', p.cx, p.cy + 2.5);
  }

  drawLabel('SINK', s.cx, s.cy + s.r + 8, 7, active ? C.accent2 : C.text);
  drawLabel('SMART PEDAL', p.cx, p.cy + p.h / 2 + 10, 6.5, pressed ? C.accent : C.text);
}

/* ── Odour cloud overlay ──────────────────────────────────── */
function drawOdourCloud() {
  const lvl = SIM.odourLevel;
  if (lvl < 0.05) return;
  const alpha = lvl * 0.12;
  const color = lvl > 0.65
    ? `rgba(255,59,59,${alpha})`
    : lvl > 0.35
    ? `rgba(255,170,0,${alpha})`
    : `rgba(0,220,160,${alpha * 0.5})`;

  const grad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 200);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

/* ── Flood sensor ─────────────────────────────────────────── */
function drawFloodSensor() {
  const { x, y, w, h } = FLOOD_SENSOR;
  const detected = SIM.floodDetected;
  roundRect(x, y, w, h, 5,
    detected ? 'rgba(255,59,59,0.15)' : C.sinkBase,
    detected ? C.danger : '#2a3a55', 1);

  if (detected) {
    const alpha = 0.5 + 0.5 * Math.sin(SIM.tick * 0.12);
    ctx.save();
    ctx.globalAlpha = alpha;
    roundRect(x + 1, y + 1, w - 2, h - 2, 4, 'rgba(255,59,59,0.08)', C.danger, 1.5);
    ctx.restore();
  }

  drawLabel('FLOOD SENSOR', x + w / 2, y + h / 2 - 3, 7, detected ? C.danger : C.text);
  drawLabel(detected ? '⚠ WATER DETECTED' : 'DRY', x + w / 2, y + h / 2 + 8, 6.5,
    detected ? C.danger : '#3e4f65');
}

/* ── Room grid walls ──────────────────────────────────────── */
function drawRoom() {
  // Floor
  ctx.fillStyle = C.tile;
  roundRect(0, 0, W, H, 0, C.tile);
  tile(0, 0, W, H, 28);

  // Walls (thick rect border)
  ctx.strokeStyle = C.wallStroke;
  ctx.lineWidth   = 6;
  ctx.strokeRect(3, 3, W - 6, H - 6);

  // Wall divider between stalls and sinks
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth   = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(10, 245); ctx.lineTo(W - 10, 245);
  ctx.stroke();
  ctx.setLineDash([]);

  // Section labels
  drawLabel('TOILET STALLS', W / 2, 48, 9, '#3e4f65');
  drawLabel('WASH BASINS', W / 2, 258, 9, '#3e4f65');
}

/* ── Master draw call ─────────────────────────────────────── */
function draw() {
  ctx.clearRect(0, 0, W, H);

  drawRoom();
  drawOdourCloud();

  STALLS.forEach((s, i) => drawStall(s, i));
  SINKS.forEach((s, i)  => drawSink(s, i));
  drawFan();
  drawFloodSensor();

  // Corner legend
  ctx.save();
  ctx.fillStyle = 'rgba(13,17,26,0.8)';
  ctx.beginPath();
  ctx.roundRect(8, 320, 120, 90, 8);
  ctx.fill();
  const lItems = [
    { color: C.good,   label: 'Free / OK' },
    { color: C.warn,   label: 'Occupied / Warn' },
    { color: C.danger, label: 'Alert / Flood' },
    { color: C.accent2,label: 'Water flowing' },
    { color: '#9333ea', label: 'UV-C active' },
  ];
  lItems.forEach((li, i) => {
    ctx.beginPath();
    ctx.arc(20, 332 + i * 16, 4, 0, Math.PI * 2);
    ctx.fillStyle = li.color;
    ctx.fill();
    ctx.font = '600 8px Syne';
    ctx.fillStyle = '#7a8fab';
    ctx.textAlign = 'left';
    ctx.fillText(li.label, 30, 335 + i * 16);
  });
  ctx.restore();

  flowOffset = (flowOffset + 0.6) % 8;
  SIM.tick++;
}

/* ── Animation loop ───────────────────────────────────────── */
function loop() {
  draw();
  requestAnimationFrame(loop);
}
loop();

/* ── Auto-simulation helpers ──────────────────────────────── */
function updateOccupancyBadge() {
  const n = SIM.occupants.filter(Boolean).length;
  const el = document.getElementById('occ-text');
  const dot = document.querySelector('.ob-dot');
  if (n === 0) {
    el.textContent = 'Unoccupied';
    dot.style.background = 'var(--text3)';
  } else {
    el.textContent = `${n} / ${STALLS.length} stalls in use`;
    dot.style.background = 'var(--warn)';
  }
}

window.triggerScenario = function(s) {
  switch (s) {
    case 'rush':
      SIM.occupants = [true, true, true];
      SIM.tapActive = [true, false, true];
      updateOccupancyBadge();
      setSensorValues({ nh3: 22, h2s: 8, humid: 80, temp: 31 });
      addAlert('Rush hour simulation — all stalls occupied', 'warn');
      break;
    case 'odour':
      SIM.odourLevel = 0.82;
      setSensorValues({ nh3: 31, h2s: 13 });
      SIM.exhaustOn  = true;
      document.getElementById('exhaustSwitch').checked = true;
      addAlert('⚠ Odour threshold breached — exhaust auto-activated', 'warn');
      updateAlarmPanel();
      break;
    case 'flood':
      SIM.floodDetected = true;
      addAlert('🚨 FLOOD ALERT — water on floor detected!', 'danger');
      setSensorValues({ flood: true });
      setTimeout(() => {
        SIM.floodDetected = false;
        addAlert('✅ Flood sensor cleared', 'good');
        setSensorValues({ flood: false });
      }, 6000);
      break;
    case 'reset':
      SIM.occupants   = [false, false, false];
      SIM.tapActive   = [false, false, false];
      SIM.toiletFlushing = [false, false, false];
      SIM.exhaustOn   = false;
      SIM.uvActive    = false;
      SIM.odourLevel  = 0.18;
      SIM.floodDetected = false;
      document.getElementById('exhaustSwitch').checked = false;
      updateOccupancyBadge();
      setSensorValues({ nh3: 12, h2s: 4, humid: 66, temp: 28, flood: false });
      addAlert('Scenario reset — all systems nominal', 'good');
      updateAlarmPanel();
      break;
  }
};

/* ── Odour drift tick (runs every 800ms) ─────────────────── */
setInterval(() => {
  const anyOcc = SIM.occupants.some(Boolean);
  if (anyOcc && !SIM.exhaustOn) SIM.odourLevel = Math.min(SIM.odourLevel + 0.008, 1);
  if (SIM.exhaustOn)            SIM.odourLevel = Math.max(SIM.odourLevel - 0.04, 0);
  if (!anyOcc && !SIM.exhaustOn) SIM.odourLevel = Math.max(SIM.odourLevel - 0.003, 0);

  // Update odour badge
  const lvl = SIM.odourLevel;
  const txt = lvl > 0.65 ? '💨 Air: Critical' : lvl > 0.35 ? '💨 Air: Moderate' : '💨 Air: Fresh';
  document.getElementById('odour-badge-text').textContent = txt;

  // Propagate to alarm panel
  updateOdourMeter(lvl);
}, 800);
