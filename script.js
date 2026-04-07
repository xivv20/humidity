/* ============================================================
   NEXUS WEATHER — script.js
   Supabase: same project, new dashboard UI
   ============================================================ */

const SB_URL = 'https://qgiwyvkoxarkbkoeqtvn.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnaXd5dmtveGFya2Jrb2VxdHZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ5MzQxNzIsImV4cCI6MjA5MDUxMDE3Mn0.DbOYBMyjn0jrmrBF2FoXc4-XeZTzaL0-Pgg8iihomLc';
const HEADERS = {
  apikey: SB_KEY,
  Authorization: `Bearer ${SB_KEY}`,
  'Content-Type': 'application/json',
};

/* ── helpers ───────────────────────────────────────────── */
const $ = id => document.getElementById(id);
const setTxt = (id, v) => { const el = $(id); if (el) el.textContent = v; };

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

function toPH(str) {
  const clean = str.replace(' ','T').replace(/\.\d+/,'').replace(/[+-]\d{2}:?\d{2}$/,'').replace(/Z$/,'');
  return new Date(new Date(clean + 'Z').getTime() + 8 * 3600000);
}
function fmtTime(str) {
  const d = toPH(str);
  let h = d.getUTCHours(); const m = String(d.getUTCMinutes()).padStart(2,'0'); const s = String(d.getUTCSeconds()).padStart(2,'0');
  const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${h}:${m}:${s} ${ap}`;
}
function fmtDateTime(str) {
  const d = toPH(str);
  let h = d.getUTCHours(); const m = String(d.getUTCMinutes()).padStart(2,'0'); const s = String(d.getUTCSeconds()).padStart(2,'0');
  const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()} ${h}:${m} ${ap}`;
}
function heatIndex(t, h) {
  if (t < 27) return t;
  return -8.78469 + 1.61139411*t + 2.338549*h - 0.14611605*t*h - 0.012308094*t*t
    - 0.016424828*h*h + 0.002211732*t*t*h + 0.00072546*t*h*h - 0.000003582*t*t*h*h;
}

/* ── splash ───────────────────────────────────────────── */
const BOOT_STEPS = [
  'Initializing sensors...',
  'Connecting to WiFi...',
  'Authenticating with Supabase...',
  'Loading sensor history...',
  'Rendering dashboard...',
];
function runSplash() {
  const bar = $('splashBar'), msg = $('splashMsg');
  let i = 0;
  const tick = () => {
    if (i >= BOOT_STEPS.length) {
      $('splash').classList.add('hide');
      setTimeout(() => { $('splash').style.display = 'none'; $('app').classList.add('visible'); }, 500);
      return;
    }
    msg.textContent = BOOT_STEPS[i];
    bar.style.width = ((i + 1) / BOOT_STEPS.length * 100) + '%';
    i++;
    setTimeout(tick, 350 + Math.random() * 200);
  };
  tick();
}

