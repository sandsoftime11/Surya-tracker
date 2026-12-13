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
      { k: 'milk', l: "What's in the bottle", t: 'seg', opts: ['Breast milk', 'Formula', 'Mix'], keep: true, show: d => d.choice === 'bottle' },
      { k: 'ml_bm', l: 'Breast milk (ml)', t: 'num', step: 5, show: d => d.choice === 'bottle' && d.milk !== 'Formula' },
      { k: 'ml_f', l: 'Formula (ml)', t: 'num', step: 5, show: d => d.choice === 'bottle' && d.milk !== 'Breast milk' }]
  },
  diaper: {
    label: 'Diaper', em: '🧷', color: '#DCEEFF',
    choices: [{ k: 'wet', l: 'Wet', em: '💧' }, { k: 'dirty', l: 'Dirty', em: '💩' }, { k: 'both', l: 'Wet + dirty', em: '💧💩' }, { k: 'dry', l: 'Dry', em: '✨' }],
    fields: [{ k: 'rash', l: 'Rash?', t: 'seg', opts: ['No', 'A little', 'Yes'] }]
  },
  pump: {
    label: 'Pump', em: '🫙', color: '#FFD9E3',
    choices: [{ k: 'left', l: 'Left', em: '⬅️' }, { k: 'right', l: 'Right', em: '➡️' }, { k: 'both', l: 'Both', em: '↔️' }],
    fields: [{ k: 'ml', l: 'Amount (ml)', t: 'num', step: 5 }, { k: 'min', l: 'Minutes', t: 'num', step: 1 }]
  },
  sleep: {
    label: 'Sleep', em: '😴', color: '#E9E1FC',
    choices: [{ k: 'asleep', l: 'Fell asleep', em: '🌙' }, { k: 'woke', l: 'Woke up', em: '🌞' }],
    toggle: true, fields: []
  },
  bath: { label: 'Bath', em: '🛁', color: '#D3F2E3', fields: [] },
  meds: {
    label: 'Meds', em: '💊', color: '#FFF0B8',
    choices: [{ k: 'am', l: 'Morning med', em: '🌅' }, { k: 'pm', l: 'Evening vitamin', em: '🌙' }, { k: 'fever', l: 'Fever med', em: '🌡️' }, { k: 'other', l: 'Other', em: '💊' }],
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
    fields: [{ k: 'title', l: 'What', t: 'text', ph: 'e.g. 1-month checkup' }, { k: 'where', l: 'Where / who', t: 'text', ph: 'Clinic, doctor…' },
      { k: 'status', l: 'Status', t: 'seg', opts: ['Booked', 'To be booked'], keep: true }]
  },
  note: { label: 'Note', em: '📝', color: '#FFF', ask: true, fields: [] }
};
const ORDER = ['feed', 'diaper', 'pump', 'sleep', 'bath', 'meds', 'tummy', 'growth', 'appt', 'note'];
const choiceOf = r => (TYPES[r.type].choices || []).find(c => c.k === r.data?.choice);

// ---------- state ----------
const REM_DEFAULT = {
  feed: { on: true, every: 2.5 }, bath: { on: true, every: 2 },
  am: { on: true, at: '09:00' }, pm: { on: true, at: '19:00' },
  pump: { on: false, every: 3 }, diaper: { on: false, every: 3 }, appt: { on: true }
};
let S = Object.assign({ name: '', baby: 'Surya', birth: '', url: '', key: '', medAm: 'Morning med', medPm: 'Evening vitamin' }, LS.get('st_settings', {}));
S.rem = Object.assign({}, REM_DEFAULT, S.rem || {});
function applyMedNames() { TYPES.meds.choices[0].l = S.medAm || 'Morning med'; TYPES.meds.choices[1].l = S.medPm || 'Evening vitamin'; }
let DB = LS.get('st_events', {});
let OUT = new Set(LS.get('st_outbox', []));
let CURSOR = LS.get('st_cursor', '1970-01-01T00:00:00Z');
let view = 'home', day = startOfDay(new Date()), filter = 'all', recView = 'day';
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
      if (d.choice === 'bottle') {
        const parts = [];
        if (d.ml_bm) parts.push(d.ml_bm + ' ml breast milk');
        if (d.ml_f) parts.push(d.ml_f + ' ml formula');
        if (parts.length) bits.push(parts.join(' + ')); else if (d.milk) bits.push(d.milk.toLowerCase());
      }
      else if (d.min) bits.push(d.min + ' min');
      break;
    case 'diaper': bits.push(c ? c.l : 'Diaper'); if (d.rash && d.rash !== 'No') bits.push('rash: ' + d.rash.toLowerCase()); break;
    case 'pump': bits.push('Pumped ' + (c ? c.l.toLowerCase() : '')); if (d.ml) bits.push(d.ml + ' ml'); if (d.min) bits.push(d.min + ' min'); break;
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
    case 'appt': bits.push((d.status === 'To be booked' ? 'To book: ' : '') + (d.title || 'Appointment')); if (d.where) bits.push(d.where); break;
    case 'note': bits.push(r.note ? r.note.slice(0, 60) : 'Note'); break;
    default: bits.push(T.label);
  }
  return bits.join(' · ');
}

