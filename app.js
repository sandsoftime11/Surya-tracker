/* Surya Tracker — tap-to-log baby tracker with offline storage + Supabase sync */
'use strict';

// ---------- helpers ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const t = iso => Date.parse(iso) || 0;
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };

// ---------- event types ----------
const TYPES = {
  feed: {
    label: 'Feed', em: '🍼', color: '#FFE1CC',
    choices: [
      { k: 'left', l: 'Left breast', em: '🤱' }, { k: 'right', l: 'Right breast', em: '🤱' },
      { k: 'both', l: 'Both sides', em: '💞' }, { k: 'bottle', l: 'Bottle', em: '🍼' }],
    fields: [
      { k: 'min', l: 'Minutes', t: 'num', step: 1, show: d => d.choice !== 'bottle' },
      { k: 'oz', l: 'Amount (oz)', t: 'num', step: 0.5, show: d => d.choice === 'bottle' },
      { k: 'milk', l: 'Milk', t: 'seg', opts: ['Breast milk', 'Formula'], show: d => d.choice === 'bottle' }]
  },
  diaper: {
    label: 'Diaper', em: '🧷', color: '#DCEEFF',
    choices: [{ k: 'wet', l: 'Wet', em: '💧' }, { k: 'dirty', l: 'Dirty', em: '💩' }, { k: 'both', l: 'Wet + dirty', em: '💧💩' }, { k: 'dry', l: 'Dry', em: '✨' }],
    fields: [{ k: 'rash', l: 'Rash?', t: 'seg', opts: ['No', 'A little', 'Yes'] }]
  },
  pump: {
    label: 'Pump', em: '🫙', color: '#FFD9E3',
    choices: [{ k: 'left', l: 'Left', em: '⬅️' }, { k: 'right', l: 'Right', em: '➡️' }, { k: 'both', l: 'Both', em: '↔️' }],
    fields: [{ k: 'oz', l: 'Amount (oz)', t: 'num', step: 0.5 }, { k: 'min', l: 'Minutes', t: 'num', step: 1 }]
  },
  sleep: {
    label: 'Sleep', em: '😴', color: '#E9E1FC',
    choices: [{ k: 'asleep', l: 'Fell asleep', em: '🌙' }, { k: 'woke', l: 'Woke up', em: '🌞' }],
    toggle: true, fields: []
  },
  bath: { label: 'Bath', em: '🛁', color: '#D3F2E3', fields: [] },
  meds: {
    label: 'Meds', em: '💊', color: '#FFF0B8',
    choices: [{ k: 'vitd', l: 'Vitamin D', em: '☀️' }, { k: 'gas', l: 'Gas drops', em: '🫧' }, { k: 'fever', l: 'Fever med', em: '🌡️' }, { k: 'other', l: 'Other', em: '💊' }],
    fields: [{ k: 'what', l: 'Medicine', t: 'text', show: d => d.choice === 'other' }, { k: 'dose', l: 'Dose', t: 'text' }]
  },
  tummy: { label: 'Tummy', em: '🐢', color: '#E2F5D0', fields: [{ k: 'min', l: 'Minutes', t: 'num', step: 1 }], ask: true },
  growth: {
    label: 'Growth', em: '📏', color: '#FFE8D6', ask: true,
    fields: [{ k: 'lb', l: 'Weight (lb)', t: 'num', step: 1 }, { k: 'oz', l: '+ oz', t: 'num', step: 0.5 },
      { k: 'len', l: 'Length (in)', t: 'num', step: 0.25 }, { k: 'head', l: 'Head (in)', t: 'num', step: 0.25 }]
  },
  appt: {
    label: 'Appt', long: 'Appointment', em: '🩺', color: '#F1EAFF', ask: true,
    fields: [{ k: 'title', l: 'What', t: 'text', ph: 'e.g. 1-month checkup' }, { k: 'where', l: 'Where / who', t: 'text', ph: 'Clinic, doctor…' }]
  },
  note: { label: 'Note', em: '📝', color: '#FFF', ask: true, fields: [] }
};
const ORDER = ['feed', 'diaper', 'pump', 'sleep', 'bath', 'meds', 'tummy', 'growth', 'appt', 'note'];
const choiceOf = r => (TYPES[r.type].choices || []).find(c => c.k === r.data?.choice);

// ---------- state ----------
let S = Object.assign({ name: '', baby: 'Surya', birth: '', url: '', key: '' }, LS.get('st_settings', {}));
let DB = LS.get('st_events', {});
let OUT = new Set(LS.get('st_outbox', []));
let CURSOR = LS.get('st_cursor', '1970-01-01T00:00:00Z');
let view = 'home', day = startOfDay(new Date()), filter = 'all';
let syncState = 'local', syncErr = '', lastSync = null, syncing = false, again = false;

const saveSettings = () => LS.set('st_settings', S);
const persist = () => { LS.set('st_events', DB); LS.set('st_outbox', [...OUT]); };
const live = () => Object.values(DB).filter(r => !r.deleted).sort((a, b) => t(b.ts) - t(a.ts));

