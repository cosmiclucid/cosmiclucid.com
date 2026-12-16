# Live-Raum für Gruppen

Nach der Anmeldung als Host unter /about/live#host den Gruppenanruf auswählen, den Raum öffnen und den Link über das Einladen-Symbol privat teilen. Der Link berechtigt bis zu einer Stunde zum direkten Beitritt, solange der Host im Raum bleibt. Jede Person mit dem Link kann freie Plätze belegen. Für Einzelgespräche den Gruppenmodus ausgeschaltet lassen. Der öffentliche Warteraum vermittelt keine Gäste in Gruppen.

Maximal vier Personen einschließlich Host. Je Teilnehmer laufen bis zu drei WebRTC-Verbindungen. Im Gruppenmodus fordert der Browser 640 × 360 bei maximal 24 Bildern pro Sekunde an. Der Chat sendet an alle im Gespräch verbundenen Personen. Dateien sind auf 5 MiB begrenzt. Der Browser hält bis zu 150 Nachrichten und sechs Dateianhänge im Verlauf. Beim Verlassen wird der Verlauf verworfen. Bereits heruntergeladene Kopien bleiben beim Empfänger.

## Betrieb

1. Vorhandene Installation und Datenverzeichnis zuerst prüfen. Bei bestehendem Dienst dessen Daten und Benutzer beibehalten. Das Frontend-Deployment verteilt ausschließlich statische Dateien.
2. Für eine Neuinstallation die Dateien server.mjs, accounts.mjs, admin.mjs und signaling.mjs aus scripts/live-room mit der im Projekt festgeschriebenen ws-Version unter /opt/lucid-callroom außerhalb des Webroots installieren. Node mit node:sqlite voraussetzen und den Node-Pfad in ops/lucid-callroom.service prüfen.
3. Den Dienst über systemd mit der Vorlage aktivieren. Vor Freigabe den Admin nur bei erstmaliger Einrichtung wie in LUCID-Livebetrieb.md im Datenverzeichnis des Dienstes einrichten. Startpasswort ausschließlich auf dem Server nutzen. Bestehende Konten nicht überschreiben. TURN bei Bedarf über eine nur für root lesbare /etc/lucid-callroom.env konfigurieren.
4. ops/live-room.nginx.conf in den vorhandenen HTTPS-Serverblock einbinden. Erst nach erfolgreichem nginx -t neu laden. Port 3091 bleibt lokal. WebSocket-Upgrade und Origin-Prüfung testen. Öffentliche Registrierungen vor Freigabe prüfen.
5. Mit zwei Netzen und Mobilgeräten testen. Erst danach VITE_LIVE_ROOM_ENABLED aktivieren und den Frontend-Build veröffentlichen. Bei Problemen die Variable deaktivieren und neu bauen.

Der lokale Test läuft mit node --test scripts/live-room/group.test.mjs. Er nutzt eine isolierte temporäre Datenbank.

## Konten und Google

Vor Änderungen den Dienst stoppen und das gesamte private Datenverzeichnis sichern. Im Dienstordner mit package.json und package-lock.json aus scripts/live-room die Abhängigkeiten über npm ci --omit=dev --ignore-scripts installieren. Beim Start ergänzt der Dienst accounts.sqlite um google_sub und einen eindeutigen Index. Bestehende Konten behalten ihre Namen und Passwörter. Sitzungen sind flüchtig und laufen nach acht Stunden ab. Der Host meldet sich mit louislucid und dem administrativen Passwort an.

Für den Google-Webclient als autorisierte JavaScript-Ursprünge https://louislucid.com und https://www.louislucid.com eintragen. Dieselbe öffentliche Client-ID auf dem Server als LUCID_GOOGLE_CLIENT_ID und in GitHub Actions als Variable VITE_GOOGLE_CLIENT_ID setzen. Kein Client-Secret eintragen. Ohne diese Konfiguration bleibt der Google-Login ausgeschaltet. Google wird erst auf Nutzeraktion geladen. Beim ersten Google-Login einen freien Tag wählen. Bestehende lokale Konten mit derselben E-Mail werden nicht automatisch verknüpft.

Vor öffentlichem Start Registrierung, E-Mail-Bestätigung und Passwortwiederherstellung planen. Passworteinträge mit E-Mail sind derzeit unbestätigt. Der bestehende gemeinsame Schutz von zwölf Authentifizierungsversuchen pro Minute gilt dienstweit. Vor größerem Betrieb getrennte Limits einrichten. Keine Zugangsdaten protokollieren.
