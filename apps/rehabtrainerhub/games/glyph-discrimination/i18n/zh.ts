export const zh = {
  title: '字形辨識訓練', settings: '練習設定', openSettings: '設定', adjust: '調整設定', done: '完成',
  level: '難度', levels: ['顏色提示', '三倍粗度提示', '兩倍粗度提示', '無提示'],
  descriptions: ['關鍵筆畫變為紅色，其餘筆畫不變。', '關鍵筆畫加粗至約三倍，其餘筆畫不變。', '關鍵筆畫加粗至約兩倍，其餘筆畫不變。', '所有筆畫皆為正常粗度的黑色。'],
  settingsHelp: '設定會立即套用在畫面上。題數與題目順序會在重新開始後生效。',
  glyphSize: '文字大小', optionGap: '兩個選項之間的距離', questionCount: '每次練習的題數', questions: '題',
  shuffle: '隨機排列題目順序', shuffleHelp: '關閉時依題庫順序出題。', feedback: '答題回饋', feedbackHelp: '關閉後作答即進入下一題。',
  on: '開啟', off: '關閉', reveal: '下一步', choose: '選出剛才看到的字', option: '選項', correct: '正確',
  wrong: (glyph: string) => '錯誤，正確答案是「' + glyph + '」', next: '下一題', results: '查看結果',
  progress: (index: number, total: number) => '第 ' + index + ' / ' + total + ' 題',
  confirm: '確認設定', start: '開始練習', backSettings: '返回設定', restart: '重新開始', retry: '重試保存',
  saving: '正在保存當次紀錄…', saved: '當次紀錄已保存', error: '當次紀錄未能保存。請重試。', standalone: '本次練習完成。',
  accuracy: '正確率', correctCount: '答對題數', mean: '平均反應', seconds: '秒',
};
