/* Surya Tracker — cute hand-built SVG charts (no libraries, works offline) */
'use strict';

const CC = { // validated colors (see README): categorical pairs/trio
  feed: '#F08A3E', diaper: '#1FAF8F', sleep: '#7E6BD6',
  bm: '#EE6F8F', formula: '#4A90E2', wet: '#4A90E2', dirty: '#B9852F', pump: '#EE6F8F', growth: '#1FAF8F',
  grid: '#F1E4D4', ink: '#4A3426', soft: '#8C7566'
};
let chartRange = 7;

const cEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
// path for a rect with only the top corners rounded (data end), anchored at the baseline
function topRounded(x, y, w, h, r) {
  if (h <= 0) return '';
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * Stacked / single bar chart.
 * days: [Date], series: [{label, color, values:[num]}], fmt: v => string
 */
function barChart({ days, series, fmt = v => String(Math.round(v)), avgLabel = 'avg', unit = '' }) {
  const W = 340, H = 170, L = 30, R = 8, T = 22, B = 26;
  const pw = W - L - R, ph = H - T - B, n = days.length;
  const totals = days.map((_, i) => series.reduce((s, se) => s + (se.values[i] || 0), 0));
  const max = niceMax(Math.max(...totals) * 1.1);
  const slot = pw / n, bw = Math.max(5, Math.min(26, slot * 0.62));
  const y = v => T + ph - (v / max) * ph;
  const nonZero = totals.filter(v => v > 0);
  const avg = nonZero.length ? nonZero.reduce((a, b) => a + b, 0) / nonZero.length : 0;
  const best = totals.indexOf(Math.max(...totals));

  let g = '';
  for (let k = 0; k <= 2; k++) {
    const v = (max / 2) * k, yy = y(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="${CC.grid}" stroke-width="1" ${k ? 'stroke-dasharray="2 4"' : ''}/>
          <text x="${L - 6}" y="${yy + 3.5}" text-anchor="end" class="ax">${cEsc(fmt(v))}</text>`;
  }
  let bars = '', hits = '', labels = '';
  const every = n > 14 ? 5 : n > 7 ? 2 : 1;
  days.forEach((d, i) => {
    const cx = L + slot * i + slot / 2, x = cx - bw / 2;
    let acc = 0;
    const segs = series.map(se => ({ se, v: se.values[i] || 0 })).filter(s => s.v > 0);
    segs.forEach((s, j) => {
      const top = j === segs.length - 1;
      const y0 = y(acc), y1 = y(acc + s.v);
      const h = y0 - y1 - (j > 0 ? 2 : 0); // 2px surface gap between stacked segments
      bars += top ? `<path d="${topRounded(x, y1, bw, h, 4)}" fill="${s.se.color}"/>`
        : `<rect x="${x}" y="${y1}" width="${bw}" height="${h}" fill="${s.se.color}"/>`;
      acc += s.v;
    });
    if (!segs.length) bars += `<circle cx="${cx}" cy="${T + ph - 2}" r="2" fill="${CC.grid}"/>`;
    const tipRows = series.map(se => `${se.label}: ${fmt(se.values[i] || 0)}${unit}`).join('|');
    hits += `<rect x="${L + slot * i}" y="${T}" width="${slot}" height="${ph + B}" fill="transparent" data-tip="${cEsc(d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }))}|${cEsc(series.length > 1 ? tipRows + `|Total: ${fmt(totals[i])}${unit}` : tipRows)}"/>`;
    if (i % every === 0 || i === n - 1)
      labels += `<text x="${cx}" y="${H - 9}" text-anchor="middle" class="ax ${i === n - 1 ? 'today' : ''}">${cEsc(n > 7 ? d.getDate() : d.toLocaleDateString([], { weekday: 'narrow' }))}</text>`;
  });
  // selective direct labels: best day (with a star) and today's value
  const lab = (i, star) => {
    if (!totals[i]) return '';
    const cx = L + slot * i + slot / 2;
    return `<text x="${cx}" y="${y(totals[i]) - 6}" text-anchor="middle" class="val">${star ? '⭐ ' : ''}${cEsc(fmt(totals[i]))}</text>`;
  };
  let direct = lab(n - 1, false);
  if (best !== n - 1 && totals[best] > 0) direct += lab(best, true);
  const avgLine = avg ? `<line x1="${L}" x2="${W - R}" y1="${y(avg)}" y2="${y(avg)}" stroke="${CC.soft}" stroke-width="1.5" stroke-dasharray="5 4" opacity=".6"/>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" class="chart">${g}${bars}${avgLine}${direct}${labels}${hits}</svg>`;
}

/** Daily rhythm: one row per day, 24h across; sleep = bars, feed = dots, diaper = diamonds */
function rhythmChart(days, events) {
  const rowH = 30, L = 46, R = 8, T = 18, W = 340;
  const H = T + rowH * days.length + 14, pw = W - L - R;
  const xh = ms => L + (ms / 864e5) * pw;
  let g = '';
  [0, 6, 12, 18, 24].forEach(h => {
    const x = xh(h * 36e5);
    g += `<line x1="${x}" x2="${x}" y1="${T - 4}" y2="${H - 12}" stroke="${CC.grid}" stroke-dasharray="${h % 12 ? '2 4' : ''}"/>
          <text x="${x}" y="${T - 7}" text-anchor="middle" class="ax">${h === 0 || h === 24 ? '12a' : h === 12 ? '12p' : h < 12 ? h + 'a' : h - 12 + 'p'}</text>`;
  });
  // night shading 8p–6a
  let rows = '';
  const sleeps = events.filter(r => r.type === 'sleep').sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const intervals = []; let st = null;
  for (const r of sleeps) {
    if (r.data.choice === 'asleep') st = Date.parse(r.ts);
    else if (st != null) { intervals.push([st, Date.parse(r.ts)]); st = null; }
  }
  if (st != null) intervals.push([st, Date.now()]);
  days.forEach((d, i) => {
    const a = +d, b = a + 864e5, cy = T + rowH * i + rowH / 2;
    rows += `<rect x="${L}" y="${cy - 9}" width="${pw}" height="18" rx="9" fill="#FFF8EE"/>`;
    rows += `<text x="${L - 6}" y="${cy + 4}" text-anchor="end" class="ax">${cEsc(d.toLocaleDateString([], { weekday: 'short' }))} ${d.getDate()}</text>`;
    for (const [s, e] of intervals) {
      const s1 = Math.max(s, a), e1 = Math.min(e, b);
      if (e1 <= s1) continue;
      const x1 = xh(s1 - a), x2 = xh(e1 - a), w = Math.max(3, x2 - x1);
      rows += `<rect x="${x1}" y="${cy - 7}" width="${w}" height="14" rx="${Math.min(7, w / 2)}" fill="${CC.sleep}" opacity=".85" data-tip="Sleep|${cEsc(new Date(s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))} – ${cEsc(e === Date.now() ? 'now' : new Date(e).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}|${cEsc(durTxt(e - s))}"/>`;
    }
    for (const r of events) {
      const ts = Date.parse(r.ts); if (ts < a || ts >= b) continue;
      const x = xh(ts - a), tm = new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      const tip = `${cEsc(tm)}|${cEsc(typeof describe === 'function' ? describe(r) : r.type)}`;
      if (r.type === 'feed') rows += `<circle cx="${x}" cy="${cy - 5}" r="5" fill="${CC.feed}" stroke="#fff" stroke-width="2" data-tip="${tip}"/>`;
      if (r.type === 'diaper') rows += `<rect x="${x - 4}" y="${cy + 1}" width="8" height="8" rx="2" transform="rotate(45 ${x} ${cy + 5})" fill="${CC.diaper}" stroke="#fff" stroke-width="2" data-tip="${tip}"/>`;
    }
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="chart">${g}${rows}</svg>`;
}
function durTxt(ms) { const m = Math.round(ms / 6e4); return m < 60 ? m + 'm' : Math.floor(m / 60) + 'h ' + (m % 60 ? (m % 60) + 'm' : ''); }

/** Growth line: weight in lb over time */
function growthChart(points) {
  const W = 340, H = 170, L = 34, R = 14, T = 20, B = 26, pw = W - L - R, ph = H - T - B;
  const xs = points.map(p => p.t), ys = points.map(p => p.v);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const lo = Math.floor(Math.min(...ys) - 0.5), hi = Math.ceil(Math.max(...ys) + 0.5);
  const x = t => L + (x1 === x0 ? pw / 2 : ((t - x0) / (x1 - x0)) * pw), y = v => T + ph - ((v - lo) / (hi - lo)) * ph;
  let g = '';
  [lo, (lo + hi) / 2, hi].forEach((v, k) => g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${CC.grid}" ${k ? 'stroke-dasharray="2 4"' : ''}/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end" class="ax">${+v.toFixed(1)}</text>`);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)},${y(p.v)}`).join('');
  const dots = points.map((p, i) => `<circle cx="${x(p.t)}" cy="${y(p.v)}" r="5" fill="${CC.growth}" stroke="#fff" stroke-width="2" data-tip="${cEsc(new Date(p.t).toLocaleDateString([], { month: 'short', day: 'numeric' }))}|${cEsc(p.label)}"/>`).join('');
  const last = points[points.length - 1];
  const lbl = `<text x="${x(last.t)}" y="${y(last.v) - 10}" text-anchor="${points.length > 1 ? 'end' : 'middle'}" class="val">${cEsc(last.label)}</text>`;
  const xl = [points[0], last].filter((p, i, a) => i === 0 || p !== a[0]).map(p => `<text x="${x(p.t)}" y="${H - 9}" text-anchor="middle" class="ax">${cEsc(new Date(p.t).toLocaleDateString([], { month: 'short', day: 'numeric' }))}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart">${g}<path d="${path}" fill="none" stroke="${CC.growth}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${dots}${lbl}${xl}</svg>`;
}

const legend = items => `<div class="legend">${items.map(([c, l, shape]) => `<span><i class="${shape || ''}" style="background:${c}"></i>${cEsc(l)}</span>`).join('')}</div>`;
function avgOf(arr) { const nz = arr.filter(v => v > 0); return nz.length ? nz.reduce((a, b) => a + b, 0) / nz.length : 0; }
function chartCard(em, title, sub, body, leg = '') {
  return `<div class="card ccard"><div class="chead"><span class="cem">${em}</span><div><b>${cEsc(title)}</b>${sub ? `<span>${cEsc(sub)}</span>` : ''}</div></div>${leg}${body}</div>`;
}

function renderCharts(el) {
  const today = startOfDay(new Date());
  const days = Array.from({ length: chartRange }, (_, i) => addDays(today, i - chartRange + 1));
  const sums = days.map(d => summarize(d));
  const all = live();
  const anyIn = types => all.some(r => types.includes(r.type) && Date.parse(r.ts) >= +days[0]);
  const empty = (em, txt) => `<div class="cempty"><div style="width:64px;height:64px;margin:0 auto">${mascotSVG('happy', 'ce' + em.codePointAt(0), false)}</div>${cEsc(txt)}</div>`;
  const ml = v => String(Math.round(v)), hrs = v => (v >= 10 || v === 0 ? Math.round(v) : +v.toFixed(1)) + 'h';
  const totalTxt = (arr, f) => { const tot = arr.reduce((a, b) => a + b, 0); return f(tot); };

  let html = `<div class="filters" id="rangeChips">${[7, 14, 30].map(n => `<button data-range="${n}" class="${chartRange === n ? 'sel' : ''}">${n} days</button>`).join('')}</div>`;

  // feeds
  const feeds = sums.map(s => s.feeds);
  html += chartCard('🍼', 'Feeds per day', `about ${Math.round(avgOf(feeds))} a day · ${totalTxt(feeds, v => v)} in ${chartRange} days`,
    anyIn(['feed']) ? barChart({ days, series: [{ label: 'Feeds', color: CC.feed, values: feeds }] }) : empty('🍼', 'Log a feed to see this chart'));

  // milk
  const bm = sums.map(s => s.bmMl), fo = sums.map(s => s.fMl);
  html += chartCard('🥛', 'Bottle milk (ml)', `about ${ml(avgOf(bm.map((v, i) => v + fo[i])))} ml a day`,
    bm.some(Boolean) || fo.some(Boolean)
      ? barChart({ days, series: [{ label: 'Breast milk', color: CC.bm, values: bm }, { label: 'Formula', color: CC.formula, values: fo }], fmt: ml, unit: ' ml' })
      : empty('🥛', 'Log a bottle to see milk amounts'),
    legend([[CC.bm, 'Breast milk'], [CC.formula, 'Formula']]));

  // diapers
  const wet = sums.map(s => s.wet), dirty = sums.map(s => s.dirty);
  html += chartCard('🧷', 'Diapers per day', `about ${Math.round(avgOf(wet.map((v, i) => v + dirty[i])))} a day · ${totalTxt(wet, v => v)} wet · ${totalTxt(dirty, v => v)} dirty`,
    anyIn(['diaper']) ? barChart({ days, series: [{ label: 'Wet', color: CC.wet, values: wet }, { label: 'Dirty', color: CC.dirty, values: dirty }] }) : empty('🧷', 'Log a diaper to see this chart'),
    legend([[CC.wet, 'Wet'], [CC.dirty, 'Dirty']]));

  // sleep
  const sl = sums.map(s => s.sleepMs / 36e5);
  html += chartCard('😴', 'Sleep per day', `about ${hrs(avgOf(sl))} a day`,
    anyIn(['sleep']) ? barChart({ days, series: [{ label: 'Sleep', color: CC.sleep, values: sl }], fmt: hrs }) : empty('😴', 'Tap 😴 Sleep when he dozes off'));

  // rhythm (max 7 rows to stay readable)
  const rdays = days.slice(-Math.min(7, chartRange));
  html += chartCard('🌗', 'Daily rhythm', 'Feeds, diapers and sleep across each day',
    anyIn(['feed', 'diaper', 'sleep']) ? rhythmChart(rdays, all) : empty('🌗', 'Your day-by-day pattern appears here'),
    legend([[CC.feed, 'Feed', 'dot'], [CC.diaper, 'Diaper', 'dia'], [CC.sleep, 'Sleep', 'bar']]));

  // pumping
  if (all.some(r => r.type === 'pump')) {
    const pm = sums.map(s => s.pumpMl);
    html += chartCard('🫙', 'Pumped milk (ml)', `about ${ml(avgOf(pm))} ml a day · ${ml(pm.reduce((a, b) => a + b, 0))} ml in ${chartRange} days`,
      barChart({ days, series: [{ label: 'Pumped', color: CC.pump, values: pm }], fmt: ml, unit: ' ml' }));
  }

  // growth (all time)
  const gp = all.filter(r => r.type === 'growth' && (r.data.lb || r.data.oz)).map(r => ({ t: Date.parse(r.ts), v: (r.data.lb || 0) + (r.data.oz || 0) / 16, label: `${r.data.lb || 0} lb ${r.data.oz || 0} oz` })).sort((a, b) => a.t - b.t);
  html += chartCard('📏', 'Weight', 'All weigh-ins',
    gp.length ? growthChart(gp) : empty('📏', 'Log a weigh-in with 📏 Growth to start the curve'));

  html += `<p class="mini" style="text-align:center;margin:4px 0 18px">Dashed line = daily average · ⭐ = best day · tap any bar or dot for details</p>`;
  el.innerHTML = html;
}

// tooltip on tap
(function chartTips() {
  let tip;
  document.addEventListener('click', e => {
    const m = e.target.closest('[data-tip]');
    if (!m) { tip?.remove(); tip = null; return; }
    tip?.remove();
    const [head, ...rows] = m.getAttribute('data-tip').split('|');
    tip = document.createElement('div'); tip.className = 'ctip';
    const b = document.createElement('b'); b.textContent = head; tip.appendChild(b);
    rows.forEach(r => { const s = document.createElement('span'); s.textContent = r; tip.appendChild(s); });
    document.body.appendChild(tip);
    const r = m.getBoundingClientRect(), tw = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)) + 'px';
    tip.style.top = (r.top + scrollY - tip.offsetHeight - 8 < scrollY + 8 ? r.bottom + scrollY + 8 : r.top + scrollY - tip.offsetHeight - 8) + 'px';
  });
  window.addEventListener('scroll', () => { tip?.remove(); tip = null; }, { passive: true });
})();
