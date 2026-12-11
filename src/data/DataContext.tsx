import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CalEvent, DeviceSettings, EventTemplate, FamilySettings, Person, Timetable } from '../types';
import type { Store, SyncStatus } from './store';
import { loadCloudConfig, makeJoinLink, readJoinLink, saveCloudConfig } from './store';
import { deviceTimezone } from '../lib/dates';
import { LocalStore } from './localStore';
import { FirebaseStore } from './firebaseStore';
import type { Mutation } from '../lib/recurrence';
import { seedDemo } from './seed';

/** Erinnerungsdienst (Cloudflare) – für alle Familien; jede meldet sich mit ihrer geheimen ID an */
// Erinnerungsdienst: über …/svc der Adresse, unter der die App läuft (Cloudflare Pages) – für alle Familien gleich.
// Läuft die App woanders (z. B. lokal), über die neutrale öffentliche Adresse.
const FALLBACK_SERVICE_URL = (import.meta.env.VITE_SERVICE_URL as string | undefined) || undefined;

/** Antwortet unter dieser Adresse der Familienkalender-Dienst? */
export async function probeService(base: string): Promise<boolean> {
  try {
    const r = await fetch(`${base}/`, { cache: 'no-store' });
    return r.ok && (await r.text()).includes('Familienkalender');
  } catch {
    return false;
  }
}

let localSvc: Promise<string | undefined> | null = null;
function localServiceUrl(): Promise<string | undefined> {
  if (!localSvc) {
    const own = typeof location !== 'undefined' && location.protocol === 'https:' ? `${location.origin}/svc` : '';
    localSvc = own ? probeService(own).then((ok) => (ok ? own : FALLBACK_SERVICE_URL)) : Promise.resolve(FALLBACK_SERVICE_URL);
  }
  return localSvc;
}
const DEFAULT_FAMILY: FamilySettings = { id: 'settings', showHolidays: true, showSchoolHolidays: true };

export const DEFAULT_DEVICE: DeviceSettings = {
  defaultView: 'auto',
  kiosk: false,
  wakeLock: true,
  idleReturnMinutes: 5,
  nightMode: false,
  nightFrom: '21:30',
  nightTo: '06:00',
  reminders: false,
  reminderPersons: [],
  schoolInMonth: false,
  showWeather: true,
  showCountdown: true,
  locked: true,
  lockNeedsPin: false,
  showSchool: true,
  theme: 'auto',
  dayStart: '00:00',
  dayEnd: '24:00',
  uiScale: 1,
  saverDay: false,
  saverNight: false,
  saverMinutes: 5,
};

interface Data {
  store: Store;
  status: SyncStatus;
  persons: Person[];
  events: CalEvent[];
  timetables: Timetable[];
  templates: EventTemplate[];
  saveTemplates: (t: EventTemplate[]) => void;
  /** Adresse des Erinnerungsdienstes (für den Abo-Link), vom Einrichtungs-Workflow hinterlegt */
  serviceUrl?: string;
  /** Status des Dienstes (letzter Lauf, importierte Kalender, automatische Sicherung) */
  service: ServiceState;
  family: FamilySettings;
  device: DeviceSettings;
  setDevice: (d: Partial<DeviceSettings>) => void;
  /** Wendet Änderungen an und gibt die Umkehrung zurück (für „Rückgängig“) */
  apply: (m: Mutation) => Mutation;
  savePerson: (p: Person) => void;
  deletePerson: (id: string) => void;
  saveTimetable: (t: Timetable) => void;
  saveFamily: (f: Partial<FamilySettings>) => void;
  switchStore: () => void;
}

export interface ServiceState {
  icsStatus?: { id: string; at: number; count?: number; changed?: number; error?: string }[];
  lastBackup?: string;
  backupError?: string;
  at?: number;
  /** Nötiges Präfix für ntfy-Topics dieser Familie ('' = keins) */
  topicPrefix?: string;
  /** Server, über den der Dienst verschickt */
  ntfyServer?: string;
  /** Topics, an die nicht gesendet wurde (ohne Präfix) */
  blockedTopics?: string[];
  ntfyError?: string;
  /** Letzte Tages-/Wochenübersicht per ntfy (Zeit · Ergebnis) */
  dailyInfo?: string;
  weeklyInfo?: string;
}

const Ctx = createContext<Data | null>(null);

/** Zufällige Kennung dieses Geräts (nur lokal) – damit eigene Änderungen nicht als „neu“ gemeldet werden */
export function deviceTag(): string {
  try {
    let t = localStorage.getItem('fk.deviceTag');
    if (!t) { t = Math.random().toString(36).slice(2, 10); localStorage.setItem('fk.deviceTag', t); }
    return t;
  } catch { return ''; }
}

