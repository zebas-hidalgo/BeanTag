import React, { useId } from 'react';

/**
 * BeanTag Editorial 2D Gouache Companions — Round 5+ (Lineless 3/4 Craft Edition).
 *
 * Techniques synthesized from `illustration-grainy-gouache`, `illustration-halftone-line`,
 * `SVG Logo Designer`, `svg-character-animation`, and `svg-animation`:
 * - ZERO hard uniform sticker outlines — forms separate via soft value/hue steps & 3-stop gradients.
 * - Soft radial gouache lighting from upper-left (`cx=0.38, cy=0.28, r=0.80`) on every rounded form.
 * - Subtle risograph halftone dot texture inside the ground pool & scarf shadow (zero heavy GPU filters!).
 * - Natural 3/4 portrait pose: heads subtly tilted (-4° to -6°) looking toward each coffee vessel.
 * - Warm editorial proportions: generous rounded head overlapping shoulders, calm serene eyes.
 * - Soulful gaze angled left toward the cup/kettle with a tiny cream 4-point star glint + dot.
 * - Shared BeanTag brand uniform: layered mineral aqua neckerchief + terracotta coffee-bean enamel pin.
 * - Strictly static vessels (no wobble/stretch) + staggered `pathLength="1"` stroke-dashoffset steam.
 */

const INK = '#181412';
const CREAM = '#FAF7F2';
const AQUA_DARK = '#0C585D';
const AQUA_MID = '#1F7A80';
const AQUA_LIGHT = '#8BD3D6';
const TERRA = '#C44127';
const TERRA_LIGHT = '#E16C4E';

