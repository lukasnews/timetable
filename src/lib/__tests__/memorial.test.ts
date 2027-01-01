import { describe, expect, it } from 'vitest';
import { occTitle, guessCategory } from '../categories';
import { profileDays } from '../birthdays';
import { buildEvents } from '../calendarEvents';
import { showsAdultEvents, visibleEvents } from '../adult';
import { plannedDigests, widgetItems } from '../../native';
import { digest, dueNotifications } from '../../../reminders/core';
import type { CalEvent, Person } from '../../types';

const oma: Person = { id: 'oma', name: 'Oma', color: '#888', avatar: { style: 'x', seed: 'x' } as never, order: 9, birthday: '1946-03-10', diedOn: '2023-11-02', birthdayReminder: 840 };
const lena: Person = { id: 'lena', name: 'Lena', color: '#f90', avatar: { style: 'x', seed: 'y' } as never, order: 1, hasTimetable: true, ntfyTopic: 'fk-lena' };
const mama: Person = { id: 'mama', name: 'Mama', color: '#f0f', avatar: { style: 'x', seed: 'z' } as never, order: 0, ntfyTopic: 'fk-mama' };

describe('Gedenktage', () => {
  it('Titel: Todestag mit Jahren, Geburtstag „wäre …“, eigener Gedenktag mit Jahren', () => {
    const [bday, death] = profileDays([oma]);
    expect(occTitle(death, '2026-11-02')).toBe('🕯️ Oma – 3. Todestag');
    expect(occTitle(bday, '2026-03-10')).toBe('🕯️ Oma – Geburtstag (wäre 80)');
    const own: CalEvent = { id: 'g', title: 'Opa', start: '2020-05-01', end: '2020-05-02', allDay: true, personIds: [], category: 'gedenken', recurrence: { freq: 'yearly', interval: 1, end: { type: 'never' } } };
    expect(occTitle(own, '2026-05-01')).toBe('🕯️ Opa (6 Jahre)');
    expect(occTitle(own, '2021-05-01')).toBe('🕯️ Opa (1 Jahr)');
  });
  it('Kategorie wird erkannt', () => {
    expect(guessCategory('Todestag Opa')).toBe('gedenken');
    expect(guessCategory('Begräbnis Tante Erna')).toBe('gedenken');
  });
  it('Kalender: Todestag und stiller Geburtstag, grau, kein Alter', () => {
    const out = buildEvents({ events: [], persons: [oma], timetables: [], selected: new Set(['oma']), from: '2026-01-01', to: '2027-01-01',
      showHolidays: false, showSchoolHolidays: false, showSchool: false, schoolAsStrip: false });
    expect(out.map((e) => e.title)).toEqual(['🕯️ Oma – Geburtstag (wäre 80)', '🕯️ Oma – 3. Todestag']);
    expect(out.every((e) => (e.classNames as string[]).includes('ev-memorial'))).toBe(true);
  });
  it('kein Todestag im Sterbejahr selbst', () => {
    const out = buildEvents({ events: [], persons: [oma], timetables: [], selected: new Set(['oma']), from: '2023-01-01', to: '2024-01-01',
      showHolidays: false, showSchoolHolidays: false, showSchool: false, schoolAsStrip: false });
    expect(out.map((e) => e.title)).toEqual(['🕯️ Oma – Geburtstag (wäre 77)']);
  });
  it('Widget und Tagesübersicht zeigen den Gedenktag still', () => {
    expect(widgetItems([], [oma], '2026-11-01T10:00').map((i) => i.title)).toContain('🕯️ Oma – 3. Todestag');
    const d = plannedDigests([], [oma], { reminderPersons: [], dailyDigest: '06:30' }, '2026-11-02T05:00');
    expect(d[0].largeBody).toBe('ganztägig 🕯️ Oma – 3. Todestag');
  });
  it('Erinnerung an den Todestag (Vorabend) per ntfy', () => {
    const n = dueNotifications({ events: [], persons: [oma, mama], from: '2026-11-01T17:55', to: '2026-11-01T18:00', sent: new Set() });
    expect(n.map((x) => x.n.title)).toEqual(['🕯️ Oma – 3. Todestag']);
  });
});

describe('Nur für Erwachsene', () => {
  const secret: CalEvent = { id: 's', title: 'Geschenk kaufen', start: '2026-12-01T10:00', end: '2026-12-01T11:00', allDay: false, personIds: [], adultsOnly: true, reminderMinutes: 0 };
  it('automatisch: Wand-Tablet und Kinder-Geräte blenden aus, einstellbar', () => {
    expect(showsAdultEvents({ kiosk: false, me: 'mama' }, [mama, lena])).toBe(true);
    expect(showsAdultEvents({ kiosk: false, me: 'lena' }, [mama, lena])).toBe(false);
    expect(showsAdultEvents({ kiosk: true }, [mama, lena])).toBe(false);
    expect(showsAdultEvents({ kiosk: true, adultEvents: true }, [mama, lena])).toBe(true);
    expect(showsAdultEvents({ kiosk: false, adultEvents: false }, [mama, lena])).toBe(false);
    expect(visibleEvents([secret], false)).toEqual([]);
  });
  it('ntfy: nicht an die Kinder', () => {
    const n = dueNotifications({ events: [secret], persons: [mama, lena], from: '2026-12-01T09:55', to: '2026-12-01T10:00', sent: new Set() });
    expect(n.map((x) => x.n.topic)).toEqual(['fk-mama']);
    const dg = digest({ events: [secret], persons: [mama, lena], from: '2026-12-01', days: 1, title: 'Heute' });
    expect(dg.map((x) => x.topic)).toEqual(['fk-mama']);
  });
});
