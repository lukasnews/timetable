import type { EventInput } from '@fullcalendar/core';
import type { CalEvent, Person, Timetable, Lesson } from '../types';
import { expand } from './recurrence';
import { displayTitle, isMemorial, occTitle } from './categories';
import { addDays, isoWeek, weekdayMo0 } from './dates';
import { holidaysAT, rangesBetween, schoolHolidaysFor, isSchoolFree, type FerienRegion } from './holidays';

export interface OccProps {
  kind: 'event' | 'birthday' | 'personBirthday' | 'school' | 'holiday' | 'ferien';
  eventId?: string;
  occStart?: string;
  recurring?: boolean;
  personIds: string[];
  location?: string;
  driverIds?: string[];
  bring?: string;
  absent?: boolean;
  age?: number;
  /** Position des Schul-Streifens (0, 1, 2 …) */
  stripIndex?: number;
  timeText?: string;
  /** Mehrtägiger Termin mit Uhrzeit, in Tag/Woche oben als Balken gezeigt: echte Zeit für die Anzeige */
  spanText?: string;
  /** Gedenktag: Titel ist fertig, ruhige Darstellung */
  memorial?: boolean;
}

/** Ist ein Termin bei gewählten Personen sichtbar? Termine ohne Person = ganze Familie, immer sichtbar */
export function visibleFor(personIds: string[], selected: Set<string>, allPersons: Person[]): boolean {
  const known = personIds.filter((id) => allPersons.some((p) => p.id === id));
  if (known.length === 0) return true;
  return known.some((id) => selected.has(id));
}

