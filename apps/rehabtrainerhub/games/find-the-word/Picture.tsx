import type { ReactNode } from 'react';

/** A line-coloured outline with a coloured core, for handles, frames and rails. */
function Tube({ d, tone, width = 11 }: { d: string; tone: string; width?: number }) {
  return <><path d={d} fill="none" strokeWidth={width + 11} /><path d={d} className={`tube ${tone}`} strokeWidth={width} /></>;
}

const comb = Array.from({ length: 10 }, (_, index) => 47 + index * 12);

// One style: 200 x 200 grid, 5.5 px round outline, light from the upper left, six object colours from game.css.
const drawings: Record<string, ReactNode> = {
  apple: <>
    <path className="red" d="M100 64Q72 44 46 66 24 92 44 138 62 178 100 166 138 178 156 138 176 92 154 66 128 44 100 64Z" />
    <path className="light" d="M52 92Q54 80 64 74" />
    <path fill="none" d="M100 64Q98 46 104 28" />
    <path className="leaf" d="M106 48Q122 20 150 32 138 60 106 48Z" />
  </>,
  umbrella: <>
    <Tube d="M100 96V160a16 16 0 0 1-32 0" tone="wood" width={5} />
    <path fill="none" d="M100 26V14" />
    <path className="red" d="M18 106A82 82 0 0 1 182 106Q155 88 128 106 100 88 72 106 45 88 18 106Z" />
    <path className="honey" d="M100 24Q70 52 72 106 100 88 128 106 130 52 100 24Z" />
    <path className="light" d="M38 80Q46 60 60 50" />
  </>,
  scissors: <>
    <path className="pale" d="M64 16Q66 70 96 118L112 106Z" />
    <path className="pale" d="M136 16Q134 70 104 118L88 106Z" />
    <Tube d="M106 112L120 132" tone="red" width={7} />
    <Tube d="M94 112L80 132" tone="red" width={7} />
    <circle className="red" cx="134" cy="154" r="28" /><circle className="paper" cx="134" cy="154" r="14" />
    <circle className="red" cx="66" cy="154" r="28" /><circle className="paper" cx="66" cy="154" r="14" />
    <circle className="ink" cx="100" cy="104" r="4" />
  </>,
  toothbrush: <g transform="rotate(-38 100 100)">
    <path className="pale" d="M130 66H178V96H130Z" />
    <path fill="none" strokeWidth="3.5" d="M142 70V94M154 70V94M166 70V94" />
    <path className="red" d="M128 66Q126 50 140 52 146 40 156 50 168 42 172 52 184 52 180 66Z" />
    <path className="blue" d="M14 104Q14 94 26 94H112L126 90H182Q190 90 190 100T182 110H126L112 114H26Q14 114 14 104Z" />
    <path className="light" d="M30 102H84" />
  </g>,
  key: <g transform="rotate(-42 100 100)">
    <path className="honey" d="M84 90H184V134H170V118H160V128H144V110H84Z" />
    <circle className="honey" cx="54" cy="100" r="36" /><circle className="paper" cx="48" cy="100" r="13" />
    <path className="light" d="M30 86Q36 76 46 74" />
  </g>,
  cup: <g transform="translate(-4 -22)">
    <Tube d="M136 94H146Q168 94 168 114T146 134H132" tone="red" width={8} />
    <path className="red" d="M44 74V142Q44 172 74 172H108Q138 172 138 142V74Z" />
    <ellipse className="pale" cx="91" cy="74" rx="47" ry="13" /><ellipse className="shade" cx="93" cy="77" rx="33" ry="7" />
    <path className="light" d="M58 100V138" />
  </g>,
  clock: <>
    <circle className="blue" cx="100" cy="100" r="82" /><circle className="pale" cx="100" cy="100" r="64" />
    <path fill="none" d="M100 46V56M100 144V154M46 100H56M144 100H154" />
    <path fill="none" strokeWidth="4" d="M127 53l-3 6M147 73l-6 3M147 127l-6-3M127 147l-3-6M73 147l3-6M53 127l6-3M53 73l6 3M73 53l3 6" />
    <path fill="none" strokeWidth="8" d="M100 100L76 86" /><path fill="none" d="M100 100L134 74" />
    <circle className="red" cx="100" cy="100" r="7" />
    <path className="light" d="M29 82Q34 60 50 46" />
  </>,
  chair: <>
    <path className="wood" d="M66 122H76V166H66ZM124 122H134V166H124Z" />
    <path className="wood" d="M52 24Q52 14 62 14H138Q148 14 148 24V106H134V84H66V106H52Z" />
    <path className="honey" d="M66 30H134V70H66Z" />
    <path className="honey" d="M50 100H150L164 126H36Z" />
    <path className="wood" d="M38 126H54V186H38ZM146 126H162V186H146Z" />
    <path className="light" d="M74 38H98" />
  </>,
  shoe: <>
    <path className="blue" d="M24 62Q40 78 62 74 80 70 92 52L104 56Q118 88 146 98 180 106 182 140H20Z" />
    <path className="pale" d="M92 52L104 56Q118 88 146 98L132 114Q100 98 84 66Z" />
    <path fill="none" strokeWidth="5" d="M88 80L112 72M100 95L124 84M116 107L140 94" />
    <path className="pale" d="M16 140H184Q188 164 168 164H34Q16 164 16 140Z" />
    <path className="honey" d="M22 104Q46 104 50 138H20Z" />
  </>,
  spoon: <g transform="rotate(38 100 100)">
    <path className="pale" d="M93 84L89 178Q89 190 100 190T111 178L107 84Z" />
    <ellipse className="pale" cx="100" cy="48" rx="31" ry="41" />
    <ellipse className="shade" cx="102" cy="50" rx="19" ry="28" />
    <path className="light" d="M84 38Q86 26 94 20" />
  </g>,
  comb: <g transform="rotate(-14 100 100)">
    <path fill="none" strokeWidth="6" d={comb.map(x => `M${x} 88V144`).join('')} />
    <path className="red" d="M20 74Q20 56 38 56H162Q180 56 180 74V144H168V92H32V144H20Z" />
    <path className="light" d="M36 70H92" />
  </g>,
  lamp: <>
    <path fill="none" strokeWidth="5" d="M46 116L34 134M154 116L166 134M72 120L66 140M128 120L134 140" />
    <Tube d="M100 100V156" tone="wood" width={6} />
    <path className="honey" d="M66 22H134L162 100H38Z" />
    <path className="wood" d="M58 180Q58 154 100 154T142 180Z" />
    <path className="light" d="M74 38L62 74" />
  </>,
  teapot: <>
    <Tube d="M54 98Q16 84 18 118 22 146 58 142" tone="blue" width={7} />
    <path className="blue" d="M138 104Q160 104 162 76L184 70Q186 134 138 144Z" />
    <path className="pale" d="M72 160H128V174H72Z" />
    <ellipse className="blue" cx="100" cy="122" rx="54" ry="44" />
    <path className="pale" d="M62 86Q72 58 100 58T138 86Z" /><circle className="red" cx="100" cy="48" r="10" />
    <path className="light" d="M60 116Q64 100 76 94" />
  </>,
  glasses: <>
    <path fill="none" strokeWidth="8" d="M28 96L16 66Q14 50 30 50M172 96L184 66Q186 50 170 50" />
    <path fill="none" strokeWidth="8" d="M90 104Q100 88 110 104" />
    <circle className="sky" strokeWidth="9" cx="56" cy="112" r="37" /><circle className="sky" strokeWidth="9" cx="144" cy="112" r="37" />
    <path className="light" d="M40 116L58 94M128 116L146 94" />
  </>,
  backpack: <>
    <path fill="none" strokeWidth="8" d="M80 40V28Q80 16 100 16T120 28V40" />
    <path className="wood" d="M30 104Q30 94 42 94V162Q30 162 30 152ZM170 104Q170 94 158 94V162Q170 162 170 152Z" />
    <path className="red" d="M40 88Q40 34 100 34T160 88V164Q160 182 142 182H58Q40 182 40 164Z" />
    <path fill="none" strokeWidth="4" d="M58 92Q60 58 100 58T142 92" />
    <path className="honey" d="M60 114H140V154Q140 166 128 166H72Q60 166 60 154Z" />
    <path fill="none" strokeWidth="4" d="M72 128H128M118 128V140" />
    <path className="light" d="M53 104V146" />
  </>,
  pencil: <g transform="rotate(135 100 100)">
    <path className="red" d="M26 80H18Q8 80 8 90V110Q8 120 18 120H26Z" />
    <path className="pale" d="M26 80H46V120H26Z" /><path className="honey" d="M46 80H146V120H46Z" />
    <path className="paper" d="M146 80L192 100 146 120Z" /><path className="ink" d="M176 93L192 100 176 107Z" />
    <path fill="none" strokeWidth="3.5" d="M46 93H146M46 107H146M36 80V120" />
  </g>,
  book: <>
    <path className="red" d="M10 58H190V166Q136 152 100 172 64 152 10 166Z" />
    <path className="pale" d="M100 58Q66 32 20 46V150Q66 138 100 160Z" /><path className="pale" d="M100 58Q134 32 180 46V150Q134 138 100 160Z" />
    <path fill="none" strokeWidth="4" d="M36 68Q62 64 84 76M36 88Q62 84 84 96M36 108Q62 104 84 116M164 68Q138 64 116 76M164 88Q138 84 116 96M164 108Q138 104 116 116" />
  </>,
  broom: <g transform="translate(6 -4) rotate(24 100 100) scale(.94)">
    <Tube d="M100 6V112" tone="wood" width={6} />
    <path className="honey" d="M80 124H120L150 190Q100 202 50 190Z" />
    <path fill="none" strokeWidth="4" d="M90 134L76 188M100 134V192M110 134L124 188" />
    <path className="red" d="M78 106H122V126H78Z" />
  </g>,
  bed: <>
    <path className="wood" d="M12 48Q12 38 22 38T32 48V172H12ZM168 92Q168 82 178 82T188 92V172H168Z" />
    <path className="wood" d="M32 138H168V156H32Z" /><path className="pale" d="M32 112H168V138H32Z" />
    <path className="pale" d="M38 96Q38 84 50 84H74Q86 84 86 96V112H38Z" />
    <path className="blue" d="M76 146V112Q76 96 94 96H168V146Z" />
    <path fill="none" strokeWidth="4" d="M90 118H168" /><path className="light" d="M96 108H124" />
  </>,
  sock: <>
    <path className="blue" d="M58 26H116V92Q116 104 126 110L160 132Q180 148 166 170 152 188 128 178L74 148Q58 138 58 120Z" />
    <path className="honey" d="M146 123L160 132Q180 148 166 170 158 180 146 181 132 150 146 123Z" />
    <path className="honey" d="M58 112Q82 116 90 157L74 148Q58 138 58 120Z" />
    <path className="pale" d="M52 14H122V40H52Z" />
    <path fill="none" strokeWidth="4" d="M66 20V34M80 20V34M94 20V34M108 20V34" />
    <path fill="none" d="M58 58H116M58 74H116" />
  </>,
  bowl: <>
    <path className="blue" d="M20 78Q24 146 74 160H126Q176 146 180 78Z" />
    <path className="pale" d="M72 160H128L132 176H68Z" />
    <ellipse className="pale" cx="100" cy="78" rx="80" ry="20" /><ellipse className="shade" cx="100" cy="81" rx="62" ry="12" />
    <path fill="none" strokeWidth="4.5" d="M34 118q11 12 22 6t22 6 22 0 22 0 22-6 22-6" />
  </>,
  bicycle: <>
    <circle className="paper" cx="46" cy="134" r="36" /><circle className="paper" cx="154" cy="134" r="36" />
    <path fill="none" strokeWidth="2.5" d="M46 100V168M12 134H80M22 110L70 158M70 110L22 158M154 100V168M120 134H188M130 110L178 158M178 110L130 158" />
    <path fill="none" strokeWidth="10" d="M46 134L74 78H134L94 134H46M74 78L94 134M130 62L154 134" />
    <path className="tube red" strokeWidth="4.5" d="M46 134L74 78H134L94 134H46M74 78L94 134M130 62L154 134" />
    <path fill="none" strokeWidth="7" d="M74 78L70 64M130 64L126 48H146Q156 48 156 58" />
    <path className="ink" d="M52 62Q70 54 90 60 84 68 70 68 58 70 52 62Z" />
    <circle className="honey" cx="94" cy="134" r="11" /><path fill="none" strokeWidth="6" d="M94 134L102 156M94 158H112" />
  </>,
  hat: <>
    <ellipse className="honey" cx="100" cy="126" rx="90" ry="32" />
    <path className="honey" d="M52 122Q50 40 100 40T148 122Q100 146 52 122Z" />
    <path className="red" d="M51 100Q100 124 149 100V122Q100 148 51 122Z" />
    <path fill="none" strokeWidth="3" d="M66 66Q100 78 134 66M58 84Q100 100 142 84M30 134Q100 168 170 134" />
    <path className="light" d="M70 58Q78 50 88 49" />
  </>,
  bucket: <>
    <path fill="none" strokeWidth="7" d="M34 78Q36 12 100 12T166 78" /><path className="wood" d="M80 5H120V20H80Z" />
    <path className="red" d="M34 78L50 168Q100 188 150 168L166 78Z" />
    <ellipse className="pale" cx="100" cy="78" rx="66" ry="18" /><ellipse className="blue" cx="100" cy="82" rx="52" ry="11" />
    <path className="light" d="M54 114L62 154" />
  </>,
  ladder: <>
    {[46, 80, 114, 148].map(y => <Tube key={y} d={`M${64 - y * .07} ${y}H${136 + y * .07}`} tone="honey" width={6} />)}
    <Tube d="M64 12L50 188" tone="wood" width={8} /><Tube d="M136 12L150 188" tone="wood" width={8} />
  </>,
};

export function Picture({ name, label }: { name: string; label?: string }) {
  return <svg className="picture" viewBox="0 0 200 200" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>{drawings[name]}</svg>;
}
