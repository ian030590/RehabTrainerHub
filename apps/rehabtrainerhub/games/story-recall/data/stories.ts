// Original stories written for this activity. Chinese and English are separate sets, not translations.
export type Language = 'zh-TW' | 'en';
export type Word = { text: string; category: string; picture: string };
export type Sentence = { text: string; words: readonly [Word, Word] };
export type Story = { id: string; title: string; sentences: readonly Sentence[] };

export type Entry = readonly [text: string, category: string, picture: string];
export const ToWord = ([text, category, picture]: Entry): Word => ({ text, category, picture });
const S = (text: string, first: Entry, second: Entry): Sentence => ({ text, words: [ToWord(first), ToWord(second)] });

type Draft = readonly [title: string, sentences: readonly Sentence[]];

const zh: readonly Draft[] = [
  ['阿姨的早晨', [
    S('阿姨一早提著籃子到菜攤挑番茄。', ['籃子', '裝東西的用具', '一個編得很密的籃子掛在手臂上'], ['番茄', '可以生吃的農產品', '紅通通、圓滾滾堆成小山']),
    S('老闆順手送她一把青蔥，她放在雨傘旁邊。', ['青蔥', '做菜提味的食材', '長長的綠葉從袋口探出來'], ['雨傘', '天氣不好時帶的東西', '一把收好的花布傘']),
    S('回家後，她把豆腐放進那只藍色的盤子。', ['豆腐', '白色軟嫩的食材', '白嫩方正，輕輕晃動'], ['盤子', '盛菜的器皿', '深藍色的圓面像湖水']),
    S('窗邊的收音機播著老歌，桌上的茶壺冒著熱氣。', ['收音機', '可以聽節目的電器', '木頭外殼配一根細天線'], ['茶壺', '泡飲料的器具', '胖胖的壺嘴吐出白煙']),
    S('她圍上圍裙，拿起鍋鏟開始忙。', ['圍裙', '做家事穿的布類', '碎花布在腰後打個蝴蝶結'], ['鍋鏟', '廚房裡翻炒的工具', '扁扁的鐵片接著木柄']),
    S('飯後，她靠在沙發上，用扇子慢慢搧風。', ['沙發', '客廳的家具', '軟軟地陷下一個坑'], ['扇子', '讓人涼快的手持物', '打開是一片竹骨花紙']),
  ]],
  ['公園散步', [
    S('伯伯戴著帽子走進公園，在長椅上坐下。', ['帽子', '遮陽用的穿戴品', '一頂米色寬邊帽'], ['長椅', '戶外給人坐的設施', '一排深色木條曬得暖暖的']),
    S('樹上有一隻松鼠，盯著他手裡的饅頭。', ['松鼠', '會爬樹的小動物', '蓬蓬的大尾巴翹起來'], ['饅頭', '蒸熟的麵食', '白白胖胖還冒著熱氣']),
    S('不遠處，小朋友追著氣球，旁邊有人拿水管澆草地。', ['氣球', '會飄起來的玩具', '黃色圓球拖著一條線'], ['水管', '澆灌草地時牽來牽去的東西', '綠色的長蛇在草地上扭動']),
    S('伯伯打開報紙，一隻蝴蝶停在他的眼鏡上。', ['報紙', '每天出刊的讀物', '攤開來比肩膀還寬'], ['蝴蝶', '有翅膀的昆蟲', '橘色薄翅一開一合']),
    S('池塘邊有人拿著相機拍荷花。', ['相機', '記錄畫面的器材', '黑色機身掛在脖子上'], ['荷花', '夏天盛開的植物', '粉紅花瓣高高立在圓葉上']),
    S('回程時，他買了一支冰棒，踩著拖鞋慢慢走。', ['冰棒', '夏天的涼食', '橘色長條滴下一滴水'], ['拖鞋', '穿在腳上的東西', '啪嗒啪嗒拍著地面']),
  ]],
  ['寄給孫女的包裹', [
    S('外婆找出一個紙箱，裡面先鋪上一條毛巾。', ['紙箱', '裝貨用的容器', '方方正正、蓋子翻開'], ['毛巾', '擦身體的布類', '鵝黃色摺得整整齊齊']),
    S('她放進一罐蜂蜜和一雙手織的襪子。', ['蜂蜜', '甜甜的天然食品', '金黃濃稠在玻璃罐裡發亮'], ['襪子', '貼身的衣物', '紅白條紋一左一右']),
    S('外公拿來膠帶，又寫了一張卡片。', ['膠帶', '黏貼用的文具', '透明圓捲拉出嘶的一聲'], ['卡片', '傳達心意的小東西', '對摺的硬紙畫著小花']),
    S('外婆在角落塞了幾顆柿子和一個鈴鐺。', ['柿子', '秋天常見的果實', '橙色扁圓戴著小綠帽'], ['鈴鐺', '搖了會響的小物', '金色小球叮噹作響']),
    S('他把箱子放上腳踏車，用繩子綁緊。', ['腳踏車', '靠雙腿踩動的代步工具', '舊車的鐵架亮亮的'], ['繩子', '捆綁用的長條物', '粗麻線繞了好幾圈']),
    S('到了郵局，櫃台人員貼上郵票，收下外婆的零錢。', ['郵票', '寄信時要黏的小東西', '齒狀邊緣的彩色方塊'], ['零錢', '面額很小的現金', '幾枚硬幣在掌心碰撞']),
  ]],
  ['下雨的午後', [
    S('雨下起來時，阿明趕緊把棉被和衣架收進屋。', ['棉被', '睡覺用的寢具', '蓬鬆一大團遮住視線'], ['衣架', '晾襯衫時用的東西', '彎彎的鐵鉤晃呀晃']),
    S('貓咪跳上窗台，尾巴掃到了花瓶。', ['貓咪', '家裡養的動物', '灰白毛球瞇著眼'], ['花瓶', '插植物的容器', '細長的陶瓶晃了一晃']),
    S('阿明扶好它，順手打開檯燈，泡了一杯可可。', ['檯燈', '看書時放在一旁照亮的東西', '彎彎的燈頭灑下一圈光'], ['可可', '熱熱的甜飲', '褐色液面浮著泡沫']),
    S('他翻出一盒拼圖，攤在地毯上。', ['拼圖', '動腦的遊戲', '上百片彩色小塊'], ['地毯', '踩上去很柔軟的家飾', '毛茸茸的圓形花紋']),
    S('屋簷滴答響，鄰居送來一碗湯圓。', ['屋簷', '斜頂伸出牆外的那一截', '一排水珠串成簾子'], ['湯圓', '糯米做的點心', '白色小球浮在熱湯裡']),
    S('兩人邊吃邊看彩虹掛在電線桿上方。', ['彩虹', '雨後天空的景象', '七色彎橋跨過屋頂'], ['電線桿', '路邊高高的設施', '灰色直柱牽著幾條黑線']),
  ]],
  ['陽台小菜園', [
    S('姊姊在陽台擺了一排花盆，裡面撒下種子。', ['花盆', '栽培用的容器', '紅土色的圓筒排成一列'], ['種子', '播到土裡的顆粒', '芝麻大的小黑點落進土裡']),
    S('她每天用水壺澆水，還戴上手套拔草。', ['水壺', '澆灌或飲用的容器', '綠色長嘴灑出細細水珠'], ['手套', '保護雙掌的穿戴品', '沾著泥土的厚棉布']),
    S('弟弟拿著鏟子幫忙，結果挖出一隻蚯蚓。', ['鏟子', '挖土的工具', '手掌大的鐵片沾著泥'], ['蚯蚓', '住在土裡的生物', '粉紅細條扭來扭去']),
    S('幾週後，小黃瓜攀上了竹竿。', ['小黃瓜', '爽脆的青色蔬果', '細長帶刺掛著小黃花'], ['竹竿', '支撐用的長棍', '一節一節直直豎立']),
    S('蜜蜂飛來打轉，姊姊在筆記本上畫下它。', ['蜜蜂', '嗡嗡叫的授粉昆蟲', '黃黑條紋嗡嗡作響'], ['筆記本', '寫字的文具', '格子紙上一幅小畫']),
    S('收成那天，媽媽用砧板切好，拌進麵條。', ['砧板', '切菜時墊的用具', '厚厚的圓木頭'], ['麵條', '細細長長的主食', '熱騰騰捲在筷子上']),
  ]],
  ['市場邊的裁縫店', [
    S('裁縫師把布尺掛在肩上，打開縫紉機。', ['布尺', '量長短的工具', '黃色軟帶印滿數字'], ['縫紉機', '做衣服時用腳踩的設備', '針頭噠噠上下跳']),
    S('客人抱來一件外套，少了一顆鈕扣。', ['外套', '天冷穿的衣物', '深棕色厚布攤在桌上'], ['鈕扣', '衣服上的小圓物', '四個小洞的圓片']),
    S('師傅打開鐵盒找線軸，旁邊放著剪刀。', ['鐵盒', '收東西的容器', '掀蓋時喀的一聲'], ['剪刀', '裁開東西的工具', '銀色雙刃開成一個叉']),
    S('客人坐在藤椅上，吃著老闆娘給的花生。', ['藤椅', '編織成的座位', '淺黃色彎彎的扶手'], ['花生', '帶殼的豆類零食', '葫蘆形的殼裂開']),
    S('牆上的鏡子映出一匹紅色綢緞。', ['鏡子', '照人用的東西', '橢圓框裡反著光'], ['綢緞', '滑滑亮亮的高級衣料', '像水一樣從架上流下']),
    S('臨走時，師傅用熨斗燙平，裝進提袋。', ['熨斗', '讓衣服平整的電器', '尖尖的鐵底冒蒸氣'], ['提袋', '拿在手上裝物的東西', '牛皮紙做的兩條把手']),
  ]],
  ['海邊一日', [
    S('一家人帶著草蓆來到沙灘。', ['草蓆', '鋪著坐臥的用品', '淺綠色編紋捲成筒'], ['沙灘', '浪拍打得到的地方', '一大片細細的金黃']),
    S('爸爸撐起陽傘，妹妹提著水桶跑向浪花。', ['陽傘', '遮光的用具', '藍白條紋的大圓頂'], ['水桶', '盛液體的容器', '紅色小桶晃呀晃']),
    S('哥哥撿到一個海螺，旁邊爬過一隻螃蟹。', ['海螺', '常被撿回家收藏的硬殼', '螺旋紋貼在耳邊'], ['螃蟹', '橫著走的生物', '舉起兩隻大夾子']),
    S('媽媽切開西瓜，大家坐在石頭上吃。', ['西瓜', '多汁的夏季果實', '綠皮紅肉黑籽'], ['石頭', '自然界的硬物', '曬得溫熱的灰色大塊']),
    S('遠方有漁船駛過，天邊飄著一朵白雲。', ['漁船', '出航捕撈的交通工具', '白色船身掛著浮球'], ['白雲', '天空中的景象', '像一團蓬鬆的棉花']),
    S('黃昏時，爺爺用手電筒照路，奶奶抱著毯子。', ['手電筒', '隨身照明的用具', '一道白光掃過地面'], ['毯子', '保暖的織物', '捲成厚厚一大團']),
  ]],
  ['鄰居的生日', [
    S('大家約在王伯伯家，圓桌正中先擺好蛋糕。', ['圓桌', '一家人圍坐的家具', '鋪著格子布，可以轉一圈'], ['蛋糕', '慶祝時吃的甜食', '奶油上插著細蠟燭']),
    S('小美捧來一束百合，阿德抱著吉他。', ['百合', '香氣濃的植物', '白色喇叭形花朵'], ['吉他', '有弦的樂器', '葫蘆形木箱背帶斜掛']),
    S('阿嬤端出一盤春捲，香味飄到樓梯間。', ['春捲', '酥炸的小點', '金黃色長條排整齊'], ['樓梯間', '公寓裡上上下下走的地方', '一階一階轉著彎']),
    S('王伯伯戴上皇冠，笑得鬍子翹起來。', ['皇冠', '戴在頭頂的飾物', '金色鋸齒一圈'], ['鬍子', '臉上長的毛', '灰白兩撇往上彎']),
    S('孩子們玩紙牌，小狗在拖把旁打轉。', ['紙牌', '圍著玩的遊戲用品', '一手扇形的花色'], ['拖把', '清潔地面的用具', '一大把布條垂著']),
    S('散場前，大家合力把碗筷收進櫥櫃。', ['碗筷', '吃飯用的餐具', '疊高的瓷器配兩根細棒'], ['櫥櫃', '收納的家具', '玻璃門裡一層層架子']),
  ]],
  ['週末大整理', [
    S('叔叔拿起抹布，先把書架擦乾淨。', ['抹布', '擦桌子用的東西', '一塊擰過的藍色方巾'], ['書架', '放讀物的家具', '高高的木格子']),
    S('他在桌邊放一座時鐘和一個筆筒。', ['時鐘', '指示幾點幾分的物品', '圓盤上兩根指針'], ['筆筒', '插文具的容器', '竹節做的小圓桶']),
    S('牆上掛起地圖，窗前拉上窗簾。', ['地圖', '看方位的紙品', '藍海綠地畫著彎線'], ['窗簾', '遮住光線的掛飾', '米色長布垂到地板']),
    S('表弟搬來電風扇，插頭卻卡在坐墊下。', ['電風扇', '轉葉片送涼的家用品', '三片葉子轉成圓'], ['坐墊', '鋪在椅子上的軟物', '扁扁方方繫著綁帶']),
    S('整理抽屜時，他發現一枚舊徽章和一串鑰匙。', ['抽屜', '家具裡可拉出的部分', '木盒滑出一半'], ['鑰匙', '開鎖用的東西', '銅色齒片叮叮碰撞']),
    S('收工後，他泡了烏龍茶，配一塊鳳梨酥。', ['烏龍茶', '一種熱飲', '琥珀色液體在小杯裡'], ['鳳梨酥', '方形的糕點', '金黃酥皮咬開有果餡']),
  ]],
  ['清晨的漁港小鎮', [
    S('天剛亮，阿姨掀開蒸籠，拿出一顆肉包。', ['蒸籠', '用熱氣炊煮的器具', '一層層竹圈疊高'], ['肉包', '有餡的麵點', '白胖外皮捏著摺子']),
    S('送報生騎車經過，車籃裡放著一瓶豆漿。', ['車籃', '龍頭前面放東西的地方', '鐵絲編的方框晃呀晃'], ['豆漿', '早上常喝的飲品', '乳白色裝在玻璃瓶']),
    S('阿公牽著黃狗，手裡拿著蒲扇。', ['黃狗', '陪人散步的動物', '捲尾巴吐著舌頭'], ['蒲扇', '用葉子做的涼具', '大大一片枯黃圓葉']),
    S('廟埕上鋪滿蘿蔔乾，旁邊曬著漁網。', ['蘿蔔乾', '曬出來的下飯配菜', '淡褐色細條鋪成一片'], ['漁網', '捕撈用的工具', '綠色網格掛在架上']),
    S('一個孩子坐在矮凳上，啃著一節甘蔗。', ['矮凳', '小小的座位', '四隻短腳的木頭面'], ['甘蔗', '榨汁很甜的作物', '紫黑色長桿一節一節']),
    S('中午，屋頂的煙囪冒出白煙，遠處有人敲著銅鑼。', ['煙囪', '房子頂端的構造', '紅磚方柱立在瓦上'], ['銅鑼', '敲擊的樂器', '金黃大圓盤嗡嗡迴響']),
  ]],
  ['露營的傍晚', [
    S('表姊在草地上搭帳篷，旁邊放著睡袋。', ['帳篷', '野外過夜的住處', '橘色三角形屋頂'], ['睡袋', '戶外的寢具', '像一條大毛蟲捲著']),
    S('表哥撿了一堆樹枝，架起烤架。', ['樹枝', '林間撿得到的東西', '彎彎叉叉的細木'], ['烤架', '放在炭火上的器具', '黑色鐵條排成格子']),
    S('大家把玉米和香菇排上去。', ['玉米', '一粒一粒的作物', '金黃顆粒排得整齊'], ['香菇', '菌類食材', '褐色小傘裂著十字']),
    S('天色暗下，月亮升起，青蛙叫個不停。', ['月亮', '夜空中的天體', '彎彎一道銀色'], ['青蛙', '會跳的動物', '鼓起白白的喉囊']),
    S('小妹圍著披肩，捧著一杯薑茶。', ['披肩', '搭在身上保暖的衣物', '紅格紋垂到手肘'], ['薑茶', '暖身的飲料', '淡黃熱湯飄著辣香']),
    S('收拾時，阿爸把垃圾裝袋，檢查背包和雨鞋。', ['背包', '揹在身上裝物的東西', '鼓鼓的兩條肩帶'], ['雨鞋', '踩水也不怕濕的穿著', '亮黃色長筒']),
  ]],
  ['手作坊的下午', [
    S('老師在長桌上分給每人一團陶土。', ['長桌', '大家圍坐的家具', '一條木板從這頭到那頭'], ['陶土', '捏製用的材料', '濕潤的灰褐色圓球']),
    S('阿芳捏了一個杯子，在上面刻出葉子。', ['杯子', '喝水的器皿', '歪歪的圓筒加把手'], ['葉子', '植物的一部分', '尖尖的形狀有脈紋']),
    S('志明拿畫筆沾顏料，衣袖染了一塊。', ['畫筆', '上色的工具', '細桿尾端一撮毛'], ['衣袖', '包住手臂的布料', '白布上一塊藍印']),
    S('窗邊的八哥叫了一聲，架上的風鈴跟著晃。', ['八哥', '會學人說話的鳥', '黑亮羽毛配黃嘴'], ['風鈴', '掛著聽聲音的飾物', '玻璃圓罩垂著紙條']),
    S('作品送進窯裡前，老師貼上標籤，擺在托盤上。', ['標籤', '寫名字的小紙', '白色小條貼在底部'], ['托盤', '端東西的用具', '扁平木板有兩個握把']),
    S('下課時，大家洗好手，領走一包餅乾和一顆橘子。', ['餅乾', '脆脆的點心', '圓圓的帶著小孔'], ['橘子', '剝皮吃的果實', '亮橙色散出香氣']),
  ]],
];