function HalftoneDefs({ p }) {
  return (
    <defs>
      {/* Subtle risograph stipple pattern for chalky ground pool & shadow depth */}
      <pattern id={`${p}dots`} width="4.4" height="4.4" patternUnits="userSpaceOnUse">
        <circle cx="1.2" cy="1.2" r="0.62" fill={INK} opacity="0.16" />
        <circle cx="3.4" cy="3.4" r="0.48" fill={INK} opacity="0.12" />
      </pattern>

      {/* Brand aqua neckerchief ramp */}
      <linearGradient id={`${p}aquaTop`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#A9E3E5" />
        <stop offset="52%" stopColor={AQUA_LIGHT} />
        <stop offset="100%" stopColor="#4FA3A7" />
      </linearGradient>
      <linearGradient id={`${p}aquaDeep`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={AQUA_MID} />
        <stop offset="65%" stopColor={AQUA_DARK} />
        <stop offset="100%" stopColor="#073D40" />
      </linearGradient>

      {/* Cream fur & porcelain ramps */}
      <radialGradient id={`${p}cream`} cx="36%" cy="28%" r="78%">
        <stop offset="0%" stopColor="#FFFDF9" />
        <stop offset="55%" stopColor="#F5EFE6" />
        <stop offset="100%" stopColor="#DDD2C3" />
      </radialGradient>
      <linearGradient id={`${p}cupCream`} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#E6DDD1" />
        <stop offset="32%" stopColor="#FFFDF9" />
        <stop offset="68%" stopColor="#F4EDE3" />
        <stop offset="100%" stopColor="#CFC2B2" />
      </linearGradient>

      {/* Species gouache fur/plumage radial gradients */}
      {/* Cat: warm charcoal-espresso */}
      <radialGradient id={`${p}catFur`} cx="36%" cy="26%" r="82%">
        <stop offset="0%" stopColor="#463E3A" />
        <stop offset="48%" stopColor="#26201D" />
        <stop offset="100%" stopColor="#120F0D" />
      </radialGradient>
      {/* Fox: rich vermilion-terracotta */}
      <radialGradient id={`${p}foxFur`} cx="36%" cy="26%" r="82%">
        <stop offset="0%" stopColor="#EB734E" />
        <stop offset="46%" stopColor="#C94526" />
        <stop offset="86%" stopColor="#9A2D16" />
        <stop offset="100%" stopColor="#77200F" />
      </radialGradient>
      {/* Shiba: toasted honey-sesame */}
      <radialGradient id={`${p}shibaFur`} cx="36%" cy="26%" r="82%">
        <stop offset="0%" stopColor="#EBBD88" />
        <stop offset="48%" stopColor="#CF8F54" />
        <stop offset="88%" stopColor="#A66A36" />
        <stop offset="100%" stopColor="#855126" />
      </radialGradient>
      {/* Owl: dark roasted cacao */}
      <radialGradient id={`${p}owlFur`} cx="36%" cy="26%" r="82%">
        <stop offset="0%" stopColor="#6D4A3D" />
        <stop offset="48%" stopColor="#482D24" />
        <stop offset="100%" stopColor="#261611" />
      </radialGradient>
      {/* Bear: warm roasted walnut */}
      <radialGradient id={`${p}bearFur`} cx="36%" cy="26%" r="82%">
        <stop offset="0%" stopColor="#9B725D" />
        <stop offset="48%" stopColor="#704D3C" />
        <stop offset="88%" stopColor="#4E3327" />
        <stop offset="100%" stopColor="#38231A" />
      </radialGradient>
      {/* Crow: slate-midnight indigo */}
      <radialGradient id={`${p}crowFur`} cx="36%" cy="26%" r="82%">
        <stop offset="0%" stopColor="#567282" />
        <stop offset="48%" stopColor="#2C424E" />
        <stop offset="100%" stopColor="#142027" />
      </radialGradient>
      <radialGradient id={`${p}crowHead`} cx="36%" cy="26%" r="82%">
        <stop offset="0%" stopColor="#455661" />
        <stop offset="46%" stopColor="#1E252A" />
        <stop offset="100%" stopColor="#101417" />
      </radialGradient>

      {/* Vessel gradients */}
      <linearGradient id={`${p}glass`} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#CBE0E2" />
        <stop offset="30%" stopColor="#F3F9FA" />
        <stop offset="72%" stopColor="#D7E7E9" />
        <stop offset="100%" stopColor="#B3CED1" />
      </linearGradient>
      <linearGradient id={`${p}coffee`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#8F4C2B" />
        <stop offset="100%" stopColor="#422011" />
      </linearGradient>
      <linearGradient id={`${p}metal`} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#B9C1C7" />
        <stop offset="28%" stopColor="#F2F4F6" />
        <stop offset="56%" stopColor="#CFD6DB" />
        <stop offset="100%" stopColor="#8D979F" />
      </linearGradient>
      <linearGradient id={`${p}kettle`} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#4A423D" />
        <stop offset="34%" stopColor="#26211E" />
        <stop offset="100%" stopColor="#110E0D" />
      </linearGradient>
    </defs>
  );
}

/** Chalky risograph ground pool uniting character + vessel (no floating) */
function GroundPool({ p, cx = 56, rx = 44 }) {
  return (
    <g className="bt-svg-ground" aria-hidden="true">
      <ellipse cx={cx} cy="110" rx={rx} ry="4.4" fill="#9A8F82" opacity="0.22" />
      <ellipse cx={cx} cy="110" rx={rx} ry="4.4" fill={`url(#${p}dots)`} />
      <ellipse cx="67" cy="110" rx="22" ry="2.8" fill={INK} opacity="0.14" />
      <ellipse cx="23" cy="110" rx="12" ry="2.1" fill={INK} opacity="0.13" />
    </g>
  );
}

function SteamPair({ d1, d2, active }) {
  if (!active) return null;
  return (
    <g className="bt-svg-steam" fill="none" strokeLinecap="round">
      <path d={d1} pathLength="1" stroke={TERRA_LIGHT} strokeWidth="2" className="bt-svg-steam-line s1" />
      <path d={d2} pathLength="1" stroke="#2D898D" strokeWidth="1.55" className="bt-svg-steam-line s2" />
    </g>
  );
}

/** Soft lineless folded neckerchief + terracotta coffee-bean enamel pin */
function Neckerchief({ p, cx = 66, y = 75, w = 21, pinX = 74, pinY = 82 }) {
  return (
    <g className="bt-svg-scarf">
      {/* Soft cast shadow on chest */}
      <path
        d={`M${cx - w + 1} ${y + 2} Q${cx - 2} ${y + 13} ${cx + w} ${y + 2} C${cx + w - 3} ${y + 13}, ${cx + 7} ${y + 21}, ${cx - 2} ${y + 22.5} C${cx - 10} ${y + 21}, ${cx - w + 2} ${y + 13}, ${cx - w + 1} ${y + 2} Z`}
        fill={INK}
        opacity="0.17"
      />
      {/* Back folded triangle */}
      <path
        d={`M${cx - w} ${y} C${cx - w * 0.42} ${y + 5}, ${cx + w * 0.35} ${y + 5}, ${cx + w} ${y} C${cx + w - 2} ${y + 10}, ${cx + w * 0.58} ${y + 15}, ${cx + 1} ${y + 20.5} C${cx - 6} ${y + 18}, ${cx - w * 0.68} ${y + 13}, ${cx - w + 1} ${y + 8} Z`}
        fill={`url(#${p}aquaDeep)`}
      />
      {/* Subtle stipple shadow on lower scarf */}
      <path
        d={`M${cx - w} ${y} C${cx - w * 0.42} ${y + 5}, ${cx + w * 0.35} ${y + 5}, ${cx + w} ${y} C${cx + w - 2} ${y + 10}, ${cx + w * 0.58} ${y + 15}, ${cx + 1} ${y + 20.5} C${cx - 6} ${y + 18}, ${cx - w * 0.68} ${y + 13}, ${cx - w + 1} ${y + 8} Z`}
        fill={`url(#${p}dots)`}
        opacity="0.55"
      />
      {/* Upper sunlit aqua collar */}
      <path
        d={`M${cx - w} ${y} C${cx - w * 0.4} ${y + 5.2}, ${cx + w * 0.38} ${y + 5.2}, ${cx + w} ${y} C${cx + w * 0.58} ${y + 8}, ${cx + w * 0.22} ${y + 10.6}, ${cx - 1} ${y + 11} C${cx - w * 0.38} ${y + 10.5}, ${cx - w * 0.7} ${y + 7.5}, ${cx - w} ${y} Z`}
        fill={`url(#${p}aquaTop)`}
      />
      {/* Side fold tail */}
      <path
        d={`M${pinX - 1.5} ${pinY + 1} C${pinX + 1.5} ${pinY + 6.5}, ${pinX + 5.2} ${pinY + 10}, ${pinX + 6.6} ${pinY + 13.5} C${pinX + 3} ${pinY + 12.6}, ${pinX - 1} ${pinY + 9.8}, ${pinX - 3.6} ${pinY + 4.4} Z`}
        fill={`url(#${p}aquaDeep)`}
      />
      {/* Terracotta coffee-bean pin */}
      <g transform={`translate(${pinX} ${pinY}) rotate(-22)`}>
        <ellipse cx="0" cy="0" rx="3.4" ry="4.2" fill={TERRA} />
        <path d="M0 -3.2 C0.9 -1.1, -0.9 1.1, 0 3.2" fill="none" stroke="#6E1E10" strokeWidth="0.95" strokeLinecap="round" />
        <circle cx="-1.1" cy="-1.5" r="0.85" fill="#FFE6D6" opacity="0.85" />
      </g>
    </g>
  );
}

/** Gouache eyes: serene solid form + subtle 4-point star glint + gaze angled left toward vessel */
function GouacheEyes({
  lx,
  rx,
  y,
  mood,
  pupil = INK,
  glint = '#FFF6E8',
  r = 3.8,
  arcColor = INK,
  ringColor = null,
  gazeX = -0.8
}) {
  if (mood === 'sleepy') {
    return (
      <g fill="none" stroke={arcColor} strokeWidth="2.2" strokeLinecap="round">
        <path d={`M${lx - 4.4} ${y + 0.5} Q${lx} ${y + 3.8} ${lx + 4.4} ${y + 0.5}`} />
        <path d={`M${rx - 4.4} ${y + 0.5} Q${rx} ${y + 3.8} ${rx + 4.4} ${y + 0.5}`} />
      </g>
    );
  }
  if (mood === 'happy' || mood === 'streak') {
    return (
      <g fill="none" stroke={arcColor} strokeWidth="2.3" strokeLinecap="round">
        <path d={`M${lx - 4.4} ${y + 1.8} Q${lx} ${y - 3.6} ${lx + 4.4} ${y + 1.8}`} />
        <path d={`M${rx - 4.4} ${y + 1.8} Q${rx} ${y - 3.6} ${rx + 4.4} ${y + 1.8}`} />
      </g>
    );
  }

  return (
    <g className="bt-svg-eyes">
      {[lx, rx].map((ex) => (
        <g key={ex}>
          {ringColor && <circle cx={ex} cy={y} r={r + 1.4} fill={ringColor} />}
          <circle cx={ex + gazeX * 0.45} cy={y + 0.2} r={r} fill={pupil} />
          {/* Delicate 4-point cream star catchlight (signature gouache warmth) */}
          <path
            d={`M${ex + gazeX * 0.6 - 1.2} ${y - 1.2} l0.55 -1.1 l0.55 1.1 l1.1 0.55 l-1.1 0.55 l-0.55 1.1 l-0.55 -1.1 l-1.1 -0.55 z`}
            fill={glint}
            opacity="0.95"
          />
          <circle cx={ex + gazeX * 0.3 + r * 0.34} cy={y + r * 0.38} r="0.65" fill={glint} opacity="0.72" />
        </g>
      ))}
    </g>
  );
}

function SoftBlush({ lx, rx, y, color = '#EB8D84', opacity = 0.42 }) {
  return (
    <g aria-hidden="true" opacity={opacity}>
      <ellipse cx={lx} cy={y} rx="4.6" ry="2.5" fill={color} />
      <ellipse cx={rx} cy={y} rx="4.6" ry="2.5" fill={color} />
    </g>
  );
}

/* ── 1. KURO — Black Cat (3/4 serene pose, tall curled tail, porcelain espresso cup) ── */
function CatArtwork({ p, mood, showSteam }) {
  return (
    <>
      <GroundPool p={p} cx={58} rx={44} />
      <g className="bt-svg-body">
        <path
          d="M86 104 C102 103, 108 86, 100 72 C97 66, 100 59, 106 59"
          fill="none"
          stroke={`url(#${p}catFur)`}
          strokeWidth="6.8"
          strokeLinecap="round"
        />
        <path
          d="M49 77 C41 86, 41 101, 46 109 C48 110.6, 86 110.6, 89 109 C94 101, 93 86, 86 77 Z"
          fill={`url(#${p}catFur)`}
        />
        <Neckerchief p={p} cx={66} y={76} w={20} pinX={74} pinY={82} />
      </g>

      {/* Subtle 3/4 head tilt (-4.5°) gazing serenely toward espresso cup */}
      <g className="bt-svg-head">
        <g transform="rotate(-4.5 66 74)">
          <path d="M44 48 C39 36, 38 22, 42 15 C49 18, 57 26, 61 35 Z" fill={`url(#${p}catFur)`} />
          <path d="M88 47 C93 36, 95 23, 92 17 C86 20, 78 27, 74 35 Z" fill={`url(#${p}catFur)`} />
          <path d="M47 41 C44 33, 44 26, 45 22 C49 25, 54 30, 57 36 Z" fill="#5E463F" opacity="0.65" />
          <path d="M86 41 C89 33, 89 27, 88 24 C84 26, 80 31, 77 36 Z" fill="#5E463F" opacity="0.65" />
          <path
            d="M39 53 C39 34, 52 29, 67 29 C82 29, 95 34, 95 53 C95 69, 82 77, 66 77 C50 77, 39 69, 39 53 Z"
            fill={`url(#${p}catFur)`}
          />
          <g stroke={CREAM} strokeWidth="1.2" strokeLinecap="round" opacity="0.48">
            <path d="M43 58 L33 56" />
            <path d="M44 62 L34 64" />
            <path d="M88 58 L97 56" />
            <path d="M87 62 L96 64" />
          </g>
          <SoftBlush lx={47} rx={81} y={60} color="#E07D6B" opacity={0.3} />
          <GouacheEyes lx={53} rx={74} y={51} mood={mood} pupil="#2F9A9E" r={4.0} arcColor={CREAM} gazeX={-1} />
          <path d="M60 58.2 C60 57, 65.8 57, 65.8 58.2 C65.8 60, 63.6 61.8, 62.9 61.8 C62.2 61.8, 60 60, 60 58.2 Z" fill={TERRA_LIGHT} />
          <path d="M62.9 61.8 Q60.8 64.5 59 63.2 M62.9 61.8 Q65 64.5 66.8 63.2" fill="none" stroke={CREAM} strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
        </g>
      </g>

      {/* Static lineless porcelain espresso cup & saucer */}
      <g className="bt-svg-cup">
        <ellipse cx="23" cy="107.8" rx="15" ry="2.8" fill="#D4C9BA" />
        <path d="M12.5 91.5 C6.8 91.5, 6.8 100.5, 13.5 101" fill="none" stroke="#CFC2B2" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M11 87 L35 87 L32.8 103 C32.3 105.8, 30 107.2, 23 107.2 C16 107.2, 13.7 105.8, 13.2 103 Z" fill={`url(#${p}cupCream)`} />
        <path d="M12.2 93 L33.8 93 L33.2 96.4 L12.8 96.4 Z" fill={`url(#${p}aquaTop)`} />
        <ellipse cx="23" cy="87" rx="12" ry="2.3" fill="#5A301D" />
        <ellipse cx="20" cy="86.6" rx="4.2" ry="0.7" fill="#AA7048" opacity="0.82" />
      </g>

      <SteamPair d1="M21 81 C17 74, 25 68, 20 59" d2="M27 80 C30 74, 24 68, 28 61" active={showSteam} />
    </>
  );
}

/* ── 2. REN — Red Fox (3/4 poised pose, lush cream-tipped tail, ribbed V60 & glass server) ── */
function FoxArtwork({ p, mood, showSteam }) {
  return (
    <>
      <GroundPool p={p} cx={57} rx={45} />
      <g className="bt-svg-body">
        {/* Lush sweeping fox tail */}
        <path
          d="M84 104 C98 104, 110 92, 110 76 C110.5 68, 107 61, 101.5 57 C96 64, 91 74, 88 86 C85 95, 83 101, 84 104 Z"
          fill={`url(#${p}foxFur)`}
        />
        <path
          d="M101.5 57 C107 61, 110.5 68, 110 76 C106 73, 101.5 72.5, 98 74.5 C97.2 70, 98.2 63, 101.5 57 Z"
          fill={`url(#${p}cream)`}
        />
        {/* Poised torso */}
        <path
          d="M49 77 C42 86, 42 101, 46 109 C48 110.6, 84 110.6, 87 109 C91 101, 90 86, 83 77 Z"
          fill={`url(#${p}foxFur)`}
        />
        <path d="M53 78 L77 78 C78 92, 72 104, 65 110 C58 104, 52 92, 53 78 Z" fill={`url(#${p}cream)`} />
        <Neckerchief p={p} cx={65} y={76} w={20} pinX={73} pinY={82} />
      </g>

      <g className="bt-svg-head">
        <g transform="rotate(-5 65 74)">
          <path d="M41 47 C36 33, 35 19, 38 13 C46 17, 55 25, 61 34 Z" fill={`url(#${p}foxFur)`} />
          <path d="M88 47 C94 34, 96 20, 93 15 C85 19, 77 26, 71 35 Z" fill={`url(#${p}foxFur)`} />
          <path d="M43 40 C39.5 31, 39.5 24, 41 19 C46 23, 51 29, 54 36 Z" fill="#2A1C18" />
          <path d="M86 40 C89.5 31, 90.5 25, 89 21 C84 24, 79 29, 76 36 Z" fill="#2A1C18" />
          {/* Lineless sculpted head */}
          <path
            d="M35 53 C37 34, 51 29, 66 29 C81 29, 95 34, 97 53 C94 62, 83 70, 75 74 C70 76.5, 60 76.5, 55 74 C47 70, 38 62, 35 53 Z"
            fill={`url(#${p}foxFur)`}
          />
          {/* Plush cream cheek ruffs */}
          <path d="M35 53 C45 53, 54 59, 65 75.5 C53 75, 40 66, 35 53 Z" fill={`url(#${p}cream)`} />
          <path d="M97 53 C87 53, 77 59, 65 75.5 C77 75, 91 66, 97 53 Z" fill={`url(#${p}cream)`} />
          <SoftBlush lx={44} rx={80} y={60} color="#F27966" opacity={0.4} />
          <GouacheEyes lx={52} rx={72} y={49} mood={mood} pupil={INK} r={3.6} gazeX={-1} />
          <path d="M57.5 61.5 C57.5 60, 65.5 60, 65.5 61.5 C65.5 64, 63 66.2, 61.5 66.2 C60 66.2, 57.5 64, 57.5 61.5 Z" fill={INK} />
          <circle cx="60.2" cy="61.5" r="0.9" fill={CREAM} opacity="0.8" />
        </g>
      </g>

      {/* Static lineless V60 & glass server */}
      <g className="bt-svg-cup">
        <path d="M12.5 94 C7.5 94, 7.5 103, 12 103.5" fill="none" stroke="#B6CFD2" strokeWidth="2.3" strokeLinecap="round" />
        <path d="M13 91 L33 91 L34.8 106 C34.8 108.5, 32.5 109.8, 23 109.8 C13.5 109.8, 11.2 108.5, 11.2 106 Z" fill={`url(#${p}glass)`} />
        <path d="M12 100.5 L34 100.5 L34.2 106 C34.2 107.8, 32 108.8, 23 108.8 C14 108.8, 11.8 107.8, 11.8 106 Z" fill={`url(#${p}coffee)`} />
        <ellipse cx="23" cy="100.5" rx="11" ry="1.4" fill="#B2693D" opacity="0.85" />
        <path d="M16 93.5 L15 105.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.72" />
        {/* Cone with sculpted right shadow plane so it reads cleanly on light paper */}
        <path d="M9.5 76.5 L36.5 76.5 L27 91 L19 91 Z" fill={`url(#${p}cream)`} />
        <path d="M23 76.5 L36.5 76.5 L27 91 L23 91 Z" fill="#D9CFC1" opacity="0.72" />
        <path d="M15 76.5 L20.5 91 M23 76.5 L23 91 M31 76.5 L25.5 91" stroke="#C5B9A9" strokeWidth="1.2" strokeLinecap="round" />
        <rect x="13" y="90" width="20" height="2.4" rx="1.2" fill={AQUA_MID} />
        <rect x="13" y="79" width="20" height="1.5" rx="0.75" fill={AQUA_LIGHT} opacity="0.75" />
      </g>

      <SteamPair d1="M20 72 C17 65, 24 59, 19 50" d2="M26 71 C29 65, 23 59, 27 52" active={showSteam} />
    </>
  );
}

/* ── 3. MOCHI — Shiba Inu (3/4 warm pose, curled tail, dipped stoneware mug) ── */
function ShibaArtwork({ p, mood, showSteam }) {
  return (
    <>
      <GroundPool p={p} cx={57} rx={45} />
      <g className="bt-svg-body">
        {/* Fluffy curled Shiba tail */}
        <path
          d="M87 100 C98 101, 108 93, 106 82 C104 75, 96 73, 91 79 C87 83, 89 89, 94 89"
          fill="none"
          stroke={`url(#${p}shibaFur)`}
          strokeWidth="10"
          strokeLinecap="round"
        />
        {/* Soft cream tail curl highlight + inner coil shadow */}
        <path d="M91 79 C87 83, 89 89, 94 89" fill="none" stroke="#855126" strokeWidth="2.4" strokeLinecap="round" opacity="0.4" />
        <path d="M100 80 C103 83, 102 89, 96 93" fill="none" stroke="#F8F1E7" strokeWidth="3.2" strokeLinecap="round" opacity="0.78" />
        <path
          d="M45 77 C38 86, 38 100, 42 109 C44 110.6, 88 110.6, 91 109 C95 100, 94 86, 87 77 Z"
          fill={`url(#${p}shibaFur)`}
        />
        <path d="M53 78 L79 78 C80 92, 75 104, 66 110 C57 104, 52 92, 53 78 Z" fill={`url(#${p}cream)`} />
        <Neckerchief p={p} cx={66} y={76} w={21} pinX={75} pinY={82} />
      </g>

      <g className="bt-svg-head">
        <g transform="rotate(-4 66 74)">
          <path d="M41 47 C39 36, 40 24, 44 19 C50 21, 57 28, 61 36 Z" fill={`url(#${p}shibaFur)`} />
          <path d="M90 47 C93 36, 93 25, 90 21 C84 22, 77 29, 73 36 Z" fill={`url(#${p}shibaFur)`} />
          <path d="M44 41 C43 35, 43 29, 45 25 C49 28, 53 31, 56 37 Z" fill={`url(#${p}cream)`} />
          <path d="M88 41 C89 35, 89 30, 88 26 C84 28, 80 31, 78 37 Z" fill={`url(#${p}cream)`} />
          <path
            d="M36 54 C36 34, 50 29, 67 29 C84 29, 98 34, 98 54 C98 70, 84 78, 66 78 C49 78, 36 70, 36 54 Z"
            fill={`url(#${p}shibaFur)`}
          />
          <path
            d="M41 58 C41 51, 52 50, 59 55 C62 57, 68 57, 71 55 C78 50, 89 51, 89 58 C89 69.5, 79 76.5, 65 76.5 C51 76.5, 41 69.5, 41 58 Z"
            fill={`url(#${p}cream)`}
          />
          <ellipse cx="53" cy="40.5" rx="4.2" ry="2.4" fill="#FAF4EC" />
          <ellipse cx="73" cy="40.5" rx="4.2" ry="2.4" fill="#FAF4EC" />
          <SoftBlush lx={44} rx={82} y={62} color="#EC8D84" opacity={0.44} />
          <GouacheEyes lx={52} rx={73} y={50} mood={mood} pupil={INK} r={3.6} gazeX={-0.9} />
          <ellipse cx="62.5" cy="59" rx="4.2" ry="2.9" fill={INK} />
          <circle cx="61.2" cy="58.1" r="0.95" fill={CREAM} opacity="0.8" />
          <path d="M62.5 61.9 Q59.5 66 56.8 63.8 M62.5 61.9 Q65.5 66 68.2 63.8" fill="none" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
        </g>
      </g>

      {/* Static lineless dipped stoneware mug */}
      <g className="bt-svg-cup">
        <path d="M12.5 92.5 C6.8 92.5, 6.8 103, 13.5 103.2" fill="none" stroke="#CFC2B2" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M11 88 L35 88 L33 106.5 C32.5 108.8, 30.2 109.8, 23 109.8 C15.8 109.8, 13.5 108.8, 13 106.5 Z" fill={`url(#${p}cupCream)`} />
        <path d="M12.2 97 C16.8 100, 21 95.5, 25.5 98 C29 99.8, 31.8 97.2, 34 98 L33 106.5 C32.5 108.8, 30.2 109.8, 23 109.8 C15.8 109.8, 13.5 108.8, 13 106.5 Z" fill={`url(#${p}shibaFur)`} opacity="0.86" />
        <ellipse cx="23" cy="88" rx="12" ry="2.2" fill="#5A301D" />
        <ellipse cx="19.5" cy="87.6" rx="3.8" ry="0.65" fill="#AA7048" opacity="0.78" />
      </g>

      <SteamPair d1="M20 82 C17 75, 24 69, 19 61" d2="M26 81 C29 75, 23 69, 27 63" active={showSteam} />
    </>
  );
}

/* ── 4. NOCTIS — Owl (3/4 dignified oval body, tucked wings, matte gooseneck kettle) ── */
function OwlArtwork({ p, mood, showSteam }) {
  return (
    <>
      <GroundPool p={p} cx={57} rx={44} />
      <g className="bt-svg-body">
        <path
          d="M46 75 C38 84, 38 101, 46 109.5 C52 111, 82 111, 88 109.5 C96 101, 96 84, 88 75 Z"
          fill={`url(#${p}owlFur)`}
        />
        <path d="M53 78 C50 91, 53 104, 67 110 C81 104, 84 91, 81 78 Z" fill={`url(#${p}cream)`} />
        {/* Delicate feather chevrons */}
        <g fill="none" stroke="#8F6A5A" strokeWidth="1.4" strokeLinecap="round" opacity="0.45">
          <path d="M59 98.5 Q62 101 65 98.5 M69 98.5 Q72 101 75 98.5" />
          <path d="M63 104 Q67 106.5 71 104" />
        </g>
        {/* Tucked layered wings */}
        <path d="M45 79 C37 86, 38 102, 47 108 C47 98, 49 88, 52 80 Z" fill="#2A1914" />
        <path d="M89 79 C97 86, 96 102, 87 108 C87 98, 85 88, 82 80 Z" fill="#2A1914" />
        <Neckerchief p={p} cx={67} y={76} w={20} pinX={75} pinY={82} />
      </g>

      <g className="bt-svg-head">
        <g transform="rotate(-4 67 74)">
          <path d="M42 42 C38 31, 37 22, 40 17 C46 20, 52 26, 57 34 Z" fill={`url(#${p}owlFur)`} />
          <path d="M90 42 C94 31, 96 22, 93 18 C87 21, 81 27, 76 34 Z" fill={`url(#${p}owlFur)`} />
          <path
            d="M39 53 C39 34, 52 29, 67 29 C82 29, 95 34, 95 53 C95 69, 82 77, 67 77 C52 77, 39 69, 39 53 Z"
            fill={`url(#${p}owlFur)`}
          />
          {/* Soft cream facial discs + refined thin espresso wire spectacles */}
          <circle cx="53" cy="51" r="11.2" fill={`url(#${p}cream)`} />
          <circle cx="75" cy="51" r="11.2" fill={`url(#${p}cream)`} />
          <circle cx="53" cy="51" r="11.2" fill="none" stroke="#3A261E" strokeWidth="1.2" opacity="0.72" />
          <circle cx="75" cy="51" r="11.2" fill="none" stroke="#3A261E" strokeWidth="1.2" opacity="0.72" />
          <line x1="63.6" y1="51" x2="64.4" y2="51" stroke="#3A261E" strokeWidth="1.3" strokeLinecap="round" opacity="0.72" />
          <GouacheEyes lx={53} rx={75} y={51} mood={mood} pupil={INK} r={4.2} gazeX={-1} />
          <path d="M60 58 L68 58 C67 62.5, 65.2 66.8, 64 67.6 C62.8 66.8, 61 62.5, 60 58 Z" fill={TERRA} />
          <path d="M62.4 59.5 L63.8 64" stroke={TERRA_LIGHT} strokeWidth="1.1" strokeLinecap="round" opacity="0.72" />
        </g>
      </g>

      {/* Static matte gooseneck kettle */}
      <g className="bt-svg-cup">
        <path d="M14 98 C6.8 97, 6.8 84, 11 77" fill="none" stroke="#3D3430" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M14 98 C6.8 97, 6.8 84, 11 77" fill="none" stroke="#6E615A" strokeWidth="1.0" strokeLinecap="round" opacity="0.65" />
        <path d="M35 88 C41 88, 41 99, 36.5 100" fill="none" stroke="#2D2724" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M15 84 L34 84 L37.5 108 C37.5 109.2, 36.4 109.8, 35 109.8 L14 109.8 C12.6 109.8, 11.5 109.2, 11.5 108 Z" fill={`url(#${p}kettle)`} />
        <path d="M14.5 81 C14.5 77.5, 34.5 77.5, 34.5 81 Z" fill={`url(#${p}aquaDeep)`} />
        <circle cx="24.5" cy="76" r="2.7" fill={TERRA} />
        <circle cx="23.7" cy="75.2" r="0.8" fill="#FFE6D6" opacity="0.8" />
      </g>

      <SteamPair d1="M11 72 C9 65, 15 59, 11 51" d2="M16 71 C19 65, 14 59, 17 54" active={showSteam} />
    </>
  );
}

/* ── 5. KUMA — Bear (3/4 broad cozy walnut bear, faceted aluminum Moka pot) ── */
function BearArtwork({ p, mood, showSteam }) {
  return (
    <>
      <GroundPool p={p} cx={58} rx={47} />
      <g className="bt-svg-body">
        <path
          d="M44 76 C35 84, 34 99, 38 109 C40 110.6, 94 110.6, 97 109 C101 99, 100 84, 91 76 Z"
          fill={`url(#${p}bearFur)`}
        />
        <ellipse cx="67" cy="103.5" rx="15" ry="7" fill="#EFE2D3" opacity="0.22" />
        <Neckerchief p={p} cx={67} y={76} w={23} pinX={77} pinY={82} />
      </g>

      <g className="bt-svg-head">
        <g transform="rotate(-3.5 67 74)">
          <circle cx="42" cy="34" r="10.4" fill={`url(#${p}bearFur)`} />
          <circle cx="91" cy="34" r="10.4" fill={`url(#${p}bearFur)`} />
          <circle cx="42" cy="34" r="5" fill="#462E23" />
          <circle cx="91" cy="34" r="5" fill="#462E23" />
          <path
            d="M36 53 C36 33, 50 28, 67 28 C84 28, 98 33, 98 53 C98 70, 84 78, 67 78 C50 78, 36 70, 36 53 Z"
            fill={`url(#${p}bearFur)`}
          />
          <ellipse cx="64" cy="61.5" rx="13.5" ry="9.8" fill={`url(#${p}cream)`} />
          <SoftBlush lx={44} rx={84} y={59} color="#E68A7D" opacity={0.34} />
          <GouacheEyes lx={52} rx={75} y={48.5} mood={mood} pupil={INK} r={3.6} gazeX={-0.8} />
          <ellipse cx="63.5" cy="58" rx="4.6" ry="3.2" fill={INK} />
          <circle cx="62" cy="57.1" r="1" fill={CREAM} opacity="0.82" />
          <path d="M63.5 61.2 Q60.2 65.5 57.6 63.5 M63.5 61.2 Q66.8 65.5 69.4 63.5" fill="none" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
        </g>
      </g>

      {/* Static lineless faceted Italian Moka pot */}
      <g className="bt-svg-cup" transform="translate(-1.5 0)">
        <path d="M33 83 L38.5 83 L38.5 94 L33.5 96" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M14 94 L31.5 94 L34.2 109.5 L11.3 109.5 Z" fill={`url(#${p}metal)`} />
        <circle cx="16.5" cy="99.5" r="1.4" fill={TERRA} />
        <rect x="14.5" y="90.5" width="16.5" height="3.6" rx="1" fill="#2A2421" />
        <path d="M11 80 L34.5 80 L31 90.5 L14.5 90.5 Z" fill={`url(#${p}metal)`} />
        <path d="M11 80 L22.8 73.5 L34.5 80 Z" fill="#2A2421" />
        <rect x="20.4" y="69.5" width="4.8" height="4.2" rx="1.3" fill="#2A2421" />
      </g>

      <SteamPair d1="M18.5 67 C15.5 60, 22.5 54, 17.5 46" d2="M23.5 66 C26.5 60, 20.5 54, 24.5 47" active={showSteam} />
    </>
  );
}

/* ── 6. SORA — Crow (3/4 sleek raven silhouette, layered wings, flared tasting glass) ── */
function CrowArtwork({ p, mood, showSteam }) {
  return (
    <>
      <GroundPool p={p} cx={58} rx={44} />
      <g className="bt-svg-body">
        <path d="M84 102 L102 107.5 L99.5 98 L85 95 Z" fill="#172229" />
        <path
          d="M49 76 C41 85, 41 100, 47 109.5 C52 111, 82 111, 87 109.5 C93 100, 93 85, 85 76 Z"
          fill={`url(#${p}crowFur)`}
        />
        <path d="M48 78 C39 86, 40 102, 50 108.5 C51 99, 52 88, 53 80 Z" fill="#182228" />
        <path d="M86 78 C95 86, 94 102, 84 108.5 C83 99, 82 88, 81 80 Z" fill="#182228" />
        <path d="M45 85 C44 92, 45 99, 48 103.5 M89 85 C90 92, 89 99, 86 103.5" fill="none" stroke="#6B8B9C" strokeWidth="1.4" strokeLinecap="round" opacity="0.62" />
        <Neckerchief p={p} cx={67} y={76} w={19} pinX={75} pinY={82} />
      </g>

      <g className="bt-svg-head">
        <g transform="rotate(-5 67 74)">
          <path d="M52 35 C56 20, 70 16, 81 23 C73 24, 67 27, 61 34 Z" fill={`url(#${p}crowHead)`} />
          <path d="M64 33 C70 25, 80 22, 88 27 C80 28, 74 30, 69 34 Z" fill={`url(#${p}crowFur)`} />
          <path
            d="M40 53 C40 34, 52 29, 67 29 C82 29, 94 34, 94 53 C94 69, 82 77, 66 77 C50 77, 40 69, 40 53 Z"
            fill={`url(#${p}crowHead)`}
          />
          <GouacheEyes lx={53} rx={73} y={49.5} mood={mood} pupil="#2F9A9E" r={3.9} arcColor={CREAM} gazeX={-1} />
          {/* Sculpted ochre-gold geometric beak slightly turned left */}
          <path d="M56.5 56 C60.5 54.4, 65.5 54.4, 69.5 56 L61.5 68.5 Z" fill="#D59A5E" />
          <path d="M59.2 57.5 L61.6 64.2" stroke="#F4D3AF" strokeWidth="1.4" strokeLinecap="round" opacity="0.82" />
        </g>
      </g>

      {/* Static lineless flared specialty tasting glass */}
      <g className="bt-svg-cup">
        <path d="M12.5 87.5 L33.5 87.5 L30.2 106.8 C29.8 108.8, 28.5 109.8, 23 109.8 C17.5 109.8, 16.2 108.8, 15.8 106.8 Z" fill={`url(#${p}glass)`} />
        <path d="M14.7 96 L31.3 96 L29.7 106.2 C29.4 107.6, 28.2 108.5, 23 108.5 C17.8 108.5, 16.6 107.6, 16.3 106.2 Z" fill={`url(#${p}coffee)`} />
        <ellipse cx="23" cy="96" rx="8.3" ry="1.5" fill="#BE7342" />
        <path d="M16.8 90 L18.4 105" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
      </g>

      <SteamPair d1="M20 82 C17 75, 24 69, 19 61" d2="M26 81 C29 75, 23 69, 27 63" active={showSteam} />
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
  const uid = useId().replace(/:/g, '');
  const prefix = `btc-${uid}-`;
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
      <HalftoneDefs p={prefix} />
      <Artwork p={prefix} mood={mood} showSteam={showSteam} />
    </svg>
  );
}
