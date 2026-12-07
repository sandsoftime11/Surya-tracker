/* Surya Tracker — cute themes: colors, background scenery and an outfit for the baby sun */
'use strict';
const THEMES = {
  sunshine: { name: 'Sunshine', em: '☀️', hat: '', swatch: '#FFE7B8', deco: ['☁️', '✨', '🌼'],
    vars: { '--bg': '#FFF8EE', '--line': '#F3E4D3', '--butter': '#FFF0B8', '--sun': '#FFC449', '--sunsh': '#E9A93A', '--glow1': '#FFEFD2', '--glow2': '#FFE6EE' },
    tiles: {} },
  christmas: { name: 'Christmas', em: '🎄', hat: 'santa', swatch: '#FFD6D6', deco: ['❄️', '🎄', '⭐', '🎁', '❄️'], snow: true,
    vars: { '--bg': '#FFF7F3', '--line': '#F1DED8', '--butter': '#FFE9C7', '--sun': '#FF8C8C', '--sunsh': '#E46B6B', '--glow1': '#FFE0E0', '--glow2': '#DDF2E3' },
    tiles: { feed: '#FFDCDC', diaper: '#DDF2E3', pump: '#FFE3EC', sleep: '#E3E8FF', bath: '#DDF0F5', meds: '#FFF1C9', tummy: '#E2F3D8', growth: '#FBE3D2', appt: '#EEE6FF', note: '#FFFFFF' } },
  pirate: { name: 'Pirates', em: '🏴‍☠️', hat: 'pirate', swatch: '#CFE6F5', deco: ['⚓', '🦜', '🗺️', '🐚', '🌊', '💰'],
    vars: { '--bg': '#F2F8FC', '--line': '#DCE8F0', '--butter': '#FFF0C2', '--sun': '#FFC94D', '--sunsh': '#E0A92E', '--glow1': '#DDEFFA', '--glow2': '#F7EBD3' },
    tiles: { feed: '#F7E6CC', diaper: '#D6ECFA', pump: '#FFE1E1', sleep: '#E1E3F7', bath: '#CFEFF0', meds: '#FFF0C2', tummy: '#E0F1DC', growth: '#F3E3D3', appt: '#E8E2F7', note: '#FFFFFF' } },
  farm: { name: 'Farm', em: '🐮', hat: 'straw', swatch: '#E3F2C9', deco: ['🐄', '🐑', '🐔', '🐷', '🌾', '🌻'],
    vars: { '--bg': '#FBF9EE', '--line': '#ECE5CC', '--butter': '#FFF2B8', '--sun': '#FFC449', '--sunsh': '#E3A83C', '--glow1': '#EEF6D6', '--glow2': '#FFE8D9' },
    tiles: { feed: '#FFE6CF', diaper: '#E0F0FA', pump: '#FFE0E6', sleep: '#E8E4F8', bath: '#D9F2E6', meds: '#FFF2B8', tummy: '#E3F2C9', growth: '#F8E2C8', appt: '#EDE6FA', note: '#FFFFFF' } },
  beach: { name: 'Beach', em: '🏖️', hat: 'sunnies', swatch: '#CDEFF2', deco: ['🐚', '🌴', '🦀', '⛱️', '🐠', '🌊'],
    vars: { '--bg': '#F2FBFB', '--line': '#D8ECEC', '--butter': '#FFF1C9', '--sun': '#FFB86B', '--sunsh': '#E5944A', '--glow1': '#D4F3F5', '--glow2': '#FFE9D6' },
    tiles: { feed: '#FFE3CF', diaper: '#D4EEFA', pump: '#FFDDE6', sleep: '#E3E4FA', bath: '#CDEFF2', meds: '#FFF1C9', tummy: '#DDF3DF', growth: '#F9E6D2', appt: '#ECE4FA', note: '#FFFFFF' } },
  mountains: { name: 'Mountains', em: '🏔️', hat: 'beanie', swatch: '#D7EBE3', deco: ['🏔️', '🌲', '⛺', '🦊', '🌙', '🌲'],
    vars: { '--bg': '#F3F7F5', '--line': '#DCE7E1', '--butter': '#FBEFCB', '--sun': '#8FD3C2', '--sunsh': '#5FB3A0', '--glow1': '#DCEFE8', '--glow2': '#E6E9F7' },
    tiles: { feed: '#FBE3D2', diaper: '#DAEBF6', pump: '#F8DEE4', sleep: '#E1E2F4', bath: '#D3EEE8', meds: '#FBEFCB', tummy: '#DCEFD9', growth: '#EFE3D6', appt: '#E7E2F4', note: '#FFFFFF' } },
  safari: { name: 'Safari', em: '🦒', hat: 'explorer', swatch: '#F2E2C2', deco: ['🦒', '🐘', '🦁', '🦓', '🌿', '🐒'],
    vars: { '--bg': '#FCF7EC', '--line': '#EEE1C8', '--butter': '#FCEBC0', '--sun': '#F7B451', '--sunsh': '#D88F2E', '--glow1': '#F6E6C6', '--glow2': '#E5EFD3' },
    tiles: { feed: '#FBE0C7', diaper: '#DCEBF2', pump: '#F9DDE0', sleep: '#E6E2F3', bath: '#D7EEE4', meds: '#FCEBC0', tummy: '#E3EFCF', growth: '#F2E2C2', appt: '#ECE3F3', note: '#FFFFFF' } }
};

