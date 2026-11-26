const STORAGE_KEY = 'sg_solar_custom_bills_v1';
let customBills = [];
let state = {
  activeTab: 'overview', overviewProject: 'all', seasonalMetric: 'credits',
  billUsnFilter: 'all', billMonthFilter: 'all', billSearch: '',
  simBill1: 90, simBill2: 846, simSeason: 'avg',
  forecastMode: 'combined', exitYear: 1, prodConfidence: 'p90', deductExitFee: false
};
let deferredPrompt = null;

function fmtINR(val, decimals = 2) { return '₹' + Number(val).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }); }
function fmtNum(val, decimals = 2) { return Number(val).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }); }
function loadCustomBills() { try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) { const p = JSON.parse(raw); if (Array.isArray(p)) customBills = p; } } catch (e) {} }
function saveCustomBills() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(customBills)); } catch (e) {} }
function getAllBills() { return [...customBills, ...BILL_LEDGER]; }
function showToast(msg) { const el = document.getElementById('toast-banner'); if (!el) return; el.textContent = msg; el.classList.remove('hidden'); setTimeout(() => el.classList.add('hidden'), 3000); }

function getSeasonalData(metric) {
  const mBase = (PROJECTS.mensa.p90PerKw / 12) * PROJECTS.mensa.kw, pBase = (PROJECTS.parker.p90PerKw / 12) * PROJECTS.parker.kw;
  const mensaSeries = PROJECTS.mensa.seasonalMultipliers.map(m => +(metric === 'credits' ? mBase * m * PROJECTS.mensa.tariff : mBase * m).toFixed(2));
  const parkerSeries = PROJECTS.parker.seasonalMultipliers.map(m => +(metric === 'credits' ? pBase * m * PROJECTS.parker.tariff : pBase * m).toFixed(2));
  return { mensaSeries, parkerSeries, combinedSeries: MONTHS.map((_, i) => +(mensaSeries[i] + parkerSeries[i]).toFixed(2)) };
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
  const pad = { top: 28, right: 12, bottom: 26, left: 44 };
  const cw = w - pad.left - pad.right, ch = h - pad.top - pad.bottom;
  const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-grid').trim() || 'rgba(148,163,184,0.1)';
  const tickColor = getComputedStyle(document.documentElement).getPropertyValue('--chart-tick').trim() || '#94A3B8';

  const totals = labels.map((_, i) => seriesList.reduce((acc, s) => acc + (s.data[i] || 0), 0));
  const maxVal = Math.max(1, ...totals) * 1.15;

  // Legend
  let lx = pad.left;
  ctx.font = '600 11px Plus Jakarta Sans, sans-serif';
  seriesList.forEach(s => {
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.roundRect(lx, 6, 10, 10, 3); ctx.fill();
    ctx.fillStyle = tickColor;
    ctx.fillText(s.label, lx + 14, 15);
    lx += ctx.measureText(s.label).width + 28;
  });

  // Gridlines & Y labels
  ctx.font = '500 10px Plus Jakarta Sans, sans-serif';
  for (let g = 0; g <= 4; g++) {
    const val = (maxVal / 4) * g;
    const y = pad.top + ch - (ch * (g / 4));
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(w - pad.right, y); ctx.stroke();
    ctx.fillStyle = tickColor;
    ctx.textAlign = 'right';
    ctx.fillText(yPrefix + Math.round(val).toLocaleString('en-IN'), pad.left - 6, y + 3);
  }

  // Bars
  const slotW = cw / labels.length;
  const barW = Math.min(28, slotW * 0.56);
  labels.forEach((lbl, i) => {
    const x = pad.left + i * slotW + (slotW - barW) / 2;
    let curY = pad.top + ch;
    seriesList.forEach(s => {
      const v = s.data[i] || 0;
      const bh = (v / maxVal) * ch;
      if (bh > 0.5) {
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.roundRect(x, curY - bh, barW, bh, 3);
        ctx.fill();
        curY -= bh;
      }
    });
    ctx.fillStyle = tickColor;
    ctx.textAlign = 'center';
    ctx.fillText(lbl, pad.left + i * slotW + slotW / 2, h - 8);
  });
}

