export function GetTutorialSteps(lang: string) {
  return lang === 'en' ? [
    { target: '.fixation-dot', title: 'Watch the dot', text: 'Look at the red dot in the centre. It disappears before the target appears.', place: 'top' },
    { target: '.example-target', title: 'Notice the target', text: 'A symbol flashes in one of six places around the centre. Remember which symbol you saw.', place: 'top' },
    { target: '.response-choices', title: 'Choose the matching symbol', text: 'Tap a choice or use Tab and Enter. There is no answer time limit. After three correct answers in a row the next target gets smaller or farther away. An error reverses one step.', place: 'top' },
    { target: '.example-end', title: 'Finish or pause', text: 'End practice shows the answers recorded so far. Before answering, use Stop or Esc to pause. Continue replays the question. During answer feedback, Esc exits.', place: 'bottom' },
  ] : [
    { target: '.fixation-dot', title: '看著紅點', text: '先看畫面中央的紅點。紅點消失後，目標才會出現。', place: 'top' },
    { target: '.example-target', title: '留意周邊符號', text: '符號會在中央周圍的六個位置之一短暫出現。請記住看到的符號。', place: 'top' },
    { target: '.response-choices', title: '選出相同的符號', text: '點選答案，或用 Tab 移到選項後按 Enter。作答不限時。連續答對三題，下一個目標會變小或變遠；答錯一題則反向調整一級。', place: 'top' },
    { target: '.example-end', title: '結束或暫停', text: '選「結束練習」可查看已作答的紀錄。作答前選「停止」或按 Esc 可暫停，選「繼續」會重新呈現這一題。顯示答案回饋時按 Esc 會離開。', place: 'bottom' },
  ];
}
