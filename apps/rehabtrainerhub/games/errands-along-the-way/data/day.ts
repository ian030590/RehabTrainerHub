export type PlaceCopy = { title: string; sentence: string; ask: string; choices: readonly [string, string, string] };
export type Place = { id: number; key: string; zh: PlaceCopy; en: PlaceCopy };
export type ErrandCopy = { label: string; learn: string };
export type Errand = { id: number; place: number; zh: ErrandCopy; en: ErrandCopy };

// The first place opens the day and the last one closes it. Neither has an errand.
export const places: Place[] = [
  { id: 1, key: 'breakfast',
    zh: { title: '早餐桌', sentence: '早上，你在早餐桌前坐下來。', ask: '今天想吃什麼？', choices: ['稀飯', '饅頭', '水果'] },
    en: { title: 'Breakfast table', sentence: 'It is morning. You sit down at the breakfast table.', ask: 'What would you like?', choices: ['Porridge', 'A bun', 'Fruit'] } },
  { id: 2, key: 'balcony',
    zh: { title: '陽台', sentence: '你走到陽台，外面有一點風。', ask: '想做什麼？', choices: ['伸伸懶腰', '看看天空', '聽聽鳥叫'] },
    en: { title: 'Balcony', sentence: 'You step out onto the balcony. There is a light breeze.', ask: 'What would you like to do?', choices: ['Have a stretch', 'Look at the sky', 'Listen to the birds'] } },
  { id: 3, key: 'lift',
    zh: { title: '電梯', sentence: '你走進電梯，門慢慢關上。', ask: '想站在哪裡？', choices: ['門邊', '中間', '靠著扶手'] },
    en: { title: 'Lift', sentence: 'You walk into the lift and the door slowly closes.', ask: 'Where would you like to stand?', choices: ['By the door', 'In the middle', 'By the handrail'] } },
  { id: 4, key: 'park',
    zh: { title: '公園', sentence: '你來到公園，看到一張長椅。', ask: '想做什麼？', choices: ['坐下來休息', '看人下棋', '慢慢走一圈'] },
    en: { title: 'Park', sentence: 'You come to the park and see a bench.', ask: 'What would you like to do?', choices: ['Sit and rest', 'Watch a game of chess', 'Take a slow walk'] } },
  { id: 5, key: 'library',
    zh: { title: '圖書館', sentence: '你走進圖書館，裡面很安靜。', ask: '想坐在哪裡？', choices: ['窗邊', '大桌子旁', '安靜的角落'] },
    en: { title: 'Library', sentence: 'You walk into the library. It is quiet inside.', ask: 'Where would you like to sit?', choices: ['By the window', 'At the big table', 'In a quiet corner'] } },
  { id: 6, key: 'market',
    zh: { title: '菜市場', sentence: '你來到菜市場，人慢慢多了起來。', ask: '想先看哪一攤？', choices: ['青菜', '豆腐', '魚'] },
    en: { title: 'Market', sentence: 'You arrive at the market. It is getting busy.', ask: 'Which stall would you look at first?', choices: ['Vegetables', 'Tofu', 'Fish'] } },
  { id: 7, key: 'bakery',
    zh: { title: '麵包店', sentence: '你走進麵包店，裡面好香。', ask: '想先聞聞哪一種？', choices: ['紅豆麵包', '菠蘿麵包', '法國麵包'] },
    en: { title: 'Bakery', sentence: 'You walk into the bakery. It smells lovely.', ask: 'Which would you smell first?', choices: ['Red bean buns', 'Pineapple buns', 'French bread'] } },
  { id: 8, key: 'busStop',
    zh: { title: '公車站', sentence: '你走到公車站，車子等一下才會來。', ask: '想怎麼等？', choices: ['坐著等', '站著等', '看看路線圖'] },
    en: { title: 'Bus stop', sentence: 'You reach the bus stop. The bus will be here in a while.', ask: 'How would you like to wait?', choices: ['Sitting down', 'Standing', 'Reading the route map'] } },
  { id: 9, key: 'postOffice',
    zh: { title: '郵局', sentence: '你走進郵局，前面有幾個人。', ask: '想做什麼？', choices: ['找位子坐', '看牆上的海報', '站著等一下'] },
    en: { title: 'Post office', sentence: 'You walk into the post office. A few people are ahead of you.', ask: 'What would you like to do?', choices: ['Find a seat', 'Read the posters', 'Stand for a while'] } },
  { id: 10, key: 'neighbour',
    zh: { title: '鄰居家門口', sentence: '你經過鄰居家，門口有一隻貓。', ask: '想做什麼？', choices: ['跟貓打招呼', '看看門上的春聯', '停下來歇一歇'] },
    en: { title: 'Neighbour’s door', sentence: 'You pass the neighbour’s door. A cat is sitting there.', ask: 'What would you like to do?', choices: ['Say hello to the cat', 'Look at the door sign', 'Stop for a rest'] } },
  { id: 11, key: 'teaShop',
    zh: { title: '茶館', sentence: '你走進茶館，找了位子坐下來。', ask: '想喝什麼？', choices: ['麥茶', '綠茶', '薑茶'] },
    en: { title: 'Tea shop', sentence: 'You go into the tea shop and find a seat.', ask: 'What would you like to drink?', choices: ['Barley tea', 'Green tea', 'Ginger tea'] } },
  { id: 12, key: 'livingRoom',
    zh: { title: '客廳', sentence: '晚上，你回到客廳坐下來。', ask: '想做什麼？', choices: ['聽音樂', '看電視', '翻翻相簿'] },
    en: { title: 'Living room', sentence: 'It is evening. You are back in the living room.', ask: 'What would you like to do?', choices: ['Listen to music', 'Watch television', 'Look through photos'] } },
];

