import React from 'react';

/**
 * Layered 2D editorial vector companions (BeanTag A1 style).
 * Strictly separated layers so only eyes blink, steam drifts above the exact cup rim,
 * and heads tilt gently when thinking — coffee vessels NEVER stretch or wobble.
 *
 * Palette shared across all 6 animals:
 * - Ink:        #181412
 * - Cream:      #FAF9F7
 * - Aqua dark:  #0F6B70
 * - Aqua light: #85CED1
 * - Terracotta: #C23B22
 */

function SteamCurve({ d, active }) {
  if (!active) return null;
  return (
    <g className="bt-svg-steam">
      <path
        d={d}
        fill="none"
        stroke="#C23B22"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </g>
  );
}

function Neckerchief({ pinX = 76, pinY = 82, centerX = 66 }) {
  return (
    <g>
      <path
        d={`M${centerX - 24} 75 L${centerX + 24} 75 L${centerX + 20} 88 L${centerX + 2} 96 L${centerX - 20} 86 Z`}
        fill="#0F6B70"
      />
      <path
        d={`M${centerX - 24} 75 L${centerX + 24} 75 L${centerX + 12} 84 L${centerX - 10} 83 Z`}
        fill="#85CED1"
      />
      <circle cx={pinX} cy={pinY} r="3.4" fill="#C23B22" />
    </g>
  );
}

function Eyes({ lx, rx, y, mood, color = '#181412', r = 3.2 }) {
  if (mood === 'sleepy') {
    return (
      <g fill="none" stroke={color} strokeWidth="2.8" strokeLinecap="round">
        <path d={`M${lx - 4} ${y} Q${lx} ${y + 3.5} ${lx + 4} ${y}`} />
        <path d={`M${rx - 4} ${y} Q${rx} ${y + 3.5} ${rx + 4} ${y}`} />
      </g>
    );
  }
  if (mood === 'happy' || mood === 'streak') {
    return (
      <g fill="none" stroke={color} strokeWidth="2.8" strokeLinecap="round">
        <path d={`M${lx - 4.2} ${y + 1.5} Q${lx} ${y - 3.5} ${lx + 4.2} ${y + 1.5}`} />
        <path d={`M${rx - 4.2} ${y + 1.5} Q${rx} ${y - 3.5} ${rx + 4.2} ${y + 1.5}`} />
      </g>
    );
  }
  return (
    <g className="bt-svg-eyes">
      <circle cx={lx} cy={y} r={r} fill={color} />
      <circle cx={rx} cy={y} r={r} fill={color} />
      <circle cx={lx + 0.9} cy={y - 1} r={r * 0.34} fill="#FAF9F7" opacity="0.9" />
      <circle cx={rx + 0.9} cy={y - 1} r={r * 0.34} fill="#FAF9F7" opacity="0.9" />
    </g>
  );
}

function CatArtwork({ mood, showSteam }) {
  return (
    <>
      <g className="bt-svg-body">
        <path d="M40 76 C40 68, 92 68, 92 76 L96 108 L36 108 Z" fill="#181412" />
        <Neckerchief centerX={66} pinX={76} pinY={81} />
      </g>
      <g className="bt-svg-head">
        {/* Pointed ears */}
        <path d="M42 46 L41 20 L60 36 Z" fill="#181412" />
        <path d="M90 46 L91 20 L72 36 Z" fill="#181412" />
        <path d="M46 41 L45 27 L55 37 Z" fill="#2F2926" />
        <path d="M86 41 L87 27 L77 37 Z" fill="#2F2926" />
        {/* Head */}
        <ellipse cx="66" cy="54" rx="26" ry="23" fill="#181412" />
        {/* Subtle whiskers */}
        <g stroke="#FAF9F7" strokeWidth="1.5" strokeLinecap="round" opacity="0.45">
          <path d="M46 58 L37 56" />
          <path d="M46 62 L38 64" />
          <path d="M86 58 L95 56" />
          <path d="M86 62 L94 64" />
        </g>
        <Eyes lx={56} rx={76} y={52} mood={mood} color="#FAF9F7" r={3.4} />
        <path d="M63 59 L69 59 L66 63 Z" fill="#C23B22" />
      </g>
      {/* Static ceramic espresso cup */}
      <g className="bt-svg-cup">
        <ellipse cx="27" cy="108" rx="16" ry="3.2" fill="#E5DFD7" />
        <path d="M13 84 L41 84 L38 104 C37.5 106.5 35.5 107.5 27 107.5 C18.5 107.5 16.5 106.5 16 104 Z" fill="#FAF9F7" stroke="#181412" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M15 89 C19 87, 35 87, 39 89 L38.5 92 C34 90, 20 90, 15.5 92 Z" fill="#85CED1" opacity="0.45" />
        <path d="M14 89 C9 89, 8 98, 15 99" fill="none" stroke="#181412" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="12" y1="84" x2="42" y2="84" stroke="#181412" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <SteamCurve d="M27 79 C23 72, 31 66, 26 58" active={showSteam} />
    </>
  );
}

