import { Advance, CreateSession, type Material, type Session } from '../session';
import { defaultSettings, type Settings } from '../settings';

type Entry = [string, string, string];
const Word = ([text, category, picture]: Entry) => ({ text, category, picture });
// A fixed example that belongs to none of the stories or word sets, so the tour gives nothing away.
function Example(sentences: [string, Entry, Entry][], list: Entry[], opening: string): Material {
  return {
    stories: [{ id: 'example', title: '', sentences: sentences.map(([text, first, second]) => ({ text, words: [Word(first), Word(second)] as const })) }],
    lists: [{ id: 'example', opening, words: list.map(Word) }],
  };
}
const examples = {
  zh: Example([
    ['稻草人的手上掛著一個陀螺。', ['稻草人', '田裡站著的東西', '戴草帽、張開雙臂'], ['陀螺', '會旋轉的玩具', '尖尖的腳在地上打轉']],
    ['一顆熱氣球飄過望遠鏡前面。', ['熱氣球', '飛在天上的東西', '彩色大球下面吊著籃子'], ['望遠鏡', '看遠方的用具', '長長的圓筒架在三腳上']],
    ['企鵝坐著雪橇滑下來。', ['企鵝', '不會飛的鳥', '黑背白肚，搖搖擺擺'], ['雪橇', '雪地上用的東西', '兩條彎彎的滑板']],
  ], [
    ['燈塔', '海邊的建築', '白色高塔頂著亮光'], ['海豚', '住在海裡的動物', '灰藍色身影躍出水面'], ['沙漏', '計時的用具', '細沙一粒粒往下掉'],
    ['駱駝', '耐旱的動物', '背上兩座小山'], ['齒輪', '機器裡的零件', '邊緣一圈尖齒在轉'], ['孔雀', '羽毛很美的鳥', '打開一面藍綠色扇子'],
  ], '有一天，夢裡出現了一個奇妙的地方。'),
  en: Example([
    ['A scarecrow held a wind chime.', ['scarecrow', 'stands in a field', 'a straw hat and open arms'], ['wind chime', 'a hanging ornament that sounds', 'silver tubes ringing']],
    ['A hot air balloon drifted past the telescope.', ['hot air balloon', 'travels through the sky', 'a striped globe with a basket'], ['telescope', 'for seeing far away', 'a long tube on three legs']],
    ['A penguin rode down on a sledge.', ['penguin', 'a bird that cannot fly', 'a black back and a white front'], ['sledge', 'used on snow', 'two curved runners']],
  ], [
    ['abacus', 'for counting', 'wooden beads clicking on rods'], ['dolphin', 'a sea animal', 'a sleek shape leaping'], ['hourglass', 'measures time', 'sand falling grain by grain'],
    ['camel', 'a desert animal', 'two humps on its back'], ['cogwheel', 'a machine part', 'a ring of teeth turning'], ['peacock', 'a showy bird', 'a fan of blue and green'],
  ], 'One day, a dream opened onto a curious place.'),
};

/** The example screens behind the tour. Nothing done here is recorded. */
export function TutorialSessions(settings: Settings, language: 'zh' | 'en' = 'zh'): Session[] {
  const random = () => .5;
  const study = CreateSession({ ...defaultSettings, way: settings.way, answer: settings.answer, words: 6 }, examples[language], random, language);
  const recall = Advance(study, { type: 'next' }, random);
  return [study, study, recall, { ...study, stage: 'finalIntro' }];
}

export function GetTutorialSteps(lang: string, settings: Settings) {
  const story = settings.way === 'story';
  const self = settings.answer === 'self';
  const first = '.story-card';
  const answer = self ? '.recall-actions' : '.word-grid';
  if (lang === 'en') return [
    { target: first, title: story ? 'Read the story' : 'Look at the words', text: story ? 'Read the story and picture each underlined word.' : 'Picture each word, then make up a story that uses them in this order.', place: 'bottom' },
    { target: '.study-actions', title: 'Link the pictures', text: 'Link the pictures, like a short film. Take your time.', place: 'top' },
    { target: answer, title: 'Recall first', text: self ? 'With the text away, try first. Open a hint only if you need it. Press Space to see the answer.' : 'With the text away, pick the words you saw, then press Done picking.', place: 'top' },
    { target: '.final-panel', title: 'Once more', text: 'Take a short break, then recall once more. Press Stop at the top whenever you want a pause.', place: 'top' },
  ];
  return [
    { target: first, title: story ? '讀故事' : '看這些詞', text: story ? '讀故事，把畫底線的詞想成看得到的畫面。' : '每個詞想一個畫面，再照順序編成故事。', place: 'bottom' },
    { target: '.study-actions', title: '把畫面連起來', text: '把畫面連在一起，像一段短片。慢慢來。', place: 'top' },
    { target: answer, title: '先自己想', text: self ? '收起文字後先自己想，想不到再看提示。按空白鍵可以看答案。' : '收起文字後，挑出剛才的詞，再按「選好了」。', place: 'top' },
    { target: '.final-panel', title: '最後再想一次', text: '休息一下，最後再想一次。想停下來時按上方的「停止」。', place: 'top' },
  ];
}
