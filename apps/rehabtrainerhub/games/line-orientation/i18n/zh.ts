import type { en } from './en';

export const zh: typeof en = {
  title: '斜線方向辨識訓練', titleFirst: '斜線方向', titleLast: '辨識訓練',
  description: '比對上下線條，從下方選出和題目方向相同的一條。',
  mode: '顯示模式', modeHint: '依螢幕和環境光線，選擇黑白對比。', dark: '黑底白線', light: '白底黑線',
  choices: '作答選項', choicesHint: '選擇每題要比對的候選線數。', angle: '角度差',
  angleHint: '角度差越小，兩條線的方向越接近。', hard: '5° 較難', easy: '90° 較易',
  bands: ['困難', '中等', '偏易', '容易'], count: '題數', reset: '回復預設值',
  preview: '練習畫面', instructions: '使用方式', match: '找出與上方相同的方向',
  tips: ['先看上方的題目線，再比對下方的候選線。', '選擇一條線。顯示答題結果後，會自動進入下一題。', '可點按線條或用數字鍵作答，左右方向鍵可選兩側的線。'],
  keyTwo: '點選方向相同的線條，也可使用 ← → 鍵。', keyThree: '點選方向相同的線條，也可使用 1、2、3 鍵。',
  confirm: '確認設定', start: '開始練習', backSettings: '返回設定', lobby: '返回大廳',
  tutorial: '線條比對教學', left: '左側', middle: '中間', right: '右側',
  correct: '答對了', incorrect: '答錯了', answer: '正確的是', progress: '題目',
  pauseTitle: '要結束這次練習嗎？', zero: '目前尚未作答，結束後會返回設定頁。',
  endResults: '結束並查看結果', resultTitle: '本次表現', accuracy: '正確率', correctCount: '答對題數',
  total: '設定總題數', early: '提前結束', full: '已完成練習', perTrial: '逐題結果',
  advice: ['可以慢慢比對線條，或加大角度差再練習。', '想讓兩條線的方向差異更明顯，可以加大角度差。', '可以沿用目前設定再練習一次。', '想比對方向更接近的線條，可以縮小角度差。'],
  saving: '正在儲存…', saved: '當次紀錄已保存', error: '這次紀錄未能保存。', retry: '重試保存',
  local: '當次紀錄顯示於此裝置。', again: '再練習一次', loadingError: '活動未能啟動，請再按一次「開始練習」。',
};
