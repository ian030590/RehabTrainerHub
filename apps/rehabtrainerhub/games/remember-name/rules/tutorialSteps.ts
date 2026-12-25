import { Advance, CreateSession, type Session } from '../session';
import { defaultSettings, type Settings } from '../settings';

/** The example screens behind the tour. Nothing done here is recorded. */
export function TutorialSessions(mode: Settings['mode']): Session[] {
  const random = () => .5;
  const study = CreateSession({ ...defaultSettings, mode }, random);
  const ask = Advance(study, { type: 'next' }, random);
  const answered = Advance(ask, mode === 'self' ? { type: 'reveal' } : { type: 'pick', value: -1 }, random);
  return [study, ask, answered, { ...study, stage: 'finalIntro', met: study.people.length }];
}

export function GetTutorialSteps(lang: string, mode: Settings['mode'] = 'self') {
  const self = mode === 'self';
  const answer = self ? '.reveal-actions' : '.choice-actions';
  const after = self ? '.judge-actions' : '.feedback-panel';
  if (lang === 'en') return [
    { target: '.face-card', title: 'Meet someone', text: 'Look at the face and name, and find your own link between them.', place: 'bottom' },
    { target: answer, title: 'Recall first', text: `You will be asked again a few turns later. Try to recall first. ${self ? 'Press Space to see the answer.' : 'Keys 1 to 4 also work.'}`, place: 'top' },
    { target: after, title: 'It comes back', text: `If it does not come, check the answer. It will return soon.${self ? ' Press 1 if you got it, 2 if not.' : ''}`, place: 'top' },
    { target: '.final-panel', title: 'Everyone once more', text: 'At the end, recall everyone once more. Press Stop at the top whenever you want a break.', place: 'top' },
  ];
  return [
    { target: '.face-card', title: '認識新朋友', text: '看臉和名字，幫自己找一個聯想。', place: 'bottom' },
    { target: answer, title: '先自己想', text: `隔幾題會再問你，先自己想。${self ? '按空白鍵可以看答案。' : '也可以按數字鍵 1 到 4。'}`, place: 'top' },
    { target: after, title: '還會再問', text: `想不起來就看答案，很快會再問一次。${self ? '想到了按 1，沒想到按 2。' : ''}`, place: 'top' },
    { target: '.final-panel', title: '最後一次', text: '最後全部再想一次。想休息時按上方的「停止」。', place: 'top' },
  ];
}
