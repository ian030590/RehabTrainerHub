import type { StimulusType } from './settings';

const angles: Record<string, number> = { right: 0, down: 90, left: 180, up: 270 };
const shapes: Record<string, React.ReactNode> = {
  circle: <circle cx="50" cy="50" r="46"/>,
  square: <rect x="6" y="6" width="88" height="88" rx="4"/>,
  triangle: <path d="M50 7 93 89H7Z"/>,
  diamond: <path d="M50 5 95 50 50 95 5 50Z"/>,
  heart: <path d="M50 89 13 54C-9 30 9 1 32 10Q43 13 50 24Q59 9 71 9C96 6 108 33 86 56Z"/>,
};

function Wheels({ centres }: { centres: number[] }) {
  return <>{centres.map(x => <circle key={x} cx={x} cy="56" r="7" />)}</>;
}

const vehicles: Record<string, React.ReactNode> = {
  car: <><path fillRule="evenodd" d="M5 54V42L18 37 30 23H61L75 36 91 39Q95 40 95 46V54ZM24 37H45V28H33ZM51 37H68L59 28H51Z"/><Wheels centres={[25,76]}/></>,
  truck: <><rect x="3" y="17" width="55" height="36" rx="2"/><path fillRule="evenodd" d="M61 53V29H81L96 42V53ZM67 41H88L78 33H67Z"/><Wheels centres={[20,44,79]}/></>,
  airplane: <path d="M5 46 10 42 26 40 12 24 18 22 44 38 79 34Q94 33 96 39Q96 43 84 45L56 48 31 67 23 65 39 48 16 50 6 56 3 54 9 47Z"/>,
  helicopter: <><path fillRule="evenodd" d="M7 37 37 41Q44 29 64 29Q85 31 94 46Q92 54 74 54H42L33 48 7 42ZM63 33 69 43H86Q77 34 63 33Z"/><path d="M29 19H85V23H60V31H55V23H29ZM7 29H12V43H7ZM47 54H51V60H72V54H76V60H87L82 64H36V60H47Z"/></>,
  train: <><path fillRule="evenodd" d="M6 23H59Q72 23 81 33L95 47Q98 54 91 54H6ZM13 30V40H25V30ZM30 30V40H42V30ZM47 30V40H57V30ZM63 30V40H81L71 30Z"/><Wheels centres={[21,42,73]}/><path d="M3 65H96V68H3Z"/></>,
  bus: <><path fillRule="evenodd" d="M5 53V23Q5 18 12 18H76Q84 18 89 27L95 37V53ZM12 25V38H26V25ZM31 25V38H46V25ZM51 25V38H65V25ZM70 25V38H88L80 25Z"/><Wheels centres={[24,76]}/></>,
  boat: <><path fillRule="evenodd" d="M5 46H96L82 63H21ZM18 43V29H37V20H61V29H77V43ZM25 33V39H33V33ZM39 33V39H47V33ZM53 33V39H61V33ZM67 33V39H72V33Z"/><path d="M42 11H48V22H42ZM53 11H59V22H53Z"/></>,
  speedboat: <><path fillRule="evenodd" d="M3 45 29 43 35 29H52L66 39 97 32Q87 51 65 57H22ZM37 41 58 39 49 33H40Z"/><path d="M9 63Q19 56 29 63T49 63T69 63T89 63" fill="none" stroke="currentColor" strokeWidth="3"/></>,
};

export function Stimulus({ type, symbol, size }: { type: StimulusType; symbol: string; size: number }) {
  if (type === 'E' || type === 'number') {
    return <span aria-hidden="true" className="text-symbol" style={{
      fontSize: size, transform: type === 'E' ? 'rotate(' + angles[symbol] + 'deg)' : undefined,
    }}>{type === 'E' ? 'E' : symbol}</span>;
  }
  const vehicle = type === 'vehicle';
  return <svg aria-hidden="true" focusable="false" width={size * (vehicle ? 1.25 : 1)} height={size}
    viewBox={vehicle ? '0 0 100 80' : '0 0 100 100'} fill="currentColor">
    {vehicle ? vehicles[symbol] : shapes[symbol]}
  </svg>;
}