function drawLineChart(canvasId, labels, seriesList) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const { ctx, w, h } = setupCanvas(canvas);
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
    ctx.fillStyle = s.color;
    ctx.fillRect(lx, 9, 10, 3);
    ctx.fillStyle = tickColor;
    ctx.fillText(s.label, lx + 14, 14);
    lx += ctx.measureText(s.label).width + 24;
  });

  ctx.font = '500 10px Plus Jakarta Sans, sans-serif';
  for (let g = 0; g <= 4; g++) {
    const val = (maxVal / 4) * g;
    const y = pad.top + ch - (ch * (g / 4));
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
    ctx.save();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width || 2;
    if (s.dashed) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    s.data.forEach((v, i) => {
      const x = pad.left + (i / (labels.length - 1)) * cw;
      const y = pad.top + ch - (v / maxVal) * ch;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  });
}

function updateDynamicBillStats() {
  const all = getAllBills();
  let totBill = 0, totCred = 0, u1B = 0, u1C = 0, u2B = 0, u2C = 0;
  all.forEach(b => { totBill += b.billAmt; totCred += b.creditsUsed; if (b.usn === '100541525') { u1B += b.billAmt; u1C += b.creditsUsed; } else if (b.usn === '111398782') { u2B += b.billAmt; u2C += b.creditsUsed; } });
  document.getElementById('kpi-redeemed').textContent = fmtINR(totCred);
  document.getElementById('kpi-redeemed-sub').textContent = `${all.length} bills (${fmtINR(totBill, 0)} billed)`;
  if (u1B > 0) document.getElementById('overview-usn1-summary').textContent = `${fmtINR(u1C, 0)} / ${fmtINR(u1B, 0)} (${((u1C / u1B) * 100).toFixed(0)}% Saved)`;
  if (u2B > 0) document.getElementById('overview-usn2-summary').textContent = `${fmtINR(u2C)} / ${fmtINR(u2B, 0)} (${((u2C / u2B) * 100).toFixed(2)}% Saved)`;
}

function renderOverview() {
  const p = state.overviewProject;
  const mCred = PROJECTS.mensa.calc12mCreditsPerKw * PROJECTS.mensa.kw, mUnits = PROJECTS.mensa.calc12mUnitsPerKw * PROJECTS.mensa.kw;
  const pCred = PROJECTS.parker.calc12mCreditsPerKw * PROJECTS.parker.kw, pUnits = PROJECTS.parker.calc12mUnitsPerKw * PROJECTS.parker.kw;
  if (p === 'all') {
    document.getElementById('kpi-cap-share').textContent = '2 Active Projects'; document.getElementById('kpi-capacity').textContent = '666 W';
    document.getElementById('kpi-invested').textContent = fmtINR(33006.96); document.getElementById('kpi-invested-sub').textContent = 'Net Principal: ₹27,972.00 • IGST: ₹5,034.96';
    document.getElementById('kpi-tariff-badge').textContent = '₹5.63 / kWh'; document.getElementById('kpi-yr1-credits').textContent = fmtINR(mCred + pCred);
    document.getElementById('kpi-yr1-units').textContent = `~${fmtNum(mUnits + pUnits, 1)} kWh/yr`; document.getElementById('kpi-xirr-sub').textContent = '11.61%';
  } else if (p === 'mensa') {
    document.getElementById('kpi-cap-share').textContent = '37.1% of Portfolio'; document.getElementById('kpi-capacity').textContent = '247 W';
    document.getElementById('kpi-invested').textContent = fmtINR(PROJECTS.mensa.investedGross); document.getElementById('kpi-invested-sub').textContent = 'Net Principal: ₹10,374.00 • IGST: ₹1,867.32';
    document.getElementById('kpi-tariff-badge').textContent = '₹5.84 / kWh'; document.getElementById('kpi-yr1-credits').textContent = fmtINR(mCred);
    document.getElementById('kpi-yr1-units').textContent = `~${fmtNum(mUnits, 1)} kWh/yr`; document.getElementById('kpi-xirr-sub').textContent = '11.77%';
  } else {
    document.getElementById('kpi-cap-share').textContent = '62.9% of Portfolio'; document.getElementById('kpi-capacity').textContent = '419 W';
    document.getElementById('kpi-invested').textContent = fmtINR(PROJECTS.parker.investedGross); document.getElementById('kpi-invested-sub').textContent = 'Net Principal: ₹17,598.00 • IGST: ₹3,167.64';
    document.getElementById('kpi-tariff-badge').textContent = '₹5.51 / kWh'; document.getElementById('kpi-yr1-credits').textContent = fmtINR(pCred);
    document.getElementById('kpi-yr1-units').textContent = `~${fmtNum(pUnits, 1)} kWh/yr`; document.getElementById('kpi-xirr-sub').textContent = '11.51%';
  }
  renderSeasonalChart();
}