export function lessonsForDay(tt: Timetable, day: string): Lesson[] {
  const wd = weekdayMo0(day);
  let weekType: 'A' | 'B' | undefined;
  if (tt.abWeeks) {
    const even = isoWeek(day) % 2 === 0;
    weekType = even ? (tt.evenWeekIs ?? 'A') : (tt.evenWeekIs === 'B' ? 'A' : 'B');
  }
  return tt.lessons
    .filter((l) => l.weekday === wd && (!l.week || !weekType || l.week === weekType))
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Schulautonomer / eigener freier Tag dieses Kindes? */
export function isKidDayOff(tt: Pick<Timetable, 'freeDays'> | undefined, day: string): boolean {
  return !!tt?.freeDays?.some((f) => f.start <= day && day <= (f.end || f.start));
}

export function buildEvents(opts: {
  events: CalEvent[];
  persons: Person[];
  timetables: Timetable[];
  selected: Set<string>;
  from: string; // YYYY-MM-DD
  to: string;
  showHolidays: boolean;
  showSchoolHolidays: boolean;
  /** Bundesland der Schulferien (Standard Oberösterreich) */
  ferienRegion?: FerienRegion;
  showSchool: boolean;
  /** Woche/Tag: Schulzeit als schmaler Streifen (Hintergrund) statt als Termin */
  schoolAsStrip: boolean;
}): EventInput[] {
  const { events, persons, timetables, selected, from, to } = opts;
  const out: EventInput[] = [];
  const byId = new Map(persons.map((p) => [p.id, p]));

  for (const occ of expand(events, from, to)) {
    const ev = occ.event;
    if (!visibleFor([...ev.personIds, ...(ev.driverIds ?? [])], selected, persons)) continue;
    const isBirthday = ev.kind === 'birthday';
    const memorial = isMemorial(ev);
    const age = isBirthday && ev.birthYear ? Number(occ.start.slice(0, 4)) - ev.birthYear : undefined;
    const props: OccProps = {
      kind: isBirthday ? 'birthday' : 'event',
      eventId: ev.id,
      occStart: occ.occStart,
      recurring: occ.recurring,
      personIds: ev.personIds.filter((id) => byId.has(id)),
      location: ev.location,
      driverIds: (ev.driverIds ?? []).filter((id) => byId.has(id)),
      bring: ev.bring,
      absent: ev.absent,
      age,
      memorial,
    };
    out.push({
      id: `${ev.id}|${occ.occStart}`,
      title: memorial ? occTitle(ev, occ.start.slice(0, 10)) : displayTitle(ev),
      start: occ.start,
      end: occ.end,
      allDay: ev.allDay,
      extendedProps: props,
      classNames: memorial ? ['ev-memorial'] : isBirthday ? ['ev-birthday'] : ev.absent ? ['ev-absent'] : [],
    });
  }

  // Geburtstage (bei Verstorbenen als stilles Gedenken) und Todestage aus den Profilen
  const yearly = (date: string, y: number) => {
    const [, m, dd] = date.split('-');
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return `${y}-${m}-${m === '02' && dd === '29' && !leap ? '28' : dd}`;
  };
  for (const p of persons) {
    if (!selected.has(p.id)) continue;
    for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
      if (p.birthday) {
        const d = yearly(p.birthday, y);
        if (d >= from && d < to) {
          const by = Number(p.birthday.slice(0, 4));
          out.push(p.diedOn
            ? { id: `bday-${p.id}-${y}`, title: occTitle({ title: p.name, memorial: 'birthday', birthYear: by, start: p.birthday }, d), start: d, end: addDays(d, 1),
              allDay: true, editable: false, classNames: ['ev-memorial'], extendedProps: { kind: 'personBirthday', personIds: [p.id], memorial: true } satisfies OccProps }
            : { id: `bday-${p.id}-${y}`, title: p.name, start: d, end: addDays(d, 1), allDay: true, editable: false,
              classNames: ['ev-birthday'], extendedProps: { kind: 'personBirthday', personIds: [p.id], age: y - by } satisfies OccProps });
        }
      }
      if (p.diedOn) {
        const d = yearly(p.diedOn, y);
        if (d >= from && d < to && d > p.diedOn) {
          out.push({ id: `death-${p.id}-${y}`, title: occTitle({ title: p.name, memorial: 'death', birthYear: Number(p.diedOn.slice(0, 4)), start: p.diedOn }, d),
            start: d, end: addDays(d, 1), allDay: true, editable: false, classNames: ['ev-memorial'],
            extendedProps: { kind: 'personBirthday', personIds: [p.id], memorial: true } satisfies OccProps });
        }
      }
    }
  }

  if (opts.showHolidays) {
    for (const h of rangesBetween(from, to, holidaysAT)) {
      out.push({ id: `hol-${h.start}`, title: h.title, start: h.start, end: h.end, allDay: true, editable: false,
        classNames: ['ev-holiday'], extendedProps: { kind: 'holiday', personIds: [] } satisfies OccProps });
      out.push({ id: `holbg-${h.start}`, start: h.start, end: h.end, allDay: true, display: 'background', classNames: ['bg-holiday'] });
    }
  }
  if (opts.showSchoolHolidays) {
    for (const f of rangesBetween(from, to, schoolHolidaysFor(opts.ferienRegion))) {
      // Leichte Einfärbung der Tage + eigener Balken mit Namen (in allen Ansichten lesbar)
      out.push({ id: `ferbg-${f.start}`, start: f.start, end: f.end, allDay: true, display: 'background', classNames: ['bg-ferien'] });
      out.push({ id: `fer-${f.start}`, title: f.title, start: f.start, end: f.end, allDay: true, editable: false,
        classNames: ['ev-ferien'], extendedProps: { kind: 'ferien', personIds: [] } satisfies OccProps });
    }
  }

  // Schulzeiten (nur Beginn–Ende)
  if (opts.showSchool) {
    const kids = persons.filter((p) => p.hasTimetable && selected.has(p.id));
    const free = expand(events.filter((e) => e.schoolFree), from, to);
    const isFreeFor = (pid: string, d: string) =>
      free.some((o) => o.start.slice(0, 10) <= d && (o.event.allDay ? d < o.end : d <= o.end.slice(0, 10)) && (!o.event.personIds.length || o.event.personIds.includes(pid)));
    kids.forEach((p, stripIndex) => {
      const tt = timetables.find((t) => t.id === p.id);
      if (!tt || !tt.showInCalendar) return;
      for (let d = from; d < to; d = addDays(d, 1)) {
        if (isSchoolFree(d, opts.ferienRegion) || isFreeFor(p.id, d) || isKidDayOff(tt, d)) continue;
        const ls = lessonsForDay(tt, d);
        if (!ls.length) continue;
        const start = ls.reduce((m, l) => (l.start < m ? l.start : m), ls[0].start);
        const end = ls.reduce((m, l) => (l.end > m ? l.end : m), ls[0].end);
        out.push({
          id: `school-${p.id}-${d}`,
          title: `Schule ${p.name}`,
          start: `${d}T${start}`,
          end: `${d}T${end}`,
          editable: false,
          display: opts.schoolAsStrip ? 'background' : 'auto',
          classNames: opts.schoolAsStrip ? ['bg-school'] : ['ev-school'],
          extendedProps: { kind: 'school', personIds: [p.id], stripIndex, timeText: `${start}–${end}` } satisfies OccProps,
        });
      }
    });
  }
  return out;
}
