type StorageDevice = Pick<Window, 'localStorage'>;

export type FeedbackAnswer = { difficulty: 'easy' | 'right' | 'hard' } | { playAgain: 'yes' | 'no' };
export type PlayEvent = { event: 'started' | 'finished' } | { event: 'left'; activeMs: number } | ({ event: 'feedback' } & FeedbackAnswer);
export function SendPlayEvent(runSessionToken: string, event: PlayEvent): void;
export function ShouldAskFeedback(device: StorageDevice, gameId: string, now?: number): boolean;
export function MarkFeedbackAsked(device: StorageDevice, gameId: string, now?: number): void;
