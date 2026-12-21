export function GetTutorialSteps(language: string, choices: number) {
  if (language === 'en') return [
    { target: '.target-line', title: 'Look at the top line', text: 'Notice which way the line tilts. It stays visible while you choose.', place: 'bottom' },
    { target: '.candidate-lines', title: 'Choose a matching line', text: choices === 3 ? 'Tap a line or press 1, 2 or 3 from left to right.' : 'Tap a line, press 1 or 2, or use the left and right arrows.', place: 'top' },
    { target: '.trial-top progress', title: 'Follow your progress', text: 'Both correct and incorrect answers count as answered. After feedback, the next question appears automatically.', place: 'bottom' },
    { target: '#stop', title: 'Pause or finish', text: 'Stop or Escape pauses the question. Continue keeps the same lines. Ending early shows your answered questions.', place: 'bottom' },
  ];
  return [
    { target: '.target-line', title: '看上方的題目線', text: '先看線條往哪一側傾斜。選擇答案時，題目線仍會留在畫面上。', place: 'bottom' },
    { target: '.candidate-lines', title: '選出方向相同的線', text: choices === 3 ? '點按線條，或用數字鍵 1、2、3 選擇左、中、右。' : '點按線條，或用數字鍵 1、2 及左右方向鍵選擇。', place: 'top' },
    { target: '.trial-top progress', title: '查看作答進度', text: '答對和答錯都算已作答。顯示答題結果後，會自動換到下一題。', place: 'bottom' },
    { target: '#stop', title: '暫停或提早結束', text: '按「停止」或 Esc 可暫停。選「繼續」會回到同一題；提早結束可查看已作答的結果。', place: 'bottom' },
  ];
}
