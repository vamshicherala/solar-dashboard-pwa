const USERS_KEY = 'sg_users_v1';
const ACTIVE_SESSION_KEY = 'sg_active_session_email_v1';
const SESSION_DATA_KEY = 'sg_session_data_js_v1';

let sessionData = { user: null, projects: [], bills: [] };
let state = {
  activeTab: 'overview', overviewProject: 'all', seasonalMetric: 'credits',
  billUsnFilter: 'all', billMonthFilter: 'all', billSearch: '',
  forecastMode: 'combined', exitYear: 1, prodConfidence: 'p90', deductExitFee: false
};
let deferredPrompt = null;

function fmtINR(val, decimals = 2) { return '₹' + Number(val).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }); }
function fmtNum(val, decimals = 2) { return Number(val).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }); }
function showToast(msg) { const el = document.getElementById('toast-banner'); if (!el) return; el.textContent = msg; el.classList.remove('hidden'); setTimeout(() => el.classList.add('hidden'), 3000); }

async function hashPass(pw) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pw));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    return btoa(pw);
  }
}

function loadUsers() {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) || '{}'); } catch (e) { return {}; }
}
function saveUsers(users) {
  try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); } catch (e) {}
}

function persistSessionData() {
  try {
    sessionStorage.setItem(SESSION_DATA_KEY, JSON.stringify(sessionData));
    if (sessionData.user && sessionData.user.email && sessionData.user.email !== 'demo@solartracker.app') {
      const users = loadUsers();
      if (users[sessionData.user.email]) {
        users[sessionData.user.email].portfolio = sessionData;
        saveUsers(users);
      }
    }
  } catch (e) {}
  renderDataJsPreview();
}

function generateDataJsString() {
  return `// Generated Session data.js for ${sessionData.user ? sessionData.user.name : 'User'}\nconst USER_PORTFOLIO = ${JSON.stringify(sessionData, null, 2)};\n`;
}

