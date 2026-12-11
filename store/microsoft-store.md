# Microsoft Store – FamilyPlaner

Alles zum Einfügen ins Partner Center (Apps und Spiele → FamilyPlaner → Einreichung starten).
Das Paket baut GitHub automatisch: Releases → „Windows-App …“ → `FamilyPlaner-<Version>.msix`.

## 1. Preise und Verfügbarkeit
- Preis: **Kostenlos**
- Sichtbarkeit beim ersten Mal: **Privat / nur mit direktem Link** (zum Selbst-Testen), später „Öffentlich“
- Märkte: alle (oder nur Österreich/Deutschland/Schweiz)

## 2. Eigenschaften
- Kategorie: **Produktivität**
- Datenschutzrichtlinie: `https://familienkalender-baf.pages.dev/datenschutz`
- Website: `https://familienkalender-baf.pages.dev/`
- Support-Kontakt: *deine E-Mail-Adresse oder Website* (Pflichtfeld)
- Systemanforderungen: keine besonderen (Windows 10/11, Internet beim ersten Start)

## 3. Altersfreigabe (Fragebogen)
- Kategorie: App (kein Spiel)
- Gewalt, Sex, Drogen, Glücksspiel, In-App-Käufe: **Nein**
- Nutzer können eigene Inhalte eingeben/teilen: **Ja** (Termine innerhalb der eigenen Familie, nicht öffentlich)
- Standortdaten: **Nein** (Wetter nutzt nur den in den Einstellungen gewählten Ort)
- Ergebnis voraussichtlich: ab 3 / USK 0

## 4. Pakete
`FamilyPlaner-<Version>.msix` hochladen (Plattform: Windows 10/11 Desktop).

## 5. Store-Eintrag (Deutsch)

**Produktname:** FamilyPlaner

**Beschreibung:**

FamilyPlaner ist der gemeinsame Kalender für die ganze Familie – auf dem PC, dem Handy und am Tablet an der Wand.

Alle Termine an einem Ort: Arzttermine, Training, Schularbeiten, Geburtstage, Müllabfuhr und Ferien. Jedes Familienmitglied hat eine eigene Farbe und Figur, so sieht man auf einen Blick, wer wann wo sein muss. Änderungen erscheinen sofort auf allen Geräten der Familie.

• Schnell eingetragen: Einfach „Morgen 15 Uhr Zahnarzt Lena“ tippen – Datum, Uhrzeit und Person werden erkannt.
• Erinnerungen, so oft du willst: z. B. 1 Stunde und 15 Minuten vorher, oder eine eigene Zeit. Als Windows-Benachrichtigung, auch wenn das Fenster geschlossen ist.
• Tages- und Wochenübersicht: morgens alle Termine des Tages, sonntags die kommende Woche.
• Stundenplan für die Kinder, mit „Was muss ich mitbringen?“.
• Schulferien und Feiertage für alle österreichischen Bundesländer – oder den Ferienkalender deines Landes als Link einbinden.
• Kalender abonnieren: Müllabfuhr der Gemeinde, Google- oder Outlook-Kalender, Vereinskalender – wird täglich aktualisiert.
• Wiederkehrende Termine, Fahrdienst („Wer bringt Max zum Training?“), Countdown bis zum Urlaub.
• Wandkalender-Modus mit Bildschirmschoner, Uhr und Wetter.
• Läuft unauffällig neben der Uhr und startet auf Wunsch mit Windows.

Deine Daten gehören deiner Familie: Jeder Familienkalender ist durch einen geheimen Schlüssel getrennt, ohne Konto und ohne Werbung. Ohne Einladung sieht niemand eure Termine.

Auch als Android-App und im Browser nutzbar – alle Geräte bleiben synchron.

**Kurzbeschreibung (falls verlangt):**
Der gemeinsame Familienkalender für PC, Handy und Wand-Tablet – mit Erinnerungen, Stundenplan, Ferien und Müllkalender.

**Produktfunktionen (je eine Zeile eintragen):**
1. Gemeinsamer Kalender für die ganze Familie, sofort auf allen Geräten
2. Schnelleingabe: „Morgen 15 Uhr Zahnarzt Lena“
3. Mehrere Erinnerungen pro Termin als Windows-Benachrichtigung
4. Tages- und Wochenübersicht
5. Stundenplan für Kinder mit Mitbringliste
6. Schulferien und Feiertage für alle österreichischen Bundesländer
7. Kalender abonnieren (Müllabfuhr, Google, Outlook, Vereine)
8. Wandkalender-Modus mit Bildschirmschoner
9. Ohne Konto, ohne Werbung, Familien sauber getrennt

**Suchbegriffe (max. 7):**
Familienkalender · Familie · Kalender · Terminplaner · Stundenplan · Müllkalender · Wandkalender

**Neuigkeiten in dieser Version:**
Erste Version für Windows: Benachrichtigungen, Symbol neben der Uhr, Start mit Windows.

**Copyright:** © 2026 Javuno

## 6. Screenshots (Ordner `store/screenshots`, 1920×1080)
| Datei | Beschriftung |
|---|---|
| 1-woche.png | Die ganze Familie auf einen Blick |
| 2-monat.png | Monatsansicht mit Ferien, Feiertagen und Geburtstagen |
| 3-termin.png | Schnell eingetragen – mit mehreren Erinnerungen |
| 4-stundenplan.png | Stundenplan für die Kinder |

App-Symbol: wird aus dem Paket übernommen.

## 7. Einreichen
„An den Store übermitteln“ – die Prüfung dauert meist 1–3 Tage. Danach über den privaten Link installieren und testen:
- Fenster schließen → läuft neben der Uhr weiter
- ⚙️ → Erinnerungen → „Erinnerungen auf diesem Gerät“ → **Test-Benachrichtigung**
- Autostart: Windows-Einstellungen → Apps → Autostart → „FamilyPlaner“

## Spätere Updates automatisch
Nach der ersten (von Hand) veröffentlichten Version kann GitHub neue Versionen selbst einreichen. Dafür im Partner Center
unter Kontoeinstellungen → Benutzer → **Microsoft Entra-Anwendungen** eine Anwendung mit Rolle „Manager“ anlegen und die
Werte (Mandanten-ID, Client-ID, Schlüssel, Verkäufer-ID) als GitHub-Secrets hinterlegen – nicht im Chat schicken.