/* ── clock ───────────────────────────────────────────── */
function tickClock() {
  const now = new Date();
  let h = now.getHours(); const m = String(now.getMinutes()).padStart(2,'0'); const s = String(now.getSeconds()).padStart(2,'0');
  const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  const timeStr = `${h}:${m}:${s} ${ap}`;
  const dateStr = `${DAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;
  setTxt('sbClock', timeStr);
  setTxt('sbDate', dateStr);
}

/* ── charts ──────────────────────────────────────────── */
let cTemp, cHum;
function buildCharts() {
  const opts = (color, minY, maxY) => ({
    responsive: true, maintainAspectRatio: false,
    animation: { duration: 700, easing: 'easeInOutQuart' },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#1F1840', borderColor: color, borderWidth: 1,
        titleColor: color, bodyColor: '#C8C3F0',
        titleFont: { family: 'DM Mono', size: 10 },
        bodyFont:  { family: 'DM Mono', size: 11 },
        padding: 10,
      }
    },
    scales: {
      x: {
        ticks: { color: '#4A4070', font: { family: 'DM Mono', size: 9 }, maxTicksLimit: 6 },
        grid:  { color: 'rgba(127,119,221,0.06)' },
        border:{ color: 'rgba(127,119,221,0.1)' },
      },
      y: {
        min: minY, max: maxY,
        ticks: { color: '#6A6090', font: { family: 'DM Mono', size: 10 } },
        grid:  { color: 'rgba(127,119,221,0.06)' },
        border:{ color: 'rgba(127,119,221,0.1)' },
      }
    }
  });

  cTemp = new Chart($('chartTemp'), {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        data: [], borderColor: '#7F77DD',
        backgroundColor: 'rgba(127,119,221,0.08)',
        borderWidth: 2, pointRadius: 3,
        pointBackgroundColor: '#7F77DD',
        pointBorderColor: '#0F0C1A', pointBorderWidth: 1.5,
        fill: true, tension: 0.4,
      }]
    },
    options: opts('#7F77DD', 20, 40),
  });

  cHum = new Chart($('chartHum'), {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        data: [], borderColor: '#D4537E',
        backgroundColor: 'rgba(212,83,126,0.08)',
        borderWidth: 2, pointRadius: 3,
        pointBackgroundColor: '#D4537E',
        pointBorderColor: '#0F0C1A', pointBorderWidth: 1.5,
        fill: true, tension: 0.4,
      }]
    },
    options: opts('#D4537E', 30, 100),
  });
}

/* ── advisory ─────────────────────────────────────────── */
const ADVISORY = [
  { t: 'Wear light clothing', d: 'High temp detected. Breathable cotton is recommended.' },
  { t: 'Stay hydrated',       d: 'Drink water every 20 min when humidity is elevated.' },
  { t: 'Open windows',        d: 'Improve airflow to reduce indoor humidity buildup.' },
  { t: 'Bring an umbrella',   d: 'Humidity above 78% often precedes afternoon rain.' },
  { t: 'Use a fan or AC',     d: 'Heat index elevated. Fan or AC highly recommended.' },
  { t: 'Stay indoors 12–3pm', d: 'Peak solar hours. Avoid prolonged outdoor exposure.' },
  { t: 'Water your plants',   d: 'High transpiration rate. Water plants in the evening.' },
  { t: 'Cool room for sleep', d: 'High nighttime humidity disrupts rest. Aim for 22–24°C.' },
];
function renderAdvisory() {
  const picks = [...ADVISORY].sort(() => Math.random() - 0.5).slice(0, 3);
  $('advisoryList').innerHTML = picks.map(a => `
    <div class="adv-item">
      <div class="adv-dot"></div>
      <div class="adv-text">
        <div class="adv-title">${a.t}</div>
        <div class="adv-desc">${a.d}</div>
      </div>
    </div>
  `).join('');
}
function rotateAdvisory() {
  $('advisoryList').style.opacity = '0';
  $('advisoryList').style.transition = 'opacity 0.2s';
  setTimeout(() => {
    renderAdvisory();
    $('advisoryList').style.opacity = '1';
  }, 200);
}

/* ── comfort ──────────────────────────────────────────── */
function comfortScore(t, h) {
  return Math.max(0, Math.min(100, 100 - Math.abs(t - 26) * 5 - Math.abs(h - 60) * 0.4));
}
function comfortLabel(score) {
  if (score >= 85) return { label: 'Great', cls: 'great' };
  if (score >= 70) return { label: 'Good',  cls: 'good' };
  if (score >= 50) return { label: 'Fair',  cls: 'fair' };
  if (score >= 30) return { label: 'Poor',  cls: 'poor' };
  return                  { label: 'Danger',cls: 'danger' };
}

/* ── table ────────────────────────────────────────────── */
let allData = [];
function buildTable(data) {
  const rows = data.slice(0, 10);
  setTxt('tableCount', rows.length + ' records');
  $('tableBody').innerHTML = rows.map((d, i) => {
    const t = parseFloat(d.temperature), h = parseFloat(d.humidity);
    const hi = heatIndex(t, h);
    const st = t > 34 ? '<span class="st-hot">High temp</span>'
             : h > 80 ? '<span class="st-warn">High humidity</span>'
             : t < 22 ? '<span class="st-warn">Cool</span>'
             : '<span class="st-ok">Normal</span>';
    return `<tr>
      <td>${i + 1}</td>
      <td>${fmtDateTime(d.created_at)}</td>
      <td>${t.toFixed(1)}</td>
      <td>${h.toFixed(1)}</td>
      <td>${hi.toFixed(1)}</td>
      <td>${st}</td>
    </tr>`;
  }).join('');
}

/* ── uptime tracker ────────────────────────────────────── */
let startTime = Date.now();
function getUptime() {
  const s = Math.floor((Date.now() - startTime) / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

/* ── fetch ────────────────────────────────────────────── */
async function fetchData() {
  try {
    const res = await fetch(
      `${SB_URL}/rest/v1/sensor_data?select=*&order=created_at.desc&limit=20`,
      { headers: HEADERS }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.length) return;
    allData = data;

    const countRes = await fetch(
      `${SB_URL}/rest/v1/sensor_data?select=id`,
      { headers: { ...HEADERS, Prefer: 'count=exact', Range: '0-0' } }
    );
    const cr = countRes.headers.get('content-range') || '';
    const total = Number(cr.split('/')[1] || data.length);

    const latest = data[0];
    const t = parseFloat(latest.temperature);
    const h = parseFloat(latest.humidity);
    const hi = heatIndex(t, h);
    const cs = comfortScore(t, h);
    const cl = comfortLabel(cs);

    /* KPI cards */
    setTxt('kpiTemp', t.toFixed(1));
    setTxt('kpiHum',  h.toFixed(1));
    setTxt('kpiHI',   hi.toFixed(1));
    $('barTemp').style.width = Math.max(0, Math.min(100, ((t - 20) / 20) * 100)) + '%';
    $('barHum').style.width  = Math.min(100, h) + '%';

    const cp = $('comfortPill');
    cp.textContent = cl.label;
    cp.className = 'comfort-pill ' + cl.cls;
    setTxt('comfortScore', Math.round(cs));

    /* Stats */
    const temps = data.map(d => parseFloat(d.temperature));
    const hums  = data.map(d => parseFloat(d.humidity));
    setTxt('tMin', Math.min(...temps).toFixed(1) + '°');
    setTxt('tMax', Math.max(...temps).toFixed(1) + '°');
    setTxt('tAvg', (temps.reduce((a,b)=>a+b,0)/temps.length).toFixed(1) + '°');
    setTxt('hMin', Math.min(...hums).toFixed(1) + '%');
    setTxt('hMax', Math.max(...hums).toFixed(1) + '%');
    setTxt('hAvg', (hums.reduce((a,b)=>a+b,0)/hums.length).toFixed(1) + '%');

    /* System card */
    const nr = $('nodeRing'); nr.className = 'node-ring online';
    setTxt('nodeLabel', 'Online');
    setTxt('sysReadings', total.toLocaleString());
    setTxt('sysUptime', getUptime());

    /* Topbar */
    const sd = $('syncDot'); sd.className = 'tb-sync-dot online';
    setTxt('syncLabel', 'Live · ESP32 connected');
    setTxt('lastSync', fmtTime(latest.created_at));
    setTxt('totalReadings', total.toLocaleString());

    /* Sidebar */
    const sbd = $('sidebarDot'); sbd.className = 'sb-node-dot online';
    setTxt('sidebarStatus', 'Online');

    /* Gauge */
    const fill = $('gaugeFill');
    fill.style.strokeDashoffset = (220 - (cs / 100) * 220).toFixed(1);
    setTxt('gaugeVal', Math.round(cs));
    setTxt('gaugeLabel', cl.label + ' comfort');

    /* Alert */
    const strip = $('alertStrip');
    if (h > 80 || t > 34) {
      strip.style.display = 'block';
      setTxt('alertMsg', h > 80
        ? `Humidity at ${h.toFixed(0)}% — above 80%. Ventilate the area. Risk of mold growth.`
        : `Temperature at ${t.toFixed(1)}°C — high heat detected. Stay hydrated.`);
      const ab = $('alertBadge'); ab.textContent = '1'; ab.classList.add('show');
    } else {
      strip.style.display = 'none';
      $('alertBadge').classList.remove('show');
    }

    /* Charts */
    const rev = [...data].reverse();
    const labels = rev.map(d => fmtTime(d.created_at));
    if (cTemp) { cTemp.data.labels = labels; cTemp.data.datasets[0].data = rev.map(d => parseFloat(d.temperature)); cTemp.update('active'); }
    if (cHum)  { cHum.data.labels  = labels; cHum.data.datasets[0].data  = rev.map(d => parseFloat(d.humidity));    cHum.update('active'); }

    /* Table */
    buildTable(data);

  } catch (err) {
    console.error('Fetch error:', err);
    const sd = $('syncDot'); if (sd) sd.className = 'tb-sync-dot offline';
    setTxt('syncLabel', 'Disconnected');
    const nr = $('nodeRing'); if (nr) nr.className = 'node-ring offline';
    setTxt('nodeLabel', 'Offline');
    const sbd = $('sidebarDot'); if (sbd) sbd.className = 'sb-node-dot offline';
    setTxt('sidebarStatus', 'Offline');
  }
}

/* ── CSV export ───────────────────────────────────────── */
function exportCSV() {
  if (!allData.length) { alert('No data yet.'); return; }
  const rows = [['ID','Temperature_C','Humidity_Pct','Heat_Index_C','DateTime_PH']];
  allData.forEach(d => {
    const t = parseFloat(d.temperature), h = parseFloat(d.humidity);
    rows.push([d.id, t.toFixed(1), h.toFixed(1), heatIndex(t,h).toFixed(1), fmtDateTime(d.created_at)]);
  });
  const csv = rows.map(r => r.join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `nexus_weather_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
}

/* ── init ─────────────────────────────────────────────── */
window.addEventListener('DOMContentLoaded', () => {
  runSplash();
  tickClock();
  setInterval(tickClock, 1000);
  buildCharts();
  renderAdvisory();
  fetchData();
  setInterval(fetchData, 5000);
});