function downloadDataJs() {
  const content = generateDataJsString();
  const blob = new Blob([content], { type: 'application/javascript;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'data.js';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showToast('Downloaded session data.js!');
}

function renderDataJsPreview() {
  const el = document.getElementById('session-datajs-preview');
  if (el) el.textContent = generateDataJsString();
}

function parseImportedDataFile(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const match = trimmed.match(/const\s+(?:USER_PORTFOLIO|DEMO_PORTFOLIO)\s*=\s*(\{[\s\S]*?\});/);
  if (match) return JSON.parse(match[1]);
  throw new Error('Unsupported format');
}

function enterDashboard(portfolio) {
  sessionData = JSON.parse(JSON.stringify(portfolio));
  try {
    sessionStorage.setItem(ACTIVE_SESSION_KEY, sessionData.user.email);
    sessionStorage.setItem(SESSION_DATA_KEY, JSON.stringify(sessionData));
  } catch (e) {}
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  document.getElementById('hdr-user-subtitle').textContent = `${sessionData.user.name} • ${sessionData.user.utility || 'Utility'} • Session Active`;
  state.overviewProject = 'all';
  state.forecastMode = 'combined';
  renderAll();
}

function signOut() {
  try {
    sessionStorage.removeItem(ACTIVE_SESSION_KEY);
    sessionStorage.removeItem(SESSION_DATA_KEY);
  } catch (e) {}
  sessionData = { user: null, projects: [], bills: [] };
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('auth-screen').classList.remove('hidden');
  showToast('Signed out & cleared session');
}

function setupCanvas(canvas) {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(260, rect.width || 320);
  const h = Math.max(180, rect.height || 220);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawStackedBarChart(canvasId, labels, seriesList, yPrefix = '₹') {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const { ctx, w, h } = setupCanvas(canvas);
  if (!labels.length || !seriesList.length) {
    ctx.fillStyle = '#94A3B8'; ctx.font = '500 12px Plus Jakarta Sans, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('No data in current session yet', w / 2, h / 2);
    return;
  }
  const pad = { top: 28, right: 12, bottom: 26, left: 46 };
  const cw = w - pad.left - pad.right, ch = h - pad.top - pad.bottom;
  const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-grid').trim() || 'rgba(148,163,184,0.1)';
  const tickColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-tick').trim() || '#94A3B8';
  const totals = labels.map((_, i) => seriesList.reduce((acc, s) => acc + (s.data[i] || 0), 0));
  const maxVal = Math.max(1, ...totals) * 1.15;

  let lx = pad.left;
  ctx.font = '600 11px Plus Jakarta Sans, sans-serif';
  seriesList.forEach(s => {
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.roundRect(lx, 6, 10, 10, 3); ctx.fill();
    ctx.fillStyle = tickColor;
    ctx.fillText(s.label, lx + 14, 15);
    lx += ctx.measureText(s.label).width + 26;
  });

  ctx.font = '500 10px Plus Jakarta Sans, sans-serif';
  for (let g = 0; g <= 4; g++) {
    const val = (maxVal / 4) * g, y = pad.top + ch - (ch * (g / 4));
    ctx.strokeStyle = gridColor; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(w - pad.right, y); ctx.stroke();
    ctx.fillStyle = tickColor; ctx.textAlign = 'right';
    ctx.fillText(yPrefix + Math.round(val).toLocaleString('en-IN'), pad.left - 6, y + 3);
  }

  const slotW = cw / labels.length, barW = Math.min(28, slotW * 0.56);
  labels.forEach((lbl, i) => {
    const x = pad.left + i * slotW + (slotW - barW) / 2;
    let curY = pad.top + ch;
    seriesList.forEach(s => {
      const v = s.data[i] || 0, bh = (v / maxVal) * ch;
      if (bh > 0.5) {
        ctx.fillStyle = s.color;
        ctx.beginPath(); ctx.roundRect(x, curY - bh, barW, bh, 3); ctx.fill();
        curY -= bh;
      }
    });
    ctx.fillStyle = tickColor; ctx.textAlign = 'center';
    ctx.fillText(lbl, pad.left + i * slotW + slotW / 2, h - 8);
  });
}

function drawLineChart(canvasId, labels, seriesList) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const { ctx, w, h } = setupCanvas(canvas);
  if (!labels.length || !seriesList.length) return;
  const pad = { top: 30, right: 16, bottom: 26, left: 52 };
  const cw = w - pad.left - pad.right, ch = h - pad.top - pad.bottom;
  const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-grid').trim() || 'rgba(148,163,184,0.1)';
  const tickColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-tick').trim() || '#94A3B8';
  let maxVal = 1;
  seriesList.forEach(s => s.data.forEach(v => { if (v > maxVal) maxVal = v; }));
  maxVal *= 1.1;

  let lx = pad.left;
  ctx.font = '600 10px Plus Jakarta Sans, sans-serif';
  seriesList.forEach(s => {
    ctx.fillStyle = s.color; ctx.fillRect(lx, 9, 10, 3);
    ctx.fillStyle = tickColor; ctx.fillText(s.label, lx + 14, 14);
    lx += ctx.measureText(s.label).width + 24;
  });

  ctx.font = '500 10px Plus Jakarta Sans, sans-serif';
  for (let g = 0; g <= 4; g++) {
    const val = (maxVal / 4) * g, y = pad.top + ch - (ch * (g / 4));
    ctx.strokeStyle = gridColor; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(w - pad.right, y); ctx.stroke();
    ctx.fillStyle = tickColor; ctx.textAlign = 'right';
    ctx.fillText('₹' + Math.round(val).toLocaleString('en-IN'), pad.left - 6, y + 3);
  }

  labels.forEach((lbl, i) => {
    if (i % 2 === 0 || i === labels.length - 1) {
      const x = pad.left + (i / (labels.length - 1)) * cw;
      ctx.fillStyle = tickColor; ctx.textAlign = 'center';
      ctx.fillText(lbl, x, h - 8);
    }
  });

  seriesList.forEach(s => {
    ctx.save(); ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 2;
    if (s.dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    s.data.forEach((v, i) => {
      const x = pad.left + (i / (labels.length - 1)) * cw;
      const y = pad.top + ch - (v / maxVal) * ch;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.restore();
  });
}

function renderOverview() {
  const projs = sessionData.projects || [];
  const bills = sessionData.bills || [];
  document.getElementById('empty-portfolio-banner').classList.toggle('hidden', projs.length > 0);

  const filterBar = document.getElementById('overview-filter-bar');
  const totW = projs.reduce((a, p) => a + p.watts, 0);
  document.getElementById('hdr-capacity-pill').textContent = `${totW} W`;

  filterBar.innerHTML = `<button data-proj="all" class="filter-chip ${state.overviewProject === 'all' ? 'active' : ''} px-3.5 py-1.5 rounded-full text-xs font-semibold border border-[var(--border-hairline)] surface-subtle whitespace-nowrap transition">All Assets (${totW} W)</button>` +
    projs.map(p => `<button data-proj="${p.id}" class="filter-chip ${state.overviewProject === p.id ? 'active' : ''} px-3.5 py-1.5 rounded-full text-xs font-semibold border border-[var(--border-hairline)] surface-subtle whitespace-nowrap transition">${p.name} (${p.watts} W)</button>`).join('');

  filterBar.querySelectorAll('[data-proj]').forEach(btn => btn.addEventListener('click', () => {
    state.overviewProject = btn.getAttribute('data-proj');
    renderOverview();
  }));

  const selected = state.overviewProject === 'all' ? projs : projs.filter(p => p.id === state.overviewProject);
  const wSum = selected.reduce((a, p) => a + p.watts, 0);
  const invGross = selected.reduce((a, p) => a + p.investedGross, 0);
  const invNet = selected.reduce((a, p) => a + p.investedNet, 0);
  const yr1Units = selected.reduce((a, p) => a + p.p90PerKw * p.kw, 0);
  const yr1Cred = selected.reduce((a, p) => a + p.p90PerKw * p.kw * p.tariff, 0);
  const avgTariff = yr1Units > 0 ? yr1Cred / yr1Units : 0;
  const avgXirr = selected.length ? selected.reduce((a, p) => a + (p.xirrTarget || 11.5), 0) / selected.length : 0;

  const totBilled = bills.reduce((a, b) => a + b.billAmt, 0);
  const totRedeemed = bills.reduce((a, b) => a + b.creditsUsed, 0);

  document.getElementById('kpi-cap-share').textContent = `${selected.length} Project${selected.length === 1 ? '' : 's'}`;
  document.getElementById('kpi-capacity').textContent = `${wSum} W`;
  document.getElementById('kpi-invested').textContent = fmtINR(invGross);
  document.getElementById('kpi-invested-sub').textContent = `Net Principal: ${fmtINR(invNet)}`;
  document.getElementById('kpi-redeemed').textContent = fmtINR(totRedeemed);
  document.getElementById('kpi-redeemed-sub').textContent = `${bills.length} bills (${fmtINR(totBilled, 0)} billed)`;
  document.getElementById('kpi-yr1-credits').textContent = fmtINR(yr1Cred);
  document.getElementById('kpi-yr1-units').textContent = `~${fmtNum(yr1Units, 1)} kWh/yr`;
  document.getElementById('kpi-tariff-badge').textContent = `${fmtINR(avgTariff)} / kWh`;
  document.getElementById('kpi-xirr-sub').textContent = `${avgXirr.toFixed(2)}%`;

  // Capacity split bar
  const splitEl = document.getElementById('capacity-split-container');
  if (projs.length && totW > 0) {
    splitEl.innerHTML = `<div class="flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">${projs.map(p => `<span><span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${p.color || '#F59E0B'}"></span>${p.name} (${((p.watts / totW) * 100).toFixed(1)}%)</span>`).join('')}</div>` +
      `<div class="w-full h-2.5 rounded-full bg-slate-800/80 overflow-hidden flex">${projs.map(p => `<div style="width:${(p.watts / totW) * 100}%;background:${p.color || '#F59E0B'}"></div>`).join('')}</div>`;
  } else {
    splitEl.innerHTML = '';
  }

  // Project cards
  document.getElementById('project-cards-grid').innerHTML = projs.map(p => `
    <div class="surface-card rounded-3xl p-5 flex flex-col justify-between gap-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <div class="flex items-center gap-2"><span class="w-2.5 h-2.5 rounded-full" style="background:${p.color || '#F59E0B'}"></span><h3 class="text-base font-bold">${p.name}</h3><span class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-400">${p.watts} W</span></div>
          <p class="text-xs text-[var(--text-secondary)] mt-1">${p.location} • ${p.host || 'Solar Host'}</p>
        </div>
        <div class="text-right"><div class="text-sm font-extrabold">${fmtINR(p.investedGross)}</div><div class="text-[11px] text-[var(--text-secondary)]">${p.reservedDate || 'Active'}</div></div>
      </div>
      <div class="grid grid-cols-3 gap-2 surface-subtle rounded-2xl p-3 text-xs">
        <div><div class="text-[10px] text-[var(--text-secondary)]">Tariff</div><div class="font-bold text-emerald-400 mt-0.5">${fmtINR(p.tariff)}/kWh</div></div>
        <div><div class="text-[10px] text-[var(--text-secondary)]">Est. Monthly</div><div class="font-bold text-amber-400 mt-0.5">~${fmtINR((p.p90PerKw * p.kw * p.tariff) / 12)}</div></div>
        <div><div class="text-[10px] text-[var(--text-secondary)]">Tenure</div><div class="font-bold mt-0.5">${p.tenureMonths} Mos</div></div>
      </div>
      <div class="flex items-center justify-between text-xs text-[var(--text-secondary)]">
        <span>ID: <strong class="text-[var(--text-primary)]">${p.receiptId || p.id}</strong></span>
        <button data-del-proj="${p.id}" class="text-rose-400 font-semibold">Remove</button>
      </div>
    </div>`).join('');

  document.querySelectorAll('[data-del-proj]').forEach(btn => btn.addEventListener('click', () => {
    const pid = btn.getAttribute('data-del-proj');
    sessionData.projects = sessionData.projects.filter(p => p.id !== pid);
    if (state.overviewProject === pid) state.overviewProject = 'all';
    persistSessionData();
    renderAll();
    showToast('Project removed from session.');
  }));

  renderSeasonalChart(selected);
  renderRealizedBillsChart();
}

function renderSeasonalChart(selected) {
  const isCredits = state.seasonalMetric === 'credits';
  if (!selected.length) {
    drawStackedBarChart('seasonalChart', [], []);
    return;
  }
  const series = selected.map(p => {
    const base = (p.p90PerKw / 12) * p.kw;
    const mults = p.seasonalMultipliers || DEFAULT_MULTIPLIERS;
    return {
      label: `${p.name} (${p.watts} W)`,
      color: p.color || '#F59E0B',
      data: mults.map(m => +(isCredits ? base * m * p.tariff : base * m).toFixed(2))
    };
  });
  const totals = MONTHS.map((_, i) => series.reduce((a, s) => a + s.data[i], 0));
  let maxV = -1, minV = Infinity, maxI = 0, minI = 0;
  totals.forEach((v, i) => { if (v > maxV) { maxV = v; maxI = i; } if (v < minV) { minV = v; minI = i; } });
  document.getElementById('seasonal-peak-note').innerHTML = `Peak: <strong class="text-amber-400">${MONTHS[maxI]} (${isCredits ? fmtINR(maxV) : fmtNum(maxV) + ' kWh'})</strong>`;
  document.getElementById('seasonal-low-note').innerHTML = `Low: <strong class="text-sky-400">${MONTHS[minI]} (${isCredits ? fmtINR(minV) : fmtNum(minV) + ' kWh'})</strong>`;
  drawStackedBarChart('seasonalChart', MONTHS, series, isCredits ? '₹' : '');
}

function renderRealizedBillsChart() {
  const bills = sessionData.bills || [];
  const order = [], map = {};
  [...bills].reverse().forEach(b => {
    if (!map[b.monthGroup]) { map[b.monthGroup] = { c: 0, p: 0 }; order.push(b.monthGroup); }
    map[b.monthGroup].c += b.creditsUsed; map[b.monthGroup].p += b.netPaid;
  });
  drawStackedBarChart('realizedBillsChart', order, order.length ? [
    { label: 'Credits Saved', data: order.map(m => +map[m].c.toFixed(2)), color: '#10B981' },
    { label: 'Net Paid', data: order.map(m => +map[m].p.toFixed(2)), color: 'rgba(56, 189, 248, 0.45)' }
  ] : [], '₹');
}

function renderBillLedger() {
  const bills = sessionData.bills || [];
  const usnSel = document.getElementById('billFilter-usn'), monthSel = document.getElementById('billFilter-month');
  const uniqueUsns = [...new Set(bills.map(b => b.usn))], uniqueMonths = [...new Set(bills.map(b => b.monthGroup))];
  const curUsn = usnSel.value, curMon = monthSel.value;
  usnSel.innerHTML = `<option value="all">All Service Numbers (${uniqueUsns.length})</option>` + uniqueUsns.map(u => `<option value="${u}">USN ${u}</option>`).join('');
  monthSel.innerHTML = `<option value="all">All Months (${bills.length})</option>` + uniqueMonths.map(m => `<option value="${m}">${m}</option>`).join('');
  if (uniqueUsns.includes(curUsn)) usnSel.value = curUsn;
  if (uniqueMonths.includes(curMon)) monthSel.value = curMon;

  const filtered = bills.filter(item => {
    if (state.billUsnFilter !== 'all' && item.usn !== state.billUsnFilter) return false;
    if (state.billMonthFilter !== 'all' && item.monthGroup !== state.billMonthFilter) return false;
    if (state.billSearch.trim() !== '') {
      const q = state.billSearch.trim().toLowerCase();
      return (item.bbpsId || '').toLowerCase().includes(q) || (item.usn || '').toLowerCase().includes(q) || (item.holder || '').toLowerCase().includes(q);
    }
    return true;
  });

  let sBill = 0, sCred = 0, sPaid = 0;
  filtered.forEach(r => { sBill += r.billAmt; sCred += r.creditsUsed; sPaid += r.netPaid; });
  document.getElementById('ledger-total-bill').textContent = fmtINR(sBill);
  document.getElementById('ledger-total-saved').textContent = fmtINR(sCred);
  document.getElementById('ledger-total-paid').textContent = fmtINR(sPaid);
  document.getElementById('ledger-offset-pct').textContent = sBill > 0 ? fmtNum((sCred / sBill) * 100, 2) + '%' : '0.00%';

  const tbody = document.getElementById('bill-ledger-tbody'), cards = document.getElementById('bill-ledger-cards');
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-[var(--text-secondary)]">No bills recorded yet. Click + Log New Bill to add one.</td></tr>`;
    cards.innerHTML = `<div class="py-6 text-center text-xs text-[var(--text-secondary)]">No bills recorded yet.</div>`;
    return;
  }

  tbody.innerHTML = filtered.map((r, idx) => {
    const pct = ((r.creditsUsed / r.billAmt) * 100).toFixed(1), badge = Number(pct) >= 99.9 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400';
    return `<tr><td class="py-3 px-3 font-semibold">${r.paidDate}</td><td class="py-3 px-3 text-[var(--text-secondary)]">${r.billDate}</td><td class="py-3 px-3"><div class="font-semibold">${r.usn}</div><div class="text-[10px] text-[var(--text-secondary)]">${r.holder}</div></td><td class="py-3 px-3 text-right font-medium">${fmtINR(r.billAmt)}</td><td class="py-3 px-3 text-right font-bold text-emerald-400">- ${fmtINR(r.creditsUsed)}</td><td class="py-3 px-3 text-right font-semibold text-sky-400">${fmtINR(r.netPaid)}</td><td class="py-3 px-3 text-right"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badge}">${pct}%</span></td><td class="py-3 px-3"><button data-del-bill="${idx}" class="text-rose-400 font-semibold">Delete</button></td></tr>`;
  }).join('');

  cards.innerHTML = filtered.map((r, idx) => {
    const pct = ((r.creditsUsed / r.billAmt) * 100).toFixed(1), badge = Number(pct) >= 99.9 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400';
    return `<div class="surface-subtle rounded-2xl p-3.5 space-y-2 text-xs"><div class="flex items-center justify-between"><div><span class="font-bold">${r.paidDate}</span> <span class="text-[var(--text-secondary)]">• USN ${r.usn}</span></div><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badge}">${pct}% Saved</span></div><div class="grid grid-cols-3 gap-2 pt-1"><div><div class="text-[10px] text-[var(--text-secondary)]">Bill</div><div class="font-bold">${fmtINR(r.billAmt)}</div></div><div><div class="text-[10px] text-[var(--text-secondary)]">Credits</div><div class="font-bold text-emerald-400">-${fmtINR(r.creditsUsed)}</div></div><div><div class="text-[10px] text-[var(--text-secondary)]">Net Paid</div><div class="font-bold text-sky-400">${fmtINR(r.netPaid)}</div></div></div><div class="flex justify-end pt-1"><button data-del-bill="${idx}" class="text-rose-400 font-semibold text-[11px]">Delete</button></div></div>`;
  }).join('');

  document.querySelectorAll('[data-del-bill]').forEach(btn => btn.addEventListener('click', () => {
    const target = filtered[Number(btn.getAttribute('data-del-bill'))];
    sessionData.bills = sessionData.bills.filter(b => b !== target);
    persistSessionData();
    renderAll();
    showToast('Bill deleted from session.');
  }));
}

function renderForecastSimulator() {
  const projs = sessionData.projects || [];
  const selEl = document.getElementById('simProj-select');
  selEl.innerHTML = `<option value="combined">Combined Portfolio (${projs.reduce((a, p) => a + p.watts, 0)} W)</option>` +
    projs.map(p => `<option value="${p.id}">${p.name} (${p.watts} W)</option>`).join('');
  if (state.forecastMode !== 'combined' && projs.some(p => p.id === state.forecastMode)) selEl.value = state.forecastMode;
  else state.forecastMode = 'combined';

  const active = state.forecastMode === 'combined' ? projs : projs.filter(p => p.id === state.forecastMode);
  const invested = active.reduce((a, p) => a + p.investedGross, 0);
  const isSec = state.prodConfidence === 'secured', fee = state.deductExitFee ? 0.975 : 1.0;

  if (!active.length) {
    document.getElementById('forecast-table-tbody').innerHTML = `<tr><td colspan="7" class="py-6 text-center text-[var(--text-secondary)]">Add a solar project to simulate 15-year returns.</td></tr>`;
    drawLineChart('forecastChart', [], []);
    return;
  }

  const rows = [];
  for (let yr = 1; yr <= 15; yr++) {
    const idx = yr - 1, deg = Math.pow(0.99, idx);
    let p90U = 0, secU = 0, annC = 0, bb = 0;
    active.forEach(p => {
      const yrP90 = p.p90PerKw * deg * p.kw;
      const yrSec = (p.securedPerKw ? p.securedPerKw[idx] : p.p90PerKw * 0.75 * deg) * p.kw;
      const yrBB = (p.buybackPerKw ? p.buybackPerKw[idx] : p.pricePerKw * Math.max(0, 1 - yr / 15)) * p.kw * fee;
      p90U += yrP90; secU += yrSec;
      annC += (isSec ? yrSec : yrP90) * p.tariff;
      bb += yrBB;
    });
    const cumCredits = (rows.length ? rows[rows.length - 1].cumCredits : 0) + annC;
    const cumUnits = (rows.length ? rows[rows.length - 1].cumUnits : 0) + (isSec ? secU : p90U);
    rows.push({ year: yr, p90Units: p90U, secUnits: secU, annualCredits: annC, cumCredits, cumUnits, buybackVal: bb, totalExitValue: cumCredits + bb });
  }

  const sel = rows[state.exitYear - 1];
  document.getElementById('exit-year-label').textContent = `Year ${state.exitYear} (${state.exitYear * 12} Mos)`;
  document.getElementById('sim-out-credits').textContent = fmtINR(sel.cumCredits);
  document.getElementById('sim-out-units').textContent = `${fmtNum(sel.cumUnits)} kWh`;
  document.getElementById('sim-out-buyback').textContent = fmtINR(sel.buybackVal);
  document.getElementById('sim-out-buyback-sub').textContent = state.deductExitFee ? `Net of 2.5% fee` : `Gross refund`;
  document.getElementById('sim-out-total').textContent = fmtINR(sel.totalExitValue);
  document.getElementById('sim-out-multiple').textContent = invested > 0 ? `${(sel.totalExitValue / invested).toFixed(2)}x on ${fmtINR(invested, 0)}` : '0.00x';
  const profit = sel.totalExitValue - invested, pEl = document.getElementById('sim-out-profit');
  pEl.textContent = (profit >= 0 ? '+' : '') + fmtINR(profit);
  pEl.className = `text-lg sm:text-xl font-extrabold mt-1 ${profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
  document.getElementById('sim-out-roi').textContent = invested > 0 ? `${profit >= 0 ? '+' : ''}${((profit / invested) * 100).toFixed(2)}% return` : '0.00%';

  document.getElementById('forecast-table-tbody').innerHTML = rows.map(r => `<tr class="${r.year === state.exitYear ? 'bg-amber-500/15 font-bold' : ''}"><td class="py-2 px-3">Yr ${r.year} ${r.year === state.exitYear ? '★' : ''}</td><td class="py-2 px-3 text-right">${fmtNum(r.p90Units, 1)}</td><td class="py-2 px-3 text-right text-[var(--text-secondary)]">${fmtNum(r.secUnits, 1)}</td><td class="py-2 px-3 text-right text-emerald-400">${fmtINR(r.annualCredits)}</td><td class="py-2 px-3 text-right">${fmtINR(r.cumCredits)}</td><td class="py-2 px-3 text-right text-sky-400">${fmtINR(r.buybackVal)}</td><td class="py-2 px-3 text-right text-amber-400">${fmtINR(r.totalExitValue)}</td></tr>`).join('');

  drawLineChart('forecastChart', rows.map(r => `Y${r.year}`), [
    { label: 'Total Exit', data: rows.map(r => +r.totalExitValue.toFixed(2)), color: '#F59E0B', width: 2.5 },
    { label: 'Cum. Credits', data: rows.map(r => +r.cumCredits.toFixed(2)), color: '#10B981', width: 2 },
    { label: 'Buy-Back', data: rows.map(r => +r.buybackVal.toFixed(2)), color: '#38BDF8', width: 2, dashed: true },
    { label: 'Invested', data: rows.map(() => +invested.toFixed(2)), color: '#F43F5E', width: 1.5, dashed: true }
  ]);
}

function renderAll() {
  renderOverview();
  renderBillLedger();
  renderForecastSimulator();
  renderDataJsPreview();
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('[data-tab]').forEach(el => el.classList.toggle('active', el.getAttribute('data-tab') === tab));
  ['overview', 'bills', 'forecast', 'contracts'].forEach(t => document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tab));
  if (tab === 'overview') renderOverview();
  else if (tab === 'bills') renderBillLedger();
  else if (tab === 'forecast') renderForecastSimulator();
  else renderDataJsPreview();
}

function getGoogleClientId() {
  try {
    const stored = localStorage.getItem('sg_google_client_id_v1');
    if (stored) return stored.trim();
  } catch (e) {}
  return typeof GOOGLE_CLIENT_ID !== 'undefined' ? GOOGLE_CLIENT_ID.trim() : '';
}

function decodeJwtPayload(token) {
  const base64Url = token.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
  return JSON.parse(jsonPayload);
}

function loginWithGoogleProfile(name, email) {
  const cleanEmail = email.trim().toLowerCase();
  const users = loadUsers();
  let portfolio = users[cleanEmail] && users[cleanEmail].portfolio ? users[cleanEmail].portfolio : null;
  if (!portfolio) {
    portfolio = { user: { name: name || cleanEmail.split('@')[0], email: cleanEmail, utility: 'TSSPDCL' }, projects: [], bills: [] };
    users[cleanEmail] = { portfolio };
    saveUsers(users);
  }
  enterDashboard(portfolio);
  showToast(`Signed in as ${portfolio.user.name} & created session data.js`);
}

function initGoogleSignIn(clientId) {
  if (!clientId) return;
  const gsiUrl = ['https:', '', 'accounts.google.com', 'gsi', 'client'].join('/');
  const mount = () => {
    if (!window.google || !window.google.accounts || !window.google.accounts.id) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: resp => {
        try {
          const payload = decodeJwtPayload(resp.credential);
          loginWithGoogleProfile(payload.name, payload.email);
        } catch (err) {
          const errEl = document.getElementById('auth-error');
          if (errEl) { errEl.textContent = 'Google Sign-In failed to verify token.'; errEl.classList.remove('hidden'); }
        }
      }
    });
    const container = document.getElementById('google-signin-btn-container');
    if (container) {
      container.innerHTML = '';
      window.google.accounts.id.renderButton(container, { theme: 'outline', size: 'large', width: 320, text: 'continue_with' });
      const fallbackBtn = document.getElementById('btn-google-signin');
      if (fallbackBtn) fallbackBtn.classList.add('hidden');
    }
  };
  if (window.google && window.google.accounts) { mount(); return; }
  const s = document.createElement('script');
  s.src = gsiUrl;
  s.async = true;
  s.defer = true;
  s.onload = mount;
  document.head.appendChild(s);
}

function setupAuth() {
  const errEl = document.getElementById('auth-error');
  const showErr = (m) => { errEl.textContent = m; errEl.classList.remove('hidden'); };
  const setupBox = document.getElementById('google-client-setup');

  const clientId = getGoogleClientId();
  if (clientId) initGoogleSignIn(clientId);

  document.getElementById('btn-google-signin').addEventListener('click', () => {
    const cid = getGoogleClientId();
    if (cid) {
      initGoogleSignIn(cid);
      if (window.google && window.google.accounts && window.google.accounts.id) {
        window.google.accounts.id.prompt();
      }
    } else {
      setupBox.classList.toggle('hidden');
    }
  });

  document.getElementById('btn-save-google-id').addEventListener('click', () => {
    const val = document.getElementById('inp-google-client-id').value.trim();
    if (!val) { showErr('Please enter a valid Google OAuth Client ID.'); return; }
    errEl.classList.add('hidden');
    try { localStorage.setItem('sg_google_client_id_v1', val); } catch (e) {}
    setupBox.classList.add('hidden');
    initGoogleSignIn(val);
    showToast('Google Sign-In configured!');
  });

  document.getElementById('btn-demo-login').addEventListener('click', () => {
    enterDashboard(DEMO_PORTFOLIO);
    showToast('Signed in with Demo Account');
  });

  document.getElementById('auth-import-file').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      try {
        const parsed = parseImportedDataFile(ev.target.result);
        enterDashboard(parsed);
        showToast('Imported session data.js!');
      } catch (err) { showErr('Could not parse data.js / JSON file.'); }
    };
    r.readAsText(f);
  });
}

function setupAppListeners() {
  document.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab'))));
  document.getElementById('btn-logout').addEventListener('click', signOut);
  document.getElementById('btn-export-datajs').addEventListener('click', downloadDataJs);
  document.getElementById('btn-download-session-js').addEventListener('click', downloadDataJs);

  const handleImport = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      try {
        const parsed = parseImportedDataFile(ev.target.result);
        sessionData.projects = parsed.projects || [];
        sessionData.bills = parsed.bills || [];
        persistSessionData();
        renderAll();
        showToast('Loaded data.js into session!');
      } catch (err) { showToast('Invalid data.js or JSON file.'); }
    };
    r.readAsText(f);
  };
  document.getElementById('session-import-file').addEventListener('change', handleImport);
  document.getElementById('empty-import-file').addEventListener('change', handleImport);

  const bCred = document.getElementById('seasonalMetric-credits'), bKwh = document.getElementById('seasonalMetric-kwh');
  bCred.addEventListener('click', () => { state.seasonalMetric = 'credits'; bCred.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950'; bKwh.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold text-[var(--text-secondary)]'; renderOverview(); });
  bKwh.addEventListener('click', () => { state.seasonalMetric = 'kwh'; bKwh.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950'; bCred.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold text-[var(--text-secondary)]'; renderOverview(); });

  document.getElementById('billFilter-usn').addEventListener('change', e => { state.billUsnFilter = e.target.value; renderBillLedger(); });
  document.getElementById('billFilter-month').addEventListener('change', e => { state.billMonthFilter = e.target.value; renderBillLedger(); });
  document.getElementById('billFilter-search').addEventListener('input', e => { state.billSearch = e.target.value; renderBillLedger(); });

  document.getElementById('btn-export-csv').addEventListener('click', () => {
    const rows = [['Payment Date', 'Bill Date', 'USN', 'Holder', 'Bill (INR)', 'Credits (INR)', 'Net Paid (INR)'].join(',')];
    (sessionData.bills || []).forEach(r => rows.push([r.paidDate, r.billDate, r.usn, `"${r.holder}"`, r.billAmt, r.creditsUsed, r.netPaid].join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' })); a.download = 'Solar_Bill_Ledger.csv'; a.click();
  });

  document.getElementById('simProj-select').addEventListener('change', e => { state.forecastMode = e.target.value; renderForecastSimulator(); });
  document.getElementById('exit-year-slider').addEventListener('input', e => { state.exitYear = Number(e.target.value); renderForecastSimulator(); });
  const bP90 = document.getElementById('prodMode-p90'), bSec = document.getElementById('prodMode-secured');
  bP90.addEventListener('click', () => { state.prodConfidence = 'p90'; document.getElementById('prod-mode-label').textContent = 'P90 (100%)'; bP90.className = 'flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'; bSec.className = 'flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold surface-card text-[var(--text-secondary)]'; renderForecastSimulator(); });
  bSec.addEventListener('click', () => { state.prodConfidence = 'secured'; document.getElementById('prod-mode-label').textContent = 'Floor (75%)'; bSec.className = 'flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30'; bP90.className = 'flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold surface-card text-[var(--text-secondary)]'; renderForecastSimulator(); });
  document.getElementById('chk-exit-fee').addEventListener('change', e => { state.deductExitFee = e.target.checked; renderForecastSimulator(); });

  document.getElementById('btn-theme-toggle').addEventListener('click', () => {
    const html = document.documentElement, isLight = html.classList.toggle('light'); html.classList.toggle('dark', !isLight);
    document.getElementById('icon-sun').classList.toggle('hidden', !isLight); document.getElementById('icon-moon').classList.toggle('hidden', isLight);
    if (state.activeTab === 'overview') renderOverview(); else if (state.activeTab === 'forecast') renderForecastSimulator();
  });

  // Add Project Modal
  const pModal = document.getElementById('add-project-modal');
  const openPM = () => { pModal.classList.remove('hidden'); pModal.classList.add('flex'); };
  const closePM = () => { pModal.classList.add('hidden'); pModal.classList.remove('flex'); };
  document.getElementById('btn-open-add-project').addEventListener('click', openPM);
  document.getElementById('btn-empty-add-proj').addEventListener('click', openPM);
  document.getElementById('btn-close-add-proj').addEventListener('click', closePM);
  document.getElementById('btn-cancel-add-proj').addEventListener('click', closePM);
  document.getElementById('form-add-project').addEventListener('submit', e => {
    e.preventDefault();
    const watts = Number(document.getElementById('proj-watts').value) || 100;
    const kw = watts / 1000;
    const inv = Number(document.getElementById('proj-invested').value) || 0;
    const colors = ['#F59E0B', '#10B981', '#38BDF8', '#A78BFA'];
    sessionData.projects.push({
      id: 'proj_' + Date.now(),
      name: document.getElementById('proj-name').value.trim(),
      location: document.getElementById('proj-loc').value.trim(),
      host: 'Digital Solar Plant',
      receiptId: 'SES-' + Math.floor(1000 + Math.random() * 9000),
      reservedDate: 'Session Added',
      watts, kw,
      investedGross: inv,
      investedNet: +(inv / 1.18).toFixed(2),
      pricePerKw: +(inv / kw).toFixed(2),
      tariff: Number(document.getElementById('proj-tariff').value) || 5.6,
      p90PerKw: Number(document.getElementById('proj-p90').value) || 1250,
      tenureMonths: Number(document.getElementById('proj-tenure').value) || 180,
      xirrTarget: 11.50,
      color: colors[sessionData.projects.length % colors.length],
      seasonalMultipliers: DEFAULT_MULTIPLIERS
    });
    persistSessionData();
    renderAll();
    e.target.reset(); closePM();
    showToast('Project added to session data.js!');
  });

  // Log Bill Modal
  const bModal = document.getElementById('log-bill-modal');
  const closeBM = () => { bModal.classList.add('hidden'); bModal.classList.remove('flex'); };
  document.getElementById('btn-open-log-bill').addEventListener('click', () => {
    const t = new Date().toISOString().split('T')[0];
    document.getElementById('inp-paid-date').value = t; document.getElementById('inp-bill-date').value = t;
    bModal.classList.remove('hidden'); bModal.classList.add('flex');
  });
  document.getElementById('btn-close-log-bill').addEventListener('click', closeBM);
  document.getElementById('btn-cancel-log-bill').addEventListener('click', closeBM);
  document.getElementById('form-log-bill').addEventListener('submit', e => {
    e.preventDefault();
    const pRaw = document.getElementById('inp-paid-date').value, bRaw = document.getElementById('inp-bill-date').value;
    const billAmt = parseFloat(document.getElementById('inp-bill-amt').value) || 0;
    const creditsUsed = Math.min(billAmt, parseFloat(document.getElementById('inp-credits-used').value) || 0);
    const dP = new Date(pRaw + 'T00:00:00'), bP = bRaw.split('-');
    sessionData.bills.unshift({
      paidDate: `${String(dP.getDate()).padStart(2, '0')} ${MONTHS[dP.getMonth()]} ${dP.getFullYear()}`,
      monthGroup: `${MONTHS[dP.getMonth()]} ${dP.getFullYear()}`,
      billDate: `${bP[2]}-${bP[1]}-${bP[0]}`,
      usn: document.getElementById('inp-usn').value.trim(),
      holder: document.getElementById('inp-holder').value.trim(),
      billAmt, creditsUsed, netPaid: Math.max(0, +(billAmt - creditsUsed).toFixed(2))
    });
    persistSessionData();
    renderAll();
    e.target.reset(); closeBM();
    showToast('Bill saved to session data.js!');
  });

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; const b = document.getElementById('btn-pwa-install'); if (b) b.classList.remove('hidden'); });
  const bInst = document.getElementById('btn-pwa-install');
  if (bInst) bInst.addEventListener('click', async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; bInst.classList.add('hidden'); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  window.addEventListener('resize', () => { if (!sessionData.user) return; if (state.activeTab === 'overview') renderOverview(); else if (state.activeTab === 'forecast') renderForecastSimulator(); });
}

window.addEventListener('DOMContentLoaded', () => {
  setupAuth();
  setupAppListeners();
  try {
    const savedRaw = sessionStorage.getItem(SESSION_DATA_KEY);
    if (savedRaw) {
      const parsed = JSON.parse(savedRaw);
      if (parsed && parsed.user) enterDashboard(parsed);
    }
  } catch (e) {}
});