function renderSeasonalChart() {
  const { mensaSeries, parkerSeries, combinedSeries } = getSeasonalData(state.seasonalMetric);
  const isCredits = state.seasonalMetric === 'credits';
  const series = state.overviewProject === 'all'
    ? [{ label: 'Mensa•49 (247 W)', data: mensaSeries, color: '#F59E0B' }, { label: 'Parker•110 (419 W)', data: parkerSeries, color: '#10B981' }]
    : (state.overviewProject === 'mensa' ? [{ label: 'Mensa•49 (247 W)', data: mensaSeries, color: '#F59E0B' }] : [{ label: 'Parker•110 (419 W)', data: parkerSeries, color: '#10B981' }]);
  const active = state.overviewProject === 'all' ? combinedSeries : (state.overviewProject === 'mensa' ? mensaSeries : parkerSeries);
  let maxV = -1, minV = Infinity, maxI = 0, minI = 0;
  active.forEach((v, i) => { if (v > maxV) { maxV = v; maxI = i; } if (v < minV) { minV = v; minI = i; } });
  document.getElementById('seasonal-peak-note').innerHTML = `Peak: <strong class="text-amber-400">${MONTHS[maxI]} (${isCredits ? fmtINR(maxV) : fmtNum(maxV) + ' kWh'})</strong>`;
  document.getElementById('seasonal-low-note').innerHTML = `Monsoon Low: <strong class="text-sky-400">${MONTHS[minI]} (${isCredits ? fmtINR(minV) : fmtNum(minV) + ' kWh'})</strong>`;
  drawStackedBarChart('seasonalChart', MONTHS, series, isCredits ? '₹' : '');
}

function renderRealizedBillsChart() {
  const all = getAllBills(), order = [], map = {};
  [...all].reverse().forEach(b => { if (!map[b.monthGroup]) { map[b.monthGroup] = { c: 0, p: 0 }; order.push(b.monthGroup); } map[b.monthGroup].c += b.creditsUsed; map[b.monthGroup].p += b.netPaid; });
  drawStackedBarChart('realizedBillsChart', order, [
    { label: 'Credits Saved', data: order.map(m => +map[m].c.toFixed(2)), color: '#10B981' },
    { label: 'Net UPI Paid', data: order.map(m => +map[m].p.toFixed(2)), color: 'rgba(56, 189, 248, 0.45)' }
  ], '₹');
}

