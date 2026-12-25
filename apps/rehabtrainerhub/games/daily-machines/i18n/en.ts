import type { zh } from './zh';

export const en: typeof zh = {
  title: 'Everyday Machine Practice', settingsHelp: 'Follow a task sheet on pretend machines, one step at a time. Nothing is timed, and a wrong press brings a hint.',
  confirm: 'Confirm settings', start: 'Start practice', backSettings: 'Back to settings', settings: 'Settings',
  tasksTitle: 'What to practise', learned: 'Learned', needTask: 'Choose at least one.',
  choices: 'Number of choices', choiceCount: count => count === 3 ? 'Fewer' : 'More', choicesHelp: 'With More, the pill box has three medicines.',
  keepSheet: 'Keep the task sheet in view', keepSheetHelp: 'When off, press Task sheet to look at it.', voice: 'Read questions aloud', voiceHelp: 'The words are always shown. You can finish without sound.',
  noVoice: 'This device has no English voice, so questions are not read aloud. The words are enough.',
  on: 'On', off: 'Off',
  practiceOnly: 'Practice only. Nothing is paid, dialled or dispensed',
  progress: (task, tasks) => `Task ${task} of ${tasks}`,
  stepOf: (step, steps) => `Step ${step} of ${steps}`,
  sheet: 'Task sheet', sheetHelp: 'Note what you need to do, then start.', readyTitle: 'Ready to start?', beginTask: 'Start this task', showSheet: 'Task sheet', hideSheet: 'Hide task sheet', hear: 'Hear it again',
  erase: 'Erase one', done: 'Done', entered: 'Entered', pillBox: 'Pill box',
  taskDone: 'Task complete', taskLearned: 'Each step had at most one wrong press, so it is marked Learned.', taskAgain: 'Some steps had two or more wrong presses. You can practise it again.', nextTask: 'Next task', seeResults: 'See results',
  firstTry: 'Right the first time', errors: 'Wrong presses', time: 'Time spent', timeNote: 'Time is only noted. Slow is fine.',
  stepsOf: (part, total) => `${part} of ${total} steps`, times: count => String(count),
  duration: seconds => seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`,
  resultHelp: 'This records practice on pretend machines. It does not show how you manage real ones.', again: 'Worth another go',
  saving: 'Saving this record…', saved: 'Record saved', error: 'Could not save this record. Try again.', retry: 'Retry save',
  localRecord: 'This record is only shown here.',
};
