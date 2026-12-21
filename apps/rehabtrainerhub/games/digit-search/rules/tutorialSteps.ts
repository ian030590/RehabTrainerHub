export function GetTutorialSteps(lang: 'zh' | 'en', target: number) {
  if (lang === 'en') return [
    { target: '.fixation-dot', title: 'Look at the red dot', text: 'Before each round, look at the dot in the centre of the field.', place: 'bottom' },
    { target: '.example-digit', title: 'Find the digit', text: `Find every ${target}. Tap a digit, or focus it with Tab and press Space. A found target turns red. Each selection of another digit counts as a wrong click.`, place: 'bottom' },
    { target: '.search-start', title: 'Start the search', text: 'Timing begins when you select Start search and stops at the last target. After each round you can rest for as long as you like.', place: 'top' },
  ];
  return [
    { target: '.fixation-dot', title: '注視中央紅點', text: '每輪開始前，先看著搜尋區中央的紅點。', place: 'bottom' },
    { target: '.example-digit', title: '找出目標數字', text: `找出所有的 ${target}。可直接點選，或用 Tab 移到數字後按空白鍵。找到的目標會變紅，每次選到其他數字都會記一次錯誤點擊。`, place: 'bottom' },
    { target: '.search-start', title: '開始搜尋', text: '按下「開始搜尋」才開始計時，找到最後一個目標時停止計時。每輪結束後可以休息，準備好再繼續。', place: 'top' },
  ];
}
