import { useEffect, useRef, useState } from 'react';
import { useT } from './i18n/useT';
import { LoadVoice, Speak } from './voice';

type State = 'loading' | 'none' | 'ready' | 'asked' | 'failed' | 'heard';

/** The listening version starts only after the person says they heard a test word. */
export function SoundCheck({ onHeard, onPicture }: { onHeard: (heard: boolean) => void; onPicture: () => void }) {
  const { copy } = useT();
  const [state, setState] = useState<State>('loading');
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (state === 'ready' || state === 'none') section.current?.querySelector<HTMLElement>('[data-sound-focus]')?.focus();
  }, [state]);
  useEffect(() => {
    let open = true;
    void LoadVoice().then(found => { if (open) setState(found ? 'ready' : 'none'); });
    return () => { open = false; window.speechSynthesis?.cancel(); };
  }, []);
  useEffect(() => onHeard(state === 'heard'), [state, onHeard]);
  const test = () => {
    setState('asked');
    void Speak('書').then(result => { if (result === 'failed') setState('failed'); });
  };
  return <section ref={section} className="training-setting sound-check">
    <h3>{copy.soundTitle}</h3>
    <p role="status">{state === 'loading' ? copy.soundLoading : state === 'none' ? copy.noVoice : state === 'failed' ? copy.playFailed
      : state === 'heard' ? copy.heardOk : state === 'asked' ? copy.heardQuestion : copy.soundAsk}</p>
    <div className="sound-actions">
      {state !== 'loading' && state !== 'none' && <button type="button" className="btn btn-ghost" data-sound-focus="" onClick={test}>{copy.test}</button>}
      {state === 'asked' && <>
        <button type="button" className="btn btn-primary" onClick={() => setState('heard')}>{copy.heard}</button>
        <button type="button" className="btn btn-ghost" onClick={() => setState('failed')}>{copy.notHeard}</button>
      </>}
      {state !== 'heard' && state !== 'loading' && <button type="button" className="btn btn-ghost" data-sound-focus={state === 'none' ? '' : undefined} onClick={onPicture}>{copy.usePicture}</button>}
    </div>
  </section>;
}
