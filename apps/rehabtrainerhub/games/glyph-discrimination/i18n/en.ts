import type { zh } from './zh';

export const en: typeof zh = {
  title: 'Similar Character Discrimination', settings: 'Practice settings', openSettings: 'Settings', adjust: 'Adjust settings', done: 'Done',
  level: 'Level', levels: ['Color hints', 'Triple-width hints', 'Double-width hints', 'No hints'],
  descriptions: ['Key strokes are red. Other strokes keep their usual color.', 'Key strokes are about three times as thick. Other strokes keep their usual width.', 'Key strokes are about twice as thick. Other strokes keep their usual width.', 'All strokes are black at their usual width.'],
  settingsHelp: 'Display settings apply immediately. Restart to use a new question count or order.',
  glyphSize: 'Character size', optionGap: 'Space between choices', questionCount: 'Questions per session', questions: 'questions',
  shuffle: 'Shuffle question order', shuffleHelp: 'Turn off to follow the order in the question bank.', feedback: 'Answer feedback', feedbackHelp: 'Turn off to move on as soon as you answer.',
  on: 'On', off: 'Off', reveal: 'Next step', choose: 'Select the character you just saw', option: 'Choice', correct: 'Correct',
  wrong: (glyph: string) => 'Incorrect. The answer is ' + glyph + '.', next: 'Next question', results: 'View results',
  progress: (index: number, total: number) => 'Question ' + index + ' / ' + total,
  confirm: 'Confirm settings', start: 'Start practice', backSettings: 'Back to settings', restart: 'Restart', retry: 'Retry save',
  saving: 'Saving this record…', saved: 'Record saved', error: 'Could not save this record. Try again.', standalone: 'Practice complete.',
  accuracy: 'Accuracy', correctCount: 'Correct answers', mean: 'Mean reaction time', seconds: 's',
};