function put(rec) {
  rec.updated_at = new Date().toISOString();
  DB[rec.id] = rec; OUT.add(rec.id); persist(); render(); sync();
}
function addEvent(type, data = {}, ts = new Date()) {
  const r = { id: uid(), type, ts: ts.toISOString(), data, note: '', by: S.name || '', deleted: false };
  put(r); react(type, data); return r;
}
function removeEvent(id) { const r = DB[id]; if (r) { r.deleted = true; put(r); } }

// ---------- time formatting ----------
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmtTime = d => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtDay = d => new Date(d).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
function dur(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return m + 'm';
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}
function ago(iso) {
  const ms = Date.now() - t(iso);
  if (ms < 0) { const d = Math.round(-ms / 86400000); return d >= 1 ? `in ${d} day${d > 1 ? 's' : ''}` : 'in ' + dur(-ms); }
  if (ms < 60000) return 'just now';
  if (ms < 86400000) return dur(ms) + ' ago';
  return fmtDay(iso);
}
function toLocalInput(d) {
  const x = new Date(d), p = n => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
}
function babyAge() {
  if (!S.birth) return '';
  const b = new Date(S.birth + 'T00:00:00'), days = Math.floor((startOfDay(new Date()) - b) / 86400000);
  if (days < 0) return '';
  if (days === 0) return 'born today 🎉';
  if (days < 7 * 8) { const w = Math.floor(days / 7), d = days % 7; return w ? `${w} wk${w > 1 ? 's' : ''}${d ? ` ${d} day${d > 1 ? 's' : ''}` : ''} old` : `${days} day${days > 1 ? 's' : ''} old`; }
  const mo = Math.floor(days / 30.44); return `${mo} months old`;
}

// ---------- descriptions ----------
function sleepLengthBefore(r) {
  // for a "woke" event, find the preceding "asleep"
  const prev = live().filter(x => x.type === 'sleep' && t(x.ts) < t(r.ts)).sort((a, b) => t(b.ts) - t(a.ts))[0];
  return prev && prev.data.choice === 'asleep' ? t(r.ts) - t(prev.ts) : null;
}
function describe(r) {
  const T = TYPES[r.type], d = r.data || {}, c = choiceOf(r);
  const bits = [];
  switch (r.type) {
    case 'feed':
      bits.push(c ? c.l : 'Feed');
      if (d.choice === 'bottle') { if (d.oz) bits.push(d.oz + ' oz'); if (d.milk) bits.push(d.milk.toLowerCase()); }
      else if (d.min) bits.push(d.min + ' min');
      break;
    case 'diaper': bits.push(c ? c.l : 'Diaper'); if (d.rash && d.rash !== 'No') bits.push('rash: ' + d.rash.toLowerCase()); break;
    case 'pump': bits.push('Pumped ' + (c ? c.l.toLowerCase() : '')); if (d.oz) bits.push(d.oz + ' oz'); if (d.min) bits.push(d.min + ' min'); break;
    case 'sleep': {
      bits.push(c ? c.l : 'Sleep');
      if (d.choice === 'woke') { const l = sleepLengthBefore(r); if (l) bits.push('slept ' + dur(l)); }
      break;
    }
    case 'meds': bits.push(d.choice === 'other' ? (d.what || 'Medicine') : (c ? c.l : 'Medicine')); if (d.dose) bits.push(d.dose); break;
    case 'tummy': bits.push('Tummy time'); if (d.min) bits.push(d.min + ' min'); break;
    case 'growth': {
      bits.push('Growth');
      if (d.lb || d.oz) bits.push(`${d.lb || 0} lb ${d.oz || 0} oz`);
      if (d.len) bits.push(d.len + ' in long'); if (d.head) bits.push('head ' + d.head + ' in');
      break;
    }
    case 'appt': bits.push(d.title || 'Appointment'); if (d.where) bits.push(d.where); break;
    case 'note': bits.push(r.note ? r.note.slice(0, 60) : 'Note'); break;
    default: bits.push(T.label);
  }
  return bits.join(' · ');
}

// ---------- mascot ----------
function isNight() { const h = new Date().getHours(); return h >= 20 || h < 6; }
function babyAsleep() { const s = live().find(r => r.type === 'sleep'); return s && s.data.choice === 'asleep'; }
let curMood = '';
function drawMascot(mood, force) {
  mood = mood || (babyAsleep() || isNight() ? 'sleepy' : 'happy');
  if (mood === curMood && !force) return;
  curMood = mood;
  const box = $('#mbox');
  box.querySelectorAll('svg').forEach(x => x.remove());
  box.insertAdjacentHTML('afterbegin', mascotSVG(mood, 'hdr', true));
}
let reactTimer;
function react(type, data) {
  const box = $('#mbox');
  drawMascot('wow');
  box.classList.remove('hop'); void box.offsetWidth; box.classList.add('hop');
  const f = document.createElement('div');
  f.className = 'floaty';
  f.textContent = type === 'diaper' && data?.choice === 'dirty' ? '💩' : type === 'sleep' && data?.choice === 'asleep' ? '💤' : ['💛', '✨', '🧡', '💕'][Math.floor(Math.random() * 4)];
  box.appendChild(f); setTimeout(() => f.remove(), 1300);
  clearTimeout(reactTimer); reactTimer = setTimeout(() => { reactTimer = null; drawMascot(); }, 1800);
  if (navigator.vibrate) navigator.vibrate(15);
}

