// Baby Sun mascot — a chubby little sun in a diaper.
// mood: 'happy' | 'sleepy' | 'wow'
function mascotSVG(mood = 'happy', uid = 'm', animated = true) {
  const rays = Array.from({ length: 12 }, (_, i) => i === 6 ? '' :
    `<path d="M100 12 C113 25 111 37 100 44 C89 37 87 25 100 12Z" fill="${i % 2 ? '#FFC65C' : '#FFB347'}" transform="rotate(${i * 30} 100 100)"/>`
  ).join('');

  const ink = '#4A3426';
  let eyes, mouth, extra = '';
  if (mood === 'sleepy') {
    eyes = `<path d="M73 94 q7 6 14 0" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
            <path d="M113 94 q7 6 14 0" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
    mouth = `<ellipse cx="100" cy="112" rx="3.6" ry="3" fill="#E2626B"/>`;
    extra = `<g class="${animated ? 'zz' : ''}" fill="#9C8BE0" font-family="ui-rounded, system-ui, sans-serif" font-weight="800">
               <text x="150" y="52" font-size="18">z</text><text x="164" y="36" font-size="13">z</text></g>`;
  } else if (mood === 'wow') {
    eyes = `<path d="M73 95 q7 -8 14 0" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
            <path d="M113 95 q7 -8 14 0" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
    mouth = `<path d="M89 104 q11 15 22 0 z" fill="#E2626B" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>
             <ellipse cx="100" cy="111" rx="5" ry="2.6" fill="#FF9AA8"/>`;
  } else {
    eyes = `<ellipse cx="80" cy="93" rx="5.4" ry="7" fill="${ink}"/><circle cx="82" cy="90" r="2" fill="#fff"/>
            <ellipse cx="120" cy="93" rx="5.4" ry="7" fill="${ink}"/><circle cx="122" cy="90" r="2" fill="#fff"/>`;
    mouth = `<path d="M92 106 q8 9 16 0" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
  }

  return `
<svg class="mascot ${animated ? 'anim' : ''}" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Baby sun mascot">
  <defs>
    <radialGradient id="body-${uid}" cx="40%" cy="34%" r="72%">
      <stop offset="0" stop-color="#FFF3AE"/><stop offset="0.6" stop-color="#FFDB6E"/><stop offset="1" stop-color="#FFC449"/>
    </radialGradient>
    <clipPath id="clip-${uid}"><circle cx="100" cy="100" r="58"/></clipPath>
  </defs>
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
    <path d="M97 43 c-7 -10 7 -17 11 -9 c2 5 -5 7 -6 3" stroke="#F0A030" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <ellipse cx="70" cy="106" rx="9" ry="5.8" fill="#FF8FA3" opacity=".5"/>
    <ellipse cx="130" cy="106" rx="9" ry="5.8" fill="#FF8FA3" opacity=".5"/>
    ${eyes}
    ${mouth}
  </g>
  ${extra}
</svg>`;
}
if (typeof module !== 'undefined') module.exports = { mascotSVG };