// ---------- mascot ----------
function isNight() { const h = new Date().getHours(); return h >= 20 || h < 6; }
function babyAsleep() { const s = live().find(r => r.type === 'sleep' && t(r.ts) <= Date.now() + 60000); return !!(s && s.data.choice === 'asleep'); }
let curMood = '', curHat = '', cheeks = 0.5, tempMood = null, tempTimer = null, partyUntil = 0;
function stateMood() {
  if (babyAsleep()) return 'asleep';
  const rs = typeof reminders === 'function' ? reminders() : [];
  if (rs.some(r => r.key === 'feed' && r.state === 'over')) return 'hungry';
  const ld = live().find(r => r.type === 'diaper' && t(r.ts) <= Date.now() + 60000);
  const dh = S.rem?.diaper?.on ? +S.rem.diaper.every || 3 : 3;
  if (ld && Date.now() - t(ld.ts) > dh * H) return 'stinky';
  return isNight() ? 'sleepy' : 'happy';
}
function hatNow() {
  if (Date.now() < partyUntil || todayDateMilestone()) return 'party';
  return babyAsleep() ? 'night' : '';
}
function drawMascot(mood, force) {
  const base = stateMood();
  mood = mood || tempMood || base;
  const hat = mood === 'asleep' || (base === 'asleep' && mood !== 'dizzy') ? (hatNow() === 'party' ? 'party' : 'night') : hatNow();
  document.body.classList.toggle('sleepmode', base === 'asleep');
  if (mood === curMood && hat === curHat && !force) return;
  const prevBase = curMood;
  curMood = mood; curHat = hat;
  const box = $('#mbox');
  box.querySelectorAll('svg').forEach(x => x.remove());
  box.insertAdjacentHTML('afterbegin', mascotSVG(mood, 'hdr', true, { cheeks, hat }));
  box.classList.toggle('wobble', mood === 'dizzy');
  if (!tempMood && mood !== prevBase) {
    if (mood === 'hungry') say(`I'm hungry! 🍼`, 3500);
    if (mood === 'stinky') say('Pee-yoo! Change me 🧷', 3500);
  }
}
function setTemp(mood, ms) {
  tempMood = mood; drawMascot(mood);
  clearTimeout(tempTimer); tempTimer = setTimeout(() => { tempMood = null; drawMascot(); }, ms);
}
function say(text, ms = 2200) {
  const box = $('#mbox');
  box.querySelectorAll('.bubble').forEach(b => b.remove());
  const b = document.createElement('div'); b.className = 'bubble'; b.textContent = text; box.appendChild(b);
  setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 320); }, ms);
}
function floaty(ch, dx = 0) {
  const f = document.createElement('div'); f.className = 'floaty'; f.textContent = ch;
  f.style.left = `calc(50% + ${dx}px)`;
  $('#mbox').appendChild(f); setTimeout(() => f.remove(), 1300);
}
function setCheeks(v) {
  cheeks = Math.max(0.5, Math.min(1, v));
  $('#mbox').querySelectorAll('.cheek').forEach(c => {
    c.setAttribute('rx', 9 + cheeks * 3); c.setAttribute('ry', 5.8 + cheeks * 2); c.setAttribute('opacity', 0.25 + cheeks * 0.6);
  });
}
setInterval(() => { if (cheeks > 0.5) setCheeks(cheeks - 0.06); }, 1500);

const REACT = {
  bath: ['so fresh! 🫧', ['🫧', '🫧', '🦆']], diaper: ['aaah, fresh ✨', ['✨', '💫']], feed: ['yum yum! 🥛', ['🥛', '💛']],
  pump: ['liquid gold! 🌟', ['🌟', '💛']], meds: ['all done! 💊', ['⭐']], tummy: ['look, I\'m strong! 💪', ['💪', '🐢']],
  growth: ['I\'m getting big! 📏', ['🌱']], appt: ['noted! 🩺', ['📌']], note: ['aww 📝', ['💕']]
};
function react(type, data) {
  const box = $('#mbox');
  let [line, fl] = REACT[type] || ['yay! 💛', ['💛']];
  if (type === 'diaper' && (data?.choice === 'dirty' || data?.choice === 'both')) { line = 'phew! all clean ✨'; fl = ['💩', '✨']; }
  if (type === 'sleep') { line = data?.choice === 'asleep' ? 'nite nite 🌙' : 'good morning! ☀️'; fl = data?.choice === 'asleep' ? ['💤', '🌙'] : ['🌞', '✨']; }
  if (type === 'feed' && data?.choice !== 'bottle') { line = 'mmm, milk! 🤱'; }
  setTemp(type === 'sleep' && data?.choice === 'asleep' ? 'asleep' : 'wow', 1800);
  box.classList.remove('hop'); void box.offsetWidth; box.classList.add('hop');
  fl.forEach((c, i) => setTimeout(() => floaty(c, (i - (fl.length - 1) / 2) * 26), i * 160));
  say(line, 1900);
  if (navigator.vibrate) navigator.vibrate(15);
}

// tickle (tap) and pet (rub) gestures
(function gestures() {
  const box = $('#mbox');
  let down = null, dist = 0, lastHeart = 0, taps = [];
  const TICKLE = ['hee hee! 🤭', 'that tickles!', 'again! again!', 'hi there! ☀️', 'teehee 💛', 'boop! 👃'];
  box.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; dist = 0; lastHeart = 0; box.setPointerCapture?.(e.pointerId); });
  box.addEventListener('pointermove', e => {
    if (!down) return;
    dist += Math.hypot(e.clientX - down.x, e.clientY - down.y); down = { x: e.clientX, y: e.clientY };
    if (dist - lastHeart > 28) {
      lastHeart = dist; setCheeks(cheeks + 0.07);
      floaty(['💕', '💖', '💗'][Math.floor(Math.random() * 3)], (Math.random() - .5) * 50);
      if (curMood !== 'giggle' && curMood !== 'asleep') setTemp('giggle', 900);
      if (dist > 140 && dist < 175) say(curMood === 'asleep' || stateMood() === 'asleep' ? 'mmm… 💤' : 'mmm, cozy 💕', 1600);
    }
  });
  const end = () => {
    if (!down) return;
    const wasTap = dist < 12; down = null;
    if (!wasTap) return;
    const now = Date.now(); taps = taps.filter(x => now - x < 2000); taps.push(now);
    box.classList.remove('wiggle'); void box.offsetWidth; box.classList.add('wiggle');
    const base = stateMood();
    if (taps.length >= 5) { taps = []; setTemp('dizzy', 2200); say('wheee~ 😵‍💫', 2000); return; }
    if (base === 'asleep') { say('shhh… sleeping 😴', 1500); return; }
    if (base === 'hungry' && Math.random() < .6) { setTemp('hungry', 1200); say('feed me pleeease 🍼', 1600); return; }
    if (base === 'stinky' && Math.random() < .6) { setTemp('stinky', 1200); say('change me! 😖', 1600); return; }
    setTemp('giggle', 1100); say(TICKLE[Math.floor(Math.random() * TICKLE.length)], 1500);
    floaty(['✨', '💛', '😆'][Math.floor(Math.random() * 3)], (Math.random() - .5) * 40);
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', () => { down = null; });
})();