// ---------- summaries ----------
function sleepMsInRange(a, b) {
  const ev = live().filter(r => r.type === 'sleep').sort((x, y) => t(x.ts) - t(y.ts));
  let total = 0, start = null;
  for (const r of ev) {
    if (r.data.choice === 'asleep') start = t(r.ts);
    else if (r.data.choice === 'woke' && start != null) { total += Math.max(0, Math.min(t(r.ts), b) - Math.max(start, a)); start = null; }
  }
  if (start != null) total += Math.max(0, Math.min(Date.now(), b) - Math.max(start, a));
  return total;
}
function summarize(dayStart) {
  const a = +dayStart, b = +addDays(dayStart, 1);
  const rs = live().filter(r => t(r.ts) >= a && t(r.ts) < b);
  const of = ty => rs.filter(r => r.type === ty);
  const feeds = of('feed'), diapers = of('diaper'), pumps = of('pump');
  const sum = (arr, k) => arr.reduce((s, r) => s + (num(r.data[k]) || 0), 0);
  return {
    rs,
    feeds: feeds.length,
    bottleOz: sum(feeds.filter(r => r.data.choice === 'bottle'), 'oz'),
    breastMin: sum(feeds.filter(r => r.data.choice !== 'bottle'), 'min'),
    wet: diapers.filter(r => r.data.choice === 'wet' || r.data.choice === 'both').length,
    dirty: diapers.filter(r => r.data.choice === 'dirty' || r.data.choice === 'both').length,
    diapers: diapers.length,
    pumpOz: sum(pumps, 'oz'), pumps: pumps.length,
    sleepMs: sleepMsInRange(a, b),
    baths: of('bath').length, meds: of('meds').length, tummyMin: sum(of('tummy'), 'min')
  };
}

// ---------- render ----------
function render() {
  $('#hello').textContent = `Hi ${S.baby || 'baby'} ☀️`;
  $('#age').textContent = babyAge();
  if (!reactTimer) drawMascot();
  if (view === 'home') renderHome(); else renderRecords();
  renderSync();
}

function tileSub(type) {
  const last = live().find(r => r.type === type && (type !== 'appt'));
  if (type === 'sleep') {
    if (!last) return 'tap when asleep';
    return last.data.choice === 'asleep' ? `asleep for<br>${dur(Date.now() - t(last.ts))}` : `awake for<br>${dur(Date.now() - t(last.ts))}`;
  }
  if (type === 'appt') {
    const nx = nextAppt(); return nx ? esc(fmtDay(nx.ts)) : 'add one';
  }
  if (!last) return '—';
  let extra = '';
  if (type === 'feed') { const c = choiceOf(last); extra = c ? '<br>' + esc(c.k === 'bottle' ? 'bottle' : c.l.replace(' breast', '').toLowerCase()) : ''; }
  if (type === 'diaper') { const c = choiceOf(last); extra = c ? '<br>' + esc(c.l.toLowerCase()) : ''; }
  return esc(ago(last.ts)) + extra;
}
function nextAppt() {
  return live().filter(r => r.type === 'appt' && t(r.ts) > Date.now() - 3600000).sort((a, b) => t(a.ts) - t(b.ts))[0];
}

function renderHome() {
  const s = summarize(startOfDay(new Date()));
  const chips = [
    `🍼 ${s.feeds} <small>feeds</small>`,
    s.bottleOz ? `🍼 ${+s.bottleOz.toFixed(1)} <small>oz bottle</small>` : '',
    `💧 ${s.wet} <small>wet</small>`, `💩 ${s.dirty} <small>dirty</small>`,
    `😴 ${dur(s.sleepMs)} <small>sleep</small>`,
    s.pumps ? `🫙 ${+s.pumpOz.toFixed(1)} <small>oz pumped</small>` : ''
  ].filter(Boolean);
  $('#strip').innerHTML = `<div class="chip"><small>Today</small></div>` + chips.map(c => `<div class="chip">${c}</div>`).join('');

  const nx = nextAppt();
  $('#apptCard').innerHTML = nx ? `
    <div class="card appt" data-id="${esc(nx.id)}">
      <div class="big">🩺</div>
      <div><b>${esc(nx.data.title || 'Appointment')}</b>
      <span>${esc(fmtDay(nx.ts))} · ${esc(fmtTime(nx.ts))}${nx.data.where ? ' · ' + esc(nx.data.where) : ''}</span></div>
    </div>` : '';

  const asleep = babyAsleep();
  $('#tiles').innerHTML = ORDER.map(k => {
    const T = TYPES[k];
    let em = T.em, lb = T.label;
    if (k === 'sleep' && asleep) { em = '🌞'; lb = 'Woke up'; }
    return `<button class="tile ${k === 'sleep' && asleep ? 'on' : ''}" data-type="${k}" style="background:${T.color}">
      <div class="em">${em}</div><div class="lb">${lb}</div><div class="ago">${tileSub(k)}</div></button>`;
  }).join('');

  const recent = live().filter(r => t(r.ts) <= Date.now() + 60000).slice(0, 6);
  $('#recent').innerHTML = recent.length ? recent.map(itemHTML).join('')
    : `<div class="empty">Nothing yet — tap a button above to log Surya's first moment 💛</div>`;
}

