// Baby Sun mascot — a chubby little sun in a diaper.
// mood: 'happy' | 'sleepy' | 'wow' | 'giggle' | 'dizzy' | 'hungry' | 'stinky' | 'asleep'
// opts: { cheeks: 0..1 blush strength, hat: '' | 'night' | 'party' }
function mascotSVG(mood = 'happy', uid = 'm', animated = true, opts = {}) {
  const cheeks = opts.cheeks ?? 0.5;
  const hat = opts.hat || (mood === 'asleep' ? 'night' : '');
  const rays = Array.from({ length: 12 }, (_, i) => i === 6 ? '' :
    `<path d="M100 12 C113 25 111 37 100 44 C89 37 87 25 100 12Z" fill="${i % 2 ? '#FFC65C' : '#FFB347'}" transform="rotate(${i * 30} 100 100)"/>`
  ).join('');

  const ink = '#4A3426';
  const line = (d, w = 3.2) => `<path d="${d}" stroke="${ink}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const openEyes = `<ellipse cx="80" cy="93" rx="5.4" ry="7" fill="${ink}"/><circle cx="82" cy="90" r="2" fill="#fff"/>
            <ellipse cx="120" cy="93" rx="5.4" ry="7" fill="${ink}"/><circle cx="122" cy="90" r="2" fill="#fff"/>`;
  let eyes, mouth, extra = '', behind = '';

  switch (mood) {
    case 'sleepy': case 'asleep':
      eyes = line('M73 94 q7 6 14 0') + line('M113 94 q7 6 14 0');
      mouth = `<ellipse cx="100" cy="112" rx="3.6" ry="3" fill="#E2626B"/>`;
      extra = mood === 'asleep'
        ? `<g class="${animated ? 'snore' : ''}"><circle cx="112" cy="118" r="6" fill="#DDEBFF" stroke="#B9D3FF" stroke-width="1.5" opacity=".9"/><circle cx="109" cy="115" r="1.8" fill="#fff"/></g>`
        : '';
      extra += `<g class="${animated ? 'zz' : ''}" fill="#9C8BE0" font-family="Fredoka, ui-rounded, system-ui, sans-serif" font-weight="600">
               <text x="${hat ? 30 : 150}" y="52" font-size="18">z</text><text x="${hat ? 16 : 164}" y="36" font-size="13">z</text></g>`;
      break;
    case 'wow':
      eyes = line('M73 95 q7 -8 14 0') + line('M113 95 q7 -8 14 0');
      mouth = `<path d="M89 104 q11 15 22 0 z" fill="#E2626B" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
             <ellipse cx="100" cy="111" rx="5" ry="2.6" fill="#FF9AA8"/>`;
      break;
    case 'giggle':
      eyes = line('M74 88 l9 5 l-9 5') + line('M126 88 l-9 5 l9 5');
      mouth = `<path d="M87 103 q13 19 26 0 z" fill="#E2626B" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
             <ellipse cx="100" cy="112" rx="6" ry="3" fill="#FF9AA8"/>`;
      break;
    case 'dizzy': {
      const sp = (cx, cy) => line(`M${cx} ${cy} m0 -1 a1.5 1.5 0 1 1 -1.5 1.5 a3.5 3.5 0 1 1 3.5 3.5 a5.5 5.5 0 1 1 -5.5 -5.5`, 2.4);
      eyes = `<g class="${animated ? 'spinEye' : ''}" style="transform-origin:80px 93px">${sp(80, 93)}</g><g class="${animated ? 'spinEye' : ''}" style="transform-origin:120px 93px">${sp(120, 93)}</g>`;
      mouth = line('M88 110 q4 -5 8 0 q4 5 8 0 q4 -5 8 0', 2.8);
      extra = `<g class="${animated ? 'orbit' : ''}" style="transform-origin:100px 40px" font-size="14"><text x="66" y="40">⭐</text><text x="120" y="34">✨</text></g>`;
      break;
    }
    case 'hungry':
      eyes = `<ellipse cx="80" cy="93" rx="6.4" ry="8" fill="${ink}"/><circle cx="82.5" cy="89.5" r="2.6" fill="#fff"/><circle cx="78" cy="96" r="1.2" fill="#fff"/>
              <ellipse cx="120" cy="93" rx="6.4" ry="8" fill="${ink}"/><circle cx="122.5" cy="89.5" r="2.6" fill="#fff"/><circle cx="118" cy="96" r="1.2" fill="#fff"/>
              ${line('M70 80 q8 -5 15 -2', 2.4)}${line('M130 80 q-8 -5 -15 -2', 2.4)}`;
      mouth = `<path d="M92 112 q8 -8 16 0" stroke="${ink}" stroke-width="3.2" fill="#E2626B" stroke-linecap="round"/>
               <path d="M127 100 q3 6 0 9 q-3 -3 0 -9z" fill="#8FD0FF" class="${animated ? 'drip' : ''}"/>`;
      break;
    case 'stinky':
      eyes = line('M73 90 q7 8 14 4') + line('M127 90 q-7 8 -14 4') + `<ellipse cx="100" cy="101" rx="4" ry="2" fill="#F0A83A" opacity=".7"/>`;
      mouth = line('M90 110 q5 -4 10 0 q5 4 10 0', 3);
      behind = `<g class="${animated ? 'stink' : ''}" stroke="#9BD67F" stroke-width="4" fill="none" stroke-linecap="round" opacity=".85">
          <path d="M34 150 q-8 -10 0 -20 q8 -10 0 -20"/><path d="M166 150 q8 -10 0 -20 q-8 -10 0 -20"/><path d="M22 120 q-6 -8 0 -16"/></g>`;
      extra = `<g class="${animated ? 'flies' : ''}" style="transform-origin:100px 130px">
          <g transform="translate(30 150) scale(1.5)"><ellipse cx="-3" cy="-4" rx="4" ry="2.5" fill="#E6F4FF" opacity=".9"/><ellipse cx="3" cy="-4" rx="4" ry="2.5" fill="#E6F4FF" opacity=".9"/><circle r="3.2" fill="#5B5B6B"/></g>
          <g transform="translate(172 60) scale(1.5)"><ellipse cx="-3" cy="-4" rx="4" ry="2.5" fill="#E6F4FF" opacity=".9"/><ellipse cx="3" cy="-4" rx="4" ry="2.5" fill="#E6F4FF" opacity=".9"/><circle r="3.2" fill="#5B5B6B"/></g></g>`;
      break;
    default:
      eyes = openEyes;
      mouth = line('M92 106 q8 9 16 0');
  }

  let hatSVG = '';
  if (hat === 'night') {
    hatSVG = `<g>
      <path d="M50 76 C50 34 104 14 140 34 C160 46 170 66 178 92 C162 76 152 70 146 72 Z" fill="#A9B8FF"/>
      <path d="M86 26 l3 6 l6 1 l-5 4 l1 6 l-5 -3 l-5 3 l1 -6 l-5 -4 l6 -1z" fill="#FFF3B0"/>
      <circle cx="128" cy="44" r="2.6" fill="#FFF3B0"/><circle cx="66" cy="50" r="2.2" fill="#FFF3B0"/>
      <path d="M48 76 Q100 52 152 76" stroke="#FFFFFF" stroke-width="11" fill="none" stroke-linecap="round"/>
      <circle cx="179" cy="95" r="9" fill="#FFFFFF" stroke="#E3E9FF" stroke-width="2"/></g>`;
  } else if (hat === 'santa') {
    hatSVG = `<g>
      <path d="M50 74 C54 30 110 12 150 38 C164 48 172 66 176 88 C162 72 152 68 146 72 Z" fill="#E94B4B"/>
      <path d="M70 40 Q90 30 110 30" stroke="#FF7B7B" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/>
      <path d="M46 76 Q100 54 154 76" stroke="#FFFFFF" stroke-width="13" fill="none" stroke-linecap="round"/>
      <circle cx="177" cy="92" r="10" fill="#FFFFFF" stroke="#F1E6E6" stroke-width="2"/></g>`;
  } else if (hat === 'pirate') {
    hatSVG = `<g>
      <path d="M64 62 Q100 8 136 62 Z" fill="#3E3B52"/>
      <path d="M38 66 Q100 26 162 66 Q144 56 100 58 Q56 56 38 66 Z" fill="#4B4763"/>
      <path d="M44 64 Q100 34 156 64" stroke="#FFC94D" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <path d="M100 52 c-4 -6 -12 -2 -8 4 l8 7 l8 -7 c4 -6 -4 -10 -8 -4z" fill="#FFFFFF"/>
      <path d="M62 66 Q58 80 50 84" stroke="#E94B4B" stroke-width="7" fill="none" stroke-linecap="round"/></g>`;
  } else if (hat === 'straw') {
    hatSVG = `<g>
      <ellipse cx="100" cy="60" rx="72" ry="13" fill="#F2CF73" stroke="#D9AE4E" stroke-width="2"/>
      <path d="M70 60 Q70 24 100 24 Q130 24 130 60 Z" fill="#F7DC8E" stroke="#D9AE4E" stroke-width="2"/>
      <path d="M71 50 Q100 44 129 50 L129 58 Q100 52 71 58 Z" fill="#FF8FAB"/>
      <g transform="translate(128 50)"><circle r="3.5" fill="#FFC94D"/>${[0, 72, 144, 216, 288].map(a => `<ellipse rx="3" ry="6" fill="#fff" transform="rotate(${a}) translate(0 -7)"/>`).join('')}<circle r="3.5" fill="#FFC94D"/></g>
      <path d="M76 32 l-14 -16 M80 30 l-8 -20" stroke="#E4BF63" stroke-width="2.5" stroke-linecap="round"/></g>`;
  } else if (hat === 'sunnies') {
    hatSVG = `<g>
      <path d="M58 58 Q100 40 142 58" stroke="#FF7FA8" stroke-width="3" fill="none"/>
      <rect x="64" y="42" width="30" height="22" rx="10" fill="#57C3E8" stroke="#FF7FA8" stroke-width="3.5"/>
      <rect x="106" y="42" width="30" height="22" rx="10" fill="#57C3E8" stroke="#FF7FA8" stroke-width="3.5"/>
      <path d="M94 50 Q100 46 106 50" stroke="#FF7FA8" stroke-width="3.5" fill="none"/>
      <path d="M70 48 l8 0 M112 48 l8 0" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/></g>`;
  } else if (hat === 'beanie') {
    hatSVG = `<g>
      <path d="M50 74 Q50 22 100 22 Q150 22 150 74 Z" fill="#6CC3B5"/>
      <path d="M68 34 Q100 26 132 34 M58 50 Q100 40 142 50" stroke="#FFF3E0" stroke-width="5" fill="none" opacity=".9"/>
      <path d="M46 76 Q100 58 154 76" stroke="#4FA899" stroke-width="13" fill="none" stroke-linecap="round"/>
      <circle cx="100" cy="18" r="11" fill="#FFF3E0" stroke="#EADFCB" stroke-width="2"/></g>`;
  } else if (hat === 'explorer') {
    hatSVG = `<g>
      <ellipse cx="100" cy="64" rx="62" ry="11" fill="#C9AC74"/>
      <path d="M60 64 Q60 20 100 20 Q140 20 140 64 Z" fill="#DCC38F"/>
      <path d="M62 56 Q100 50 138 56 L138 63 Q100 57 62 63 Z" fill="#8B6B3E"/>
      <path d="M100 22 L100 56" stroke="#CBB07A" stroke-width="2"/><circle cx="100" cy="20" r="3.5" fill="#C9AC74"/></g>`;
  } else if (hat === 'party') {
    hatSVG = `<g transform="rotate(-12 100 50)">
      <path d="M78 52 L100 4 L122 52 Z" fill="#FF9EC0"/>
      <path d="M85 38 L115 38 M90 26 L110 26 M81 48 L119 48" stroke="#FFF3B0" stroke-width="4"/>
      <circle cx="100" cy="4" r="7" fill="#9FE3C5"/>
      <path d="M76 52 Q100 60 124 52" stroke="#FF7FA8" stroke-width="4" fill="none" stroke-linecap="round"/></g>`;
  }

  const showCurl = !hat;
  return `
<svg class="mascot ${animated ? 'anim' : ''} mood-${mood}" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Baby sun mascot">
  <defs>
    <radialGradient id="body-${uid}" cx="40%" cy="34%" r="72%">
      <stop offset="0" stop-color="#FFF3AE"/><stop offset="0.6" stop-color="#FFDB6E"/><stop offset="1" stop-color="#FFC449"/>
    </radialGradient>
    <clipPath id="clip-${uid}"><circle cx="100" cy="100" r="58"/></clipPath>
  </defs>
  ${behind}
  <g class="rays">${rays}</g>
  <g class="bob">
    <ellipse cx="82" cy="161" rx="12" ry="8.5" fill="#FFC449" stroke="#F0A83A" stroke-width="1.5"/>
    <ellipse cx="118" cy="161" rx="12" ry="8.5" fill="#FFC449" stroke="#F0A83A" stroke-width="1.5"/>
    <circle cx="100" cy="100" r="58" fill="url(#body-${uid})"/>
    <g clip-path="url(#clip-${uid})">
      <path d="M36 124 Q100 114 164 124 L170 175 L30 175Z" fill="#FFFFFF"/>
      <path d="M36 124 Q100 114 164 124" stroke="#BFE0FF" stroke-width="5" fill="none"/>
      <rect x="46" y="119" width="16" height="11" rx="4" fill="#A9D6FF" transform="rotate(8 54 124)"/>
      <rect x="138" y="119" width="16" height="11" rx="4" fill="#A9D6FF" transform="rotate(-8 146 124)"/>
      <path d="M100 128 q-6 14 0 30" stroke="#EAF4FF" stroke-width="3" fill="none"/>
    </g>
    <circle cx="100" cy="100" r="58" fill="none" stroke="#F3AE3D" stroke-width="2"/>
    <g transform="translate(118 132) rotate(-18)">
      <rect x="-9" y="-2.2" width="18" height="4.4" rx="2.2" fill="#FFB7C9"/>
      <circle cx="-9" cy="0" r="3.4" fill="#FF8FAB"/>
    </g>
    ${showCurl ? `<path d="M97 43 c-7 -10 7 -17 11 -9 c2 5 -5 7 -6 3" stroke="#F0A030" stroke-width="3.2" fill="none" stroke-linecap="round"/>` : ''}
    <ellipse class="cheek" cx="70" cy="106" rx="${9 + cheeks * 3}" ry="${5.8 + cheeks * 2}" fill="#FF8FA3" opacity="${0.25 + cheeks * 0.6}"/>
    <ellipse class="cheek" cx="130" cy="106" rx="${9 + cheeks * 3}" ry="${5.8 + cheeks * 2}" fill="#FF8FA3" opacity="${0.25 + cheeks * 0.6}"/>
    ${eyes}
    ${mouth}
    ${hatSVG}
  </g>
  ${extra}
</svg>`;
}
if (typeof module !== 'undefined') module.exports = { mascotSVG };
