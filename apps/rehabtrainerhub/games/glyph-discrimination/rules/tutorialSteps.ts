export function GetTutorialSteps(lang: string) {
  if (lang === 'en') return [
    { target: '.cue-glyph', title: 'Remember the character', text: 'Each question starts with one character. Look at it for as long as you need, then press Next step to reveal the two choices.', place: 'bottom' },
    { target: '.glyph-options button:first-child', title: 'Choose the character you saw', text: 'Tap or click a character, or use Tab and Enter. The timer starts when the choices appear. Depending on the level, key strokes may appear red or thicker.', place: 'top' },
    { target: '.question-progress', title: 'Continue to the next question', text: 'With feedback on, read the answer and select Next question. With feedback off, your choice advances the exercise. After the last question you can review your answers.', place: 'top' },
  ];
  return [
    { target: '.cue-glyph', title: '記住題目中的字', text: '每題先顯示一個字。看清楚後按「下一步」，才會出現兩個選項。看字的時間不限。', place: 'bottom' },
    { target: '.glyph-options button:first-child', title: '選出剛才看到的字', text: '點選其中一個字，或用 Tab 移到選項，再按 Enter。選項出現時開始計時。依難度設定，關鍵筆畫可能標紅或加粗。', place: 'top' },
    { target: '.question-progress', title: '繼續下一題', text: '開啟回饋時，先看答案，再按「下一題」。關閉回饋時，選完就會換題。完成最後一題後可查看當次紀錄。', place: 'top' },
  ];
}
