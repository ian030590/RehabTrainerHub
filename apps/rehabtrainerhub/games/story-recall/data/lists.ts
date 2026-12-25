// Original word sets for making up your own story. Chinese and English are separate sets.
import { ToWord } from './stories';
import type { Entry, Language, Word } from './stories';

export type WordList = { id: string; opening: string; words: readonly Word[] };

type Draft = readonly [opening: string, words: readonly Entry[]];

const zh: readonly Draft[] = [
  ['某個星期六早上，門口傳來一陣聲音。', [
    ['皮球', '圓的玩具', '紅色的球彈了三下'], ['信封', '裝紙張的東西', '牛皮色封口微微翹起'], ['南瓜', '秋天常見的農作物', '橘色大球有深深的溝'], ['梯子', '爬高的工具', '兩根長桿加橫檔'],
    ['山羊', '農場裡的動物', '白毛配小彎角'], ['枕頭', '睡覺用品', '蓬蓬的白色長方'], ['喇叭', '會發出響聲的東西', '金色大開口'], ['湯匙', '吃飯用具', '銀色小勺反著光'],
    ['風箏', '天上飛的玩具', '菱形紙面拖長尾'], ['木桶', '裝液體的大容器', '一圈圈鐵箍'], ['草莓', '紅色小果實', '表面撒滿小籽'], ['圍巾', '保暖衣物', '長長毛線繞兩圈'],
  ]],
  ['阿海今天決定出門走走。', [
    ['火車', '軌道上的交通工具', '一節節車廂噴著氣'], ['麵包', '烤出來的食物', '金棕色脆皮'], ['手套', '天冷時讓指頭暖和的東西', '五根毛線指頭'], ['池塘', '有水的地方', '圓圓水面浮著葉'],
    ['烏龜', '慢慢走的動物', '硬殼像小碗蓋'], ['鼓棒', '敲打用的細物', '兩根圓頭木條'], ['櫻桃', '小顆果實', '兩顆紅珠連著梗'], ['耳環', '戴在身上的飾品', '兩個小圈晃呀晃'],
    ['鞦韆', '遊樂設施', '木板吊在兩條繩上'], ['剪紙', '民俗工藝作品', '紅紙鏤出花樣'], ['鐵橋', '跨越河面的建物', '一排交叉鋼架'], ['蠟燭', '照明用的小物', '細柱頂端一點火光'],
  ]],
  ['下課鐘響了，故事就從這裡開始。', [
    ['黑板', '教室裡的設備', '深色大面有白粉字'], ['蘋果', '常常削皮吃的紅色農產', '紅亮圓形帶一片葉'], ['雨衣', '天氣差時穿的東西', '黃色連帽長披'], ['蜻蜓', '飛行的昆蟲', '四片透明薄翅'],
    ['麥克風', '放大聲音的器材', '圓網頭接黑柄'], ['木馬', '搖晃的玩具', '彎彎底座前後擺'], ['水井', '地面往下挖、拿桶子取用的地方', '石圈上掛著桶'], ['棒球', '運動用品', '白球縫著紅線'],
    ['背心', '沒有袖子的上身穿著', '毛線織的短衫'], ['飯糰', '方便帶的食物', '三角形包著海苔'], ['稻田', '種糧食的地方', '金黃穗子起伏'], ['口哨', '吹了會響的小物', '亮晶晶掛繩小管'],
  ]],
  ['有一天，村子裡來了一位旅人。', [
    ['行李箱', '出遠門打包用的容器', '方盒底下四個輪'], ['斑馬', '草原上的動物', '黑白條紋'], ['燒餅', '烤的麵食', '撒滿芝麻的酥皮'], ['鈴鼓', '搖打的樂器', '圓框嵌著小銅片'],
    ['竹筏', '水上載具', '一排竹子綁在一起'], ['葡萄', '成串的果實', '紫色圓粒垂掛'], ['斗篷', '披在身上的衣物', '寬寬布面隨風鼓'], ['石階', '往上走的路', '一級級青灰色'],
    ['銀幣', '舊式的錢', '亮白圓片刻著花紋'], ['油燈', '舊式照明', '玻璃罩裡一點黃焰'], ['蜂窩', '昆蟲蓋的家', '六角小格排滿'], ['鐵鍋', '煮東西的器具', '黑亮大圓底'],
  ]],
  ['故事發生在一間熱鬧的小店。', [
    ['收銀機', '結帳時用的設備', '按下去抽屜彈出'], ['冰淇淋', '吃起來沁涼的甜品', '圓球疊在脆筒上'], ['掃把', '清地用的工具', '一束細枝綁長柄'], ['兔子', '長耳朵的動物', '兩隻耳朵豎起'],
    ['海報', '貼在牆上的紙', '大字配鮮豔圖案'], ['鉛筆', '寫字的工具', '黃色細桿削得尖尖'], ['木瓜', '熱帶果實', '長橢圓橙色果肉'], ['雨棚', '遮水的裝置', '斜斜帆布滴著水'],
    ['髮夾', '整理造型用的小東西', '彩色蝶形扣'], ['磅蛋糕', '厚實的甜點', '切開是密實的黃'], ['鳥籠', '關小動物的器具', '金屬細條圓頂'], ['玻璃珠', '小圓玩物', '透明裡面一道彩紋'],
  ]],
  ['假日的早上，全家人都起得很早。', [
    ['牙刷', '清潔用品', '小頭密密刷毛'], ['鬧鐘', '叫人起床的東西', '兩個鈴鐺震動'], ['煎蛋', '早餐菜色', '白圈裡一顆黃心'], ['窗台', '牆上的平面', '曬著陽光的窄邊'],
    ['盆栽', '室內植物', '小盆裡一叢綠'], ['涼鞋', '夏天穿的透氣腳上物', '兩條帶子扣著'], ['遙控器', '不用走過去就能開關家電的東西', '長條上一排按鍵'], ['柚子', '節慶常見果實', '厚皮大顆黃綠'],
    ['毛線球', '編織材料', '滾動拖出長線'], ['信箱', '收郵件的地方', '紅盒子開一道縫'], ['斑鳩', '常見鳥類', '灰褐身子咕咕叫'], ['梳子', '整理頭髮的用具', '一排細齒'],
  ]],
  ['晚飯後，院子裡傳來笑聲。', [
    ['藤架', '讓枝蔓攀爬的棚', '上頭垂著綠葉'], ['象棋', '兩人對弈的遊戲', '圓木子刻紅黑字'], ['蚊香', '夏夜用品', '綠色螺旋冒細煙'], ['瓜子', '嗑著吃的零食', '扁扁小粒堆一碟'],
    ['竹椅', '坐的家具', '淺黃竹節作響'], ['螢幕', '播放影像的裝置', '方形亮面'], ['芒果', '夏天盛產的熱帶農產', '黃澄澄橢圓'], ['星星', '夜空的光點', '一閃一閃的小白點'],
    ['水瓢', '舀取液體的容器', '半圓帶短柄'], ['毽子', '用腳踢的玩具', '羽毛插在圓墊上'], ['涼麵', '夏天主食', '淋上芝麻醬'], ['蟋蟀', '夜裡鳴叫的昆蟲', '黑亮身子長觸角'],
  ]],
  ['郵差今天帶來一個意外的消息。', [
    ['包裹', '寄送的物件', '牛皮紙紮著麻繩'], ['機車', '兩輪交通工具', '引擎噗噗響'], ['喜帖', '邀請用的紙品', '紅底燙金字'], ['茶几', '客廳小家具', '矮矮的玻璃面'],
    ['照片', '留住畫面的紙', '泛黃邊角的合影'], ['喇叭花', '攀爬的植物', '紫色漏斗狀'], ['麻糬', '軟黏點心', '沾滿花生粉'], ['印泥', '蓋章用品', '紅色圓盒'],
    ['鞋櫃', '門口常見的收納家具', '門邊矮木箱開著門'], ['白鷺', '水邊的鳥', '一身雪白單腳站著'], ['手帕', '隨身布巾', '方布繡一角花'], ['火腿', '醃製肉品', '粉紅切片'],
  ]],
  ['故事的主角是一位愛畫畫的孩子。', [
    ['畫架', '創作時撐住紙板的三腳支撐', '三腳木架'], ['蠟筆', '上色用品', '一盒彩色短棒'], ['恐龍', '很久以前的動物', '長脖子大尾巴'], ['城堡', '高大的建築', '尖塔插著小旗'],
    ['飛機', '天上的交通工具', '銀翅劃出白線'], ['棉花糖', '蓬鬆甜食', '粉紅雲朵插在棍上'], ['橡皮擦', '修改用的文具', '白色小方塊'], ['向日葵', '朝著光的植物', '黃瓣圍著大圓盤'],
    ['鯨魚', '海中大型動物', '背上噴出水柱'], ['火箭', '升空探索星球的載具', '尖頭噴著火'], ['雪人', '冬天堆出的造型', '兩顆白球加紅鼻'], ['寶箱', '藏東西的盒子', '弧形蓋銅扣'],
  ]],
  ['菜市場今天特別熱鬧。', [
    ['秤子', '量重量的工具', '鐵盤加指針'], ['鳳梨', '帶刺果實', '頂著一叢尖葉'], ['羅勒', '有香味的菜葉', '翠綠小葉'], ['蛤蜊', '水產', '兩片殼緊閉'],
    ['推車', '載貨用具', '兩輪鐵架'], ['油飯', '節慶米食', '褐色糯米拌香料'], ['茄子', '紫色蔬菜', '長條亮皮'], ['竹筍', '春夏的蔬食', '尖尖一層層褐色外皮'],
    ['麻袋', '裝糧的容器', '粗布鼓鼓立著'], ['薑黃', '染色的根莖', '切開橙黃'], ['花布', '圖樣很多的紡織品', '一匹攤開滿是小花'], ['蒜頭', '辛香食材', '白皮抱成一球'],
  ]],
  ['山上的小屋今晚有客人。', [
    ['壁爐', '取暖的設施', '磚框裡火光跳'], ['木柴', '燃料', '劈開堆成堆'], ['貓頭鷹', '夜行鳥類', '兩隻大圓眼'], ['燉鍋', '慢煮器具', '厚蓋冒熱氣'],
    ['茶壺', '泡飲品的器具', '圓肚子配彎嘴'], ['松果', '樹上掉落的東西', '一層層鱗片'], ['雪地', '冬天的景色', '白茫茫一串腳印'], ['提燈', '可以拎著走的照明', '玻璃框晃著光'],
    ['板凳', '簡單座位', '四腳矮木'], ['栗子', '帶硬殼的乾貨', '褐亮圓底尖頂'], ['手風琴', '拉奏樂器', '皺摺風箱一開一合'], ['毛帽', '包住腦袋的保暖品', '頂端一顆絨球'],
  ]],
  ['河邊的下午，什麼事都可能發生。', [
    ['釣竿', '捕魚用具', '細長彎成弓'], ['蓮葉', '浮在池面的植物', '大圓盤盛著水珠'], ['鴨子', '會游泳的家禽', '扁嘴黃腳掌'], ['木船', '划行用的載具', '兩支槳划出波紋'],
    ['野餐墊', '戶外鋪的布', '格紋方布'], ['三明治', '夾餡輕食', '兩片吐司切三角'], ['蘆筍', '細長蔬菜', '嫩綠尖頭'], ['草帽', '遮陽頭飾', '編織寬邊繫緞帶'],
    ['哨子', '吹了會響的東西', '亮亮的小圓管掛著繩'], ['蜥蜴', '爬行動物', '長尾貼在石上'], ['水車', '轉動的裝置', '大輪葉片潑水'], ['口香糖', '嚼著的零食', '薄薄一片錫紙包'],
  ]],
];

