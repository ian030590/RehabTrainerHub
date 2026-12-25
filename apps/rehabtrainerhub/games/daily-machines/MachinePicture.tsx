import type { Task } from './settings';

// Plain line drawings of our own. No brands, no lettering.
export function MachinePicture({ task }: { task: Task }) {
  return <svg className="picture" viewBox="0 0 64 64" aria-hidden="true">
    {task === 'ticket' && <><rect className="body" x="12" y="6" width="40" height="52" rx="6" /><rect className="screen" x="18" y="13" width="28" height="18" rx="3" />
      <path d="M20 40h8M36 40h8M22 49h20" /><path className="paper" d="M26 49h12v11H26z" /></>}
    {task === 'refill' && <><rect className="body" x="17" y="4" width="30" height="56" rx="7" /><rect className="screen" x="22" y="11" width="20" height="17" rx="2" />
      <path d="M25 36h.1M32 36h.1M39 36h.1M25 44h.1M32 44h.1M39 44h.1M25 52h.1M32 52h.1M39 52h.1" /></>}
    {task === 'pills' && <><rect className="body" x="5" y="18" width="54" height="30" rx="7" /><path d="M18.5 18v30M32 18v30M45.5 18v30" />
      <circle className="screen" cx="12" cy="34" r="4" /><circle className="paper" cx="39" cy="34" r="4" /></>}
  </svg>;
}
