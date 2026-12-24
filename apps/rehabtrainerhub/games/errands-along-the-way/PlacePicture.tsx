import type { ReactNode } from 'react';

const ground = <path className="shade" d="M20 172Q150 160 280 172 220 182 150 182 80 182 20 172Z" />;

/** A shop front with a striped awning. What stands in the window tells the shops apart. */
function Shop({ tone, children }: { tone: string; children: ReactNode }) {
  return <>
    {ground}
    <path className="pale" d="M52 62H248V172H52Z" />
    <path className="paper" d="M68 92H184V150H68Z" />
    <path className="wood" d="M200 92H234V172H200Z" /><path className="sky" d="M207 100H227V130H207Z" /><circle className="ink" cx="208" cy="144" r="2.5" />
    {children}
    <path className={tone} d="M58 26H242L258 62H42Z" />
    <path className="pale" d="M89 26H120L114 62H78ZM150 26H181L186 62H150ZM211 26H242L258 62H222Z" />
    <path className={tone} d="M42 62H78Q78 76 60 76T42 62ZM114 62H150Q150 76 132 76T114 62ZM186 62H222Q222 76 204 76T186 62Z" />
    <path className="pale" d="M78 62H114Q114 76 96 76T78 62ZM150 62H186Q186 76 168 76T150 62ZM222 62H258Q258 76 240 76T222 62Z" />
  </>;
}