function itemHTML(r) {
  const T = TYPES[r.type], c = choiceOf(r);
  const em = c && ['diaper', 'sleep', 'meds'].includes(r.type) ? c.em : T.em;
  const sub = [r.by ? 'by ' + r.by : '', r.type !== 'note' && r.note ? r.note : ''].filter(Boolean).join(' · ');
  return `<div class="item" data-id="${esc(r.id)}">
    <div class="bub" style="background:${T.color === '#FFF' ? '#FFF3E0' : T.color}">${em}</div>
    <div class="t"><b>${esc(describe(r))}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>
    <div class="tm">${esc(fmtTime(r.ts))}<br><span style="font-weight:600;font-size:11px">${esc(ago(r.ts))}</span></div></div>`;
}

function renderRecords() {
  const today = startOfDay(new Date());
  const isToday = +day === +today;
  $('#dayLabel').innerHTML = `${esc(isToday ? 'Today' : +day === +addDays(today, -1) ? 'Yesterday' : fmtDay(day))}<small>${esc(day.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }))}</small>`;
  $('#nextDay').style.visibility = isToday ? 'hidden' : 'visible';

  const s = summarize(day);
  const cells = [
    [s.feeds, 'feeds'], [s.bottleOz ? +s.bottleOz.toFixed(1) + ' oz' : '–', 'bottle'], [s.breastMin ? s.breastMin + 'm' : '–', 'nursing'],
    [s.wet, 'wet diapers'], [s.dirty, 'dirty diapers'], [dur(s.sleepMs), 'sleep'],
    [s.pumpOz ? +s.pumpOz.toFixed(1) + ' oz' : (s.pumps || '–'), 'pumped'], [s.baths || '–', 'baths'], [s.tummyMin ? s.tummyMin + 'm' : '–', 'tummy time']
  ];
  $('#sum').innerHTML = cells.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');

  const kinds = ['all', ...ORDER.filter(k => k !== 'appt')];
  $('#filters').innerHTML = kinds.map(k => `<button data-f="${k}" class="${filter === k ? 'sel' : ''}">${k === 'all' ? 'All' : TYPES[k].em + ' ' + TYPES[k].label}</button>`).join('');

  const list = s.rs.filter(r => r.type !== 'appt' && (filter === 'all' || r.type === filter));
  $('#dayList').innerHTML = list.length ? list.map(itemHTML).join('') : `<div class="empty">No ${filter === 'all' ? '' : TYPES[filter].label.toLowerCase() + ' '}records this day</div>`;

  // week table
  let rows = '';
  for (let i = 6; i >= 0; i--) {
    const d = addDays(day, -i), w = summarize(d);
    rows += `<tr class="${i === 0 ? 'cur' : ''}" data-day="${+d}"><td>${esc(d.toLocaleDateString([], { weekday: 'short', day: 'numeric' }))}</td>
      <td>${w.feeds}</td><td>${w.bottleOz ? +w.bottleOz.toFixed(1) : '–'}</td><td>${w.wet}</td><td>${w.dirty}</td><td>${w.sleepMs ? dur(w.sleepMs) : '–'}</td><td>${w.pumpOz ? +w.pumpOz.toFixed(1) : '–'}</td></tr>`;
  }
  $('#week').innerHTML = `<table class="week"><tr><th></th><th>🍼</th><th>oz</th><th>💧</th><th>💩</th><th>😴</th><th>🫙oz</th></tr>${rows}</table>`;

  const ap = live().filter(r => r.type === 'appt').sort((a, b) => t(a.ts) - t(b.ts));
  const up = ap.filter(r => t(r.ts) > Date.now() - 3600000), past = ap.filter(r => t(r.ts) <= Date.now() - 3600000).reverse().slice(0, 5);
  $('#apptList').innerHTML = (up.length || past.length)
    ? (up.length ? up.map(r => itemHTML(r).replace(esc(fmtTime(r.ts)) + '<br>', esc(fmtDay(r.ts)) + '<br>')).join('') : '<div class="empty">No upcoming appointments</div>')
      + (past.length ? `<div class="mini" style="margin:10px 0 0 2px">Past</div>` + past.map(itemHTML).join('') : '')
    : `<div class="empty">No appointments yet — add one with the 🩺 button</div>`;
}

function renderSync() {
  const el = $('#sync');
  el.className = 'sync ' + syncState;
  const txt = { local: 'Saved on this phone only', ok: 'Synced' + (lastSync ? ' ' + fmtTime(lastSync) : ''), busy: 'Syncing…', off: 'Offline — will sync later', err: 'Sync problem — tap ⚙️' }[syncState];
  el.querySelector('span').textContent = txt + (OUT.size && syncState !== 'busy' && syncState !== 'local' ? ` (${OUT.size} waiting)` : '');
}