function FoxArtwork({ mood, showSteam }) {
  return (
    <>
      <g className="bt-svg-body">
        <path d="M40 76 C40 68, 92 68, 92 76 L96 108 L36 108 Z" fill="#C23B22" />
        {/* Warm cream chest */}
        <path d="M53 76 L79 76 L74 108 L58 108 Z" fill="#FAF9F7" />
        <Neckerchief centerX={66} pinX={76} pinY={81} />
      </g>
      <g className="bt-svg-head">
        {/* Ears */}
        <path d="M42 46 L38 17 L60 35 Z" fill="#C23B22" />
        <path d="M90 46 L94 17 L72 35 Z" fill="#C23B22" />
        <path d="M45 41 L42 24 L54 35 Z" fill="#181412" />
        <path d="M87 41 L90 24 L78 35 Z" fill="#181412" />
        {/* Geometric fox head */}
        <path d="M38 52 C40 34, 92 34, 94 52 C92 66, 76 74, 66 74 C56 74, 40 66, 38 52 Z" fill="#C23B22" />
        {/* Cream cheek tufts */}
        <path d="M38 52 C48 53, 56 60, 66 74 C54 74, 40 66, 38 52 Z" fill="#FAF9F7" />
        <path d="M94 52 C84 53, 76 60, 66 74 C78 74, 92 66, 94 52 Z" fill="#FAF9F7" />
        <Eyes lx={56} rx={76} y={50} mood={mood} color="#181412" r={3.2} />
        <path d="M62 61 L70 61 L66 66 Z" fill="#181412" />
      </g>
      {/* Static V60 dripper + server */}
      <g className="bt-svg-cup">
        <rect x="13" y="88" width="26" height="20" rx="5" fill="#E8F1F2" stroke="#181412" strokeWidth="2.3" />
        <path d="M15 99 L37 99 L37 104 C37 105.5 35.5 106.5 34 106.5 L18 106.5 C16.5 106.5 15 105.5 15 104 Z" fill="#3E2720" />
        <path d="M13 91 C9 91, 9 99, 13 99" fill="none" stroke="#181412" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M12 73 L40 73 L30 88 L22 88 Z" fill="#FAF9F7" stroke="#181412" strokeWidth="2.3" strokeLinejoin="round" />
        <line x1="16" y1="88" x2="36" y2="88" stroke="#181412" strokeWidth="2.4" strokeLinecap="round" />
      </g>
      <SteamCurve d="M26 68 C22 61, 30 56, 25 48" active={showSteam} />
    </>
  );
}

