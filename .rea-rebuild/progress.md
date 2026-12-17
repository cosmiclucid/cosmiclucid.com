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

## Entwickler-Webinar · Ausbau am 17.12.2026
Gewählt wurde das eigene CRM auf dem VPS. Es besteht keine Verbindung zu HubSpot, AWS oder Vercel. Die reale Website-Benachrichtigung wurde im lokalen Test durch ein isoliertes Ziel ersetzt.

|Funktion|Beobachtung|Sicherheit und Grenzen|Eigene Umsetzung|Akzeptanztest|Status|
|---|---|---|---|---|---|
|Kontaktakte|V1, Stammdaten und zugehörige Karten|Inhalt der mittleren Karte ist eigene Wahl|CRM.tsx, Daten, Aktivitäten, Deals, Aufgaben|Anruf speichern, wieder öffnen, Aufgabe abhaken|lokal geprüft|
|Listen|V5, Kopfzeile und Seitennavigation|Filter und Spalten gelten für die aktuelle Ansicht|ContactTable.tsx, mobile Karten, 25 Einträge pro Seite|Suche und Wiederöffnen im Browser, Filter und Pagination mit Testdaten|lokal geprüft|
|Eingang|V3, Kontakterfassung|Bewusste Übernahme vor Änderung privater Daten|ContactForm.tsx, CRMInbox.tsx, cms.mjs, SQLite|Neue E-Mail und bekannte Adresse, Aufgabe und Chronik, kein Überschreiben|lokal geprüft|
|Übernahme|V4 und V5, Änderung der Zuständigkeit|Ein einzelner Admin, keine Teamverteilung oder automatisch verschickten Antworten|Transaktion mit E-Mail-Abgleich und einmaligem Verbrauch|Parallele bzw. wiederholte Übernahme erhält 409, Fehler beim Einfügen einer Aufgabe rollt alles zurück|lokal geprüft mit aufeinanderfolgenden Anfragen|
|Aufgaben|Eigene Erweiterung|Nur im privaten CRM|CRMTasks.tsx und tasks-Tabelle|Status speichern, wieder öffnen, Revisions- und Löschschutz|lokal geprüft|
|Übersicht und Firmen|Eigene Erweiterung zu H3 und V5|Firmen werden anhand des Namens gruppiert|CRMOverview.tsx, offene Werte und nächste Schritte|Summen mit Beispieldaten, Ansichten bei 320 Pixel|lokal geprüft|
|Externe App-Einstellungen und Betriebsprotokolle|V2 und V6|Kein externer Dienst beauftragt|Ausgelassen|–|außerhalb des Umfangs|

Prüfung mit isolierten Beispieldaten über Vite und die echte lokale API. 11 Tests mit Node 26 bestanden. TypeScript für die geänderten Einstiege, Stylelint und Vite-Build erfolgreich. Die Warnung zum bestehenden großen 3D-Paket bleibt. Browserfenster mit 1280, 1080, 390 und 320 Pixeln. Kein physisches Smartphone. Datenschutztexte um die technische Verarbeitung des Kontaktformulars ergänzt.

Der öffentliche Eingang nimmt ausschließlich POST-Anfragen unter /live-room/cms/inquiry entgegen. Der Server bestätigt eine identische offene Anfrage erneut ohne Duplikat. Bei 250 offenen Nachrichten ist die Warteschlange voll. Das Limit von 20 Versuchen je Socket-Adresse in 60 Sekunden gilt hinter einem gemeinsamen Proxy unter Umständen für alle Nutzer zusammen. Der bisherige Benachrichtigungsweg funktioniert unabhängig vom CRM. Bei erfolgreicher Zustellung über einen der Wege gilt das Formular als zugestellt. Kein nachträglicher Import früherer Formulare.
