import { strokes } from './data/glyphs';
import { StrokeStyle } from './trials';

export function Glyph({ char, level = 4, hints = [] }: { char: string; level?: number; hints?: number[] }) {
  return <svg viewBox="0 0 1024 1024" role="img" aria-label={char} focusable="false" className="glyph">
    <g transform="translate(0, 900) scale(1, -1)">{strokes[char].map((path, index) => {
      const { red, width } = StrokeStyle(level, hints, index + 1);
      return <path key={index} d={path} className={red ? 'hint-stroke' : undefined}
        fill="currentColor" stroke={width ? 'currentColor' : 'none'} strokeWidth={width || undefined} strokeLinejoin="round" />;
    })}</g>
  </svg>;
}
