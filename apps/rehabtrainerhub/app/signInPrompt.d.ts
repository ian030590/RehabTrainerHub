export interface SignInPrompt {
  NoteGuestFinish(): void;
  /** True while the window is waiting to open. Reading it changes nothing. */
  IsDue(now?: number): boolean;
  /** True once when the window should open now. */
  Take(now?: number): boolean;
}
export function CreateSignInPrompt(device: Pick<Window, 'localStorage'>): SignInPrompt;
export const signInPrompt: SignInPrompt;