const en: readonly Draft[] = [
  ['A Visit to the Baker', [
    S('Nora took her wallet and walked down to the bakery.', ['wallet', 'something that holds money', 'a fat brown leather fold'], ['bakery', 'a kind of shop', 'a warm window full of golden crusts']),
    S('A bell rang as she came in, and the baker wiped flour from his apron.', ['bell', 'something that makes a sound', 'a small brass cup swinging on a hook'], ['apron', 'something worn for work', 'white cloth dusted all over']),
    S('She picked a loaf of bread and a jar of jam.', ['bread', 'a baked food', 'a crackly brown oval'], ['jam', 'a sweet spread', 'deep red under a checked lid']),
    S('On the counter sat a teapot beside a bowl of lemons.', ['teapot', 'used for making a drink', 'a round blue pot with a curved spout'], ['lemons', 'a sour fruit', 'bright yellow ovals in a heap']),
    S('She waited on a stool while the oven hummed.', ['stool', 'a simple seat', 'three wooden legs and a round top'], ['oven', 'a kitchen appliance', 'an orange glow behind a glass door']),
    S('Walking home, she shared a crumb with a sparrow on the fence.', ['sparrow', 'a small bird', 'a brown puffball hopping'], ['fence', 'something around a yard', 'white pickets in a long row']),
  ]],
  ['The Vegetable Garden', [
    S('Grandpa pulled on his boots and picked up the rake.', ['boots', 'something for the feet', 'big muddy green ones'], ['rake', 'a garden tool', 'long teeth on a wooden pole']),
    S('He filled a bucket at the faucet near the shed.', ['bucket', 'a container with a handle', 'a dented tin pail sloshing'], ['shed', 'a small building', 'a leaning wooden hut with one window']),
    S('A robin watched him pull carrots from the soil.', ['robin', 'a garden bird', 'a round red chest on a post'], ['carrots', 'a root vegetable', 'orange points with leafy tops']),
    S('His neighbour passed a pumpkin over the gate.', ['pumpkin', 'a large autumn crop', 'a heavy orange globe with ridges'], ['gate', 'a way through a boundary', 'a creaky wooden swing panel']),
    S('They sat on a crate and poured tea from a thermos.', ['crate', 'a box for carrying goods', 'rough slats with gaps'], ['thermos', 'keeps drinks warm', 'a silver tube with a cup lid']),
    S('At dusk he loaded the basket into the wheeled cart.', ['basket', 'a woven holder', 'wicker piled high with greens'], ['cart', 'something pushed or pulled', 'two wheels and a long handle']),
  ]],
  ['Packing for the Lake', [
    S('Priya spread a map on the table and found her sunglasses.', ['map', 'shows where places are', 'creased paper with blue patches'], ['sunglasses', 'worn on the face', 'two dark circles in a red frame']),
    S('She rolled up a towel and tucked in a paperback.', ['towel', 'used for drying', 'a striped roll of fluffy cloth'], ['paperback', 'something to read', 'a bent cover with a bookmark']),
    S('Her brother carried the kettle and a tin of cookies.', ['kettle', 'boils water', 'a shiny belly with a black handle'], ['cookies', 'a sweet snack', 'round golden discs stacked']),
    S('By the door waited a fishing rod and a folding chair.', ['fishing rod', 'a long pole with a line', 'a thin bendy pole with a reel'], ['chair', 'something to sit on', 'canvas stretched on crossed legs']),
    S('At the shore a duck paddled past the little dock.', ['duck', 'a water bird', 'a green head bobbing'], ['dock', 'a structure by water', 'wooden planks reaching out']),
    S('As the sun set, they lit a lantern and shared a blanket.', ['lantern', 'gives light outdoors', 'a glass box with a warm flame'], ['blanket', 'keeps people warm', 'soft tartan over two laps']),
  ]],
  ['Tidying Up', [
    S('Sam hung one mitten on the hook and began to tidy up.', ['mitten', 'worn on the hand', 'a fuzzy red thumb shape'], ['hook', 'where things hang', 'a curled piece of brass']),
    S('Under the sofa he found a lost marble.', ['sofa', 'a piece of furniture', 'long deep soft seats'], ['marble', 'a tiny toy', 'a glass ball with a blue swirl']),
    S('The cat watched him from a cushion.', ['cat', 'a household pet', 'a tabby with folded paws'], ['cushion', 'something soft to lean on', 'a plump square with tassels']),
    S('He dusted the drum and wiped the mirror.', ['drum', 'a musical instrument', 'a red round side with tight skin'], ['mirror', 'shows a reflection', 'a tall silver oval']),
    S('Then he wound up the yarn beside the piano.', ['yarn', 'used for knitting', 'a long wiggly red thread'], ['piano', 'a keyboard instrument', 'black and white keys in a row']),
    S('Last, he put the washing in the basket and put away an old slipper.', ['basket', 'holds washing', 'a tall woven bin with a lid'], ['slipper', 'indoor footwear', 'a worn brown toe with fleece']),
  ]],
  ['Market Day', [
    S('Mr. Okafor set up his stall and hung a striped awning.', ['stall', 'a place for selling', 'a wooden table with crates on top'], ['awning', 'a cover that gives shade', 'green and white cloth flapping']),
    S('He arranged peaches next to a pyramid of onions.', ['peaches', 'a soft fruit', 'fuzzy blushing globes'], ['onions', 'a cooking vegetable', 'papery golden bulbs']),
    S('A woman with a stroller stopped to smell the basil.', ['stroller', 'carries a baby', 'four wheels and a folding hood'], ['basil', 'a fragrant herb', 'glossy green leaves']),
    S('A boy dropped a coin into the open hat.', ['coin', 'small money', 'a spinning disc of silver'], ['hat', 'worn on the head', 'an upturned felt brim']),
    S('A street musician played a violin while a pigeon strutted by.', ['violin', 'a stringed instrument', 'polished wood and a bow'], ['pigeon', 'a city bird', 'grey with a shimmering neck']),
    S('By noon the scales were still and the box under the table was full.', ['scales', 'used for weighing', 'a round dial with a pan'], ['box', 'a container with a lid', 'a metal one with a tiny key']),
  ]],
  ['Sunday Baking', [
    S('Aunt Rosa tied back the curtain and set out a bowl.', ['curtain', 'hangs at a window', 'yellow cloth pulled aside'], ['bowl', 'a deep dish', 'wide cream pottery']),
    S('She cracked eggs and reached for the whisk.', ['eggs', 'come in shells', 'smooth brown ovals in a carton'], ['whisk', 'a mixing tool', 'a balloon of wire loops']),
    S('Her nephew measured sugar with a wooden spoon.', ['sugar', 'a sweet ingredient', 'white sparkling grains'], ['spoon', 'used to stir or scoop', 'a long handle with a round end']),
    S('They poured the batter into a tray and grated some ginger.', ['tray', 'a flat carrier', 'a metal rectangle with a rim'], ['ginger', 'a spicy root', 'a knobbly tan hand shape']),
    S('The clock chimed as butter melted in the pan.', ['clock', 'tells the time', 'a face with two hands on the wall'], ['butter', 'a dairy food', 'a yellow block sliding']),
    S('They served warm slices on a saucer with a napkin.', ['saucer', 'sits under a cup', 'a little china circle'], ['napkin', 'used at meals', 'a folded linen triangle']),
  ]],
  ['The Train to the Coast', [
    S('Lena found her ticket and dragged her suitcase along the platform.', ['ticket', 'needed for a journey', 'a small printed card'], ['suitcase', 'holds travel things', 'a blue shell on wheels']),
    S('She sat by the window and opened a magazine.', ['window', 'part of a carriage or wall', 'a wide pane with fields sliding by'], ['magazine', 'something to read', 'glossy pages with big photos']),
    S('Across the table, a man rested a violin on his knees.', ['table', 'a flat surface on legs', 'a narrow ledge between seats'], ['violin', 'a musical instrument', 'a slim curved body with strings']),
    S('The snack cart brought coffee and a sandwich.', ['coffee', 'a hot drink', 'dark steam from a paper cup'], ['sandwich', 'a simple meal', 'two triangles with green edges']),
    S('Soon a lighthouse rose above the boats.', ['lighthouse', 'a tall structure by the sea', 'a white tower with a red top'], ['boats', 'they float on water', 'small white hulls bobbing']),
    S('Her cousin waited with a balloon and a bunch of daisies.', ['balloon', 'floats on a string', 'a shiny purple round'], ['daisies', 'small flowers', 'white petals with yellow middles']),
  ]],
  ['Repair Morning', [
    S('Joe laid his toolbox beside the broken bicycle.', ['toolbox', 'keeps repair things', 'a red metal case that clicks open'], ['bicycle', 'a way to get around', 'two wheels leaning on a wall']),
    S('He turned a bolt with a wrench.', ['bolt', 'a small metal fastener', 'a six-sided silver head'], ['wrench', 'a hand tool', 'an open jaw on a steel handle']),
    S('His daughter held the pump and a rag.', ['pump', 'pushes air', 'a tall tube with a foot plate'], ['rag', 'used for wiping', 'a greasy checked scrap']),
    S('A puddle shone near the ladder.', ['puddle', 'left after rain', 'a round patch of sky on the ground'], ['ladder', 'used for climbing', 'rungs between two long rails']),
    S('The dog stole a glove and hid it in the flowerpot.', ['glove', 'worn while working', 'five floppy leather fingers'], ['flowerpot', 'holds a plant', 'a chipped clay cone']),
    S('Once the chain was back on, they rang the doorbell to show Mom.', ['chain', 'linked metal', 'a black loop of little ovals'], ['doorbell', 'announces a visitor', 'a round button by the frame']),
  ]],
  ['Library Afternoon', [
    S('Farah returned an atlas and showed her card.', ['atlas', 'a large reference book', 'heavy pages of coloured countries'], ['card', 'shows membership', 'a stiff little rectangle']),
    S('She chose a desk under the skylight.', ['desk', 'a place to work', 'a smooth top with a drawer'], ['skylight', 'lets in daylight', 'a square of blue in the roof']),
    S('A globe stood next to the shelf of poetry.', ['globe', 'a model of the world', 'a spinning blue ball on a stand'], ['shelf', 'holds books', 'a long board with leaning spines']),
    S('The librarian picked up a stamp and offered a pencil.', ['stamp', 'leaves an inked mark', 'a wooden knob over a rubber pad'], ['pencil', 'used for writing', 'a yellow stick with a pink end']),
    S('A child on the rug turned the pages of a comic.', ['rug', 'covers part of a floor', 'a round woven mat'], ['comic', 'a story told in pictures', 'bright boxes with speech bubbles']),
    S('At closing, she zipped her backpack and fastened her scarf.', ['backpack', 'a bag for books', 'two padded straps and a zip'], ['scarf', 'worn around the neck', 'long soft wool in loops']),
  ]],
  ['The Picnic', [
    S('Ben carried the picnic bag up the hill to an old oak.', ['hill', 'raised ground', 'a smooth green hump'], ['oak', 'a kind of tree', 'a thick trunk with wavy leaves']),
    S('His sister unfolded a tablecloth and set down the cheese.', ['tablecloth', 'covers a surface', 'red squares snapping in the breeze'], ['cheese', 'a dairy food', 'a pale wedge with holes']),
    S('A butterfly landed on the jug of lemonade.', ['butterfly', 'a winged insect', 'orange wings opening slowly'], ['jug', 'pours drinks', 'a tall glass with a lip']),
    S('Dad flew a kite while Grandma peeled a banana.', ['kite', 'flies in the wind', 'a diamond with a ribbon tail'], ['banana', 'a fruit with a skin', 'a yellow curve']),
    S('A squirrel eyed the last cracker.', ['squirrel', 'a tree-climbing animal', 'a bushy tail curled up'], ['cracker', 'a crisp snack', 'a square with tiny dots']),
    S('They packed the thermos and whistled for the puppy.', ['thermos', 'keeps things hot', 'a tall green cylinder'], ['puppy', 'a young animal', 'big paws and floppy ears']),
  ]],
  ['A Fresh Coat', [
    S('Maya spread newspaper on the porch and opened the paint.', ['newspaper', 'printed pages', 'crinkled sheets of small type'], ['porch', 'part of a house', 'wooden boards under a little roof']),
    S('She dipped a brush and started on the railing.', ['brush', 'used to apply colour', 'flat bristles dripping'], ['railing', 'something to hold along steps', 'a row of upright posts']),
    S('Her friend moved the bench and a pot of geraniums.', ['bench', 'a long seat', 'slats for two people'], ['geraniums', 'a potted flower', 'clusters of bright red blooms']),
    S('A bee circled her hat.', ['bee', 'a buzzing insect', 'striped and fuzzy'], ['hat', 'worn on the head', 'a wide floppy brim']),
    S('They rested and ate melon from a plate.', ['melon', 'a juicy fruit', 'a pale green half moon'], ['plate', 'used for serving', 'a flat white circle']),
    S('At sunset they hung a wreath and shook out the doormat.', ['wreath', 'a ring decoration', 'leaves twisted into a circle'], ['doormat', 'where shoes get wiped', 'a bristly brown rectangle']),
  ]],
  ['Snowy Evening', [
    S('Owen brought in firewood and shut the door.', ['firewood', 'fuel for warmth', 'split logs with pale ends'], ['door', 'an entrance', 'a heavy green panel with a knob']),
    S('He lit a candle and filled a bottle with hot water.', ['candle', 'gives a small light', 'a wax stick with a flicker'], ['bottle', 'holds liquid', 'a rubbery flat one in a knitted cover']),
    S('A pot of soup simmered on the stove.', ['soup', 'a warm meal', 'orange and bubbling'], ['stove', 'used for cooking', 'blue flames in a ring']),
    S('Outside, an owl perched near the gate.', ['owl', 'a night bird', 'two huge round eyes'], ['gate', 'a way through a boundary', 'a low wooden panel with a latch']),
    S('He wrote a letter beside his old globe.', ['letter', 'a written message', 'a page of loopy handwriting'], ['globe', 'a model of the world', 'a blue ball tilted on a stand']),
    S('Then he curled up in the armchair with a quilt.', ['armchair', 'a comfortable seat', 'wide rounded arms'], ['quilt', 'a bed covering', 'patchwork squares stitched together']),
  ]],
];

const Build = (drafts: readonly Draft[]): Story[] => drafts.map(([title, sentences], index) => ({
  id: `story-${String(index + 1).padStart(2, '0')}`, title, sentences,
}));

export const stories: Record<Language, readonly Story[]> = { 'zh-TW': Build(zh), en: Build(en) };