function renderBillLedger() {
  const all = getAllBills(), monthSel = document.getElementById('billFilter-month'), curVal = monthSel.value;
  const uniqueMonths = [...new Set(all.map(b => b.monthGroup))];
  monthSel.innerHTML = `<option value="all">All Months (${all.length} Bills)</option>` + uniqueMonths.map(m => `<option value="${m}">${m}</option>`).join('');
  if (uniqueMonths.includes(curVal) || curVal === 'all') monthSel.value = curVal;
  const filtered = all.filter(item => {
    if (state.billUsnFilter !== 'all' && item.usn !== state.billUsnFilter) return false;
    if (state.billMonthFilter !== 'all' && item.monthGroup !== state.billMonthFilter) return false;
    if (state.billSearch.trim() !== '') { const q = state.billSearch.trim().toLowerCase(); return item.bbpsId.toLowerCase().includes(q) || item.refId.toLowerCase().includes(q) || item.usn.toLowerCase().includes(q) || item.razorpayId.toLowerCase().includes(q); }
    return true;
  });
  let sBill = 0, sCred = 0, sPaid = 0;
  filtered.forEach(r => { sBill += r.billAmt; sCred += r.creditsUsed; sPaid += r.netPaid; });
  document.getElementById('ledger-total-bill').textContent = fmtINR(sBill); document.getElementById('ledger-total-saved').textContent = fmtINR(sCred);
  document.getElementById('ledger-total-paid').textContent = fmtINR(sPaid); document.getElementById('ledger-offset-pct').textContent = sBill > 0 ? fmtNum((sCred / sBill) * 100, 2) + '%' : '0.00%';
  const tbody = document.getElementById('bill-ledger-tbody'), cards = document.getElementById('bill-ledger-cards');
  if (filtered.length === 0) { tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-[var(--text-secondary)]">No matching bills found.</td></tr>`; cards.innerHTML = `<div class="py-6 text-center text-xs text-[var(--text-secondary)]">No matching bills found.</div>`; return; }
  tbody.innerHTML = filtered.map(r => {
    const pct = ((r.creditsUsed / r.billAmt) * 100).toFixed(1), badge = Number(pct) >= 99.9 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400';
    const act = r.customId ? `<button data-del-bill="${r.customId}" class="text-rose-400 font-semibold">Delete</button>` : `<span class="text-[var(--text-secondary)]">${r.razorpayId}</span>`;
    return `<tr><td class="py-3 px-3 font-semibold">${r.paidDate}</td><td class="py-3 px-3 text-[var(--text-secondary)]">${r.billDate}</td><td class="py-3 px-3"><div class="font-semibold">${r.usn}</div><div class="text-[10px] text-[var(--text-secondary)]">${r.holder}</div></td><td class="py-3 px-3 text-right font-medium">${fmtINR(r.billAmt)}</td><td class="py-3 px-3 text-right font-bold text-emerald-400">- ${fmtINR(r.creditsUsed)}</td><td class="py-3 px-3 text-right font-semibold text-sky-400">${fmtINR(r.netPaid)}</td><td class="py-3 px-3 text-right"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badge}">${pct}%</span></td><td class="py-3 px-3"><div class="flex items-center justify-between gap-2"><span class="font-mono text-[11px] text-[var(--text-secondary)]">${r.bbpsId}</span>${act}</div></td></tr>`;
  }).join('');
  cards.innerHTML = filtered.map(r => {
    const pct = ((r.creditsUsed / r.billAmt) * 100).toFixed(1), badge = Number(pct) >= 99.9 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400';
    const act = r.customId ? `<button data-del-bill="${r.customId}" class="text-rose-400 font-semibold">Delete</button>` : `<span>${r.razorpayId}</span>`;
    return `<div class="surface-subtle rounded-2xl p-3.5 space-y-2 text-xs"><div class="flex items-center justify-between"><div><span class="font-bold">${r.paidDate}</span> <span class="text-[var(--text-secondary)]">• USN ${r.usn}</span></div><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badge}">${pct}% Saved</span></div><div class="grid grid-cols-3 gap-2 pt-1"><div><div class="text-[10px] text-[var(--text-secondary)]">Bill</div><div class="font-bold">${fmtINR(r.billAmt)}</div></div><div><div class="text-[10px] text-[var(--text-secondary)]">Credits</div><div class="font-bold text-emerald-400">-${fmtINR(r.creditsUsed)}</div></div><div><div class="text-[10px] text-[var(--text-secondary)]">Net UPI</div><div class="font-bold text-sky-400">${fmtINR(r.netPaid)}</div></div></div><div class="flex items-center justify-between pt-1.5 border-t border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]"><span class="font-mono">${r.bbpsId}</span>${act}</div></div>`;
  }).join('');
  document.querySelectorAll('[data-del-bill]').forEach(btn => btn.addEventListener('click', () => { customBills = customBills.filter(b => b.customId !== btn.getAttribute('data-del-bill')); saveCustomBills(); updateDynamicBillStats(); renderBillLedger(); renderRealizedBillsChart(); showToast('Removed custom bill entry.'); }));
}

function renderBillSimulator() {
  const totalBill = state.simBill1 + state.simBill2;
  document.getElementById('sim-bill1-val').textContent = fmtINR(state.simBill1, 0); document.getElementById('sim-bill2-val').textContent = fmtINR(state.simBill2, 0);
  const { mensaSeries, combinedSeries } = getSeasonalData('credits');
  let mCred = 149.58, cCred = 398.54, sLabel = 'Annual Average';
  if (state.simSeason === 'peak') { mCred = mensaSeries[2]; cCred = combinedSeries[2]; sLabel = 'Peak Summer (Mar)'; }
  else if (state.simSeason === 'nov') { mCred = mensaSeries[10]; cCred = combinedSeries[10]; sLabel = 'November'; }
  else if (state.simSeason === 'monsoon') { mCred = mensaSeries[6]; cCred = combinedSeries[6]; sLabel = 'Monsoon Low (Jul)'; }
  document.getElementById('sim-season-label').textContent = sLabel;
  const oldApp = Math.min(totalBill, mCred), oldNet = Math.max(0, totalBill - oldApp), oldPct = totalBill > 0 ? (oldApp / totalBill) * 100 : 0;
  const newApp = Math.min(totalBill, cCred), newNet = Math.max(0, totalBill - newApp), newPct = totalBill > 0 ? (newApp / totalBill) * 100 : 0;
  document.getElementById('sim-old-bill').textContent = fmtINR(totalBill); document.getElementById('sim-old-credit').textContent = '- ' + fmtINR(oldApp);
  document.getElementById('sim-old-net').textContent = fmtINR(oldNet); document.getElementById('sim-old-bar').style.width = Math.min(100, oldPct).toFixed(1) + '%'; document.getElementById('sim-old-pct').textContent = `${oldPct.toFixed(1)}% Covered`;
  document.getElementById('sim-new-bill').textContent = fmtINR(totalBill); document.getElementById('sim-new-credit').textContent = '- ' + fmtINR(newApp);
  document.getElementById('sim-new-net').textContent = fmtINR(newNet); document.getElementById('sim-new-bar').style.width = Math.min(100, newPct).toFixed(1) + '%'; document.getElementById('sim-new-pct').textContent = `${newPct.toFixed(1)}% Covered (+${fmtINR(newApp - oldApp)}/mo)`;
}

function getForecastSchedule() {
  const mode = state.forecastMode, isSec = state.prodConfidence === 'secured', fee = state.deductExitFee ? 0.975 : 1.0;
  let invested = 33006.96; const rows = [];
  for (let yr = 1; yr <= 15; yr++) {
    const idx = yr - 1, deg = Math.pow(0.99, idx), mFrac = yr <= 14 ? 1.0 : (1 / 12);
    const mP90 = PROJECTS.mensa.p90PerKw * deg * mFrac, mSec = PROJECTS.mensa.securedPerKw[idx] * mFrac, mBB = PROJECTS.mensa.buybackPerKw[idx] * fee;
    const pP90 = PROJECTS.parker.p90PerKw * deg, pSec = PROJECTS.parker.securedPerKw[idx], pBB = PROJECTS.parker.buybackPerKw[idx] * fee;
    let p90U = 0, secU = 0, annC = 0, bb = 0;
    if (mode === 'combined') { invested = 33006.96; p90U = mP90 * PROJECTS.mensa.kw + pP90 * PROJECTS.parker.kw; secU = mSec * PROJECTS.mensa.kw + pSec * PROJECTS.parker.kw; annC = (isSec ? mSec : mP90) * PROJECTS.mensa.kw * PROJECTS.mensa.tariff + (isSec ? pSec : pP90) * PROJECTS.parker.kw * PROJECTS.parker.tariff; bb = mBB * PROJECTS.mensa.kw + pBB * PROJECTS.parker.kw; }
    else if (mode === 'mensa_actual') { invested = PROJECTS.mensa.investedGross; p90U = mP90 * PROJECTS.mensa.kw; secU = mSec * PROJECTS.mensa.kw; annC = (isSec ? secU : p90U) * PROJECTS.mensa.tariff; bb = mBB * PROJECTS.mensa.kw; }
    else if (mode === 'parker_actual') { invested = PROJECTS.parker.investedGross; p90U = pP90 * PROJECTS.parker.kw; secU = pSec * PROJECTS.parker.kw; annC = (isSec ? secU : p90U) * PROJECTS.parker.tariff; bb = pBB * PROJECTS.parker.kw; }
    else if (mode === 'mensa_1kw') { invested = PROJECTS.mensa.pricePerKw; p90U = mP90; secU = mSec; annC = (isSec ? secU : p90U) * PROJECTS.mensa.tariff; bb = mBB; }
    else { invested = PROJECTS.parker.pricePerKw; p90U = pP90; secU = pSec; annC = (isSec ? secU : p90U) * PROJECTS.parker.tariff; bb = pBB; }
    const cumCredits = (rows.length ? rows[rows.length - 1].cumCredits : 0) + annC, cumUnits = (rows.length ? rows[rows.length - 1].cumUnits : 0) + (isSec ? secU : p90U);
    rows.push({ year: yr, p90Units: p90U, secUnits: secU, annualCredits: annC, cumCredits, cumUnits, buybackVal: bb, totalExitValue: cumCredits + bb });
  }
  return { invested, rows };
}

function renderForecastSimulator() {
  const { invested, rows } = getForecastSchedule(), sel = rows[state.exitYear - 1];
  document.getElementById('exit-year-label').textContent = `Year ${state.exitYear} (${state.exitYear * 12} Mos)`;
  document.getElementById('sim-out-credits').textContent = fmtINR(sel.cumCredits); document.getElementById('sim-out-units').textContent = `${fmtNum(sel.cumUnits)} kWh`;
  document.getElementById('sim-out-buyback').textContent = fmtINR(sel.buybackVal); document.getElementById('sim-out-buyback-sub').textContent = state.deductExitFee ? `Net of 2.5% fee` : `Gross refund`;
  document.getElementById('sim-out-total').textContent = fmtINR(sel.totalExitValue); document.getElementById('sim-out-multiple').textContent = `${(sel.totalExitValue / invested).toFixed(2)}x on ${fmtINR(invested, 0)}`;
  const profit = sel.totalExitValue - invested, pEl = document.getElementById('sim-out-profit');
  pEl.textContent = (profit >= 0 ? '+' : '') + fmtINR(profit); pEl.className = `text-lg sm:text-xl font-extrabold mt-1 ${profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
  document.getElementById('sim-out-roi').textContent = `${profit >= 0 ? '+' : ''}${((profit / invested) * 100).toFixed(2)}% return`;
  document.getElementById('forecast-table-tbody').innerHTML = rows.map(r => `<tr class="${r.year === state.exitYear ? 'bg-amber-500/15 font-bold' : ''}"><td class="py-2 px-3">Yr ${r.year} ${r.year === state.exitYear ? '★' : ''}</td><td class="py-2 px-3 text-right">${fmtNum(r.p90Units, 1)}</td><td class="py-2 px-3 text-right text-[var(--text-secondary)]">${fmtNum(r.secUnits, 1)}</td><td class="py-2 px-3 text-right text-emerald-400">${fmtINR(r.annualCredits)}</td><td class="py-2 px-3 text-right">${fmtINR(r.cumCredits)}</td><td class="py-2 px-3 text-right text-sky-400">${fmtINR(r.buybackVal)}</td><td class="py-2 px-3 text-right text-amber-400">${fmtINR(r.totalExitValue)}</td></tr>`).join('');
  drawLineChart('forecastChart', rows.map(r => `Y${r.year}`), [
    { label: 'Total Exit', data: rows.map(r => +r.totalExitValue.toFixed(2)), color: '#F59E0B', width: 2.5 },
    { label: 'Cum. Credits', data: rows.map(r => +r.cumCredits.toFixed(2)), color: '#10B981', width: 2 },
    { label: 'Buy-Back', data: rows.map(r => +r.buybackVal.toFixed(2)), color: '#38BDF8', width: 2, dashed: true },
    { label: 'Invested', data: rows.map(() => +invested.toFixed(2)), color: '#F43F5E', width: 1.5, dashed: true }
  ]);
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('[data-tab]').forEach(el => { if (el.getAttribute('data-tab') === tab) el.classList.add('active'); else el.classList.remove('active'); });
  ['overview', 'bills', 'forecast', 'contracts'].forEach(t => document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tab));
  if (tab === 'overview') { renderOverview(); renderRealizedBillsChart(); }
  else if (tab === 'bills') { renderBillLedger(); renderBillSimulator(); }
  else if (tab === 'forecast') { renderForecastSimulator(); }
}

function setupListeners() {
  document.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab'))));
  document.querySelectorAll('[data-proj]').forEach(btn => btn.addEventListener('click', () => { state.overviewProject = btn.getAttribute('data-proj'); document.querySelectorAll('[data-proj]').forEach(b => b.classList.remove('active')); btn.classList.add('active'); renderOverview(); }));
  const bCred = document.getElementById('seasonalMetric-credits'), bKwh = document.getElementById('seasonalMetric-kwh');
  bCred.addEventListener('click', () => { state.seasonalMetric = 'credits'; bCred.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 transition'; bKwh.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold text-[var(--text-secondary)] transition'; renderSeasonalChart(); });
  bKwh.addEventListener('click', () => { state.seasonalMetric = 'kwh'; bKwh.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 transition'; bCred.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold text-[var(--text-secondary)] transition'; renderSeasonalChart(); });
  document.getElementById('billFilter-usn').addEventListener('change', e => { state.billUsnFilter = e.target.value; renderBillLedger(); });
  document.getElementById('billFilter-month').addEventListener('change', e => { state.billMonthFilter = e.target.value; renderBillLedger(); });
  document.getElementById('billFilter-search').addEventListener('input', e => { state.billSearch = e.target.value; renderBillLedger(); });
  document.getElementById('btn-export-csv').addEventListener('click', () => {
    const rows = [['Payment Date', 'Bill Date', 'USN', 'Bill (INR)', 'Credits (INR)', 'Net Paid (INR)', 'BBPS ID', 'Razorpay ID'].join(',')];
    getAllBills().forEach(r => rows.push([r.paidDate, r.billDate, r.usn, r.billAmt, r.creditsUsed, r.netPaid, r.bbpsId, `"${r.razorpayId}"`].join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' })); a.download = 'SundayGrids_TSSPDCL_Ledger.csv'; a.click();
  });
  document.getElementById('sim-bill1-slider').addEventListener('input', e => { state.simBill1 = Number(e.target.value); renderBillSimulator(); });
  document.getElementById('sim-bill2-slider').addEventListener('input', e => { state.simBill2 = Number(e.target.value); renderBillSimulator(); });
  document.getElementById('sim-season-select').addEventListener('change', e => { state.simSeason = e.target.value; renderBillSimulator(); });
  document.getElementById('simProj-select').addEventListener('change', e => { state.forecastMode = e.target.value; renderForecastSimulator(); });
  document.getElementById('exit-year-slider').addEventListener('input', e => { state.exitYear = Number(e.target.value); renderForecastSimulator(); });
  const bP90 = document.getElementById('prodMode-p90'), bSec = document.getElementById('prodMode-secured');
  bP90.addEventListener('click', () => { state.prodConfidence = 'p90'; document.getElementById('prod-mode-label').textContent = 'P90 Forecast (100%)'; bP90.className = 'flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'; bSec.className = 'flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold surface-card text-[var(--text-secondary)]'; renderForecastSimulator(); });
  bSec.addEventListener('click', () => { state.prodConfidence = 'secured'; document.getElementById('prod-mode-label').textContent = 'Floor (75% P90)'; bSec.className = 'flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30'; bP90.className = 'flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold surface-card text-[var(--text-secondary)]'; renderForecastSimulator(); });
  document.getElementById('chk-exit-fee').addEventListener('change', e => { state.deductExitFee = e.target.checked; renderForecastSimulator(); });
  document.getElementById('btn-theme-toggle').addEventListener('click', () => {
    const html = document.documentElement, isLight = html.classList.toggle('light'); html.classList.toggle('dark', !isLight);
    document.getElementById('icon-sun').classList.toggle('hidden', !isLight); document.getElementById('icon-moon').classList.toggle('hidden', isLight);
    if (state.activeTab === 'overview') { renderSeasonalChart(); renderRealizedBillsChart(); } else if (state.activeTab === 'forecast') { renderForecastSimulator(); }
  });
  const modal = document.getElementById('log-bill-modal'), closeM = () => { modal.classList.add('hidden'); modal.classList.remove('flex'); };
  document.getElementById('btn-open-log-bill').addEventListener('click', () => { const t = new Date().toISOString().split('T')[0]; document.getElementById('inp-paid-date').value = t; document.getElementById('inp-bill-date').value = t; modal.classList.remove('hidden'); modal.classList.add('flex'); });
  document.getElementById('btn-close-log-bill').addEventListener('click', closeM); document.getElementById('btn-cancel-log-bill').addEventListener('click', closeM);
  document.getElementById('form-log-bill').addEventListener('submit', e => {
    e.preventDefault();
    const pRaw = document.getElementById('inp-paid-date').value, bRaw = document.getElementById('inp-bill-date').value, usn = document.getElementById('inp-usn').value;
    const billAmt = parseFloat(document.getElementById('inp-bill-amt').value) || 0, creditsUsed = Math.min(billAmt, parseFloat(document.getElementById('inp-credits-used').value) || 0);
    const netPaid = Math.max(0, +(billAmt - creditsUsed).toFixed(2)), dP = new Date(pRaw + 'T00:00:00'), bP = bRaw.split('-');
    customBills.unshift({ customId: 'c_' + Date.now(), paidDate: `${String(dP.getDate()).padStart(2, '0')} ${MONTHS[dP.getMonth()]} ${dP.getFullYear()}`, monthGroup: `${MONTHS[dP.getMonth()]} ${dP.getFullYear()}`, billDate: `${bP[2]}-${bP[1]}-${bP[0]}`, usn, holder: usn === '100541525' ? 'C JYOTHIMAYEE' : 'C JYOTHI MAYEE', billAmt, creditsUsed, netPaid, bbpsId: document.getElementById('inp-bbps-id').value.trim() || 'MANUAL-ENTRY', refId: 'LOCAL', razorpayId: document.getElementById('inp-razorpay-id').value.trim() || 'Manual', url: '#' });
    saveCustomBills(); updateDynamicBillStats(); renderBillLedger(); renderRealizedBillsChart(); e.target.reset(); closeM(); showToast('Bill saved to device!');
  });
  document.getElementById('btn-backup-json').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(customBills, null, 2)], { type: 'application/json' })); a.download = 'solar_custom_bills_backup.json'; a.click(); });
  document.getElementById('input-restore-json').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return; const r = new FileReader();
    r.onload = ev => { try { const p = JSON.parse(ev.target.result); if (Array.isArray(p)) { customBills = p; saveCustomBills(); updateDynamicBillStats(); renderBillLedger(); renderRealizedBillsChart(); showToast(`Restored ${p.length} entries.`); } } catch (err) { showToast('Invalid JSON file.'); } };
    r.readAsText(f);
  });
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; const b = document.getElementById('btn-pwa-install'); if (b) b.classList.remove('hidden'); });
  const bInst = document.getElementById('btn-pwa-install');
  if (bInst) bInst.addEventListener('click', async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; bInst.classList.add('hidden'); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  window.addEventListener('resize', () => { if (state.activeTab === 'overview') { renderSeasonalChart(); renderRealizedBillsChart(); } else if (state.activeTab === 'forecast') { renderForecastSimulator(); } });
}

window.addEventListener('DOMContentLoaded', () => { loadCustomBills(); setupListeners(); updateDynamicBillStats(); renderOverview(); renderRealizedBillsChart(); renderBillLedger(); renderBillSimulator(); });
