export interface PlayClock {
  Start(): void;
  /** Visible milliseconds so far, or null when it is not running. */
  Read(): number | null;
  /** Visible milliseconds since Start, or null when it was not running. */
  Stop(): number | null;
}
export function CreatePlayClock(page: Document, now?: () => number): PlayClock;
export function DescribePlayDevice(view: Window): {
  device_class: 'phone' | 'tablet' | 'computer';
  primary_input: 'touch' | 'mouse' | 'other';
};
