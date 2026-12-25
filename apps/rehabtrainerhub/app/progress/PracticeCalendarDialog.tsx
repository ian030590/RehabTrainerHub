'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { GetHubUiCopy } from '../i18n';
import { useHubLanguage } from '../i18n/HubLanguage';
import { siteUrls } from '../siteUrls';
import { PracticeDialog, type PracticeDialogProps } from './PracticeDialog';
import { BuildPracticeCalendar, type Weekday } from './practiceCalendar';

const weekOrder: readonly Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

export function PracticeCalendarDialog(dialog: PracticeDialogProps) {
  const { open } = dialog;
  const { language } = useHubLanguage();
  const copy = GetHubUiCopy(language).practiceTools;
  const [days, setDays] = useState<Weekday[]>([]);
  const [time, setTime] = useState('');
  const [cue, setCue] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'calendarDone' | 'calendarFailed' } | null>(null);
  const [isHomeScreen, setIsHomeScreen] = useState(false);
  const firstDayRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const lacksDay = isChecked && days.length === 0;
  const lacksTime = isChecked && !time;

  useEffect(() => {
    if (!open) return;
    // Every opening starts empty: a chosen day or time could read as advice, or belong to someone else.
    setDays([]);
    setTime('');
    setCue('');
    setIsChecked(false);
    setNotice(null);
    // A download from an iPhone Home Screen app leaves no way back (WebKit bug 290847).
    setIsHomeScreen((navigator as Navigator & { standalone?: boolean }).standalone === true);
  }, [open]);

  useEffect(() => { if (notice) resultRef.current?.scrollIntoView({ block: 'nearest' }); }, [notice]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    setIsChecked(true);
    if (!days.length) { firstDayRef.current?.focus(); return; }
    if (!time) { timeRef.current?.focus(); return; }
    try {
      const url = new URL('/', siteUrls.hub).href;
      const file = BuildPracticeCalendar({
        days, time, minutes: 30, title: copy.calendarEventTitle, note: copy.calendarEventNote + url, cue, cueLabel: copy.calendarCueLine, url,
        uid: `${crypto.randomUUID()}@trainerhub.cc`, now: new Date(),
      });
      const fileUrl = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = fileUrl;
      link.download = 'practice-time.ics';
      document.body.append(link);
      link.click();
      link.remove();
      // Some browsers ask before they read the file, so it stays available for a minute.
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60_000);
      setIsChecked(false);
      setNotice({ kind: 'calendarDone' });
    } catch {
      setNotice({ kind: 'calendarFailed' });
    }
  };

  return (
    <PracticeDialog {...dialog} title={copy.calendarOpen} titleId="practice-calendar-title">
      {isHomeScreen ? <p className="practice-dialog-intro">{copy.calendarHomeScreen}</p> : (
        <form noValidate onSubmit={submit}>
          <p className="practice-dialog-intro">{copy.calendarIntro}</p>
          <fieldset aria-describedby={lacksDay ? 'practice-day-error' : undefined} className="practice-days">
            <legend>{copy.calendarDays}</legend>
            <div>
              {weekOrder.map((day, index) => (
                <label key={day}>
                  <input
                    aria-label={copy.weekdayNames[day]}
                    checked={days.includes(day)}
                    onChange={() => {
                      setNotice(null);
                      setDays(current => current.includes(day) ? current.filter(item => item !== day) : [...current, day]);
                    }}
                    ref={index === 0 ? firstDayRef : undefined}
                    type="checkbox"
                  />
                  {copy.weekdays[day]}
                </label>
              ))}
            </div>
            <p className="practice-field-error" id="practice-day-error">{lacksDay ? copy.calendarNoDay : ''}</p>
          </fieldset>
          <div className="practice-time">
            <label htmlFor="practice-time-input">{copy.calendarTime}</label>
            <input
              aria-describedby={lacksTime ? 'practice-time-error' : undefined}
              aria-invalid={lacksTime}
              id="practice-time-input"
              onChange={event => {
                setNotice(null);
                setTime(event.target.value);
              }}
              ref={timeRef}
              type="time"
              value={time}
            />
            <p className="practice-field-error" id="practice-time-error">{lacksTime ? copy.calendarNoTime : ''}</p>
          </div>
          <div className="practice-time">
            <label htmlFor="practice-cue-input">{copy.calendarCue}</label>
            <input
              aria-describedby="practice-cue-note"
              autoComplete="off"
              id="practice-cue-input"
              maxLength={60}
              onChange={event => {
                setNotice(null);
                setCue(event.target.value);
              }}
              type="text"
              value={cue}
            />
            <p className="practice-field-note" id="practice-cue-note">{copy.calendarCueNote}</p>
          </div>
          <div className="practice-dialog-notes">
            <p>{copy.calendarNote}</p>
            <p>{copy.calendarRemove}</p>
          </div>
          <div className="practice-dialog-result" ref={resultRef}>
            <p role="status">{notice?.kind === 'calendarDone' ? copy.calendarDone : ''}</p>
            <p role="alert">{notice?.kind === 'calendarFailed' ? copy.calendarFailed : ''}</p>
          </div>
          <div className="practice-dialog-actions">
            <div><button className="admin-button admin-button-primary" type="submit">{copy.calendarAdd}</button></div>
          </div>
        </form>
      )}
    </PracticeDialog>
  );
}
