# LUCIDVERSE · Stand 17.12.2026
Die Belegnummern stehen in [evidence/index.md](evidence/index.md). Alle Prüfungen hier betreffen isolierte Daten, ohne Produktionspasswort oder Kundendaten.

|Funktion|Beobachtung|Sicherheit und Grenzen|Eigene Umsetzung|Akzeptanztest|Status|
|---|---|---|---|---|---|
|Kontakt öffnen|H3 Datensatz mit Verknüpfungen|Dokumentiert, intern unbekannt|CRM.tsx mit Kontaktformular, Aktivitäten, Deals|Anlegen und nach Neustart aufrufen|lokal geprüft|
|Pipeline|H2 Phasen und aktualisierte Summen|Dokumentiert, Phasen und EUR selbst gewählt|Karte oder Auswahlfeld, SQLite mit Centbeträgen|3.250,75 € per Auswahl und Drag auf Gewonnen, nach Neustart vorhanden|lokal geprüft|
|Chronik|H3 Suchfunktion|Dokumentiert, manuelle Einträge|Notiz, Anruf, E-Mail, Meeting pro Kontakt|Zwei Einträge anlegen und nach Text filtern|lokal geprüft|
|Wiedervorlagen|Bestehende Kontaktfunktion|Eigene Erweiterung|Fällige Kontakte und offene Deals|Fälligen Kontakt öffnen|lokal geprüft|
|Konto|A1–A3|Vorgabe|Header, Settings, Glasdialog in vier Sprachen|Passwortabweichung, Registrierung, Logout, E-Mail-Login, Standardkonto ohne Admin|lokal geprüft|
|Google|A3 und vorhandener Google-Dienst|Zweistufiges Laden nach Wahl|Vorhandene Google Identity Services mit Verifikation|Schaltfläche mit Testkonfiguration und signierte Testdaten|echter OAuth-Login offen|
|Profilbild|Nutzerwunsch|Privat, keine öffentliche Galerie|Account.tsx, avatarPhoto.ts, accounts.mjs|Foto speichern und neu laden, Löschung per Servertest|lokal geprüft|
|Berechtigung|Nutzerwunsch|Ausschließlich reserviertes Konto|Bestehende Sitzung und Adminprüfung vor jeder CRM-Operation|Nicht angemeldet, fremder Nutzer, ausgeloggte Sitzung, Versionskonflikt|lokal geprüft|

Tests mit Node 26 über `node --test scripts/live-room/*.test.mjs`, sechs bestanden. Vite-Build erfolgreich mit bestehendem Größenhinweis. Browser mit 1280 × 720, 390 × 844, 375 × 720 und 320 × 680. Prüfung per Viewport, kein physisches Mobilgerät.
Lokal mit Node ab 22.13 und installierten Paketen im Projekt sowie scripts/live-room starten. Für eine isolierte Sitzung `export LUCID_CALL_DATA_DIR=$(mktemp -d)`, `node scripts/live-room/admin.mjs`, `npm run dev`. Das generierte lokale Passwort aus Startpasswort.txt ausschließlich privat zur Anmeldung als louislucid verwenden. Das echte Google-Konto separat mit konfigurierter Client-ID und passender Origin testen.