function createStore(): Store {
  const join = readJoinLink();
  if (join) {
    history.replaceState(null, '', location.pathname + location.search);
    const current = loadCloudConfig();
    // Schon mit einem ANDEREN Familienkalender verbunden: nicht stillschweigend wechseln (sonst wäre der eigene weg)
    const ok = !current || current.familyId === join.familyId
      || window.confirm('Dieses Gerät ist schon mit einem Familienkalender verbunden.\n\nZu dem Familienkalender aus dem Link wechseln? '
        + 'Der bisherige bleibt erhalten und kann unter ⚙️ → Synchronisation wieder verbunden werden.');
    if (ok) {
      if (current && current.familyId !== join.familyId) localStorage.setItem('fk.cloud.prev', JSON.stringify(current));
      saveCloudConfig(join);
    }
  }
  const cfg = loadCloudConfig();
  if (cfg) {
    try {
      return new FirebaseStore(cfg);
    } catch (e) {
      console.error('Cloud-Start fehlgeschlagen, nutze lokalen Speicher', e);
    }
  }
  const local = new LocalStore();
  if (!localStorage.getItem('fk.seeded') && local.all('persons').length === 0) {
    localStorage.setItem('fk.seeded', '1');
    seedDemo(local);
  }
  return local;
}

function loadDevice(): DeviceSettings {
  try {
    const stored = JSON.parse(localStorage.getItem('fk.device') || '{}');
    // v2: Standard ist jetzt der ganze Tag (früher 6–22 Uhr) – alte gespeicherte Werte übernehmen wir nicht
    if (!stored.v || stored.v < 2) {
      delete stored.dayStart;
      delete stored.dayEnd;
      stored.v = 2;
    }
    return { ...DEFAULT_DEVICE, ...stored };
  } catch {
    return DEFAULT_DEVICE;
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<Store>(createStore);
  const [status, setStatus] = useState<SyncStatus>('local');
  const [persons, setPersons] = useState<Person[]>([]);
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [timetables, setTimetables] = useState<Timetable[]>([]);
  const [templates, setTemplates] = useState<EventTemplate[]>([]);
  const [serviceUrl, setServiceUrl] = useState<string | undefined>();
  const [service, setService] = useState<ServiceState>({});
  const [family, setFamily] = useState<FamilySettings>(DEFAULT_FAMILY);
  const [metaLoaded, setMetaLoaded] = useState(false);
  const [device, setDeviceState] = useState<DeviceSettings>(loadDevice);

  useEffect(() => {
    const offs = [
      store.onStatus(setStatus),
      store.subscribe<Person>('persons', (p) => setPersons([...p].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)))),
      store.subscribe<CalEvent>('events', setEvents),
      store.subscribe<Timetable>('timetables', setTimetables),
      store.subscribe<any>('meta', (m) => {
        setFamily({ ...DEFAULT_FAMILY, ...(m.find((x) => x.id === 'settings') ?? {}) });
        setMetaLoaded(true);
        setTemplates(m.find((x) => x.id === 'templates')?.items ?? []);
        const settings = m.find((x) => x.id === 'settings') as FamilySettings | undefined;
        if (store.mode !== 'cloud') setServiceUrl(undefined);
        // Eigene Adresse der Familie: Dienst darüber (auch für Links, die weitergegeben werden)
        else if (settings?.appDomain) setServiceUrl(`https://${settings.appDomain}/svc`);
        else localServiceUrl().then(setServiceUrl);
        const r = m.find((x) => x.id === 'reminders');
        setService(r ? { icsStatus: r.icsStatus, lastBackup: r.lastBackup || undefined, backupError: r.backupError || undefined, at: r.at,
          topicPrefix: r.topicPrefix || undefined, ntfyServer: r.ntfyServer || undefined, blockedTopics: r.blockedTopics?.length ? r.blockedTopics : undefined, ntfyError: r.ntfyError || undefined,
          dailyInfo: r.dailyInfo || undefined, weeklyInfo: r.weeklyInfo || undefined } : {});
      }),
    ];
    return () => offs.forEach((o) => o());
  }, [store]);

  // Eigene Adresse der Familie: im Browser dorthin wechseln (Verbindung per Einladungslink mitnehmen).
  // In der Android-App nicht nötig – dort ist die Adresse unsichtbar, Links nutzen trotzdem die eigene Adresse.
  useEffect(() => {
    const d = family.appDomain;
    // Apps (Android, Windows) bleiben bei ihrer Adresse – Benachrichtigungen sind nur dort freigeschaltet
    const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
      || !!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
    const cfg = loadCloudConfig();
    if (!d || native || store.mode !== 'cloud' || !cfg || location.hostname === d || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
    let cancelled = false;
    probeService(`https://${d}/svc`).then((ok) => { if (ok && !cancelled) location.replace(makeJoinLink(cfg, d)); });
    return () => { cancelled = true; };
  }, [family.appDomain, store]);

  // Zeitzone der Familie einmalig vom Gerät übernehmen (für Erinnerungsdienst, Import und Export)
  // erst wenn die Einstellungen geladen sind (sonst wüssten wir nicht, ob schon eine Zeitzone gewählt ist)
  const settingsLoaded = metaLoaded;
  useEffect(() => {
    // nur mit bestätigtem Server-Stand (ein neues Gerät, das offline startet, kennt die gewählte Zeitzone noch nicht)
    if (store.mode !== 'cloud' || !settingsLoaded || family.timezone || status !== 'synced') return;
    const t = setTimeout(() => store.patch('meta', 'settings', { timezone: deviceTimezone() }), 4000);
    return () => clearTimeout(t);
  }, [store, settingsLoaded, family.timezone, status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Beim Erinnerungsdienst anmelden (einmal am Tag bzw. wenn sich der Abo-Schlüssel ändert) – nur mit der eigenen geheimen ID
  const hasData = persons.length > 0;
  useEffect(() => {
    const fid = loadCloudConfig()?.familyId;
    if (store.mode !== 'cloud' || !serviceUrl || !fid || !hasData) return;
    const key = `${fid}|${family.feedToken ?? ''}|${new Date().toISOString().slice(0, 10)}`;
    try { if (localStorage.getItem('fk.registered') === key) return; } catch { return; }
    const t = setTimeout(() => {
      fetch(`${serviceUrl}/register?family=${encodeURIComponent(fid)}`, { method: 'POST' })
        .then((r) => { if (r.ok) localStorage.setItem('fk.registered', key); })
        .catch(() => { /* offline – später erneut */ });
    }, 3000);
    return () => clearTimeout(t);
  }, [store, serviceUrl, hasData, family.feedToken]);

  const setDevice = useCallback((d: Partial<DeviceSettings>) => {
    setDeviceState((prev) => {
      const next = { ...prev, ...d };
      localStorage.setItem('fk.device', JSON.stringify(next));
      return next;
    });
  }, []);

  const value = useMemo<Data>(
    () => ({
      store,
      status,
      persons,
      events,
      timetables,
      templates,
      saveTemplates: (items) => store.put('meta', { id: 'templates', items }),
      serviceUrl,
      service,
      family,
      device,
      setDevice,
      apply: (m) => {
        const byId = new Map(events.map((e) => [e.id, e]));
        const touched = [...new Set([...m.put.map((e) => e.id), ...m.del])];
        const undo: Mutation = {
          put: touched.map((id) => byId.get(id)).filter(Boolean) as CalEvent[],
          del: m.put.map((e) => e.id).filter((id) => !byId.has(id)),
        };
        const stamp = { changedBy: device.me || undefined, changedOn: deviceTag() };
        m.put.forEach((e) => {
          const old = byId.get(e.id);
          if (!old) { store.put('events', { ...e, createdAt: e.createdAt ?? Date.now(), ...stamp }); return; }
          // Bestehender Termin: nur geänderte Felder schreiben, ausgenommene Vorkommen als Listen-Änderung –
          // so überschreibt ein Gerät nicht, was ein anderes gleichzeitig (oder offline) geändert hat
          const fields: Record<string, unknown> = {};
          for (const k of new Set([...Object.keys(old), ...Object.keys(e)])) {
            if (k === 'exdates' || k === 'updatedAt' || k === 'id') continue;
            const a = (old as unknown as Record<string, unknown>)[k], b = (e as unknown as Record<string, unknown>)[k];
            if (JSON.stringify(a) !== JSON.stringify(b)) fields[k] = b;
          }
          const was = new Set(old.exdates ?? []), now = new Set(e.exdates ?? []);
          const add = [...now].filter((x) => !was.has(x)), remove = [...was].filter((x) => !now.has(x));
          if (!Object.keys(fields).length && !add.length && !remove.length) return;
          store.update('events', e.id, { ...fields, ...stamp, ...(old.createdAt ? {} : { createdAt: 1 }) }, { add: { exdates: add }, remove: { exdates: remove } });
        });
        m.del.forEach((id) => store.remove('events', id));
        return undo;
      },
      savePerson: (p) => store.put('persons', p),
      deletePerson: (id) => {
        store.remove('persons', id);
        store.remove('timetables', id);
        // nur die Person austragen (nicht den ganzen Termin aus dem lokalen Stand zurückschreiben)
        events.filter((e) => e.personIds.includes(id) || e.driverIds?.includes(id)).forEach((e) => store.update('events', e.id, {},
          { remove: { personIds: [id], ...(e.driverIds?.includes(id) ? { driverIds: [id] } : {}) } }));
        // auch aus Kalender-Abos und Vorlagen (sonst trägt der tägliche Abgleich sie wieder ein)
        if (family.icsSources?.some((s) => s.personIds?.includes(id))) {
          store.patch('meta', 'settings', { icsSources: family.icsSources.map((s) => ({ ...s, personIds: (s.personIds ?? []).filter((x) => x !== id) })) });
        }
        if (templates.some((t) => t.personIds.includes(id) || t.driverIds?.includes(id))) {
          store.put('meta', { id: 'templates', items: templates.map((t) => ({ ...t, personIds: t.personIds.filter((x) => x !== id), driverIds: t.driverIds?.filter((x) => x !== id) })) });
        }
      },
      saveTimetable: (t) => store.put('timetables', t),
      saveFamily: (f) => store.patch('meta', 'settings', f as Record<string, unknown>),
      switchStore: () => setStore(createStore()),
    }),
    [store, status, persons, events, timetables, templates, serviceUrl, service, family, device, setDevice],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData(): Data {
  const v = useContext(Ctx);
  if (!v) throw new Error('DataProvider fehlt');
  return v;
}