const en: readonly Draft[] = [
  ['It began on a windy morning when something knocked at the door.', [
    ['barn', 'a farm building', 'tall red boards and a wide door'], ['pear', 'a fruit', 'a green bell shape with a stem'], ['whistle', 'makes a sharp sound', 'a shiny tube on a cord'], ['goat', 'a farm animal', 'little horns and a beard'],
    ['pillow', 'used for resting', 'a plump white rectangle'], ['ribbon', 'used for tying', 'a long satin strip'], ['shovel', 'a digging tool', 'a wide blade on a pole'], ['muffin', 'a small baked treat', 'a domed top in paper'],
    ['trumpet', 'a brass instrument', 'a golden flaring mouth'], ['bridge', 'crosses water', 'a stone arch'], ['frog', 'a jumping animal', 'a puffed white throat'], ['kayak', 'a small craft', 'a narrow orange hull'],
  ]],
  ['Rita decided today would be different.', [
    ['taxi', 'a ride for hire', 'a yellow car with a light on top'], ['waffle', 'a breakfast food', 'a square of little pockets'], ['beret', 'headwear', 'a soft flat disc'], ['fountain pen', 'a writing tool', 'a gold nib full of ink'],
    ['candle', 'gives a small light', 'a wax stick with a flame'], ['turtle', 'a slow animal', 'a patterned shell'], ['cherry', 'a small fruit', 'two red beads on stems'], ['ferry', 'carries people over water', 'a wide deck with railings'],
    ['statue', 'found in a square', 'a stone figure on a block'], ['accordion', 'a squeezed instrument', 'folding bellows'], ['ladder', 'used for climbing', 'rungs between two rails'], ['envelope', 'holds a letter', 'a white pocket with a flap'],
  ]],
  ['The school bell had just stopped ringing.', [
    ['chalk', 'used to write', 'a dusty white stick'], ['apple', 'a crunchy fruit', 'a shiny red round'], ['raincoat', 'worn in wet weather', 'bright yellow with a hood'], ['moth', 'a night insect', 'powdery beige wings'],
    ['microphone', 'makes voices louder', 'a mesh ball on a handle'], ['swing', 'playground fun', 'a seat on two ropes'], ['well', 'a source of water', 'a ring of stones'], ['baseball', 'sports gear', 'white with red stitches'],
    ['sweater', 'a warm top', 'thick cable knit'], ['pretzel', 'a twisted snack', 'a salty knot'], ['meadow', 'open grassland', 'tall grass with tiny flowers'], ['ruler', 'measures length', 'a flat strip with marks'],
  ]],
  ['A traveler arrived in the village at noon.', [
    ['trunk', 'luggage', 'a heavy case with brass corners'], ['donkey', 'a working animal', 'long ears and a soft nose'], ['bagel', 'a ring of dough', 'seeds around a hole'], ['tambourine', 'a shaken instrument', 'a hoop with tin discs'],
    ['raft', 'floats on water', 'logs lashed together'], ['grapes', 'grow in bunches', 'purple beads hanging'], ['cloak', 'worn over shoulders', 'wide dark cloth'], ['staircase', 'leads upward', 'steps with a curved rail'],
    ['diamond', 'a sparkling stone', 'sharp flashes of colour'], ['lamp', 'gives light', 'a shade over a glow'], ['honeycomb', 'made by insects', 'six-sided golden cells'], ['frying pan', 'used over heat', 'black iron with a long handle'],
  ]],
  ['The little shop on the corner was unusually busy.', [
    ['counter', 'where customers pay', 'a long wooden top with a bell'], ['sorbet', 'a frozen dessert', 'a bright scoop in a glass'], ['mop', 'cleans floors', 'a head of long strings'], ['rabbit', 'a long-eared animal', 'two ears standing up'],
    ['poster', 'put up on walls', 'big letters and bold colours'], ['receipt', 'a record of a sale', 'a long curling slip'], ['papaya', 'a tropical fruit', 'orange flesh with black seeds'], ['umbrella', 'keeps rain off', 'a wet dome with spokes'],
    ['hairpin', 'holds hair', 'a small bent wire'], ['toffee', 'a chewy sweet', 'a gold wrapper twisted'], ['birdcage', 'houses a pet', 'thin bars under a dome'], ['button', 'fastens clothes', 'a disc with four holes'],
  ]],
  ['Everyone woke up early on their day off.', [
    ['toothbrush', 'for cleaning', 'a head of white bristles'], ['alarm', 'wakes people', 'two bells rattling'], ['omelet', 'a breakfast dish', 'a folded yellow half moon'], ['balcony', 'part of a home', 'a railed ledge in the sun'],
    ['fern', 'a leafy plant', 'curled feathery fronds'], ['sandals', 'open footwear', 'two straps and a buckle'], ['remote', 'controls a device', 'a long bar of buttons'], ['grapefruit', 'a citrus fruit', 'a big pink-fleshed globe'],
    ['suitcase', 'holds travel things', 'a boxy case with a handle'], ['postcard', 'mail with a picture', 'a beach scene and a stamp'], ['dove', 'a gentle bird', 'white and cooing'], ['comb', 'tidies hair', 'a row of fine teeth'],
  ]],
  ['Laughter drifted across the garden after supper.', [
    ['hedge', 'a living boundary', 'a thick green wall of leaves'], ['chess', 'a board game', 'carved pieces on squares'], ['flashlight', 'a handheld light', 'a white beam'], ['peanuts', 'a salty snack', 'shells in a dish'],
    ['bench', 'a garden seat', 'slats for two people'], ['radio', 'plays broadcasts', 'a small box with a long antenna'], ['mango', 'a sweet fruit', 'a golden oval'], ['moon', 'seen at night', 'a thin silver curve'],
    ['ladle', 'serves liquid', 'a deep cup on a long handle'], ['shuttlecock', 'used in a game', 'a cone of feathers'], ['noodles', 'long strands of food', 'twirled on a fork'], ['cricket', 'a chirping insect', 'long legs and feelers'],
  ]],
  ['The mail carrier brought surprising news today.', [
    ['package', 'a delivery', 'cardboard sealed with tape'], ['scooter', 'a small vehicle', 'two wheels and upright bars'], ['invitation', 'asks someone to come', 'cream card with gold script'], ['stool', 'a backless seat', 'three short legs'],
    ['photograph', 'a captured moment', 'faded corners and smiling faces'], ['tulip', 'a spring flower', 'a red cup on a green stem'], ['fudge', 'a soft sweet', 'brown squares in paper'], ['inkpad', 'used with stamps', 'a red square in a tin'],
    ['rain boots', 'worn on wet days', 'tall rubber pairs'], ['heron', 'a wading bird', 'long legs standing still'], ['handkerchief', 'a pocket cloth', 'a folded square with a stitched corner'], ['sausage', 'a meat food', 'plump and sizzling'],
  ]],
  ['This is about a child who loved drawing.', [
    ['canvas', 'something to paint on', 'white cloth on a frame'], ['crayon', 'colours things', 'a waxy stick in paper'], ['dinosaur', 'an ancient animal', 'a long neck and huge tail'], ['castle', 'a large old building', 'towers with flags'],
    ['airplane', 'flies high', 'silver wings and a white trail'], ['popcorn', 'a light snack', 'white puffs in a striped tub'], ['eraser', 'removes marks', 'a small pink block'], ['sunflower', 'a tall flower', 'yellow petals round a brown face'],
    ['whale', 'a huge sea animal', 'a spout of water'], ['robot', 'a mechanical figure', 'a square head with round eyes'], ['snowman', 'built in winter', 'two white balls and a carrot'], ['drum', 'a musical instrument', 'a round side with tight skin'],
  ]],
  ['The market was livelier than usual.', [
    ['scales', 'used for weighing', 'a metal pan and a dial'], ['pineapple', 'a prickly fruit', 'a crown of spiky leaves'], ['parsley', 'a garden herb', 'curly green sprigs'], ['clam', 'from the sea', 'two shells shut tight'],
    ['basket', 'holds shopping', 'wicker with a high handle'], ['dumplings', 'filled parcels of dough', 'pleated half moons'], ['eggplant', 'a purple vegetable', 'glossy and curved'], ['megaphone', 'makes a shout louder', 'a white cone'],
    ['sack', 'holds grain', 'coarse cloth standing full'], ['turnip', 'a root crop', 'white with a purple top'], ['fabric', 'sold by length', 'a bolt unrolled with flowers'], ['garlic', 'a strong seasoning', 'papery white cloves'],
  ]],
  ['The mountain cabin had guests tonight.', [
    ['fireplace', 'warms a room', 'flames in a brick frame'], ['logs', 'fuel', 'split wood in a stack'], ['badger', 'a night animal', 'black and white stripes on the face'], ['casserole', 'a slow-cooked meal', 'a lidded dish steaming'],
    ['fleece', 'warm material', 'a soft grey layer'], ['pinecone', 'falls from a tree', 'rows of woody scales'], ['snowdrift', 'winter scenery', 'a smooth white bank'], ['lamp post', 'lights a path', 'a tall pole with a glass head'],
    ['footstool', 'rests the feet', 'a low padded block'], ['chestnut', 'a nut', 'a glossy brown dome'], ['banjo', 'a string instrument', 'a round drum with a long neck'], ['beanie', 'winter headwear', 'a knitted cap with a bobble'],
  ]],
  ['By the river, anything could happen that afternoon.', [
    ['net', 'catches things', 'a mesh bag on a pole'], ['lily', 'a flower on water', 'white petals on a flat leaf'], ['swan', 'a large bird', 'a long curved neck'], ['rowboat', 'moved with oars', 'two paddles making ripples'],
    ['hammock', 'a hanging bed', 'cords strung between two trees'], ['pie', 'a baked dish', 'a crimped golden lid'], ['celery', 'a crunchy vegetable', 'pale ribbed stalks'], ['visor', 'shades the eyes', 'a curved peak on a band'],
    ['bottle', 'holds liquid', 'green glass bobbing'], ['lizard', 'a reptile', 'a long tail on a warm rock'], ['waterwheel', 'turns in a stream', 'big paddles splashing'], ['toast', 'browned bread', 'a crisp slice with melting spread'],
  ]],
];

const Build = (drafts: readonly Draft[]): WordList[] => drafts.map(([opening, words], index) => ({
  id: `list-${String(index + 1).padStart(2, '0')}`, opening, words: words.map(ToWord),
}));

export const wordLists: Record<Language, readonly WordList[]> = { 'zh-TW': Build(zh), en: Build(en) };