// ---------- milestones & confetti ----------
function confetti(n = 70) {
  const c = document.createElement('div'); c.className = 'confetti';
  const cols = ['#FFC449', '#FF8FA3', '#9FE3C5', '#A9B8FF', '#FFB347', '#8FD0FF'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + '%'; p.style.background = cols[i % cols.length];
    p.style.animationDuration = 2.2 + Math.random() * 2 + 's'; p.style.animationDelay = Math.random() * .8 + 's';
    if (i % 3 === 0) p.style.borderRadius = '50%';
    c.appendChild(p);
  }
  document.body.appendChild(c); setTimeout(() => c.remove(), 5500);
}
function celebrate(text) {
  partyUntil = Date.now() + 8000; drawMascot(null, true); setTimeout(() => drawMascot(null, true), 8100);
  confetti(); say('🎉 yay!', 2500);
  setTimeout(() => toast('🎉 ' + text), 300);
}
function todayDateMilestone() {
  if (!S.birth) return null;
  const b = new Date(S.birth + 'T00:00:00'), today = startOfDay(new Date());
  const days = Math.round((today - b) / DAY);
  if (days <= 0) return null;
  const nm = S.baby || 'Baby';
  if (days === 100) return { id: 'd100', text: `${nm} is 100 days old today!` };
  if ([7, 14, 21].includes(days)) return { id: 'w' + days / 7, text: `${nm} is ${days / 7} week${days > 7 ? 's' : ''} old today!` };
  const months = (today.getFullYear() - b.getFullYear()) * 12 + today.getMonth() - b.getMonth();
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  if (months >= 1 && today.getDate() === Math.min(b.getDate(), lastDay))
    return { id: 'm' + months, text: months % 12 === 0 ? `Happy ${months / 12}${months === 12 ? 'st' : ''} birthday, ${nm}! 🎂` : `${nm} is ${months} month${months > 1 ? 's' : ''} old today! 🎂` };
  return null;
}
function checkDateMilestone() {
  const m = todayDateMilestone(); if (!m) return;
  const seen = LS.get('st_milestones', {}); if (seen[m.id]) return;
  seen[m.id] = Date.now(); LS.set('st_milestones', seen); celebrate(m.text);
}
const COUNT_MS = { feed: [1, 50, 100, 250, 500, 1000], diaper: [1, 100, 250, 500, 1000], bath: [1, 10, 25, 50] };
const COUNT_WORD = { feed: 'feed', diaper: 'diaper change', bath: 'bath' };
function checkCountMilestone(type) {
  const steps = COUNT_MS[type]; if (!steps) return;
  const n = live().filter(r => r.type === type).length;
  if (!steps.includes(n)) return;
  const id = `c-${type}-${n}`, seen = LS.get('st_milestones', {}); if (seen[id]) return;
  seen[id] = Date.now(); LS.set('st_milestones', seen);
  setTimeout(() => celebrate(n === 1 ? `First ${COUNT_WORD[type]} logged in Surya Tracker!` : `${n}th ${COUNT_WORD[type]} logged! You're doing amazing 💛`), 1900);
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
    bmMl: sum(feeds, 'ml_bm'), fMl: sum(feeds, 'ml_f'),
    bottleMl: sum(feeds, 'ml_bm') + sum(feeds, 'ml_f'),
    amMed: of('meds').some(r => r.data.choice === 'am'), pmMed: of('meds').some(r => r.data.choice === 'pm'),
    breastMin: sum(feeds.filter(r => r.data.choice !== 'bottle'), 'min'),
    wet: diapers.filter(r => r.data.choice === 'wet' || r.data.choice === 'both').length,
    dirty: diapers.filter(r => r.data.choice === 'dirty' || r.data.choice === 'both').length,
    diapers: diapers.length,
    pumpMl: sum(pumps, 'ml'), pumps: pumps.length,
    sleepMs: sleepMsInRange(a, b),
    baths: of('bath').length, meds: of('meds').length, tummyMin: sum(of('tummy'), 'min')
  };
}

// ---------- render ----------
function render() {
  $('#hello').textContent = `Hi ${S.baby || 'baby'} ☀️`;
  $('#age').textContent = babyAge();
  drawMascot();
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
  if (type === 'meds') { const s = summarize(startOfDay(new Date())); return `AM ${s.amMed ? '✅' : '◯'}<br>PM ${s.pmMed ? '✅' : '◯'}`; }
  if (!last) return '—';
  let extra = '';
  if (type === 'feed') { const c = choiceOf(last); extra = c ? '<br>' + esc(c.k === 'bottle' ? 'bottle' : c.l.replace(' breast', '').toLowerCase()) : ''; }
  if (type === 'diaper') { const c = choiceOf(last); extra = c ? '<br>' + esc(c.l.toLowerCase()) : ''; }
  return esc(ago(last.ts)) + extra;
}
function nextAppt() {
  return live().filter(r => r.type === 'appt' && r.data.status !== 'To be booked' && t(r.ts) > Date.now() - 3600000).sort((a, b) => t(a.ts) - t(b.ts))[0];
}