function ShibaArtwork({ mood, showSteam }) {
  return (
    <>
      <g className="bt-svg-body">
        <path d="M40 76 C40 68, 92 68, 92 76 L96 108 L36 108 Z" fill="#C88A55" />
        <path d="M54 76 L78 76 L74 108 L58 108 Z" fill="#FAF9F7" />
        <Neckerchief centerX={66} pinX={76} pinY={81} />
      </g>
      <g className="bt-svg-head">
        {/* Perky triangular ears */}
        <path d="M42 46 L42 22 L59 36 Z" fill="#C88A55" />
        <path d="M90 46 L90 22 L73 36 Z" fill="#C88A55" />
        <path d="M45 41 L45 28 L55 37 Z" fill="#FAF9F7" />
        <path d="M87 41 L87 28 L77 37 Z" fill="#FAF9F7" />
        {/* Rounded warm face */}
        <ellipse cx="66" cy="54" rx="27" ry="23" fill="#C88A55" />
        {/* Cream Shiba cheeks & muzzle */}
        <ellipse cx="66" cy="61" rx="19" ry="13" fill="#FAF9F7" />
        <ellipse cx="52" cy="55" rx="7" ry="5" fill="#FAF9F7" />
        <ellipse cx="80" cy="55" rx="7" ry="5" fill="#FAF9F7" />
        {/* Characteristic brows */}
        <ellipse cx="57" cy="42" rx="3.8" ry="2.2" fill="#FAF9F7" />
        <ellipse cx="75" cy="42" rx="3.8" ry="2.2" fill="#FAF9F7" />
        <Eyes lx={56} rx={76} y={51} mood={mood} color="#181412" r={3.2} />
        <ellipse cx="66" cy="59" rx="4" ry="2.8" fill="#181412" />
        <path d="M62 63 Q66 66 70 63" fill="none" stroke="#181412" strokeWidth="2" strokeLinecap="round" />
      </g>
      {/* Static warm stoneware mug */}
      <g className="bt-svg-cup">
        <path d="M13 84 L38 84 L36 105 C35.5 107 34 108 25.5 108 C17 108 15.5 107 15 105 Z" fill="#FAF9F7" stroke="#181412" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M14.5 96 L36.5 96 L36 104 C35.5 106.5 34 107.5 25.5 107.5 C17 107.5 15.5 106.5 15 104 Z" fill="#C88A55" opacity="0.55" />
        <path d="M14 89 C8 89, 8 100, 14.5 100" fill="none" stroke="#181412" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="12" y1="84" x2="39" y2="84" stroke="#181412" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <SteamCurve d="M25.5 78 C22 71, 29 65, 24.5 57" active={showSteam} />
    </>
  );
}

function OwlArtwork({ mood, showSteam }) {
  return (
    <>
      <g className="bt-svg-body">
        <path d="M40 76 C40 66, 92 66, 92 76 L96 108 L36 108 Z" fill="#3E2720" />
        <path d="M51 77 L81 77 L78 108 L54 108 Z" fill="#EFE7DC" />
        <Neckerchief centerX={66} pinX={76} pinY={81} />
      </g>
      <g className="bt-svg-head">
        {/* Ear tufts */}
        <path d="M42 40 L39 21 L55 34 Z" fill="#3E2720" />
        <path d="M90 40 L93 21 L77 34 Z" fill="#3E2720" />
        {/* Head */}
        <ellipse cx="66" cy="52" rx="26" ry="23" fill="#3E2720" />
        {/* Facial disc */}
        <circle cx="56" cy="52" r="11" fill="#FAF9F7" />
        <circle cx="76" cy="52" r="11" fill="#FAF9F7" />
        {/* Crisp minimalist round glasses hint */}
        <circle cx="56" cy="52" r="11" fill="none" stroke="#181412" strokeWidth="2" />
        <circle cx="76" cy="52" r="11" fill="none" stroke="#181412" strokeWidth="2" />
        <line x1="65" y1="52" x2="67" y2="52" stroke="#181412" strokeWidth="2" />
        <Eyes lx={56} rx={76} y={52} mood={mood} color="#181412" r={3.6} />
        <path d="M62 59 L70 59 L66 67 Z" fill="#C23B22" />
      </g>
      {/* Static gooseneck kettle silhouette */}
      <g className="bt-svg-cup">
        <path d="M16 83 L36 83 L39 107 L13 107 Z" fill="#181412" />
        <path d="M15 80 C15 76, 37 76, 37 80 Z" fill="#0F6B70" />
        <circle cx="26" cy="75" r="2.6" fill="#181412" />
        <path d="M15 97 C8 96, 8 83, 12 78" fill="none" stroke="#181412" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M37 86 C42 86, 42 97, 38 98" fill="none" stroke="#181412" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <SteamCurve d="M12 73 C9 66, 15 61, 11 54" active={showSteam} />
    </>
  );
}

