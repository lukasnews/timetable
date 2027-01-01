import { useMemo, useState } from 'react';
import type { Person } from '../types';
import { AVATAR_STYLES, PERSON_COLORS, randomSeed, type AvatarStyleKey } from '../lib/avatars';
import { Advanced, Avatar, Icon, Modal, Toggle } from './ui';
import { AvatarBuilder } from './AvatarBuilder';
import { useData } from '../data/DataContext';
import { suggestTopic, topicAllowed } from '../lib/familyKey';

export function PersonEditor(props: { person: Person; isNew: boolean; onSave: (p: Person) => void; onDelete?: () => void; onClose: () => void }) {
  const prefix = useData().service.topicPrefix;
  const [p, setP] = useState<Person>(props.person);
  const [seedBase, setSeedBase] = useState(randomSeed());
  const set = (x: Partial<Person>) => setP((o) => ({ ...o, ...x }));

  const options = useMemo(() => Array.from({ length: 11 }, (_, i) => `${seedBase}-${i}`), [seedBase]);

  return (
    <Modal title={props.isNew ? 'Neue Person' : `Profil: ${props.person.name}`} onClose={props.onClose} wide dirty={JSON.stringify(p) !== JSON.stringify(props.person)}
      footer={<>
        {props.onDelete && <button className="btn danger" onClick={props.onDelete}><Icon name="trash" size={18} /> Entfernen</button>}
        <span className="spacer" />
        <button className="btn" onClick={props.onClose}>Abbrechen</button>
        <button className="btn primary" disabled={!p.name.trim()} onClick={() => props.onSave({ ...p, name: p.name.trim() })}>Speichern</button>
      </>}>
      <div className="person-editor">
        <div className="pe-preview">
          <Avatar person={p} size={120} ring />
          <input className="title-input center" value={p.name} placeholder="Name" onChange={(e) => set({ name: e.target.value })} autoFocus={props.isNew} />
        </div>

        <div className="field">
          <span className="label">Farbe</span>
          <div className="colors">
            {PERSON_COLORS.map((c) => (
              <button key={c} type="button" className={'color' + (p.color === c ? ' on' : '')} style={{ background: c }} onClick={() => set({ color: c })} aria-label={c} />
            ))}
            <input type="color" value={p.color} onChange={(e) => set({ color: e.target.value })} aria-label="Eigene Farbe" />
          </div>
        </div>

        <div className="field">
          <span className="label">Comic-Stil</span>
          <div className="seg wrap">
            {(Object.keys(AVATAR_STYLES) as AvatarStyleKey[]).map((k) => (
              <button key={k} type="button" className={p.avatar.style === k ? 'on' : ''} onClick={() => set({ avatar: { style: k, seed: p.avatar.seed } })}>
                {AVATAR_STYLES[k].label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="label">Figur auswählen
            <button type="button" className="btn small" onClick={() => setSeedBase(randomSeed())}><Icon name="dice" size={16} /> Neue Vorschläge</button>
          </span>
          {p.avatar.opts && <small className="hint">Vorschläge zeigen deine Anpassungen; nicht angepasste Merkmale würfelt der Vorschlag.</small>}
          <div className="avatar-grid">
            {[p.avatar.seed, ...options].map((seed) => (
              <button key={seed} type="button" className={'avatar-opt' + (p.avatar.seed === seed ? ' on' : '')} onClick={() => set({ avatar: { ...p.avatar, seed } })}>
                <Avatar person={{ ...p, avatar: { ...p.avatar, seed } }} size={64} />
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="label builder-label">Anpassen <Avatar person={p} size={48} ring /></span>
          <AvatarBuilder person={p} onChange={(opts) => set({ avatar: { ...p.avatar, opts } })} />
        </div>

        <div className="grid2">
          <label className="field"><span className="label">🎂 Geburtstag (optional)</span>
            <input type="date" value={p.birthday ?? ''} onChange={(e) => set({ birthday: e.target.value || undefined })} /></label>
          {(p.diedOn || !props.isNew) && (
            <label className="field"><span className="label">🕯️ Verstorben am (optional)</span>
              <input type="date" value={p.diedOn ?? ''} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set({ diedOn: e.target.value || undefined })} /></label>
          )}
        </div>
        {p.diedOn && (
          <p className="hint">Der Todestag erscheint jedes Jahr still im Kalender („3. Todestag“), der Geburtstag als Gedenken statt mit Torte.
            {p.name || 'Die Person'} taucht nicht mehr bei „Für wen?“ und in der Personen-Leiste auf – alte Termine bleiben erhalten.</p>
        )}
        <Advanced title="🔔 Push per ntfy" status={p.ntfyTopic ? `Topic: ${p.ntfyTopic}` : undefined}
          hint="Für Fortgeschrittene – nur nötig, wenn die Familie ntfy nutzt (Einstellungen → Erinnerungen)">
          <label className="field"><span className="label">ntfy-Topic</span>
            <input value={p.ntfyTopic ?? ''} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder={prefix ? suggestTopic(prefix, p.name || 'name') : 'z. B. mama'} onChange={(e) => set({ ntfyTopic: e.target.value.trim() || undefined })} />
            {prefix && p.ntfyTopic && !topicAllowed(p.ntfyTopic, prefix) && <small className="error">Sollte mit „{prefix}-“ beginnen (Schutz vor fremden Familien) – sonst kommen keine Nachrichten an.</small>}
            {prefix && (!p.ntfyTopic || !topicAllowed(p.ntfyTopic, prefix)) && (
              <button type="button" className="btn small" onClick={() => set({ ntfyTopic: suggestTopic(prefix, p.name || 'person') })}>Sicheres Topic erzeugen</button>
            )}
            {prefix && p.ntfyTopic && topicAllowed(p.ntfyTopic, prefix) && (
              <button type="button" className="btn small" onClick={() => navigator.clipboard?.writeText(p.ntfyTopic!)}>Topic kopieren</button>
            )}
          </label>
        </Advanced>
        {(p.birthday || p.diedOn) && (
          <label className="field"><span className="label">🔔 {p.diedOn ? 'An Geburtstag und Todestag erinnern' : 'An den Geburtstag erinnern'}</span>
            <select value={p.birthdayReminder ?? ''} onChange={(e) => set({ birthdayReminder: e.target.value === '' ? null : Number(e.target.value) })}>
              <option value="">Nicht erinnern</option>
              <option value="0">Am Tag, 08:00</option>
              <option value="840">Am Vorabend, 18:00</option>
              <option value="1440">1 Tag vorher, 08:00</option>
              <option value="10080">1 Woche vorher, 08:00</option>
            </select>
            <small className="hint">Geht an die ganze Familie.</small>
          </label>
        )}
        <Toggle checked={!!p.hasTimetable} onChange={(v) => set({ hasTimetable: v })} label="Hat einen Stundenplan" hint="Schulzeiten erscheinen im Kalender" />
      </div>
    </Modal>
  );
}