// One style: 300 x 190 grid, 4.5 px round outline, light from the upper left, the object colours from game.css.
const drawings: Record<string, ReactNode> = {
  breakfast: <>
    <path className="shade" d="M36 176H264V184H36Z" />
    <path className="wood" d="M58 122H72V180H58ZM228 122H242V180H228Z" />
    <path className="honey" d="M26 104H274V124H26Z" />
    <path className="blue" d="M76 66H156Q154 102 116 102T76 66Z" /><ellipse className="pale" cx="116" cy="66" rx="40" ry="9" />
    <path fill="none" d="M100 46Q94 38 100 30T100 14M118 46Q112 38 118 30T118 14M136 46Q130 38 136 30T136 14" />
    <ellipse className="pale" cx="212" cy="96" rx="40" ry="8" />
    <path className="paper" d="M186 90Q186 66 212 66T238 90Z" /><path fill="none" d="M206 72Q212 80 218 72" />
    <path fill="none" d="M30 98L62 84M36 101L66 90" />
  </>,
  balcony: <>
    <path className="sky" d="M34 18H266V118H34Z" />
    <path className="paper" d="M84 62Q84 48 100 50 106 36 122 44 138 40 138 54 150 58 142 66H90Q84 66 84 62ZM186 46Q188 36 200 39 208 30 218 38 230 38 226 50H190Q186 50 186 46Z" />
    <path className="leaf" d="M34 118V100Q56 82 84 100 116 78 150 102 186 80 214 100 242 88 266 102V118Z" />
    <path className="wood" d="M22 78H278V92H22Z" />
    <path fill="none" strokeWidth="6" d="M40 92V160M68 92V160M96 92V160M124 92V160M152 92V160M180 92V160M208 92V160M236 92V160M260 92V160" />
    <path className="pale" d="M14 160H286V178H14Z" />
  </>,
  lift: <>
    <path className="pale" d="M56 10H244V178H56Z" />
    <path className="wood" d="M84 40H200V178H84Z" />
    <path className="honey" d="M98 54H186V178H98Z" />
    <path className="sky" d="M98 54H128V178H98ZM156 54H186V178H156Z" />
    <path fill="none" strokeWidth="6" d="M130 128H154" />
    <path className="ink" d="M130 30L142 18 154 30Z" />
    <path className="paper" d="M212 88H234V136H212Z" /><circle className="red" cx="223" cy="101" r="6" /><circle className="blue" cx="223" cy="121" r="6" />
    <path className="shade" d="M40 178H260V184H40Z" />
  </>,
  park: <>
    <path className="leaf" d="M12 176Q60 150 150 154T288 176Z" />
    <path className="wood" d="M66 98H86L90 162H62Z" />
    <path className="leaf" d="M76 14Q104 10 110 34 134 42 126 66 126 96 96 92 78 110 58 94 26 98 28 68 14 44 40 34 48 12 76 14Z" />
    <path className="light" d="M46 52Q50 38 62 34" />
    <path fill="none" strokeWidth="6" d="M150 134L144 170M262 134L268 170" />
    <path className="wood" d="M142 84H270V98H142ZM142 104H270V118H142Z" /><path className="honey" d="M134 126H278V140H134Z" />
    <path fill="none" d="M156 118V126M256 118V126" />
  </>,
  library: <>
    <path className="wood" d="M20 14H150V172H20Z" />
    <path className="paper" d="M32 26H138V66H32ZM32 78H138V118H32ZM32 130H138V166H32Z" />
    <path className="red" d="M36 34H48V66H36ZM98 30H110V66H98ZM60 86H74V118H60ZM112 138H124V166H112Z" />
    <path className="blue" d="M50 30H62V66H50ZM112 36H126V66H112ZM36 84H48V118H36ZM100 90H112V118H100ZM60 136H72V166H60Z" />
    <path className="honey" d="M64 38H76V66H64ZM48 92H58V118H48ZM114 84H128V118H114ZM36 140H48V166H36ZM86 140H98V166H86Z" />
    <path className="honey" d="M164 118H286V132H164Z" /><path className="wood" d="M174 132H186V174H174ZM264 132H276V174H264Z" />
    <path fill="none" strokeWidth="6" d="M232 112V72" /><path className="ink" d="M214 118Q214 108 232 108T250 118Z" />
    <path className="leaf" d="M204 74Q206 48 232 48T260 74Z" />
    <path className="shade" d="M14 174H288V181H14Z" />
  </>,
  market: <>
    {ground}
    <path fill="none" strokeWidth="7" d="M44 58V168M256 58V168" />
    <path className="red" d="M46 16H254L276 56H24Z" />
    <path className="pale" d="M88 16H129L124 56H74ZM171 16H212L226 56H176Z" />
    <path className="red" d="M24 56H74Q74 72 49 72T24 56ZM124 56H176Q176 72 150 72T124 56ZM226 56H276Q276 72 251 72T226 56Z" />
    <path className="pale" d="M74 56H124Q124 72 99 72T74 56ZM176 56H226Q226 72 201 72T176 56Z" />
    <circle className="leaf" cx="78" cy="114" r="17" /><circle className="leaf" cx="110" cy="112" r="17" /><circle className="leaf" cx="94" cy="100" r="17" />
    <path fill="none" d="M84 98Q94 92 104 100M68 114Q78 108 88 116M102 112Q110 106 120 114" />
    <path className="paper" d="M164 122Q160 94 172 94T180 122ZM186 122Q182 92 194 92T202 122ZM208 122Q204 94 216 94T224 122Z" />
    <path className="leaf" d="M172 94Q162 82 166 78 174 80 174 92 178 78 184 80 184 88 172 94ZM194 92Q184 80 188 76 196 78 196 90 200 76 206 78 206 86 194 92ZM216 94Q206 82 210 78 218 80 218 92 222 78 228 80 228 88 216 94Z" />
    <path className="honey" d="M52 122H142V160H52ZM158 122H248V160H158Z" /><path fill="none" d="M52 141H142M158 141H248" />
  </>,
  bakery: <Shop tone="honey">
    <path className="wood" d="M74 130H178V138H74Z" />
    <path className="honey" d="M78 130Q76 112 92 112T106 130Z" /><path fill="none" d="M86 118L90 124M96 116L98 123" />
    <path className="wood" d="M110 130Q110 110 126 110T142 130Z" /><path className="light" d="M117 122Q119 116 125 116" />
    <path className="honey" d="M146 128Q142 120 150 114L168 100Q176 98 178 106T172 116L156 128Q150 132 146 128Z" /><path fill="none" d="M154 114L160 120M163 107L169 113" />
  </Shop>,
  busStop: <>
    {ground}
    <path className="sky" d="M88 48H250V140H88Z" />
    <path fill="none" strokeWidth="7" d="M88 48V170M250 48V170" />
    <path className="blue" d="M70 28H270V48H70Z" />
    <path className="honey" d="M112 120H228V134H112Z" /><path fill="none" strokeWidth="6" d="M126 134V168M214 134V168" />
    <path className="paper" d="M190 64H236V100H190Z" /><path fill="none" d="M198 76Q206 68 212 78T228 78M198 90H222" />
    <path fill="none" strokeWidth="7" d="M42 72V170" />
    <circle className="red" cx="42" cy="50" r="27" />
    <path className="pale" d="M28 40H56V58H28Z" /><path fill="none" d="M42 40V50M28 50H56" /><circle className="ink" cx="34" cy="62" r="2.5" /><circle className="ink" cx="50" cy="62" r="2.5" />
  </>,
  postOffice: <>
    {ground}
    <path className="leaf" d="M58 60Q58 26 96 26T134 60V146H58Z" /><path className="red" d="M160 60Q160 26 198 26T236 60V146H160Z" />
    <path className="leaf" d="M68 146H80V172H68ZM112 146H124V172H112Z" /><path className="red" d="M170 146H182V172H170ZM214 146H226V172H214Z" />
    <path className="ink" d="M74 62H118V70H74ZM176 62H220V70H176Z" />
    <path className="pale" d="M76 88H116V122H76ZM178 88H218V122H178Z" />
    <path fill="none" d="M76 90L96 108 116 90M178 90L198 108 218 90" />
    <path className="light" d="M68 56Q70 42 82 37M170 56Q172 42 184 37" />
  </>,
  neighbour: <>
    <path className="pale" d="M36 12H264V170H36Z" />
    <path className="wood" d="M104 28H196V170H104Z" /><path fill="none" d="M118 44H182V90H118ZM118 104H182V156H118Z" />
    <circle className="honey" cx="184" cy="98" r="5" />
    <path className="red" d="M70 40H90V132H70ZM210 40H230V132H210Z" /><path className="red" d="M118 14H182V26H118Z" />
    <path fill="none" strokeWidth="4" d="M80 54V62M80 74V82M80 94V102M80 114V120M220 54V62M220 74V82M220 94V102M220 114V120" />
    <path className="leaf" d="M96 168H204L214 182H86Z" />
    <path fill="none" strokeWidth="8" d="M252 168Q276 164 268 142" />
    <path className="honey" d="M214 174Q210 142 226 136L222 112 234 120H242L254 112 250 136Q264 146 260 174Z" />
    <circle className="ink" cx="232" cy="129" r="2" /><circle className="ink" cx="244" cy="129" r="2" />
  </>,
  teaShop: <>
    <path className="shade" d="M44 176H256V184H44Z" />
    <path fill="none" d="M58 4V20M242 4V20" />
    <path className="red" d="M34 40Q34 20 58 20T82 40 58 60 34 40ZM218 40Q218 20 242 20T266 40 242 60 218 40Z" /><path fill="none" d="M58 20V60M242 20V60M58 60V72M242 60V72" />
    <path className="wood" d="M66 136H82V180H66ZM218 136H234V180H218Z" /><path className="honey" d="M34 120H266V138H34Z" />
    <path fill="none" strokeWidth="8" d="M158 78Q184 72 178 92T158 108" />
    <path className="blue" d="M80 78L62 66 56 74 82 104Z" />
    <path className="blue" d="M80 86Q84 62 120 62T160 86 142 118H98Q80 108 80 86Z" /><path className="pale" d="M100 64Q100 54 120 54T140 64Z" /><circle className="red" cx="120" cy="49" r="5" />
    <path className="light" d="M94 84Q98 74 108 72" />
    <path className="pale" d="M198 92H238Q238 118 218 118T198 92Z" /><path fill="none" d="M212 82Q206 74 212 66M226 82Q220 74 226 66" />
  </>,
  livingRoom: <>
    <path className="blue" d="M106 14H194V76H106Z" /><path className="honey" d="M168 24Q154 32 160 46T182 48Q172 44 169 38T168 24Z" />
    <path fill="none" d="M150 14V76" />
    <path className="red" d="M20 176Q80 164 150 164T280 176Q220 186 150 186T20 176Z" />
    <path className="wood" d="M62 156H74V174H62ZM210 156H222V174H210Z" />
    <path className="leaf" d="M62 88Q62 78 76 78H208Q222 78 222 88V132H62Z" />
    <path className="leaf" d="M40 112Q40 102 52 102T66 112V128H218V112Q218 102 230 102T244 112V158H40Z" />
    <path fill="none" d="M142 82V126M66 128V142H218V128" />
    <path className="honey" d="M86 100H114V126H86Z" />
    <path fill="none" strokeWidth="5" d="M268 82V168M256 170H280" /><path className="honey" d="M254 46H282L290 82H246Z" />
  </>,
  bookshop: <Shop tone="blue">
    <path className="wood" d="M74 138H178V144H74Z" />
    <path className="red" d="M80 104H94V138H80ZM150 108L162 104 172 134 160 138Z" /><path className="leaf" d="M96 110H108V138H96Z" /><path className="blue" d="M110 100H124V138H110Z" /><path className="honey" d="M126 106H140V138H126Z" />
  </Shop>,
};

export function PlacePicture({ name }: { name: string }) {
  return <svg className="picture" viewBox="0 0 300 190" aria-hidden="true" focusable="false">{drawings[name]}</svg>;
}