// Each of these places has two possible errands. A session asks for one at most, and the other appears in the list.
export const errands: Errand[] = [
  { id: 1, place: 2, zh: { label: '澆花', learn: '到陽台時，澆花。' }, en: { label: 'Water the plants', learn: 'On the balcony, water the plants.' } },
  { id: 2, place: 2, zh: { label: '收衣服', learn: '到陽台時，收衣服。' }, en: { label: 'Bring in the laundry', learn: 'On the balcony, bring in the laundry.' } },
  { id: 3, place: 5, zh: { label: '還雜誌', learn: '到圖書館時，還雜誌。' }, en: { label: 'Return a magazine', learn: 'At the library, return a magazine.' } },
  { id: 4, place: 5, zh: { label: '影印文件', learn: '到圖書館時，影印文件。' }, en: { label: 'Copy a document', learn: 'At the library, copy a document.' } },
  { id: 5, place: 6, zh: { label: '買橘子', learn: '到菜市場時，買橘子。' }, en: { label: 'Buy oranges', learn: 'At the market, buy oranges.' } },
  { id: 6, place: 6, zh: { label: '買雞蛋', learn: '到菜市場時，買雞蛋。' }, en: { label: 'Buy eggs', learn: 'At the market, buy eggs.' } },
  { id: 7, place: 7, zh: { label: '拿蛋糕', learn: '到麵包店時，拿蛋糕。' }, en: { label: 'Pick up a cake', learn: 'At the bakery, pick up a cake.' } },
  { id: 8, place: 7, zh: { label: '買吐司', learn: '到麵包店時，買吐司。' }, en: { label: 'Buy sliced bread', learn: 'At the bakery, buy sliced bread.' } },
  { id: 9, place: 9, zh: { label: '寄明信片', learn: '到郵局時，寄明信片。' }, en: { label: 'Send a postcard', learn: 'At the post office, send a postcard.' } },
  { id: 10, place: 9, zh: { label: '買郵票', learn: '到郵局時，買郵票。' }, en: { label: 'Buy stamps', learn: 'At the post office, buy stamps.' } },
  { id: 11, place: 10, zh: { label: '還雨傘', learn: '到鄰居家門口時，還雨傘。' }, en: { label: 'Give back an umbrella', learn: 'At the neighbour’s door, give back an umbrella.' } },
  { id: 12, place: 10, zh: { label: '還鍋子', learn: '到鄰居家門口時，還鍋子。' }, en: { label: 'Give back a pot', learn: 'At the neighbour’s door, give back a pot.' } },
];

// Only the tutorial shows this place and errand.
export const demoPlace: Place = { id: 0, key: 'bookshop',
  zh: { title: '書店', sentence: '你走進書店，看到新書擺在門口。', ask: '想先看哪一區？', choices: ['旅遊', '食譜', '小說'] },
  en: { title: 'Bookshop', sentence: 'You walk into the bookshop. New books are by the door.', ask: 'Which shelf would you look at first?', choices: ['Travel', 'Recipes', 'Novels'] } };
export const demoErrand: Errand = { id: 0, place: 0,
  zh: { label: '買月曆', learn: '到書店時，買月曆。' }, en: { label: 'Buy a calendar', learn: 'At the bookshop, buy a calendar.' } };

export function PlaceFor(id: number) { return id === demoPlace.id ? demoPlace : places[id - 1]; }
export function ErrandFor(id: number) { return id === demoErrand.id ? demoErrand : errands[id - 1]; }