// ---------- sheets ----------
function openSheet(html, onMount) {
  $('#sheet').innerHTML = '<div class="grab"></div>' + html;
  $('#scrim').classList.add('show');
  onMount && onMount($('#sheet'));
}
function closeSheet() { $('#scrim').classList.remove('show'); $('#sheet').innerHTML = ''; }
$('#scrim').addEventListener('click', e => { if (e.target.id === 'scrim') closeSheet(); });

function tapType(type) {
  const T = TYPES[type];
  if (type === 'sleep') { addEvent('sleep', { choice: babyAsleep() ? 'woke' : 'asleep' }); toastFor(lastAdded()); return; }
  if (T.ask) { editSheet({ id: uid(), type, ts: new Date().toISOString(), data: {}, note: '', by: S.name, deleted: false, _new: true }); return; }
  if (!T.choices) { addEvent(type, {}); toastFor(lastAdded()); return; }

  let suggest = null, hint = '';
  if (type === 'feed') {
    const lastBreast = live().find(r => r.type === 'feed' && (r.data.choice === 'left' || r.data.choice === 'right'));
    if (lastBreast) { suggest = lastBreast.data.choice === 'left' ? 'right' : 'left'; hint = `Last side was ${lastBreast.data.choice} (${ago(lastBreast.ts)}) — try ${suggest} 💡`; }
  }
  if (type === 'pump') { const lp = live().find(r => r.type === 'pump'); if (lp) hint = `Last pumped ${ago(lp.ts)}`; }
  openSheet(`<h2>${T.em} ${esc(T.long || T.label)}</h2>
    <p class="hint">${esc(hint || 'One tap logs it right now. You can add details after.')}</p>
    <div class="choices">${T.choices.map(c => `<button class="choice ${c.k === suggest ? 'suggest' : ''}" data-c="${c.k}" style="background:${T.color}">
      <span class="em">${c.em}</span>${esc(c.l)}</button>`).join('')}</div>
    <button class="pill" id="moreBtn" style="width:100%">✏️ Log with details / different time</button>`, sh => {
    sh.querySelectorAll('.choice').forEach(b => b.onclick = () => { closeSheet(); addEvent(type, { choice: b.dataset.c }); toastFor(lastAdded()); });
    sh.querySelector('#moreBtn').onclick = () => editSheet({ id: uid(), type, ts: new Date().toISOString(), data: { choice: suggest || T.choices[0].k }, note: '', by: S.name, deleted: false, _new: true });
  });
}
let _last = null;
const lastAdded = () => _last;
const _addEvent = addEvent;
addEvent = function (type, data, ts) { _last = _addEvent(type, data, ts); return _last; };

