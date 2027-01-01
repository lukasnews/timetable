import type { CalEvent, Person } from '../types';
import { addDays } from './dates';

const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/**
 * Jährliche Geburtstage am 29.02. gibt es nur in Schaltjahren – in den anderen Jahren am 28.02. feiern
 * (wie in der Kalenderansicht). Dafür einzelne Termine für die Jahre rund um „today“ erzeugen.
 */
export function withFeb29(events: CalEvent[], today: string): CalEvent[] {
  const y0 = Number(today.slice(0, 4));
  return events.flatMap((ev) => {
    if (ev.recurrence?.freq !== 'yearly' || ev.start.slice(5, 10) !== '02-29') return [ev];
    const out: CalEvent[] = [];
    for (let y = y0 - 1; y <= y0 + 2; y++) {
      const d = `${y}-02-${leap(y) ? '29' : '28'}`;
      out.push({ ...ev, id: `${ev.id}-${y}`, start: d, end: `${y}-03-01`, recurrence: undefined, originalStart: undefined });
    }
    return out;
  });
}

/**
 * Tage aus den Profilen: Geburtstage (bei Verstorbenen als stilles Gedenken) und Todestage – jährlich.
 * own = der Termin gehört der Person selbst (Anzeige); sonst für alle (Erinnerungen/Übersichten an die ganze Familie).
 */
export function profileDays(persons: Person[], opts: { own?: boolean; withReminderOnly?: boolean } = {}): CalEvent[] {
  const out: CalEvent[] = [];
  const yearly = { freq: 'yearly', interval: 1, end: { type: 'never' } } as const;
  for (const p of persons) {
    if (opts.withReminderOnly && p.birthdayReminder == null) continue;
    const base = { title: p.name, allDay: true, personIds: opts.own ? [p.id] : [], reminderMinutes: p.birthdayReminder ?? null, recurrence: yearly };
    if (p.birthday) {
      out.push({ ...base, id: 'bday-' + p.id, start: p.birthday, end: addDays(p.birthday, 1), kind: 'birthday',
        birthYear: Number(p.birthday.slice(0, 4)), ...(p.diedOn ? { memorial: 'birthday' as const } : {}) });
    }
    if (p.diedOn) {
      out.push({ ...base, id: 'death-' + p.id, start: p.diedOn, end: addDays(p.diedOn, 1), kind: 'event', category: 'gedenken',
        memorial: 'death', birthYear: Number(p.diedOn.slice(0, 4)) });
    }
  }
  return out;
}
