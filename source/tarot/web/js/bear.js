// 타곰이: 마법사 복장의 흰곰 네비게이터 (직접 그린 SVG)
// 표정·동작은 바깥 요소의 클래스(.is-talking, .mood-think, .mood-cast, .mood-wave)로 바꾼다.

const TEMPLATE = `
<svg class="bear-svg" viewBox="0 0 120 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="bRobe" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5b34a8"/><stop offset="1" stop-color="#2e1a63"/>
    </linearGradient>
    <linearGradient id="bHat" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7a4fd0"/><stop offset="1" stop-color="#3b2180"/>
    </linearGradient>
    <radialGradient id="bFur" cx=".45" cy=".4" r=".7">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e4ded3"/>
    </radialGradient>
  </defs>
  <g class="bear-all">
    <ellipse cx="60" cy="146" rx="32" ry="3.5" fill="#000" opacity=".35"/>
    <!-- 지팡이 (오른손) -->
    <g class="bear-wand">
      <rect x="86" y="74" width="3.6" height="44" rx="1.8" fill="#8a5a2b" transform="rotate(14 88 118)"/>
      <path class="bear-star" d="M98 66 l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="#f6d365" stroke="#c99a2e" stroke-width=".8"/>
      <g class="bear-sparkle" fill="#fff4c2">
        <circle cx="110" cy="60" r="1.8"/><circle cx="92" cy="56" r="1.3"/><circle cx="112" cy="78" r="1.4"/>
        <path d="M104 50 l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z"/>
      </g>
    </g>
    <!-- 몸 (로브) -->
    <path d="M28 146 L37 100 Q60 90 83 100 L92 146 Z" fill="url(#bRobe)"/>
    <path d="M28 146 L92 146 L91 140 L29 140 Z" fill="#e5c158"/>
    <path d="M60 96 L60 146" stroke="#e5c158" stroke-width="2"/>
    <path d="M44 120 a6 6 0 1 0 6 7 a4.6 4.6 0 1 1 -6 -7z" fill="#f6d365" opacity=".9"/>
    <circle cx="74" cy="128" r="1.4" fill="#f6d365"/><circle cx="70" cy="114" r="1" fill="#f6d365"/><circle cx="50" cy="136" r="1" fill="#f6d365"/>
    <!-- 망토 깃 -->
    <path d="M38 100 Q60 112 82 100 Q76 96 60 98 Q44 96 38 100z" fill="#e5c158"/>
    <!-- 왼팔 (흔드는 손) -->
    <g class="bear-armL">
      <path d="M38 104 Q28 112 30 122" stroke="#4a2a92" stroke-width="10" stroke-linecap="round" fill="none"/>
      <circle cx="30" cy="123" r="6.5" fill="url(#bFur)"/>
    </g>
    <!-- 오른손 -->
    <path d="M82 104 Q90 108 88 116" stroke="#4a2a92" stroke-width="10" stroke-linecap="round" fill="none"/>
    <circle cx="88" cy="117" r="6.5" fill="url(#bFur)"/>
    <!-- 머리 -->
    <g class="bear-head">
      <circle cx="34" cy="58" r="9.5" fill="url(#bFur)"/><circle cx="34" cy="58" r="4.6" fill="#f4b8c4"/>
      <circle cx="86" cy="58" r="9.5" fill="url(#bFur)"/><circle cx="86" cy="58" r="4.6" fill="#f4b8c4"/>
      <circle cx="60" cy="74" r="29" fill="url(#bFur)"/>
      <ellipse cx="44" cy="84" rx="5" ry="3" fill="#f59fb3" opacity=".45"/>
      <ellipse cx="76" cy="84" rx="5" ry="3" fill="#f59fb3" opacity=".45"/>
      <g class="bear-eyes">
        <ellipse cx="49" cy="75" rx="3.3" ry="4.2" fill="#2a2036"/><ellipse cx="71" cy="75" rx="3.3" ry="4.2" fill="#2a2036"/>
        <circle cx="50.2" cy="73.4" r="1.2" fill="#fff"/><circle cx="72.2" cy="73.4" r="1.2" fill="#fff"/>
      </g>
      <path class="bear-brow" d="M44 67 Q49 65 53 67 M67 67 Q71 65 76 67" stroke="#8d8577" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <ellipse cx="60" cy="86" rx="10.5" ry="7.8" fill="#f1ebe1"/>
      <ellipse cx="60" cy="82" rx="4.2" ry="3" fill="#2a2036"/>
      <path class="bear-mouth" d="M55 87.5 Q57.5 90.5 60 87.5 Q62.5 90.5 65 87.5" stroke="#2a2036" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <ellipse class="bear-mouth-open" cx="60" cy="89.5" rx="3.2" ry="2.8" fill="#7a2d3b"/>
      <!-- 모자 -->
      <ellipse cx="60" cy="49" rx="35" ry="7.5" fill="#2e1a63"/>
      <path d="M37 48 Q46 24 58 12 Q66 4 76 2 Q70 9 70 18 Q76 34 83 48 Q60 54 37 48z" fill="url(#bHat)"/>
      <path d="M38.5 44 Q60 50 81.5 44 L83 48 Q60 54 37 48z" fill="#e5c158"/>
      <path d="M57 30 l1.3 2.8 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4z" fill="#f6d365"/>
      <circle cx="68" cy="24" r="1.3" fill="#f6d365"/><circle cx="50" cy="40" r="1.1" fill="#f6d365"/><circle cx="72" cy="38" r="1.4" fill="#fff4c2"/>
      <circle cx="76" cy="2.5" r="3" fill="#f6d365"/>
    </g>
    <!-- 생각 중 표시 -->
    <g class="bear-think" fill="#c9b8ff">
      <circle cx="20" cy="40" r="2"/><circle cx="14" cy="30" r="3"/>
      <text x="4" y="22" font-size="14" font-weight="700" fill="#e9dfff">?</text>
    </g>
  </g>
</svg>`;

let seq = 0;
/** 그라디언트 id가 겹치면 숨겨진 쪽을 참조해 깨지므로, 그릴 때마다 고유 id를 붙인다 */
export function bearSVG() {
  const p = `tb${++seq}`;
  return TEMPLATE.replace(/id="b(Robe|Hat|Fur)"/g, `id="${p}$1"`).replace(/url\(#b(Robe|Hat|Fur)\)/g, `url(#${p}$1)`);
}
