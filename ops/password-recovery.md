# LUCIDVERSE Passwortverwaltung

Der Kontodienst liest die SMTP-Konfiguration aus /etc/lucid-callroom.env.
Die Datei bleibt ausschließlich auf dem Server, lesbar für root (0600).
Benötigt werden LUCID_SMTP_HOST, LUCID_SMTP_USER, LUCID_SMTP_PASSWORD und
LUCID_SMTP_PORT (465 für TLS oder 587 mit verpflichtendem STARTTLS).
LUCID_SMTP_FROM ist die freigegebene Absenderadresse, falls der Benutzername
keine Mailadresse ist. Keine VITE-Variablen für diese Werte verwenden.

Vor dem Rollout Kontodaten sichern und laufende Anrufe ausschließen.
Im Dienstverzeichnis die Abhängigkeiten über npm ci --omit=dev --ignore-scripts
installieren. Zuerst Kontodienst aktualisieren und neu starten, dann Frontend
aktivieren. Der Neustart beendet Sitzungen und verwirft offene Codes.

Mit einem eigenen Testkonto Zustellung, Ablauf, erneute Anmeldung, Ablehnung
des alten Passworts und der alten Sitzung prüfen. Keine Codes protokollieren.
Ohne SMTP bleibt der Passwortwechsel mit aktuellem Passwort verfügbar.