function renderHome() {
  const s = summarize(startOfDay(new Date()));
  const chips = [
    `🍼 ${s.feeds} <small>feeds</small>`,
    s.bottleMl ? `🍼 ${Math.round(s.bottleMl)} <small>ml bottle</small>` : '',
    `💧 ${s.wet} <small>wet</small>`, `💩 ${s.dirty} <small>dirty</small>`,
    `😴 ${dur(s.sleepMs)} <small>sleep</small>`,
    s.pumps ? `🫙 ${Math.round(s.pumpMl)} <small>ml pumped</small>` : ''
  ].filter(Boolean);
  $('#strip').innerHTML = `<div class="chip"><small>Today</small></div>` + chips.map(c => `<div class="chip">${c}</div>`).join('');

  renderReminders();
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
      ${tileDot(k)}<div class="em">${em}</div><div class="lb">${lb}</div><div class="ago">${tileSub(k)}</div></button>`;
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
  document.querySelectorAll('[data-rv]').forEach(b => b.classList.toggle('sel', b.dataset.rv === recView));
  $('#dayView').classList.toggle('hidden', recView !== 'day');
  $('#chartsView').classList.toggle('hidden', recView !== 'charts');
  if (recView === 'charts') { if (typeof renderCharts === 'function') renderCharts($('#chartsView')); return; }
  const today = startOfDay(new Date());
  const isToday = +day === +today;
  $('#dayLabel').innerHTML = `${esc(isToday ? 'Today' : +day === +addDays(today, -1) ? 'Yesterday' : fmtDay(day))}<small>${esc(day.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }))}</small>`;
  $('#nextDay').style.visibility = isToday ? 'hidden' : 'visible';

  const s = summarize(day);
  const cells = [
    [s.feeds, 'feeds'], [s.bmMl ? Math.round(s.bmMl) + ' ml' : '–', 'breast milk (bottle)'], [s.fMl ? Math.round(s.fMl) + ' ml' : '–', 'formula'],
    [s.breastMin ? s.breastMin + 'm' : '–', 'nursing'], [(s.amMed ? '✓' : '–') + ' / ' + (s.pmMed ? '✓' : '–'), 'med / vitamin'],
    [s.wet, 'wet diapers'], [s.dirty, 'dirty diapers'], [dur(s.sleepMs), 'sleep'],
    [s.pumpMl ? Math.round(s.pumpMl) + ' ml' : (s.pumps || '–'), 'pumped'], [s.baths || '–', 'baths'], [s.tummyMin ? s.tummyMin + 'm' : '–', 'tummy time']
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
      <td>${w.feeds}</td><td>${w.bottleMl ? Math.round(w.bottleMl) : '–'}</td><td>${w.wet}</td><td>${w.dirty}</td><td>${w.sleepMs ? dur(w.sleepMs) : '–'}</td><td>${w.pumpMl ? Math.round(w.pumpMl) : '–'}</td></tr>`;
  }
  $('#week').innerHTML = `<table class="week"><tr><th></th><th>🍼</th><th>ml</th><th>💧</th><th>💩</th><th>😴</th><th>🫙ml</th></tr>${rows}</table>`;

  const ap = live().filter(r => r.type === 'appt').sort((a, b) => t(a.ts) - t(b.ts));
  const up = ap.filter(r => t(r.ts) > Date.now() - 3600000), past = ap.filter(r => t(r.ts) <= Date.now() - 3600000).reverse().slice(0, 5);
  $('#apptList').innerHTML = (up.length || past.length)
    ? (up.length ? up.map(r => itemHTML(r).replace(esc(fmtTime(r.ts)) + '<br>', (r.data.status === 'To be booked' ? '~' + esc(fmtDay(r.ts)) + '<br>' : esc(fmtDay(r.ts)) + ' ' + esc(fmtTime(r.ts)) + '<br>'))).join('') : '<div class="empty">No upcoming appointments</div>')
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
  if (type === 'meds') {
    const s = summarize(startOfDay(new Date()));
    suggest = !s.amMed ? 'am' : !s.pmMed ? 'pm' : null;
    hint = `Today: ${S.medAm} ${s.amMed ? '✅' : 'not yet'} · ${S.medPm} ${s.pmMed ? '✅' : 'not yet'}`;
  }
  openSheet(`<h2>${T.em} ${esc(T.long || T.label)}</h2>
    <p class="hint">${esc(hint || 'One tap logs it right now. You can add details after.')}</p>
    <div class="choices">${T.choices.map(c => `<button class="choice ${c.k === suggest ? 'suggest' : ''}" data-c="${c.k}" style="background:${T.color}">
      <span class="em">${c.em}</span>${esc(c.l)}</button>`).join('')}</div>
    <button class="pill" id="moreBtn" style="width:100%">✏️ Log with details / different time</button>`, sh => {
    sh.querySelectorAll('.choice').forEach(b => b.onclick = () => {
      if (type === 'feed' && b.dataset.c === 'bottle') {
        const lb = live().find(r => r.type === 'feed' && r.data.choice === 'bottle');
        const d = { choice: 'bottle', milk: lb?.data.milk || 'Breast milk' };
        if (lb?.data.ml_bm) d.ml_bm = lb.data.ml_bm; if (lb?.data.ml_f) d.ml_f = lb.data.ml_f;
        return editSheet({ id: uid(), type, ts: new Date().toISOString(), data: d, note: '', by: S.name, deleted: false, _new: true });
      }
      closeSheet(); addEvent(type, { choice: b.dataset.c }); toastFor(lastAdded());
    });
    sh.querySelector('#moreBtn').onclick = () => editSheet({ id: uid(), type, ts: new Date().toISOString(), data: { choice: suggest || T.choices[0].k }, note: '', by: S.name, deleted: false, _new: true });
  });
}
let _last = null;
const lastAdded = () => _last;
const _addEvent = addEvent;
addEvent = function (type, data, ts) { _last = _addEvent(type, data, ts); checkCountMilestone(type); return _last; };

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
      <div class="field"><label>${rec.type === 'appt' ? 'Date & time' : 'When'}</label>
        <div class="row2"><input type="time" id="timeIn" value="${toLocalInput(rec.ts).slice(11, 16)}"><input type="date" id="dateIn" value="${toLocalInput(rec.ts).slice(0, 10)}"></div>
        ${rec.type === 'appt' ? '' : `<div class="seg" style="margin-top:6px"><button data-day="0">Today</button><button data-day="-1">Yesterday</button></div>`}
        <div class="mini" id="whenNote" style="margin:6px 0 0 4px"></div></div>
      <div class="field"><label>${rec.type === 'note' ? 'Note' : 'Note (optional)'}</label><textarea id="noteIn" rows="${rec.type === 'note' ? 4 : 2}" placeholder="${rec.type === 'note' ? 'First smile today!' : ''}">${esc(rec.note || '')}</textarea></div>
      <div class="btnrow" style="margin-top:14px">
        <button class="pill pri" id="saveBtn" style="flex:1">${isNew ? 'Save' : 'Save changes'}</button>
        ${!isNew ? '<button class="pill danger" id="delBtn">Delete</button>' : ''}
        ${rec.type === 'appt' && !isNew && rec.data.status !== 'To be booked' ? '<button class="pill" id="calBtn" style="width:100%">📅 Add to iPhone Calendar (with alerts)</button>' : ''}
        <button class="pill" id="cancelBtn">Cancel</button>
      </div>`, sh => {
      const grabInputs = () => {
        sh.querySelectorAll('input[data-k]').forEach(i => { d[i.dataset.k] = i.value.trim(); });
        const dv = sh.querySelector('#dateIn').value, tv = sh.querySelector('#timeIn').value;
        const when = dv && tv ? new Date(`${dv}T${tv}`) : new Date();
        rec.ts = (isNaN(when) ? new Date() : when).toISOString();
        rec.note = sh.querySelector('#noteIn').value.trim();
      };
      sh.querySelectorAll('[data-choice]').forEach(b => b.onclick = () => { grabInputs(); d.choice = b.dataset.choice; draw(); });
      const whenNote = () => {
        const dv = sh.querySelector('#dateIn').value, tv = sh.querySelector('#timeIn').value;
        const w = new Date(`${dv}T${tv}`); if (isNaN(w)) return;
        const days = Math.round((startOfDay(w) - startOfDay(new Date())) / DAY);
        sh.querySelector('#whenNote').textContent = days === 0 ? `Today, ${fmtTime(w)}` : days === -1 ? `Yesterday, ${fmtTime(w)}` : `${fmtDay(w)}, ${fmtTime(w)}`;
        sh.querySelectorAll('[data-day]').forEach(b => b.classList.toggle('sel', +b.dataset.day === days));
      };
      sh.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { sh.querySelector('#dateIn').value = toLocalInput(addDays(new Date(), +b.dataset.day)).slice(0, 10); whenNote(); });
      ['#dateIn', '#timeIn'].forEach(q => sh.querySelector(q).addEventListener('input', whenNote));
      whenNote();
      sh.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => {
        grabInputs();
        const f = (T.fields || []).find(x => x.k === b.dataset.seg);
        d[b.dataset.seg] = d[b.dataset.seg] === b.dataset.v && !f?.keep ? '' : b.dataset.v;
        if (b.dataset.seg === 'milk') { if (d.milk === 'Formula') delete d.ml_bm; if (d.milk === 'Breast milk') delete d.ml_f; }
        draw();
      });
      sh.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
        const inp = sh.querySelector(`input[data-k="${b.dataset.k}"]`);
        const v = Math.max(0, (num(inp.value) || 0) + parseFloat(b.dataset.step));
        inp.value = +v.toFixed(2);
      });
      sh.querySelector('#cancelBtn').onclick = closeSheet;
      sh.querySelector('#saveBtn').onclick = () => {
        grabInputs();
        const saveBtn = sh.querySelector('#saveBtn');
        if (rec.type !== 'appt' && Math.abs(t(rec.ts) - Date.now()) > 36 * H && !saveBtn.dataset.sure) {
          saveBtn.dataset.sure = 1; saveBtn.textContent = `Save for ${fmtDay(rec.ts)}?`; return;
        }
        (T.fields || []).forEach(f => { if (f.show && !f.show(d)) delete d[f.k]; });
        Object.keys(d).forEach(k => { if (d[k] === '' || d[k] == null) delete d[k]; });
        ['oz', 'ml', 'ml_bm', 'ml_f', 'min', 'lb', 'len', 'head'].forEach(k => { if (d[k] != null && num(d[k]) != null) d[k] = num(d[k]); });
        rec.data = d;
        const wasNew = rec._new; delete rec._new;
        if (wasNew) rec.by = S.name || '';
        put(rec); closeSheet();
        if (wasNew && startOfDay(new Date(rec.ts)) < startOfDay(new Date())) toast(`Saved for ${fmtDay(rec.ts)}, ${fmtTime(rec.ts)}`);
        if (wasNew) { react(rec.type, d); checkCountMilestone(rec.type); rec.type === 'appt' ? toast('🩺 Appointment saved', [['📅 Add to Calendar', () => addToCalendar(DB[rec.id])]]) : toast(`${T.em} Saved!`); }
      };
      const cal = sh.querySelector('#calBtn');
      if (cal) cal.onclick = () => addToCalendar(rec);
      const del = sh.querySelector('#delBtn');
      if (del) del.onclick = () => {
        if (del.dataset.sure) { removeEvent(rec.id); closeSheet(); toast('Deleted', [['Undo', () => { const r = DB[rec.id]; r.deleted = false; put(r); }]]); }
        else { del.dataset.sure = 1; del.textContent = 'Tap again to delete'; }
      };
    });
  };
  draw();
}

// ---------- reminders ----------
const H = 3600000, DAY = 86400000;
function atToday(hhmm, base = new Date()) { const [h, m] = (hhmm || '09:00').split(':').map(Number); const d = new Date(base); d.setHours(h, m || 0, 0, 0); return d; }
function lastOf(type, pred = () => true) { return live().find(r => r.type === type && t(r.ts) <= Date.now() + 60000 && pred(r)); }
function reminders() {
  const R = S.rem, out = [], now = Date.now();
  const every = (type, key, hrs, em, title) => {
    const last = lastOf(type); if (!last) return;
    out.push({ key, type, em, title, due: t(last.ts) + hrs * H, since: `last ${ago(last.ts)}`, soonWin: Math.min(30 * 60000, hrs * H / 4) });
  };
  if (R.feed.on) every('feed', 'feed', +R.feed.every || 2.5, '🍼', `Feed ${S.baby}`);
  if (R.pump.on) every('pump', 'pump', +R.pump.every || 3, '🫙', 'Pump');
  if (R.diaper.on) every('diaper', 'diaper', +R.diaper.every || 3, '🧷', 'Diaper check');
  if (R.bath.on) {
    const last = lastOf('bath');
    if (last) out.push({ key: 'bath', type: 'bath', em: '🛁', title: 'Bath time', due: +startOfDay(new Date(t(last.ts) + (+R.bath.every || 2) * DAY)) + 10 * H, since: `last ${fmtDay(last.ts)}`, soonWin: 6 * H });
  }
  const today = startOfDay(new Date()), sToday = summarize(today);
  for (const [k, done, name] of [['am', sToday.amMed, S.medAm], ['pm', sToday.pmMed, S.medPm]]) {
    if (!R[k].on) continue;
    let due = +atToday(R[k].at);
    if (done) due = +atToday(R[k].at, addDays(today, 1));
    out.push({ key: k, type: 'meds', choice: k, em: k === 'am' ? '🌅' : '🌙', title: name, due, since: done ? 'given today ✅' : 'not given yet today', soonWin: 60 * 60000 });
  }
  for (const a of live().filter(r => r.type === 'appt' && r.data.status === 'To be booked')) {
    out.push({ key: 'book:' + a.id, type: 'appt', id: a.id, em: '📌', title: 'Book: ' + (a.data.title || 'appointment'), due: t(a.ts) - 7 * DAY, since: 'needed around ' + fmtDay(a.ts), soonWin: 3 * DAY, isBook: true });
  }
  if (R.appt.on) for (const a of live().filter(r => r.type === 'appt' && r.data.status !== 'To be booked' && t(r.ts) > now - H && t(r.ts) < now + 2 * DAY)) {
    out.push({ key: 'appt:' + a.id, type: 'appt', id: a.id, em: '🩺', title: a.data.title || 'Appointment', due: t(a.ts), since: a.data.where || '', soonWin: 3 * H, isAppt: true });
  }
  for (const r of out) r.state = now >= r.due ? 'over' : r.due - now <= r.soonWin ? 'soon' : 'later';
  return out.sort((a, b) => a.due - b.due);
}
function remWhen(r) {
  const diff = r.due - Date.now();
  if (r.isBook) return diff <= 0 ? 'book now' : 'in ' + Math.ceil(diff / DAY) + 'd';
  if (r.isAppt) return diff < 0 ? 'now' : (startOfDay(new Date(r.due)) > startOfDay(new Date()) ? 'tmrw ' : '') + fmtTime(r.due);
  if (diff <= 0) return diff > -60000 ? 'due now' : 'overdue ' + dur(-diff);
  if (diff < 12 * H) return 'in ' + dur(diff) + ' · ' + fmtTime(r.due);
  return fmtDay(r.due);
}
function renderReminders() {
  const list = reminders().filter(r => r.state !== 'later' || r.due - Date.now() < 12 * H).slice(0, 6);
  $('#remCard').innerHTML = list.length ? `<div class="card"><h3>⏰ Coming up</h3>${list.map(r => `
    <div class="rem ${r.state}" data-rem="${esc(r.key)}"><div class="em">${r.em}</div>
      <div class="tx"><b>${esc(r.title)}</b><span>${esc(r.since)}</span></div><div class="when">${esc(remWhen(r))}</div></div>`).join('')}</div>` : '';
}
function tileDot(type) {
  const rs = reminders().filter(r => r.type === type && !r.isAppt);
  if (rs.some(r => r.state === 'over')) return '<span class="dot"></span>';
  if (rs.some(r => r.state === 'soon')) return '<span class="dot soon"></span>';
  return '';
}
function checkAlerts() {
  const seen = LS.get('st_alerted', {}), now = Date.now();
  for (const r of reminders()) {
    const alertAt = r.isAppt ? r.due - 60 * 60000 : r.due;
    const id = r.key + '@' + r.due;
    if (now >= alertAt && now - alertAt < 6 * H && !seen[id]) {
      seen[id] = now;
      const msg = r.isAppt ? `🩺 ${r.title} at ${fmtTime(r.due)}` : r.isBook ? `📌 Time to ${r.title.toLowerCase()} (${r.since})` : `${r.em} Time for: ${r.title}`;
      toast(msg, r.isAppt || r.isBook ? [] : [['Log it', () => quickFromReminder(r)]]);
      setTemp('wow', 2500);
      if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
      try {
        if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker)
          navigator.serviceWorker.ready.then(reg => reg.showNotification('Surya Tracker', { body: msg.replace(/^\S+\s/, ''), icon: 'icons/icon-192.png', tag: r.key }));
      } catch { }
    }
  }
  for (const k in seen) if (now - seen[k] > 3 * DAY) delete seen[k];
  LS.set('st_alerted', seen);
}
function quickFromReminder(r) {
  if (r.type === 'meds') { addEvent('meds', { choice: r.choice }); toastFor(lastAdded()); }
  else if (r.type === 'appt') editSheet(DB[r.id]);
  else tapType(r.type);
}
function addToCalendar(rec) {
  const d = new Date(rec.ts), end = new Date(t(rec.ts) + H);
  const f = x => x.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const clean = v => String(v || '').replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Surya Tracker//EN', 'BEGIN:VEVENT',
    'UID:' + rec.id + '@surya-tracker', 'DTSTAMP:' + f(new Date()), 'DTSTART:' + f(d), 'DTEND:' + f(end),
    'SUMMARY:' + clean(`${S.baby}: ${rec.data.title || 'Appointment'}`), rec.data.where ? 'LOCATION:' + clean(rec.data.where) : '',
    rec.note ? 'DESCRIPTION:' + clean(rec.note) : '',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Appointment tomorrow', 'TRIGGER:-P1D', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Appointment in 2 hours', 'TRIGGER:-PT2H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const file = new File([ics], 'appointment.ics', { type: 'text/calendar' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => { }); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = 'appointment.ics'; a.click();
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
      <h3>⏰ Reminders</h3>
      <div class="toggle"><span class="nm">🍼 Feed every</span><input class="sm" inputmode="decimal" data-r="feed.every" value="${esc(S.rem.feed.every)}"><span class="unit">hrs</span><input type="checkbox" data-r="feed.on" ${S.rem.feed.on ? 'checked' : ''}></div>
      <div class="toggle"><span class="nm">🛁 Bath every</span><input class="sm" inputmode="decimal" data-r="bath.every" value="${esc(S.rem.bath.every)}"><span class="unit">days</span><input type="checkbox" data-r="bath.on" ${S.rem.bath.on ? 'checked' : ''}></div>
      <div class="toggle"><span class="nm" style="display:flex;align-items:center;gap:6px">🌅 <input class="sm" style="width:100%;text-align:left" id="medAmIn" value="${esc(S.medAm)}"></span><input class="sm" type="time" style="width:112px;padding:8px 4px" data-r="am.at" value="${esc(S.rem.am.at)}"><input type="checkbox" data-r="am.on" ${S.rem.am.on ? 'checked' : ''}></div>
      <div class="toggle"><span class="nm" style="display:flex;align-items:center;gap:6px">🌙 <input class="sm" style="width:100%;text-align:left" id="medPmIn" value="${esc(S.medPm)}"></span><input class="sm" type="time" style="width:112px;padding:8px 4px" data-r="pm.at" value="${esc(S.rem.pm.at)}"><input type="checkbox" data-r="pm.on" ${S.rem.pm.on ? 'checked' : ''}></div>
      <div class="toggle"><span class="nm">🫙 Pump every</span><input class="sm" inputmode="decimal" data-r="pump.every" value="${esc(S.rem.pump.every)}"><span class="unit">hrs</span><input type="checkbox" data-r="pump.on" ${S.rem.pump.on ? 'checked' : ''}></div>
      <div class="toggle"><span class="nm">🧷 Diaper check every</span><input class="sm" inputmode="decimal" data-r="diaper.every" value="${esc(S.rem.diaper.every)}"><span class="unit">hrs</span><input type="checkbox" data-r="diaper.on" ${S.rem.diaper.on ? 'checked' : ''}></div>
      <div class="toggle"><span class="nm">🩺 Appointments (1 hr before)</span><input type="checkbox" data-r="appt.on" ${S.rem.appt.on ? 'checked' : ''}></div>
      <p class="mini" style="margin-top:8px">Reminders show on the home screen and pop up while the app is open. ${'Notification' in window ? (Notification.permission === 'granted' ? 'Phone alerts are allowed ✅' : '<button class="pill" id="notifBtn" style="margin-top:6px">🔔 Allow phone alerts</button>') : ''}</p>
    </div>

    <div class="card" style="margin-top:14px">
      <h3>☁️ Sync between phones</h3>
      <p class="mini">Status: <b>${esc({ local: 'not set up — saved on this phone only', ok: 'working', busy: 'syncing', off: 'offline', err: 'error' }[syncState])}</b>${syncErr && syncState === 'err' ? '<br>' + esc(syncErr.slice(0, 160)) : ''}</p>
      <div class="field"><label>Got a setup link? Paste it here</label><input id="setupIn" placeholder="https://…#setup=…" autocapitalize="off" autocorrect="off"></div>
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
      const st = sh.querySelector('#setupIn').value.trim();
      if (st && applySetup(st)) { sh.querySelector('#urlIn').value = S.url; sh.querySelector('#keyIn').value = S.key; }
      const sel = sh.querySelector('[data-n].sel');
      S.name = sh.querySelector('#nameIn').value.trim() || (sel ? sel.dataset.n : S.name);
      S.baby = sh.querySelector('#babyIn').value.trim() || 'Surya';
      S.birth = sh.querySelector('#birthIn').value;
      S.medAm = sh.querySelector('#medAmIn').value.trim() || 'Morning med';
      S.medPm = sh.querySelector('#medPmIn').value.trim() || 'Evening vitamin';
      sh.querySelectorAll('[data-r]').forEach(i => {
        const [g, k] = i.dataset.r.split('.');
        S.rem[g] = Object.assign({}, S.rem[g], { [k]: i.type === 'checkbox' ? i.checked : (k === 'at' ? i.value : (num(i.value) || REM_DEFAULT[g][k])) });
      });
      applyMedNames(); LS.set('st_alerted', {});
      const nu = sh.querySelector('#urlIn').value.trim().replace(/\/+$/, ''), nk = sh.querySelector('#keyIn').value.trim();
      if (nu !== S.url || nk !== S.key) { CURSOR = '1970-01-01T00:00:00Z'; LS.set('st_cursor', CURSOR); Object.keys(DB).forEach(id => OUT.add(id)); persist(); }
      S.url = nu; S.key = nk; saveSettings();
    };
    sh.querySelector('#syncBtn').onclick = () => { apply(); sync(); toast('Syncing…'); };
    sh.querySelector('#saveSet').onclick = () => { apply(); closeSheet(); render(); sync(); toast('Saved ✨'); };
    sh.querySelector('#closeSet').onclick = closeSheet;
    const nb = sh.querySelector('#notifBtn');
    if (nb) nb.onclick = async () => { try { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Alerts on 🔔' : 'Alerts not allowed'); } catch { toast('This phone needs the app on the Home Screen first'); } };
    const share = sh.querySelector('#shareBtn');
    if (share) share.onclick = async () => {
      const url = setupLink();
      const text = `Here's the Surya Tracker ☀️ Open this link in Chrome or Safari, then tap Share → Add to Home Screen:\n${url}`;
      try { if (navigator.share) { await navigator.share({ title: 'Surya Tracker', text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(url); toast('Link copied — paste it to your partner 💌'); } catch { prompt('Copy this link:', url); }
    };
  });
}
function setupLink() {
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ u: S.url, k: S.key, b: S.baby, d: S.birth, r: S.rem, ma: S.medAm, mp: S.medPm }))));
  return location.origin + location.pathname + '#setup=' + payload;
}
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function applySetup(text) {
  const m = String(text || '').match(/setup=([A-Za-z0-9+/=_-]+)/);
  if (!m) return false;
  try {
    const p = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    const changed = p.u && p.k && (p.u !== S.url || p.k !== S.key);
    if (p.u && p.k) { S.url = p.u; S.key = p.k; }
    if (changed) { if (p.b) S.baby = p.b; if (p.d) S.birth = p.d; if (p.r) S.rem = Object.assign({}, REM_DEFAULT, p.r); if (p.ma) S.medAm = p.ma; if (p.mp) S.medPm = p.mp; }
    saveSettings();
    if (changed) { CURSOR = '1970-01-01T00:00:00Z'; LS.set('st_cursor', CURSOR); Object.keys(DB).forEach(id => OUT.add(id)); persist(); }
    return true;
  } catch (e) { console.warn('bad setup link', e); return false; }
}
function readSetupLink() {
  const ok = applySetup(location.hash);
  // Keep the link in the address bar while in the browser, so "Add to Home Screen" carries it into the app.
  if (ok && isStandalone()) history.replaceState(null, '', location.pathname);
  if (ok && !isStandalone()) setTimeout(() => toast('Connected ☁️ Now tap Share → Add to Home Screen'), 1200);
  return ok;
}
function welcomeSheet() {
  openSheet(`<div style="width:130px;height:130px;margin:0 auto">${mascotSVG('happy', 'welcome', true)}</div>
    <h2 style="justify-content:center">Welcome to Surya Tracker</h2>
    <p class="hint" style="text-align:center">Who's using this phone? Every log shows who added it.</p>
    ${knownNames().length ? `<div class="choices">${knownNames().map((n, i) => `<button class="choice" data-n="${esc(n)}" style="background:${i % 2 ? '#FFD9E3' : '#DCEEFF'}"><span class="em">${i % 2 ? '👩' : '👨'}</span>${esc(n)}</button>`).join('')}</div>` : ''}
    <div class="field"><input id="otherName" placeholder="Your name (e.g. Mom, Dad)"></div>
    ${S.url ? '' : `<div class="field"><input id="welcomeSetup" placeholder="Setup link from your partner (optional)" autocapitalize="off" autocorrect="off"></div>`}
    <button class="pill pri" id="goBtn" style="width:100%">Let's go ☀️</button>`, sh => {
    const done = n => {
      const ws = sh.querySelector('#welcomeSetup');
      if (ws && ws.value.trim() && !applySetup(ws.value.trim())) { toast("That setup link didn't work — check you copied all of it"); return; }
      S.name = n; saveSettings(); closeSheet(); render(); sync();
    };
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
  const head = ['date', 'time', 'type', 'details', 'breast_milk_ml', 'formula_ml', 'pumped_ml', 'minutes', 'note', 'logged_by'];
  const lines = [head.join(',')].concat(rows.map(r => {
    const d = new Date(r.ts);
    return [d.toLocaleDateString('en-CA'), fmtTime(d), TYPES[r.type]?.long || TYPES[r.type]?.label || r.type, describe(r), r.data.ml_bm ?? '', r.data.ml_f ?? '', r.type === 'pump' ? (r.data.ml ?? '') : '', r.data.min ?? '', r.note, r.by].map(q).join(',');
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
  const rm = e.target.closest('[data-rem]'); if (rm) { const r = reminders().find(x => x.key === rm.dataset.rem); if (r) quickFromReminder(r); return; }
  const it = e.target.closest('[data-id]'); if (it && DB[it.dataset.id]) return editSheet(DB[it.dataset.id]);
  const rv = e.target.closest('[data-rv]'); if (rv) { recView = rv.dataset.rv; render(); return; }
  const rg = e.target.closest('[data-range]'); if (rg) { chartRange = +rg.dataset.range; render(); return; }
  const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; render(); return; }
  const wd = e.target.closest('tr[data-day]'); if (wd) { day = new Date(+wd.dataset.day); render(); }
});
window.addEventListener('online', sync);
window.addEventListener('offline', () => { syncState = S.url ? 'off' : 'local'; renderSync(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); render(); } });
setInterval(() => { if (!document.hidden) sync(); }, 30000);
setInterval(() => { if (!document.hidden && !$('#scrim').classList.contains('show')) render(); }, 60000);
setInterval(() => { if (!document.hidden) { checkAlerts(); checkDateMilestone(); } }, 20000);

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });

// ---------- boot ----------
readSetupLink();
applyMedNames();
drawMascot();
render();
sync();
if (!S.name) welcomeSheet(); else { setTimeout(checkAlerts, 1500); setTimeout(checkDateMilestone, 900); }