function editSheet(rec) {
  const T = TYPES[rec.type];
  const d = JSON.parse(JSON.stringify(rec.data || {}));
  const isNew = !!rec._new;
  const draw = () => {
    const fieldsHTML = (T.fields || []).filter(f => !f.show || f.show(d)).map(f => {
      if (f.t === 'num') return `<div class="field"><label>${esc(f.l)}</label><div class="stepper">
          <button data-step="-${f.step}" data-k="${f.k}">−</button>
          <input inputmode="decimal" data-k="${f.k}" value="${esc(d[f.k] ?? '')}" placeholder="0">
          <button data-step="${f.step}" data-k="${f.k}">+</button></div></div>`;
      if (f.t === 'seg') return `<div class="field"><label>${esc(f.l)}</label><div class="seg">${f.opts.map(o => `<button data-seg="${f.k}" data-v="${esc(o)}" class="${d[f.k] === o ? 'sel' : ''}">${esc(o)}</button>`).join('')}</div></div>`;
      return `<div class="field"><label>${esc(f.l)}</label><input data-k="${f.k}" value="${esc(d[f.k] ?? '')}" placeholder="${esc(f.ph || '')}"></div>`;
    }).join('');
    openSheet(`<h2>${T.em} ${esc(isNew ? (T.long || T.label) : describe({ ...rec, data: d }))}</h2>
      ${!isNew ? `<p class="hint">Logged ${esc(ago(rec.ts))}${rec.by ? ' by ' + esc(rec.by) : ''}</p>` : ''}
      ${T.choices ? `<div class="field"><label>Type</label><div class="seg">${T.choices.map(c => `<button data-choice="${c.k}" class="${d.choice === c.k ? 'sel' : ''}">${c.em} ${esc(c.l)}</button>`).join('')}</div></div>` : ''}
      ${fieldsHTML}
      <div class="field"><label>${rec.type === 'appt' ? 'Date & time' : 'When'}</label><input type="datetime-local" id="whenIn" value="${toLocalInput(rec.ts)}"></div>
      <div class="field"><label>${rec.type === 'note' ? 'Note' : 'Note (optional)'}</label><textarea id="noteIn" rows="${rec.type === 'note' ? 4 : 2}" placeholder="${rec.type === 'note' ? 'First smile today!' : ''}">${esc(rec.note || '')}</textarea></div>
      <div class="btnrow" style="margin-top:14px">
        <button class="pill pri" id="saveBtn" style="flex:1">${isNew ? 'Save' : 'Save changes'}</button>
        ${!isNew ? '<button class="pill danger" id="delBtn">Delete</button>' : ''}
        <button class="pill" id="cancelBtn">Cancel</button>
      </div>`, sh => {
      const grabInputs = () => {
        sh.querySelectorAll('input[data-k]').forEach(i => { d[i.dataset.k] = i.value.trim(); });
        rec.ts = new Date(sh.querySelector('#whenIn').value || Date.now()).toISOString();
        rec.note = sh.querySelector('#noteIn').value.trim();
      };
      sh.querySelectorAll('[data-choice]').forEach(b => b.onclick = () => { grabInputs(); d.choice = b.dataset.choice; draw(); });
      sh.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => { grabInputs(); d[b.dataset.seg] = d[b.dataset.seg] === b.dataset.v ? '' : b.dataset.v; draw(); });
      sh.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
        const inp = sh.querySelector(`input[data-k="${b.dataset.k}"]`);
        const v = Math.max(0, (num(inp.value) || 0) + parseFloat(b.dataset.step));
        inp.value = +v.toFixed(2);
      });
      sh.querySelector('#cancelBtn').onclick = closeSheet;
      sh.querySelector('#saveBtn').onclick = () => {
        grabInputs();
        Object.keys(d).forEach(k => { if (d[k] === '' || d[k] == null) delete d[k]; });
        ['oz', 'min', 'lb', 'len', 'head'].forEach(k => { if (d[k] != null && num(d[k]) != null) d[k] = num(d[k]); });
        rec.data = d;
        const wasNew = rec._new; delete rec._new;
        if (wasNew) rec.by = S.name || '';
        put(rec); closeSheet();
        if (wasNew) { react(rec.type, d); toast(`${T.em} Saved!`); }
      };
      const del = sh.querySelector('#delBtn');
      if (del) del.onclick = () => {
        if (del.dataset.sure) { removeEvent(rec.id); closeSheet(); toast('Deleted', [['Undo', () => { const r = DB[rec.id]; r.deleted = false; put(r); }]]); }
        else { del.dataset.sure = 1; del.textContent = 'Tap again to delete'; }
      };
    });
  };
  draw();
}

