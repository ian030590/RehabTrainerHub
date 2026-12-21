import { boardSpecs } from '../logic/ticTacToe';
import type { TicTacToeSettings } from '../settings';

export function GetTicTacToeTutorialSteps(lang: string, settings: TicTacToeSettings) {
  const { winLength } = boardSpecs[settings.difficulty] ?? boardSpecs.medium;
  return lang === 'en' ? [
    { target: '.ttt-cell[data-tutorial="move"]', title: 'Tap an empty cell', text: 'You are X and the computer is O. Tap any empty cell to place your X. With a keyboard, move with the arrow keys and press Enter.', place: 'bottom' },
    { target: '.ttt-goal', title: `${winLength} in a row wins`, text: `Rows, columns and diagonals all count. The game also ends if the computer makes ${winLength} in a row first, or if the board fills with no line.`, place: 'bottom' },
    { target: '.ttt-turn', title: 'Taking turns', text: 'About 1 second after your move, the computer places its O. Taps during its turn do nothing. A tap on a cell that already has a mark is counted.', place: 'bottom' },
    { target: '.ttt-stop', title: 'Time and stop', text: 'The bar shows the time so far. Stop or Esc pauses play. Choose Continue to resume. To end without saving, press Esc twice on the pause screen, at least half a second apart.', place: 'bottom' },
  ] : [
    { target: '.ttt-cell[data-tutorial="move"]', title: '點空格下棋', text: '你是 X，電腦是 O。點任何空格放下你的 X；用鍵盤時以方向鍵移動、按 Enter 下棋。', place: 'bottom' },
    { target: '.ttt-goal', title: `連成 ${winLength} 個獲勝`, text: `橫、直、斜都算。電腦先連成 ${winLength} 個，或棋盤下滿都沒人連成，這局也會結束。`, place: 'bottom' },
    { target: '.ttt-turn', title: '輪流下棋', text: '你下完約 1 秒後，電腦會放下 O。電腦下棋時點棋盤不會有反應；點到已有棋子的格子會記一次。', place: 'bottom' },
    { target: '.ttt-stop', title: '時間與停止', text: '上方顯示目前用時。遊玩時按「停止」或 Esc 可暫停。選「繼續」可恢復。要結束且不保存，請在暫停畫面按兩次 Esc，間隔至少半秒。', place: 'bottom' },
  ];
}
