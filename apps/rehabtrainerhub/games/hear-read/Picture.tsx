import type { ReactNode } from 'react';

/** A line-coloured outline with a coloured core, for handles, frames and rails. */
function Tube({ d, tone, width = 11 }: { d: string; tone: string; width?: number }) {
  return <><path d={d} fill="none" strokeWidth={width + 11} /><path d={d} className={`tube ${tone}`} strokeWidth={width} /></>;
}
const Line = ({ d, w }: { d: string; w?: number }) => <path fill="none" strokeWidth={w} d={d} />;
const Dot = ({ x, y, r = 5 }: { x: number; y: number; r?: number }) => <circle className="ink" cx={x} cy={y} r={r} />;

// One style: 200 x 200 grid, 5.5 px round outline, light from the upper left, object colours from game.css.
const drawings: Record<string, ReactNode> = {
  cup: <>
    <Tube d="M140 84h16a26 26 0 0 1 0 52h-20" tone="blue" width={8} />
    <path className="blue" d="M40 58H142L134 160Q132 172 120 172H62Q50 172 48 160Z" />
    <ellipse className="pale" cx="91" cy="58" rx="51" ry="11" /><path className="light" d="M58 84L64 146" />
  </>,
  book: <>
    <path className="red" d="M14 58Q58 40 100 62Q142 40 186 58V166Q142 148 100 172Q58 148 14 166Z" />
    <path className="paper" d="M26 46Q64 32 100 56V156Q64 134 26 148Z" /><path className="paper" d="M174 46Q136 32 100 56V156Q136 134 174 148Z" />
    <Line w={4} d="M42 72Q64 66 84 76M42 96Q64 90 84 100M42 120Q64 114 84 124M116 76Q136 66 158 72M116 100Q136 90 158 96M116 124Q136 114 158 120" />
  </>,
  tree: <>
    <path className="wood" d="M86 118H114L118 180H82Z" />
    <path className="leaf" d="M100 14Q132 12 142 40Q178 42 178 76Q192 108 160 122Q148 146 112 134Q96 148 76 134Q40 146 36 118Q10 100 26 74Q24 42 60 40Q68 14 100 14Z" />
    <Line d="M100 180V100M100 130L76 106M100 118L124 96" /><Line d="M54 182H146" />
  </>,
  bird: <>
    <path className="blue" d="M40 104Q42 54 94 52Q96 28 124 30Q150 34 150 62L148 96Q150 150 92 150Q60 150 44 128L12 140L22 108Z" />
    <path className="honey" d="M148 54L186 66L148 80Z" /><path className="sky" d="M62 98Q96 80 124 104Q100 138 62 98Z" />
    <Dot x={128} y={56} r={6} /><Line d="M84 150V176M70 180H94M116 144V176M104 180H128" />
  </>,
  fish: <>
    <path className="honey" d="M148 100L188 62Q180 100 188 138Z" />
    <path className="honey" d="M18 102Q54 52 104 56Q140 62 156 100Q140 138 104 146Q54 150 18 102Z" />
    <path className="red" d="M84 58Q104 32 128 38L120 64ZM84 144Q104 170 128 162L120 138Z" />
    <Dot x={50} y={90} r={7} /><Line w={4} d="M70 76Q84 100 70 126M96 82q12 10 0 20 12 10 0 20M122 82q12 10 0 20 12 10 0 20M20 104l18 4" />
  </>,
  horse: <>
    <path className="ink" d="M108 26Q168 36 172 96Q178 140 190 176H130Q124 100 96 46Z" />
    <path className="wood" d="M82 20L96 48Q124 52 134 92Q142 132 162 182H92Q94 142 82 118Q62 128 42 150Q20 160 14 138Q12 124 26 112Q48 90 58 62L68 46L66 18Z" />
    <path className="pale" d="M42 150Q20 160 14 138Q12 124 28 114Q52 122 42 150Z" />
    <Dot x={80} y={72} r={6} /><Dot x={28} y={134} r={4} /><Line w={4} d="M20 148Q32 150 40 144" />
  </>,
  cow: <>
    <path className="pale" d="M64 52Q30 46 28 14Q48 34 76 34M136 52Q170 46 172 14Q152 34 124 34" />
    <path className="paper" d="M56 66Q22 52 10 80Q34 102 58 90M144 66Q178 52 190 80Q166 102 142 90" />
    <path className="paper" d="M54 46Q100 24 146 46Q158 92 140 132H60Q42 92 54 46Z" />
    <path className="ink" d="M56 48Q80 36 90 42Q96 70 76 88Q58 92 52 80Q50 62 56 48Z" />
    <path className="pink" d="M42 148Q42 118 100 118T158 148Q158 184 100 184T42 148Z" />
    <Dot x={74} y={76} r={6} /><Dot x={126} y={76} r={6} />
    <ellipse className="ink" cx="76" cy="148" rx="7" ry="11" /><ellipse className="ink" cx="124" cy="148" rx="7" ry="11" />
  </>,
  sheep: <>
    <Line w={10} d="M62 140V176M86 146V178M128 146V178M152 140V176" />
    <path className="paper" d="M58 74Q64 42 96 56Q112 32 138 54Q172 46 172 80Q196 96 178 120Q184 148 150 144Q134 166 110 150Q84 168 70 146Q40 148 44 120Q30 92 58 74Z" />
    <Line w={4} d="M96 92q12-12 24 0M132 112q12-12 24 0M92 124q12-12 24 0" />
    <path className="wood" d="M24 70Q28 46 52 50Q76 56 70 90Q66 122 46 122Q24 118 24 70Z" />
    <path className="wood" d="M28 68Q8 66 6 86Q22 88 34 78M62 62Q82 52 90 70Q76 80 66 74" />
    <path className="paper" d="M28 56Q30 34 46 42Q58 30 66 48Q76 60 60 64Q40 68 28 56Z" />
    <Dot x={38} y={84} /><Dot x={56} y={84} /><Line w={4} d="M40 104q8 6 16 0" />
  </>,
  pig: <>
    <path className="pink" d="M42 72L34 22Q68 24 84 48M158 72L166 22Q132 24 116 48" />
    <circle className="pink" cx="100" cy="108" r="72" />
    <ellipse className="pink" cx="100" cy="128" rx="36" ry="28" /><ellipse className="ink" cx="86" cy="128" rx="6" ry="10" /><ellipse className="ink" cx="114" cy="128" rx="6" ry="10" />
    <Dot x={68} y={92} r={7} /><Dot x={132} y={92} r={7} /><Line d="M80 164q20 12 40 0" />
  </>,
  dog: <>
    <path className="pale" d="M58 54Q100 28 142 54Q160 110 138 152Q122 178 100 178T62 152Q40 110 58 54Z" />
    <path className="wood" d="M62 50Q22 42 18 108Q20 138 42 130Q56 96 72 62ZM138 50Q178 42 182 108Q180 138 158 130Q144 96 128 62Z" />
    <Dot x={78} y={90} r={7} /><Dot x={122} y={90} r={7} />
    <path className="red" d="M86 148Q88 186 100 186T114 148Z" />
    <path className="ink" d="M80 116Q100 104 120 116Q116 134 100 136Q84 134 80 116Z" /><Line d="M100 136V146M76 144Q90 158 100 146Q110 158 124 144" />
  </>,
  cat: <>
    <path className="honey" d="M38 96L34 24L82 52Q100 46 118 52L166 24L162 96Q178 166 100 170Q22 166 38 96Z" />
    <path className="pink" d="M46 46L50 72L68 58ZM154 46L150 72L132 58Z" />
    <path className="leaf" d="M58 102q14-16 28 0-14 14-28 0ZM114 102q14-16 28 0-14 14-28 0Z" />
    <Line w={4} d="M72 96V108M128 96V108M84 52L90 70M100 50V70M116 52L110 70" />
    <path className="pink" d="M90 122H110L100 134Z" /><Line d="M100 134V144M84 148q8 8 16-4 8 12 16 4" />
    <Line w={3} d="M62 130L12 122M62 142L14 150M138 130L188 122M138 142L186 150" />
  </>,
  car: <>
    <path className="red" d="M14 142V108Q16 96 32 94L58 58Q64 50 76 50H128Q138 50 146 60L170 94Q188 96 188 112V142Z" />
    <path className="sky" d="M68 64H96V94H48ZM110 64H130L152 94H110Z" /><Line w={4} d="M103 96V140M112 108H126" />
    <circle className="ink" cx="54" cy="146" r="24" /><circle className="paper" cx="54" cy="146" r="9" />
    <circle className="ink" cx="148" cy="146" r="24" /><circle className="paper" cx="148" cy="146" r="9" />
    <rect className="honey" x="170" y="106" width="14" height="14" rx="4" />
  </>,
  boat: <>
    <Line d="M98 20V128" />
    <path className="paper" d="M108 30Q168 68 172 118H108Z" /><path className="honey" d="M86 44Q48 76 36 118H86Z" />
    <path className="red" d="M98 20H128L118 30H98Z" />
    <path className="wood" d="M16 128H184Q170 172 136 172H62Q30 172 16 128Z" />
    <Line d="M8 182q12-10 24 0t24 0 24 0 24 0 24 0 24 0 24 0" />
  </>,
  bed: <>
    <path className="wood" d="M16 44H40V172H16ZM164 96H184V172H164Z" />
    <path className="pale" d="M40 112H164V146H40Z" />
    <path className="paper" d="M44 88Q44 76 58 76H78Q92 76 92 92V112H44Z" />
    <path className="blue" d="M84 100Q92 90 108 90H164V136H84Z" /><Line w={4} d="M108 92V134" />
    <Line d="M40 146H164" />
  </>,
  door: <>
    <path className="pale" d="M42 12H158V182H42Z" />
    <path className="wood" d="M56 26H144V182H56Z" />
    <path fill="none" strokeWidth="4" d="M70 42H130V90H70ZM70 122H130V168H70Z" />
    <circle className="honey" cx="126" cy="106" r="10" />
    <Line d="M20 182H180" />
  </>,
  window: <>
    <path className="wood" d="M28 22H172V156H28Z" /><path className="sky" d="M42 36H158V142H42Z" />
    <circle className="honey" cx="130" cy="62" r="13" /><path className="paper" d="M54 78q2-18 20-14 14-14 24 2 16 0 12 16H58Z" />
    <Line d="M100 36V142M42 92H158" /><path className="light" d="M52 124L72 104" />
    <path className="pale" d="M16 156H184V176H16Z" />
  </>,
  lamp: <>
    <path className="honey" d="M58 30H142L170 106H30Z" /><path className="light" d="M66 46L52 90" />
    <Line d="M100 106V158M128 106V132" /><circle className="ink" cx="128" cy="136" r="5" />
    <path className="blue" d="M76 180Q76 150 100 150T124 180Z" /><Line d="M58 180H142" />
    <Line w={4} d="M24 124L8 136M176 124L192 136M46 132L40 148M154 132L160 148" />
  </>,
  clock: <>
    <path className="honey" d="M28 58Q22 22 58 22Q78 24 82 34ZM172 58Q178 22 142 22Q122 24 118 34Z" />
    <Line d="M100 44V22M84 20H116M62 164L44 184M138 164L156 184" />
    <circle className="red" cx="100" cy="112" r="68" /><circle className="paper" cx="100" cy="112" r="52" />
    <Line d="M100 74V112L128 128" w={8} /><Dot x={100} y={112} r={7} />
    <Line w={5} d="M100 66V72M146 112H140M100 158V152M54 112H60" />
  </>,
  bowl: <>
    <path className="blue" d="M20 78Q24 146 74 160H126Q176 146 180 78Z" /><path className="pale" d="M72 160H128L132 176H68Z" />
    <ellipse className="pale" cx="100" cy="78" rx="80" ry="20" /><ellipse className="shade" cx="100" cy="81" rx="62" ry="12" />
    <Line w={4.5} d="M34 118q11 12 22 6t22 6 22 0 22 0 22-6 22-6" />
  </>,
  knife: <g transform="rotate(-35 100 100)">
    <path className="pale" d="M8 92Q56 66 124 74V112H30Q14 108 8 92Z" /><path className="light" d="M34 92Q70 80 110 84" />
    <path className="wood" d="M124 76H186Q194 76 194 92T186 108H124Z" /><Dot x={144} y={92} /><Dot x={172} y={92} />
  </g>,
  pot: <>
    <Tube d="M34 92H14M166 92H186" tone="wood" width={8} />
    <path className="blue" d="M34 78H166V150Q166 172 142 172H58Q34 172 34 150Z" />
    <path className="pale" d="M28 70Q100 34 172 70V82H28Z" /><circle className="wood" cx="100" cy="42" r="12" />
    <path className="light" d="M50 98V146" /><Line w={4} d="M70 26q-10-10 0-20M132 26q-10-10 0-20" />
  </>,
  flower: <>
    <Line w={8} d="M100 100V184" /><path className="leaf" d="M100 164Q62 170 46 134Q86 132 100 164ZM100 148Q138 154 154 118Q114 116 100 148Z" />
    {[0, 72, 144, 216, 288].map(angle => <ellipse key={angle} className="red" cx="100" cy="42" rx="24" ry="30" transform={`rotate(${angle} 100 72)`} />)}
    <circle className="honey" cx="100" cy="72" r="22" />
  </>,
  rice: <>
    <path className="wood" d="M50 56Q30 40 40 18Q70 30 100 22Q130 30 160 18Q170 40 150 56Z" />
    <path className="pale" d="M50 56H150Q196 118 170 176H30Q4 118 50 56Z" />
    <Line d="M48 56H152" w={9} />
    {[[76, 100], [104, 90], [132, 104], [66, 130], [96, 122], [124, 134], [82, 154], [112, 156], [142, 152]].map(([x, y], i) =>
      <ellipse key={i} className="paper" cx={x} cy={y} rx="6" ry="11" strokeWidth="3.5" transform={`rotate(${i * 40 % 90 - 45} ${x} ${y})`} />)}
  </>,
  egg: <>
    <path className="paper" d="M58 62Q92 40 128 58Q176 52 182 98Q198 134 160 152Q142 186 98 172Q52 186 36 146Q6 122 28 92Q28 64 58 62Z" />
    <circle className="honey" cx="104" cy="112" r="38" /><path className="light" d="M82 104Q86 90 98 86" />
  </>,
  meat: <>
    <path className="red" d="M22 56Q60 40 104 52T180 48V160Q140 174 100 162T22 166Z" />
    <path className="paper" d="M22 78Q60 62 104 74T180 70V90Q144 100 104 92T22 98ZM22 116Q60 102 104 114T180 110V128Q144 138 104 132T22 136Z" />
    <path className="wood" d="M22 56Q60 40 104 52T180 48V60Q144 70 104 64T22 68Z" />
  </>,
  hand: <>
    <path className="pale" d="M62 186V150L24 112Q16 98 30 94Q40 92 62 116V44Q62 30 74 30T86 44V96V26Q86 12 98 12T110 26V96V34Q110 22 122 22T134 36V104V60Q134 48 146 48T158 62V134Q154 164 138 174V186Z" />
  </>,
  foot: <>
    <path className="pale" d="M70 70Q116 56 138 86Q152 112 136 142Q126 158 126 170Q122 192 96 190Q70 188 68 164Q68 142 58 122Q48 90 70 70Z" />
    <ellipse className="pale" cx="70" cy="40" rx="20" ry="24" /><circle className="pale" cx="106" cy="38" r="13" /><circle className="pale" cx="130" cy="50" r="12" />
    <circle className="pale" cx="148" cy="68" r="11" /><circle className="pale" cx="159" cy="90" r="10" />
  </>,
  ear: <>
    <path className="pale" d="M56 80Q56 16 112 16Q164 20 160 82Q158 114 138 132Q124 146 120 164Q114 188 88 184Q68 180 68 162Q82 150 74 130Q58 112 56 80Z" />
    <Line d="M80 82Q80 40 114 40Q142 44 138 80Q136 100 120 112Q108 122 108 138" />
    <path className="wood" d="M92 92Q116 76 116 100Q116 116 96 120Q108 106 92 92Z" />
  </>,
  tooth: <>
    <path className="paper" d="M44 34Q70 18 100 36Q130 18 156 34Q180 58 164 100Q154 118 152 146Q148 186 132 184Q118 182 116 150Q112 124 100 124T84 150Q82 182 68 184Q52 186 48 146Q46 118 36 100Q20 58 44 34Z" />
    <path className="light" d="M52 54Q60 42 76 46" /><Line w={4} d="M70 98Q100 86 130 98" />
  </>,
  head: <>
    <path className="blue" d="M58 186V150Q58 126 100 126T142 150V186Z" />
    <circle className="pale" cx="100" cy="80" r="42" />
    <path className="wood" d="M58 80Q56 36 100 38T142 80Q120 62 102 60Q84 74 58 80Z" />
    <Dot x={86} y={88} r={4} /><Dot x={116} y={88} r={4} /><Line w={4} d="M90 104q10 8 20 0" />
    <circle className="ring" cx="100" cy="80" r="60" />
    <path className="red" d="M144 52L152 26L159 33L182 10L196 24L173 47L180 54Z" />
  </>,
  shirt: <>
    <path className="blue" d="M66 26L16 58L38 100L54 92V176H146V92L162 100L184 58L134 26Q126 46 100 46T66 26Z" />
    <Line d="M100 62V176" w={4} /><Line w={4} d="M66 26L86 62L100 46L114 62L134 26" />
    <Dot x={112} y={86} r={4} /><Dot x={112} y={116} r={4} /><Dot x={112} y={146} r={4} />
  </>,
  shoe: <>
    <path className="red" d="M22 84Q40 76 58 86Q68 98 88 90L142 122Q188 128 188 152V158H16V110Q16 92 22 84Z" />
    <path className="pale" d="M16 156H188Q188 176 168 176H32Q16 176 16 156Z" />
    <Line w={4} d="M92 92L80 108M108 102L96 118M124 112L112 128" /><path className="light" d="M30 106V138" />
  </>,
  sock: <>
    <path className="leaf" d="M66 16H128V104Q128 118 118 128L78 168Q56 188 34 170Q14 148 36 128L66 102Z" />
    <path className="pale" d="M66 16H128V42H66Z" /><path className="pale" d="M34 170Q14 148 36 128Q58 130 64 150Q66 174 50 180Q42 178 34 170Z" />
    <Line w={4} d="M80 18V40M96 18V40M112 18V40M66 66H128M66 86H128" />
  </>,
  pencil: <g transform="rotate(-45 100 100)">
    <path className="honey" d="M44 80H150V120H44Z" /><Line w={3.5} d="M44 94H150M44 106H150" />
    <path className="pale" d="M44 80L4 100L44 120Z" /><path className="ink" d="M18 93L4 100L18 107Z" />
    <path className="blue" d="M150 80H168V120H150Z" /><path className="pink" d="M168 80H184Q196 80 196 100T184 120H168Z" />
  </g>,
  paper: <>
    <path className="pale" d="M56 36H170V186H56Z" />
    <path className="paper" d="M30 14H116L152 50V168H30Z" /><path className="sky" d="M116 14V50H152Z" />
    <Line w={4} d="M50 68H130M50 90H130M50 112H130M50 134H104" />
  </>,
  pear: <>
    <path className="leaf" d="M100 46Q126 46 130 80Q132 96 148 112Q170 136 156 162Q140 186 100 186T44 162Q30 136 52 112Q68 96 70 80Q74 46 100 46Z" />
    <Line w={8} d="M100 46Q98 28 112 14" /><path className="light" d="M58 140Q60 122 74 112" />
    <Dot x={116} y={130} r={2.5} /><Dot x={96} y={152} r={2.5} /><Dot x={132} y={154} r={2.5} />
  </>,
  peach: <>
    <path className="leaf" d="M96 60Q56 16 16 42Q44 82 96 60ZM104 60Q140 20 180 34Q164 76 104 60Z" />
    <path className="pink" d="M104 40Q112 60 140 62Q184 76 178 122Q168 176 100 184Q32 176 22 122Q16 76 60 62Q92 56 104 40Z" />
    <Line d="M104 44Q128 102 100 182" /><path className="light" d="M46 112Q48 92 66 82" />
  </>,
  melon: <>
    <path className="leaf" d="M10 70Q14 176 100 180T190 70Z" />
    <path className="pale" d="M24 70Q30 160 100 164T176 70Z" />
    <path className="red" d="M38 70Q44 144 100 148T162 70Z" />
    <path fill="none" d="M10 70H190" />
    {[[68, 90], [100, 90], [132, 90], [84, 116], [116, 116]].map(([x, y]) => <ellipse key={`${x}-${y}`} className="ink" cx={x} cy={y} rx="4" ry="7" />)}
  </>,
  bean: <>
    <path className="leaf" d="M14 84Q30 34 92 58Q150 82 188 46Q192 120 128 138Q60 156 14 84Z" />
    <circle className="honey" cx="56" cy="90" r="18" /><circle className="honey" cx="96" cy="102" r="20" /><circle className="honey" cx="138" cy="102" r="18" />
    <Line d="M188 46Q194 32 186 18" /><ellipse className="honey" cx="72" cy="166" rx="18" ry="15" /><ellipse className="honey" cx="128" cy="168" rx="18" ry="15" />
  </>,
  salt: <>
    <path className="paper" d="M56 68H144L152 172Q152 184 138 184H62Q48 184 48 172Z" />
    <path className="blue" d="M58 68V50Q58 20 100 20T142 50V68Z" />
    <Dot x={84} y={40} /><Dot x={100} y={34} /><Dot x={116} y={40} /><Dot x={92} y={54} /><Dot x={110} y={54} />
    {[[72, 110], [100, 102], [126, 116], [84, 140], [116, 150], [134, 144], [66, 158], [98, 166]].map(([x, y]) =>
      <rect key={`${x}-${y}`} className="sky" x={x - 5} y={y - 5} width="10" height="10" strokeWidth="3" transform={`rotate(45 ${x} ${y})`} />)}
  </>,
  candy: <g transform="rotate(-20 100 100)">
    <path className="honey" d="M58 100L12 62Q26 100 12 138ZM142 100L188 62Q174 100 188 138Z" />
    <ellipse className="red" cx="100" cy="100" rx="50" ry="42" />
    <Line w={8} d="M82 62Q108 92 86 138M114 60Q140 90 118 136" /><path className="light" d="M62 90Q66 76 76 70" />
  </g>,
};

export function Picture({ name, label }: { name: string; label?: string }) {
  return <svg className="picture" viewBox="0 0 200 200" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>{drawings[name]}</svg>;
}