// ---------- toast ----------
let toastTimer;
function toast(msg, actions = []) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>` + actions.map((a, i) => `<button data-i="${i}">${esc(a[0])}</button>`).join('');
  el.querySelectorAll('button').forEach(b => b.onclick = () => { hideToast(); actions[+b.dataset.i][1](); });
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 5000);
}
const hideToast = () => $('#toast').classList.remove('show');
function toastFor(r) {
  if (!r) return;
  toast(`${TYPES[r.type].em} ${describe(r)} · ${fmtTime(r.ts)}`, [
    ['Details', () => editSheet(DB[r.id])],
    ['Undo', () => { removeEvent(r.id); toast('Undone'); }]]);
}

// ---------- settings ----------
function knownNames() {
  const n = new Set(Object.values(DB).map(r => r.by).filter(Boolean));
  if (S.name) n.add(S.name);
  return [...n].slice(0, 4);
}
const SQL = `create table if not exists public.events (
  id text primary key,
  type text not null,
  ts timestamptz not null,
  data jsonb default '{}'::jsonb,
  note text default '',
  by_name text default '',
  deleted boolean default false,
  updated_at timestamptz,
  synced_at timestamptz default now()
);
create index if not exists events_synced_idx on public.events (synced_at);
create or replace function public.touch_synced() returns trigger
language plpgsql as $$ begin new.synced_at = now(); return new; end $$;
drop trigger if exists events_touch on public.events;
create trigger events_touch before insert or update on public.events
for each row execute function public.touch_synced();
alter table public.events enable row level security;
drop policy if exists "family app" on public.events;
create policy "family app" on public.events for all to anon using (true) with check (true);
grant select, insert, update on public.events to anon;`;

function settingsSheet() {
  const link = S.url && S.key ? setupLink() : '';
  openSheet(`<h2>⚙️ Settings</h2>
    <div class="field"><label>Who's using this phone?</label>
      <div class="seg" id="nameSeg">${knownNames().map(n => `<button data-n="${esc(n)}" class="${S.name === n ? 'sel' : ''}">${esc(n)}</button>`).join('')}</div>
      <input id="nameIn" style="margin-top:8px" placeholder="or type a new name (grandma, nanny…)" value=""></div>
    <div class="row2">
      <div class="field"><label>Baby's name</label><input id="babyIn" value="${esc(S.baby)}"></div>
      <div class="field"><label>Birthday</label><input type="date" id="birthIn" value="${esc(S.birth)}"></div>
    </div>

    <div class="card" style="margin-top:14px">
      <h3>☁️ Sync between phones</h3>
      <p class="mini">Status: <b>${esc({ local: 'not set up — saved on this phone only', ok: 'working', busy: 'syncing', off: 'offline', err: 'error' }[syncState])}</b>${syncErr && syncState === 'err' ? '<br>' + esc(syncErr.slice(0, 160)) : ''}</p>
      <div class="field"><label>Supabase project URL</label><input id="urlIn" placeholder="https://xxxx.supabase.co" value="${esc(S.url)}" autocapitalize="off" autocorrect="off"></div>
      <div class="field"><label>Supabase anon / publishable key</label><input id="keyIn" placeholder="eyJ… or sb_publishable_…" value="${esc(S.key)}" autocapitalize="off" autocorrect="off"></div>
      <div class="btnrow">
        ${link ? '<button class="pill pri" id="shareBtn">💌 Send setup link to partner</button>' : ''}
        <button class="pill" id="syncBtn">🔄 Sync now</button>
        <button class="pill" id="sqlBtn">Show setup SQL</button>
      </div>
      <pre class="sql hidden" id="sqlBox">${esc(SQL)}</pre>
      <p class="mini" style="margin-top:10px">The setup link carries the sync key, so only send it to family.</p>
    </div>

    <div class="btnrow" style="margin-top:6px">
      <button class="pill pri" id="saveSet" style="flex:1">Save</button>
      <button class="pill" id="closeSet">Close</button>
    </div>
    <p class="mini" style="text-align:center;margin-top:14px">Surya Tracker · ${Object.keys(DB).length} records on this phone</p>`, sh => {
    sh.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { sh.querySelectorAll('[data-n]').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); sh.querySelector('#nameIn').value = ''; });
    sh.querySelector('#sqlBtn').onclick = () => sh.querySelector('#sqlBox').classList.toggle('hidden');
    const apply = () => {
      const sel = sh.querySelector('[data-n].sel');
      S.name = sh.querySelector('#nameIn').value.trim() || (sel ? sel.dataset.n : S.name);
      S.baby = sh.querySelector('#babyIn').value.trim() || 'Surya';
      S.birth = sh.querySelector('#birthIn').value;
      const nu = sh.querySelector('#urlIn').value.trim().replace(/\/+$/, ''), nk = sh.querySelector('#keyIn').value.trim();
      if (nu !== S.url || nk !== S.key) { CURSOR = '1970-01-01T00:00:00Z'; LS.set('st_cursor', CURSOR); Object.keys(DB).forEach(id => OUT.add(id)); persist(); }
      S.url = nu; S.key = nk; saveSettings();
    };
    sh.querySelector('#syncBtn').onclick = () => { apply(); sync(); toast('Syncing…'); };
    sh.querySelector('#saveSet').onclick = () => { apply(); closeSheet(); render(); sync(); toast('Saved ✨'); };
    sh.querySelector('#closeSet').onclick = closeSheet;
    const share = sh.querySelector('#shareBtn');
    if (share) share.onclick = async () => {
      const url = setupLink();
      const text = `Here's the Surya Tracker ☀️ Open this link in Safari, then Share → Add to Home Screen:\n${url}`;
      try { if (navigator.share) { await navigator.share({ title: 'Surya Tracker', text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(url); toast('Link copied — paste it to your partner 💌'); } catch { prompt('Copy this link:', url); }
    };
  });
}
function setupLink() {
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ u: S.url, k: S.key, b: S.baby, d: S.birth }))));
  return location.origin + location.pathname + '#setup=' + payload;
}
function readSetupLink() {
  const m = location.hash.match(/setup=([^&]+)/);
  if (!m) return false;
  try {
    const p = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    if (p.u && p.k) { S.url = p.u; S.key = p.k; }
    if (p.b) S.baby = p.b; if (p.d) S.birth = p.d;
    saveSettings(); CURSOR = '1970-01-01T00:00:00Z'; LS.set('st_cursor', CURSOR);
  } catch (e) { console.warn('bad setup link', e); }
  history.replaceState(null, '', location.pathname);
  return true;
}
function welcomeSheet() {
  openSheet(`<div style="width:130px;height:130px;margin:0 auto">${mascotSVG('happy', 'welcome', true)}</div>
    <h2 style="justify-content:center">Welcome to Surya Tracker</h2>
    <p class="hint" style="text-align:center">Who's using this phone? Every log shows who added it.</p>
    ${knownNames().length ? `<div class="choices">${knownNames().map((n, i) => `<button class="choice" data-n="${esc(n)}" style="background:${i % 2 ? '#FFD9E3' : '#DCEEFF'}"><span class="em">${i % 2 ? '👩' : '👨'}</span>${esc(n)}</button>`).join('')}</div>` : ''}
    <div class="field"><input id="otherName" placeholder="Your name (e.g. Mom, Dad)"></div>
    <button class="pill pri" id="goBtn" style="width:100%">Let's go ☀️</button>`, sh => {
    const done = n => { S.name = n; saveSettings(); closeSheet(); render(); };
    sh.querySelectorAll('[data-n]').forEach(b => b.onclick = () => done(b.dataset.n));
    sh.querySelector('#goBtn').onclick = () => done(sh.querySelector('#otherName').value.trim() || 'Parent');
  });
}