function BearArtwork({ mood, showSteam }) {
  return (
    <>
      <g className="bt-svg-body">
        <path d="M37 76 C37 66, 95 66, 95 76 L99 108 L33 108 Z" fill="#6D4C3D" />
        <Neckerchief centerX={66} pinX={77} pinY={81} />
      </g>
      <g className="bt-svg-head">
        {/* Round bear ears */}
        <circle cx="44" cy="34" r="9.5" fill="#6D4C3D" />
        <circle cx="88" cy="34" r="9.5" fill="#6D4C3D" />
        <circle cx="44" cy="34" r="5" fill="#4A3228" />
        <circle cx="88" cy="34" r="5" fill="#4A3228" />
        {/* Broad friendly head */}
        <ellipse cx="66" cy="53" rx="28" ry="24" fill="#6D4C3D" />
        {/* Warm muzzle */}
        <ellipse cx="66" cy="61" rx="12" ry="9" fill="#EFE2D3" />
        <Eyes lx={55} rx={77} y={49} mood={mood} color="#181412" r={3.2} />
        <ellipse cx="66" cy="58" rx="4.2" ry="3" fill="#181412" />
        <path d="M62 63 Q66 66 70 63" fill="none" stroke="#181412" strokeWidth="2" strokeLinecap="round" />
      </g>
      {/* Static Italian Moka pot */}
      <g className="bt-svg-cup">
        <path d="M16 92 L36 92 L39 108 L13 108 Z" fill="#D9DDE0" stroke="#181412" strokeWidth="2.2" strokeLinejoin="round" />
        <rect x="17" y="88" width="18" height="4" fill="#181412" />
        <path d="M13 77 L39 77 L35 88 L17 88 Z" fill="#D9DDE0" stroke="#181412" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M13 77 L26 70 L39 77 Z" fill="#181412" />
        <path d="M36 80 L42 80 L42 90 L38 92" fill="none" stroke="#181412" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <SteamCurve d="M26 65 C22 59, 30 53, 25 46" active={showSteam} />
    </>
  );
}

function CrowArtwork({ mood, showSteam }) {
  return (
    <>
      <g className="bt-svg-body">
        <path d="M40 76 C40 67, 92 67, 92 76 L96 108 L36 108 Z" fill="#2B414D" />
        <path d="M42 78 L50 108 L36 108 Z" fill="#181412" />
        <path d="M90 78 L82 108 L96 108 Z" fill="#181412" />
        <Neckerchief centerX={66} pinX={76} pinY={81} />
      </g>
      <g className="bt-svg-head">
        {/* Sleek crest feather */}
        <path d="M60 32 C63 21, 74 20, 77 31 Z" fill="#181412" />
        <ellipse cx="66" cy="52" rx="24" ry="22" fill="#181412" />
        <path d="M51 44 C56 36, 76 36, 81 44" fill="none" stroke="#2B414D" strokeWidth="4" strokeLinecap="round" opacity="0.65" />
        <Eyes lx={57} rx={75} y={49} mood={mood} color="#FAF9F7" r={3.2} />
        {/* Clean geometric beak */}
        <path d="M61 56 L71 56 L66 67 Z" fill="#C88A55" />
      </g>
      {/* Static specialty tasting glass */}
      <g className="bt-svg-cup">
        <path d="M16 86 L36 86 L32 107 L20 107 Z" fill="#E8F1F2" stroke="#181412" strokeWidth="2.3" strokeLinejoin="round" />
        <path d="M18 96 L34 96 L32 106 L20 106 Z" fill="#6D4C3D" opacity="0.88" />
        <line x1="15" y1="86" x2="37" y2="86" stroke="#181412" strokeWidth="2.4" strokeLinecap="round" />
      </g>
      <SteamCurve d="M26 81 C22 74, 30 68, 25 60" active={showSteam} />
    </>
  );
}

const ARTWORKS = {
  cat: CatArtwork,
  fox: FoxArtwork,
  shiba: ShibaArtwork,
  owl: OwlArtwork,
  bear: BearArtwork,
  crow: CrowArtwork
};

export default function CompanionSvg({ id = 'cat', mood = 'idle', size = 64 }) {
  const Artwork = ARTWORKS[id] || CatArtwork;
  const showSteam = mood === 'idle' || mood === 'happy' || mood === 'streak';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className="bt-comp-svg"
      aria-hidden="true"
      focusable="false"
    >
      <Artwork mood={mood} showSteam={showSteam} />
    </svg>
  );
}
