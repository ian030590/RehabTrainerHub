// Columns: target (spoken), similar sound, similar shape, related meaning. Distractors are shown, never spoken.
// The four groups of ten follow this order. Keep the target characters stable: progress is stored by position.
export type Word = { id: number; char: string; sound: string; shape: string; meaning: string; picture: string; en: string };

const table = `
書 樹 畫 筆 book book
樹 書 橋 花 tree tree
鳥 腦 烏 魚 bird bird
魚 雨 魯 蝦 fish fish
馬 媽 鳥 牛 horse horse
牛 妞 午 羊 cow cow
羊 癢 半 豬 sheep sheep
豬 竹 堵 牛 pig pig
狗 鉤 拘 貓 dog dog
貓 帽 苗 狗 cat cat
車 扯 東 船 car car
船 床 般 車 boat boat
床 船 庫 桌 bed bed
門 悶 問 窗 door door
窗 床 窟 門 window window
燈 凳 橙 扇 lamp lamp
鐘 腫 鏡 燈 clock clock
碗 彎 腕 盤 bowl bowl
刀 到 力 叉 knife knife
鍋 果 禍 碗 pot pot
花 畫 苑 草 flower flower
米 蜜 朱 麵 rice rice
蛋 電 蚤 奶 egg egg
肉 漏 內 菜 meat meat
手 瘦 毛 腳 hand hand
腳 叫 卻 手 foot foot
耳 二 且 鼻 ear ear
牙 鴨 邪 舌 tooth tooth
頭 偷 顆 腳 head head
衣 椅 表 帽 shirt clothes
鞋 寫 鞭 襪 shoe shoe
襪 瓦 蔑 鞋 sock sock
筆 鼻 筍 尺 pencil pencil
紙 字 紅 筆 paper paper
梨 李 梁 桃 pear pear
桃 套 挑 梨 peach peach
瓜 掛 爪 豆 melon melon
豆 抖 豈 米 bean bean
鹽 眼 監 醋 salt salt
糖 湯 糠 餅 candy candy
`;

export const words: Word[] = table.trim().split('\n').map((line, index) => {
  const [char, sound, shape, meaning, picture, en] = line.split(' ');
  return { id: index + 1, char, sound, shape, meaning, picture, en };
});

// Used by the tutorial only, never in a session.
export const demoWord: Word = { id: 0, char: '杯', sound: '背', shape: '坏', meaning: '碗', picture: 'cup', en: 'cup' };

export function WordFor(id: number) { return id === demoWord.id ? demoWord : words[id - 1]; }