// ---------- sync (Supabase REST) ----------
function headers() {
  const h = { apikey: S.key, 'Content-Type': 'application/json' };
  if (S.key.startsWith('eyJ')) h.Authorization = 'Bearer ' + S.key;
  return h;
}
async function sync() {
  if (!S.url || !S.key) { syncState = 'local'; renderSync(); return; }
  if (syncing) { again = true; return; }
  if (!navigator.onLine) { syncState = 'off'; renderSync(); return; }
  syncing = true; syncState = 'busy'; renderSync();
  try {
    const base = S.url.replace(/\/+$/, '') + '/rest/v1/events';
    const ids = [...OUT];
    if (ids.length) {
      const rows = ids.map(id => DB[id]).filter(Boolean).map(r => ({
        id: r.id, type: r.type, ts: r.ts, data: r.data || {}, note: r.note || '', by_name: r.by || '', deleted: !!r.deleted, updated_at: r.updated_at
      }));
      for (let i = 0; i < rows.length; i += 200) {
        const res = await fetch(base + '?on_conflict=id', {
          method: 'POST', headers: { ...headers(), Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 200))
        });
        if (!res.ok) throw new Error(`Upload failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
      }
      ids.forEach(id => OUT.delete(id)); persist();
    }
    const since = new Date(t(CURSOR) - 120000).toISOString();
    const res = await fetch(`${base}?select=*&synced_at=gt.${encodeURIComponent(since)}&order=synced_at.asc&limit=10000`, { headers: headers() });
    if (!res.ok) throw new Error(`Download failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
    const rows = await res.json();
    for (const row of rows) {
      if (t(row.synced_at) > t(CURSOR)) CURSOR = row.synced_at;
      if (OUT.has(row.id)) continue;
      const loc = DB[row.id];
      if (loc && t(loc.updated_at) > t(row.updated_at)) continue;
      DB[row.id] = { id: row.id, type: row.type, ts: row.ts, data: row.data || {}, note: row.note || '', by: row.by_name || '', deleted: !!row.deleted, updated_at: row.updated_at };
    }
    LS.set('st_cursor', CURSOR); persist();
    syncState = 'ok'; syncErr = ''; lastSync = new Date();
  } catch (e) {
    console.warn(e); syncState = navigator.onLine ? 'err' : 'off'; syncErr = String(e.message || e);
  }
  syncing = false;
  if (!$('#scrim').classList.contains('show')) render(); else renderSync();
  if (again) { again = false; sync(); }
}

// ---------- CSV export ----------
function exportCSV() {
  const rows = live().slice().sort((a, b) => t(a.ts) - t(b.ts));
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const head = ['date', 'time', 'type', 'details', 'oz', 'minutes', 'note', 'logged_by'];
  const lines = [head.join(',')].concat(rows.map(r => {
    const d = new Date(r.ts);
    return [d.toLocaleDateString('en-CA'), fmtTime(d), TYPES[r.type]?.long || TYPES[r.type]?.label || r.type, describe(r), r.data.oz ?? '', r.data.min ?? '', r.note, r.by].map(q).join(',');
  }));
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const name = `surya-records-${new Date().toLocaleDateString('en-CA')}.csv`;
  const file = new File([blob], name, { type: 'text/csv' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: 'Surya records' }).catch(() => { }); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- wiring ----------
function setView(v) {
  view = v;
  $('#home').classList.toggle('hidden', v !== 'home');
  $('#records').classList.toggle('hidden', v !== 'records');
  $('#tabHome').classList.toggle('sel', v === 'home');
  $('#tabRec').classList.toggle('sel', v === 'records');
  window.scrollTo(0, 0); render();
}
$('#tabHome').onclick = () => setView('home');
$('#tabRec').onclick = () => { day = startOfDay(new Date()); setView('records'); };
$('#gear').onclick = settingsSheet;
$('#prevDay').onclick = () => { day = addDays(day, -1); render(); };
$('#nextDay').onclick = () => { day = addDays(day, 1); render(); };
$('#exportBtn').onclick = exportCSV;
$('#sync').onclick = () => (syncState === 'err' || syncState === 'local') ? settingsSheet() : sync();
document.addEventListener('click', e => {
  const tile = e.target.closest('.tile'); if (tile) return tapType(tile.dataset.type);
  const it = e.target.closest('[data-id]'); if (it && DB[it.dataset.id]) return editSheet(DB[it.dataset.id]);
  const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; render(); return; }
  const wd = e.target.closest('tr[data-day]'); if (wd) { day = new Date(+wd.dataset.day); render(); }
});
window.addEventListener('online', sync);
window.addEventListener('offline', () => { syncState = S.url ? 'off' : 'local'; renderSync(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); render(); } });
setInterval(() => { if (!document.hidden) sync(); }, 30000);
setInterval(() => { if (!document.hidden && !$('#scrim').classList.contains('show')) render(); }, 60000);

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });

// ---------- boot ----------
readSetupLink();
drawMascot();
render();
sync();
if (!S.name) welcomeSheet();
