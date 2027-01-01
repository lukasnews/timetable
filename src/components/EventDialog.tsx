import { useEffect, useRef, useState } from 'react';
import type { CalEvent, EventTemplate, Person, Recurrence } from '../types';
import { findConflicts } from '../lib/conflicts';
import { CATEGORIES, guessCategory } from '../lib/categories';
import { Avatar, Icon, Modal, Toggle } from './ui';
import { RecurrenceEditor } from './RecurrenceEditor';
import { addDays, addMinutes, diffMinutes, fromNative, todayLocal, uid, weekdayMo0 } from '../lib/dates';
import { parseQuick } from '../lib/quickAdd';
import { reminderLabel, remindersOf, withReminders } from '../lib/reminderList';
import { ReminderPicker } from './ReminderPicker';
import { ShareSheet } from './ShareSheet';

export interface EditDraft {
  event: CalEvent;
  /** neu angelegt? */
  isNew: boolean;
  /** Bearbeitung eines Vorkommens einer Serie (scope 'one') – Wiederholung ausblenden */
  singleOccurrence?: boolean;
}


export function EventDialog(props: {
  draft: EditDraft;
  persons: Person[];
  onSave: (e: CalEvent) => void;
  onDelete?: () => void;
  onClose: () => void;
  /** alle Termine (für den Konflikt-Hinweis) */
  events: CalEvent[];
  templates: EventTemplate[];
  onSaveTemplates: (t: EventTemplate[]) => void;
}) {
  const [ev, setEv] = useState<CalEvent>(props.draft.event);
  const e0 = props.draft.event;
  const [moreOpen, setMoreOpen] = useState(!!(e0.location || e0.bring || e0.driverIds?.length || e0.countdown || e0.notes || e0.adultsOnly));
  const [tplSaved, setTplSaved] = useState(false);
  const [sharing, setSharing] = useState(false);
  // Neue Termine: Kategorie aus dem Titel erraten, bis jemand selbst eine wählt
  const [catAuto, setCatAuto] = useState(props.draft.isNew && !e0.category);
  // Datum/Uhrzeit von Hand geändert? Dann beim Speichern die Schnelleingabe nicht mehr automatisch übernehmen
  const [whenTouched, setWhenTouched] = useState(false);
  const catRow = useRef<HTMLDivElement>(null);
  // automatisch gewählte Kategorie sichtbar machen (die Leiste scrollt am Handy seitlich)
  useEffect(() => {
    if (!catAuto || !ev.category) return;
    catRow.current?.querySelector<HTMLElement>('.cat-chip.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [ev.category, catAuto]);
  const setTitle = (title: string) => setEv((e) => ({ ...e, title, ...(catAuto && e.kind !== 'birthday' ? { category: guessCategory(title) } : {}) }));
  const set = (p: Partial<CalEvent>) => setEv((e) => ({ ...e, ...p }));

  const date = ev.start.slice(0, 10);
  // Ganztägig: Ende exklusiv gespeichert, inklusiv angezeigt
  const endDate = ev.allDay ? addDays(ev.end, -1) : ev.end.slice(0, 10);
  const startTime = ev.allDay ? '09:00' : ev.start.slice(11, 16);
  const endTime = ev.allDay ? '10:00' : ev.end.slice(11, 16);

  const setStartDate = (d: string) => {
    if (!d) return;
    setWhenTouched(true);
    const dur = diffMinutes(ev.start, ev.end);
    const start = ev.allDay ? d : `${d}T${startTime}`;
    // Wöchentliche Serie: Wochentag wandert mit dem Datum mit (sonst erscheint der Termin nicht am gewählten Tag)
    let recurrence = ev.recurrence;
    if (recurrence?.freq === 'weekly' && recurrence.byWeekday?.length) {
      const oldWd = weekdayMo0(ev.start), newWd = weekdayMo0(start);
      if (oldWd !== newWd) {
        const days = recurrence.byWeekday.length === 1 ? [newWd] : [...new Set([...recurrence.byWeekday.filter((x) => x !== oldWd), newWd])].sort();
        recurrence = { ...recurrence, byWeekday: days };
      }
    }
    set({ start, end: addMinutes(start, dur, ev.allDay), recurrence });
  };
  const setEndDate = (d: string) => {
    if (!d) return;
    setWhenTouched(true);
    if (ev.allDay) set({ end: addDays(d < date ? date : d, 1) });
    else set({ end: `${d}T${endTime}` });
  };
  const setStartTime = (t: string) => {
    if (!t) return;
    setWhenTouched(true);
    const dur = diffMinutes(ev.start, ev.end);
    const start = `${date}T${t}`;
    set({ start, end: addMinutes(start, dur) });
  };
  const setEndTime = (t: string) => { if (!t) return; setWhenTouched(true); set({ end: `${endDate}T${t}` }); };
  const setAllDay = (allDay: boolean) => {
    setWhenTouched(true);
    if (allDay) set({ allDay, start: date, end: addDays(endDate, 1) });
    else set({ allDay, start: `${date}T09:00`, end: `${endDate === date ? date : endDate}T10:00` });
  };

  const togglePerson = (id: string) =>
    set({ personIds: ev.personIds.includes(id) ? ev.personIds.filter((x) => x !== id) : [...ev.personIds, id] });

  const toggleDriver = (id: string) => {
    const cur = ev.driverIds ?? [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    set({ driverIds: next.length ? next : undefined });
  };
  const applyTemplate = (t: EventTemplate) => {
    const d = ev.start.slice(0, 10);
    const start = t.allDay ? d : `${d}T${t.time ?? (ev.allDay ? '09:00' : ev.start.slice(11, 16))}`;
    set({ title: t.title, allDay: t.allDay, start, end: addMinutes(start, t.durationMin, t.allDay), personIds: t.personIds.filter((id) => props.persons.some((p) => p.id === id)),
      driverIds: t.driverIds?.length ? t.driverIds : undefined, location: t.location, ...withReminders(remindersOf(t)), category: t.category, bring: t.bring });
    if (t.location || t.bring || t.driverIds?.length) setMoreOpen(true);
    setCatAuto(false);
  };
  const saveAsTemplate = () => {
    const t: EventTemplate = { id: uid(), title: ev.title.trim(), durationMin: diffMinutes(ev.start, ev.end), allDay: ev.allDay, time: ev.allDay ? undefined : ev.start.slice(11, 16),
      personIds: ev.personIds, driverIds: ev.driverIds, location: ev.location || undefined, ...withReminders(remindersOf(ev)), category: ev.category, bring: ev.bring };
    props.onSaveTemplates([...props.templates.filter((x) => x.title.toLowerCase() !== t.title.toLowerCase()), t]);
    setTplSaved(true);
  };
  // Schnelleingabe („Morgen 15 Uhr Zahnarzt Lena“) – nur bei neuen Terminen
  const quick = props.draft.isNew && ev.kind !== 'birthday' && ev.title.trim().length > 3 ? parseQuick(ev.title, props.persons, todayLocal()) : null;
  const quickUseful = !!quick && quick.matched && !!quick.title;
  const quickPatch = (): Partial<CalEvent> | null => {
    if (!quick) return null;
    const d = quick.date ?? date;
    const p: Partial<CalEvent> = { title: quick.title, ...(catAuto ? { category: guessCategory(quick.title) } : {}) };
    if (quick.personIds.length) p.personIds = [...new Set([...ev.personIds, ...quick.personIds])];
    if (quick.start && !quick.allDay) {
      const start = `${d}T${quick.start}`;
      p.allDay = false; p.start = start;
      p.end = quick.end ? `${d}T${quick.end}` : addMinutes(start, quick.durationMin ?? (ev.allDay ? 60 : diffMinutes(ev.start, ev.end)));
    } else if (quick.allDay || (quick.date && ev.allDay)) {
      p.allDay = true; p.start = d; p.end = addDays(d, 1);
    } else if (quick.date) {
      p.start = `${d}T${startTime}`;
      p.end = addMinutes(p.start, quick.durationMin ?? diffMinutes(ev.start, ev.end));
    } else if (quick.durationMin && !ev.allDay) {
      p.end = addMinutes(ev.start, quick.durationMin);
    }
    // Wöchentliche Serie: Wochentag wandert mit dem neuen Datum mit
    const rec = ev.recurrence;
    if (p.start && rec?.freq === 'weekly' && rec.byWeekday?.length === 1 && weekdayMo0(p.start) !== weekdayMo0(ev.start)) {
      p.recurrence = { ...rec, byWeekday: [weekdayMo0(p.start)] };
    }
    return p;
  };
  const applyQuick = () => { const p = quickPatch(); if (p) set(p); };
  const quickText = quick ? [
    quick.date && new Date(quick.date + 'T12:00:00').toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric' }),
    quick.allDay ? 'ganztägig' : quick.start && (quick.end ? `${quick.start}–${quick.end}` : quick.start),
    quick.durationMin && !quick.end && `${quick.durationMin} min`,
    quick.personIds.map((id) => props.persons.find((x) => x.id === id)?.name).filter(Boolean).join(', '),
  ].filter(Boolean).join(' · ') : '';
  const conflicts = findConflicts(ev, props.events, props.persons, props.draft.event.seriesId ? [] : [props.draft.event.id]);

  const isBirthday = ev.kind === 'birthday';
  const setBirthday = (b: boolean) => b
    ? set({ kind: 'birthday', allDay: true, start: date, end: addDays(date, 1), birthYear: ev.birthYear ?? Number(date.slice(0, 4)), category: undefined,
        recurrence: { freq: 'yearly', interval: 1, end: { type: 'never' } } })
    : set({ kind: 'event', birthYear: undefined, recurrence: undefined });
  const moreSummary = [ev.location && `📍 ${ev.location}`, ev.bring && `🎒 ${ev.bring}`,
    ev.driverIds?.length ? `🚗 ${ev.driverIds.map((id) => props.persons.find((p) => p.id === id)?.name).filter(Boolean).join(', ')}` : '',
    ev.adultsOnly && '🔒 nur Erwachsene', ev.countdown && '⏳', ev.notes && '📝'].filter(Boolean).join(' · ') || 'Ort, Mitbringen, Fahrdienst, Countdown, Notizen';
  const valid = ev.title.trim().length > 0 && ev.end > ev.start;

  const save = () => {
    if (!valid) return;
    // „Morgen 10 Uhr Zahnarzt“ getippt und gleich gespeichert: Vorschlag übernehmen (außer Datum/Uhrzeit wurden von Hand gesetzt)
    const q = quickUseful && !whenTouched ? { ...ev, ...quickPatch() } : ev;
    const out = q.end > q.start ? q : ev;
    props.onSave({ ...out, title: out.title.trim() });
  };

  if (sharing) return <ShareSheet event={ev} start={ev.start} end={ev.end} persons={props.persons} onClose={() => setSharing(false)} />;
  return (
    <Modal
      title={props.draft.isNew ? 'Neuer Termin' : 'Termin bearbeiten'}
      onClose={props.onClose}
      dirty={JSON.stringify(ev) !== JSON.stringify(e0)}
      footer={
        <>
          {props.onDelete && (
            <button className="btn danger" onClick={props.onDelete}>
              <Icon name="trash" size={18} /> Löschen
            </button>
          )}
          <span className="spacer" />
          <button className="btn" onClick={props.onClose}>Abbrechen</button>
          <button className="btn primary" disabled={!valid} onClick={save}>Speichern</button>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="form">
        <input className="title-input" autoFocus={props.draft.isNew} placeholder={isBirthday ? 'Wer hat Geburtstag?' : props.draft.isNew ? 'Titel – z. B. „Morgen 15 Uhr Zahnarzt Lena“' : 'Titel'}
          value={ev.title} onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && quickUseful) { e.preventDefault(); applyQuick(); } }} />
        {quickUseful && (
          <button type="button" className="quick-hint" onClick={applyQuick}>
            <span>✨ <b>{quick!.title}</b> · {quickText}</span>
            <span className="quick-apply">Übernehmen</span>
          </button>
        )}

        {props.draft.isNew && props.templates.length > 0 && (
          <div className="tpl-row" aria-label="Vorlagen">
            {props.templates.map((t) => (
              <button type="button" key={t.id} className="chip-tab" onClick={() => applyTemplate(t)}>{t.title}</button>
            ))}
          </div>
        )}

        <div className="field">
          <span className="label">Für wen?</span>
          <div className="person-pick">
            {props.persons.map((p) => (
              <button type="button" key={p.id} className={'pick' + (ev.personIds.includes(p.id) ? ' on' : '')}
                style={{ ['--pc' as string]: p.color }} onClick={() => togglePerson(p.id)}>
                <Avatar person={p} size={30} /> {p.name}
              </button>
            ))}
            {ev.personIds.length === 0 && <small className="hint">Niemand gewählt = ganze Familie</small>}
          </div>
        </div>

        <div className="field">
          <span className="label">Art{catAuto && ev.category && <small className="hint"> · automatisch erkannt</small>}</span>
          <div className="cat-row" ref={catRow} role="group" aria-label="Kategorie">
            <button type="button" className={'cat-chip' + (isBirthday ? ' on' : '')} onClick={() => setBirthday(!isBirthday)}>🎂 Geburtstag</button>
            {!isBirthday && CATEGORIES.map((c) => (
              <button type="button" key={c.key} className={'cat-chip' + (ev.category === c.key ? ' on' : '')} title={c.label}
                onClick={() => { setCatAuto(false); set({ category: ev.category === c.key ? undefined : c.key }); }}>
                <span aria-hidden="true">{c.icon}</span> {c.label}
              </button>
            ))}
          </div>
        </div>

        <section className="form-group">
          <h3 className="group-title"><Icon name="repeat" size={16} /> Wann</h3>
          {isBirthday ? (
            <div className="grid2">
              <label className="field"><span className="label">Datum</span>
                <input type="date" value={date} onChange={(e) => e.target.value && set({ start: e.target.value, end: addDays(e.target.value, 1) })} /></label>
              <label className="field"><span className="label">Geburtsjahr</span>
                <input type="number" min={1900} max={2100} value={ev.birthYear ?? ''} onChange={(e) => set({ birthYear: Number(e.target.value) || undefined })} /></label>
            </div>
          ) : (
            <>
              <Toggle checked={ev.allDay} onChange={setAllDay} label="Ganztägig" />
              <div className="dt-grid">
                <label className="field"><span className="label">Beginn</span>
                  <div className="dt">
                    <input type="date" value={date} onChange={(e) => setStartDate(e.target.value)} />
                    {!ev.allDay && <input type="time" step={300} value={startTime} onChange={(e) => setStartTime(e.target.value)} />}
                  </div>
                </label>
                <label className="field"><span className="label">Ende</span>
                  <div className="dt">
                    <input type="date" value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} />
                    {!ev.allDay && <input type="time" step={300} value={endTime} onChange={(e) => setEndTime(e.target.value)} />}
                  </div>
                </label>
              </div>
              {!valid && ev.title.trim() && <small className="error">Das Ende muss nach dem Beginn liegen.</small>}
              {ev.allDay && props.persons.some((p) => p.hasTimetable) && (
                <Toggle checked={!!ev.schoolFree} onChange={(v) => set({ schoolFree: v || undefined })} label="🏫 Schulfrei"
                  hint="Keine Schulzeit an diesen Tagen – für die gewählten Kinder, ohne Auswahl für alle" />
              )}
              {ev.allDay && ev.personIds.length > 0 && (
                <Toggle checked={!!ev.absent} onChange={(v) => set({ absent: v || undefined })} label="🧳 Abwesend"
                  hint="Die gewählten Personen sind in dieser Zeit nicht da (Dienstreise, Urlaub, Kur …)" />
              )}
              {!props.draft.singleOccurrence && (
                <div className="field">
                  <span className="label">Wiederholen</span>
                  <RecurrenceEditor start={ev.start} value={ev.recurrence}
                    onChange={(r?: Recurrence) => set({ recurrence: r, exdates: r ? ev.exdates : undefined })} />
                </div>
              )}
            </>
          )}
        </section>

        {conflicts.length > 0 && (
          <div className="conflicts" role="alert">
            {conflicts.slice(0, 4).map((c) => (
              <p key={c.person.id + c.title + c.start}>⚠️ <b>{c.person.name}</b> {c.absent ? <>ist {c.title}</> : <>hat gleichzeitig „{c.title}“ ({c.start.slice(11)}–{c.end.slice(11)})</>}</p>
            ))}
          </div>
        )}

        <div className="field"><span className="label"><Icon name="bell" size={16} /> Erinnerung</span>
          <ReminderPicker value={remindersOf(ev)} allDay={ev.allDay} onChange={(list) => set(withReminders(list))} />
          {(() => {
            if (ev.recurrence) return null;
            const past = remindersOf(ev).filter((m) => addMinutes(ev.allDay ? `${ev.start.slice(0, 10)}T08:00` : ev.start, -m) <= fromNative(new Date(), false));
            if (!past.length) return null;
            return <small className="error">{past.length === remindersOf(ev).length
              ? (past.length === 1 ? 'Dieser Erinnerungszeitpunkt ist schon vorbei – es kommt keine Erinnerung.' : 'Diese Erinnerungszeitpunkte sind schon vorbei – es kommt keine Erinnerung.')
              : `Schon vorbei, kommt nicht mehr: ${past.map((m) => reminderLabel(m, ev.allDay)).join(', ')}`}</small>;
          })()}
        </div>

        <details className="form-more" open={moreOpen} onToggle={(e) => setMoreOpen((e.target as HTMLDetailsElement).open)}>
          <summary>
            <span>Weitere Angaben</span>
            {!moreOpen && moreSummary && <small className="hint">{moreSummary}</small>}
          </summary>
          <div className="form-more-body">
            {!isBirthday && (
              <label className="field"><span className="label"><Icon name="pin" size={16} /> Ort</span>
                <input value={ev.location ?? ''} onChange={(e) => set({ location: e.target.value })} placeholder="optional" /></label>
            )}
            {!isBirthday && (
              <label className="field"><span className="label">🎒 Mitbringen</span>
                <input value={ev.bring ?? ''} onChange={(e) => set({ bring: e.target.value || undefined })} placeholder="z. B. Turnsachen, Geschenk" /></label>
            )}
            {!isBirthday && (
              <div className="field">
                <span className="label">🚗 Fahrdienst (wer bringt / holt)</span>
                <div className="person-pick">
                  {props.persons.map((p) => (
                    <button type="button" key={p.id} className={'pick' + (ev.driverIds?.includes(p.id) ? ' on' : '')}
                      style={{ ['--pc' as string]: p.color }} onClick={() => toggleDriver(p.id)}>
                      <Avatar person={p} size={26} /> {p.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <Toggle checked={!!ev.adultsOnly} onChange={(v) => set({ adultsOnly: v || undefined })} label="🔒 Nur für Erwachsene"
              hint="Erscheint nicht auf Geräten, die solche Termine ausblenden (z. B. Wand-Tablet, Handy der Kinder – ⚙️ → Gerät)." />
            {!isBirthday && (
              <Toggle checked={!!ev.countdown} onChange={(v) => set({ countdown: v || undefined })} label="⏳ Countdown anzeigen"
                hint="„Noch 12 Tage bis …“ in der Kopfzeile" />
            )}
            <label className="field"><span className="label">Notizen</span>
              <textarea rows={3} value={ev.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="optional" /></label>
            {!props.draft.isNew && ev.title.trim() && (
              <button type="button" className="btn small link-btn" onClick={() => setSharing(true)}>📤 Termin teilen</button>
            )}
            {!isBirthday && ev.title.trim() && !ev.recurrence && (
              <button type="button" className="btn small link-btn" disabled={tplSaved} onClick={saveAsTemplate}>
                {tplSaved ? '✓ Als Vorlage gespeichert' : '⭐ Als Vorlage speichern'}
              </button>
            )}
          </div>
        </details>
      </form>
    </Modal>
  );
}
