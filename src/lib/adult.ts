import type { CalEvent, DeviceSettings, Person } from '../types';

/**
 * Zeigt dieses Gerät Termine „nur für Erwachsene“?
 * Einstellung pro Gerät; ohne Einstellung automatisch: nicht am Wand-Tablet und nicht, wenn „Ich bin“ ein Kind (mit Stundenplan) ist.
 */
export function showsAdultEvents(device: Pick<DeviceSettings, 'adultEvents' | 'kiosk' | 'me'>, persons: Person[]): boolean {
  if (device.adultEvents !== undefined) return device.adultEvents;
  if (device.kiosk) return false;
  return !persons.find((p) => p.id === device.me)?.hasTimetable;
}

/** Termine, die auf diesem Gerät angezeigt werden */
export function visibleEvents(events: CalEvent[], showAdult: boolean): CalEvent[] {
  return showAdult ? events : events.filter((e) => !e.adultsOnly);
}