const SCENES = {
  sunshine: `<path d="M0 70 Q80 30 170 62 T400 50 V120 H0Z" fill="#FFE2A8"/><path d="M0 92 Q110 58 220 88 T400 80 V120 H0Z" fill="#FFD27F"/>
    <g fill="#fff" opacity=".9"><ellipse cx="70" cy="24" rx="22" ry="9"/><ellipse cx="86" cy="18" rx="14" ry="9"/><ellipse cx="320" cy="20" rx="20" ry="8"/><ellipse cx="334" cy="14" rx="12" ry="8"/></g>`,
  christmas: `<path d="M0 72 Q100 40 200 70 T400 60 V120 H0Z" fill="#E6EEF6"/><path d="M0 94 Q120 70 240 92 T400 88 V120 H0Z" fill="#F7FAFD"/>
    ${[[40, 70], [70, 78], [300, 64], [336, 72], [366, 66]].map(([x, y]) => `<path d="M${x} ${y - 34} l14 22 h-7 l11 16 h-36 l11 -16 h-7z" fill="#8FCB9B"/><rect x="${x - 3}" y="${y + 4}" width="6" height="7" fill="#B98B5E"/><circle cx="${x}" cy="${y - 36}" r="3" fill="#FFD25C"/>`).join('')}
    <rect x="180" y="72" width="22" height="18" rx="3" fill="#FF8C8C"/><rect x="189" y="72" width="4" height="18" fill="#fff"/><path d="M184 72 q7 -8 7 0 q0 -8 7 0" stroke="#fff" stroke-width="3" fill="none"/>`,
  pirate: `<g transform="translate(250 30)"><path d="M0 40 h90 l-12 18 h-66z" fill="#B98B5E"/><rect x="42" y="-4" width="4" height="44" fill="#8B6B3E"/><path d="M46 0 q30 14 0 34z" fill="#fff"/><path d="M42 2 q-26 14 0 30z" fill="#FFF3E0"/><path d="M46 -4 l14 4 l-14 4z" fill="#FF8C8C"/></g>
    <path d="M0 78 q25 -12 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 V120 H0Z" fill="#A9D8F0"/><path d="M0 94 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 V120 H0Z" fill="#7CC2E6"/>`,
  farm: `<path d="M0 74 Q100 46 210 70 T400 62 V120 H0Z" fill="#CFE9A8"/><path d="M0 96 Q130 74 260 94 T400 90 V120 H0Z" fill="#B5DD8A"/>
    <g transform="translate(290 34)"><rect x="0" y="16" width="44" height="30" fill="#F08A8A"/><path d="M-4 18 L22 0 L48 18Z" fill="#D96B6B"/><rect x="15" y="28" width="14" height="18" fill="#fff"/><path d="M15 28 l14 18 M29 28 l-14 18" stroke="#F08A8A" stroke-width="2"/></g>
    ${[20, 44, 68, 92, 116].map(x => `<rect x="${x}" y="70" width="5" height="22" rx="2" fill="#E8C997"/>`).join('')}<rect x="16" y="76" width="110" height="4" fill="#E8C997"/><rect x="16" y="85" width="110" height="4" fill="#E8C997"/>`,
  beach: `<path d="M0 70 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 V120 H0Z" fill="#8FD8E6"/><path d="M0 92 Q120 76 240 90 T400 86 V120 H0Z" fill="#F7DFB0"/>
    <g transform="translate(60 22)"><path d="M10 70 Q4 40 14 6" stroke="#C69A63" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M14 6 q-22 -6 -34 10 q18 -4 34 -10 q-8 -18 -30 -14 q22 4 30 14 q14 -16 34 -8 q-20 0 -34 8 q24 2 30 20 q-14 -16 -30 -20z" fill="#7CCB8B"/></g>
    <g transform="translate(300 74)"><path d="M0 14 a16 16 0 0 1 32 0z" fill="#FF9EB5"/><path d="M16 -2 v30" stroke="#B98B5E" stroke-width="2.5"/></g>`,
  mountains: `<path d="M0 90 L70 30 L120 70 L190 14 L260 76 L320 36 L400 84 V120 H0Z" fill="#C7DCE8"/>
    <path d="M58 40 L70 30 L84 42 L74 40 L68 46Z M178 24 L190 14 L204 28 L192 25 L186 32Z M310 44 L320 36 L332 46 L322 44 L316 50Z" fill="#fff"/>
    <path d="M0 100 Q120 80 220 96 T400 94 V120 H0Z" fill="#A9D2BF"/>
    ${[[30, 96], [52, 100], [340, 92], [362, 98], [384, 94]].map(([x, y]) => `<path d="M${x} ${y - 30} l11 18 h-6 l9 14 h-28 l9 -14 h-6z" fill="#6FB394"/>`).join('')}`,
  safari: `<circle cx="330" cy="40" r="24" fill="#FFD27F" opacity=".8"/><path d="M0 84 Q120 66 240 82 T400 78 V120 H0Z" fill="#EBCB8B"/><path d="M0 100 Q130 88 260 98 T400 96 V120 H0Z" fill="#DDB66E"/>
    <g transform="translate(70 26)"><path d="M28 60 q-2 -24 4 -40" stroke="#9B7A4E" stroke-width="5" fill="none"/><ellipse cx="32" cy="16" rx="44" ry="11" fill="#9ABF6B"/><ellipse cx="18" cy="10" rx="20" ry="7" fill="#AACB7C"/></g>`
};
const BASE_TILE_COLORS = {};
function applyTheme(key) {
  const th = THEMES[key] || THEMES.sunshine;
  if (!Object.keys(BASE_TILE_COLORS).length && typeof TYPES !== 'undefined') for (const k in TYPES) BASE_TILE_COLORS[k] = TYPES[k].color;
  for (const k in TYPES) TYPES[k].color = th.tiles[k] || BASE_TILE_COLORS[k];
  const root = document.documentElement;
  for (const [v, val] of Object.entries(th.vars)) root.style.setProperty(v, val);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', th.vars['--bg']);
  document.body.dataset.theme = key;
  // scattered scenery behind everything
  let deco = document.getElementById('deco');
  if (!deco) { deco = document.createElement('div'); deco.id = 'deco'; document.body.prepend(deco); }
  const spots = [[6, 14], [86, 9], [14, 38], [90, 33], [4, 62], [84, 58], [12, 86], [88, 82], [48, 96], [52, 4]];
  deco.innerHTML = spots.map(([x, y], i) => `<span style="left:${x}%;top:${y}%;--r:${(i * 37 % 40) - 20}deg;--d:${(i % 5) * 0.7}s">${th.deco[i % th.deco.length]}</span>`).join('') +
    (th.snow ? Array.from({ length: 18 }, (_, i) => `<i class="snow" style="left:${(i * 53) % 100}%;--d:${(i % 9) * 1.1}s;--s:${7 + (i % 5) * 2}s"></i>`).join('') : '');
  let scene = document.getElementById('scene');
  if (!scene) { scene = document.createElement('div'); scene.id = 'scene'; document.body.prepend(scene); }
  scene.innerHTML = `<svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice">${SCENES[key] || SCENES.sunshine}</svg>`;
  if (typeof curMood !== 'undefined') { curMood = ''; try { drawMascot(); } catch { } }
  if (typeof render === 'function' && typeof DB !== 'undefined') { try { render(); } catch { } }
}
