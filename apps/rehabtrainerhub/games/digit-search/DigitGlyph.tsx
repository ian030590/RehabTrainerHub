import type { Settings } from './settings';

function Wheel({ x, y, radius }: { x: number; y: number; radius: number }) {
  return <g>
    <circle cx={x} cy={y} r={radius} fill="#333333" />
    <circle cx={x} cy={y} r={radius * .55} fill="#d6d6d6" strokeWidth="2.4" />
    <circle cx={x} cy={y} r={radius * .18} fill="white" stroke="none" />
  </g>;
}

export function DigitGlyph({ value, appearance }: { value: number; appearance: Settings['digitAppearance'] }) {
  if (appearance === 'plain') return <span aria-hidden="true">{value}</span>;
  return <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    {appearance === 'train' && <>
      <rect x="6" y="62" width="74" height="10" rx="3" fill="#4b4b4b" />
      <path d="M14 62L2 76H16Z" fill="#f77f00" />
      <path d="M24 22Q0 24 0 44Q0 58 22 58H24Z" fill="#ffd166" />
      <rect x="24" y="20" width="40" height="40" rx="10" fill="white" />
      <rect x="66" y="20" width="26" height="40" rx="8" fill="#3b5bd6" />
      <rect x="72" y="28" width="14" height="14" rx="3" fill="#bfe3ff" strokeWidth="2.4" />
      <path d="M62 20Q64 10 78 10H92V20Z" fill="#e63946" />
      <rect x="26" y="8" width="12" height="14" rx="2" fill="#3b5bd6" />
      <rect x="22" y="4" width="20" height="5" rx="2" fill="#e63946" />
      {[20, 40, 60].map(x => <Wheel key={x} x={x} y={80} radius={9} />)}
    </>}
    {appearance === 'car' && <>
      <rect x="4" y="34" width="92" height="32" rx="10" fill="#e63946" />
      <path d="M28 34L34 16Q36 10 46 10H58Q68 10 70 16L76 34Z" fill="#e63946" />
      {[38, 56].map(x => <rect key={x} x={x} y="17" width="13" height="12" rx="3" fill="#bfe3ff" strokeWidth="2.4" />)}
      <rect x="30" y="36" width="40" height="28" rx="6" fill="white" />
      {[0, 90].map(x => <rect key={x} x={x} y="62" width="10" height="9" rx="3" fill="#4b4b4b" />)}
      <ellipse cx="11" cy="50" rx="4" ry="6" fill="#ffd166" />
      <ellipse cx="89" cy="50" rx="3.5" ry="5" fill="#ff5d5d" />
      {[20, 80].map(x => <Wheel key={x} x={x} y={78} radius={11} />)}
    </>}
    {appearance === 'airplane' && <>
      <path d="M68 30L82 10L84 30Z" fill="#a5dcf7" />
      <rect x="22" y="18" width="56" height="10" rx="5" fill="#a5dcf7" />
      <ellipse cx="50" cy="50" rx="40" ry="22" fill="white" />
      <rect x="22" y="72" width="56" height="10" rx="5" fill="#a5dcf7" />
      <rect x="76" y="42" width="16" height="7" rx="3.5" fill="#a5dcf7" />
      <ellipse cx="26" cy="33" rx="7" ry="4.5" fill="#a5dcf7" strokeWidth="2.4" />
      <path d="M16 34Q0 38 0 50Q0 62 16 66Z" fill="#a5dcf7" />
    </>}
    <text x="50" y={appearance === 'train' ? 54 : appearance === 'car' ? 61 : 63}
      textAnchor="middle" fontWeight="700" fill="currentColor" stroke="none"
      fontSize={appearance === 'train' ? 30 : appearance === 'car' ? 26 : 32}>{value}</text>
  </svg>;
}
