# Review und offene Punkte (Stand 0.5.0, nach M4)

Durchgesehen am 2026-12-22: Architektur, Sicherheit, Funktionen und Grafik. „Gemessen“ heisst: mit einem
Skript oder Screenshot nachgewiesen. „Gelesen“ heisst: aus dem Code geschlossen, nicht ausgelöst.
Erledigte Punkte abhaken und in den CHANGELOG übernehmen.

## Kurzfassung

| Bereich | Urteil | Wichtigster Punkt |
| --- | --- | --- |
| Architektur | gut | Simulation sauber getrennt und numerisch robust; `game.ts` aufgeteilt (0.6.0) |
| Sicherheit | ein ernster Fehler | Server liess sich von aussen zum Absturz bringen (S1, behoben in 0.5.1) |
| Funktionen | Kern steht, Lücken | Rennen ohne Zieleinlauf endete nie (F1, behoben in 0.5.1) |
| Grafik | mit 0.5.2 überarbeitet | Freigabe und FPS auf echter Grafikkarte offen |

## 0.5.1 – Fehler beheben ✅

Erledigt mit Version 0.5.1. Speicher (A1) nachgemessen: GPU-Puffer nach zwei Pistenwechseln vorher 704 → 761, jetzt 647 → 647.

- [x] **S1 Server-Absturz durch abgebrochene Downloads** (gemessen). `server/src/app.ts` leitet Dateien mit
  `pipe()` weiter. Bricht der Browser ab, bleibt die Datei offen: 200 Abbrüche = 200 offene Dateien. Ist das
  Limit erreicht (Container: 1024), beendet ein unbehandelter Fehler (`EMFILE`) den Prozess. Docker startet neu,
  laufende M5-Rennen wären weg. Lösung: `stream.pipeline()` mit Fehlerbehandlung, Test mit Abbrüchen.
- [x] **F1 Rennen ohne Ende** (gemessen in der Simulation: ohne Eingaben auch nach 10 Minuten nicht fertig).
  Im Splitscreen warten alle auf den letzten Fahrer, es gibt weder Zeitlimit noch Aufgabe. Lösung: DNF nach
  Zeitlimit ab dem ersten Zieleinlauf, in `shared/` mit Test. M5 braucht dasselbe für Verbindungsabbrüche.
- [x] **F2 Bestzeiten mit verstelltem Tuning** (gelesen). Mit `?debug=1` gefahrene Zeiten zählen als Bestzeit,
  auch mit verstellten Reglern oder nach Teleport. Lösung: im Debug-Modus nicht speichern.
- [x] **F3 Kein Ton-Schalter** (gelesen). `audio.muted` existiert, aber nichts setzt es. Lösung: Lautstärke und
  Stumm im Menü und in der Pause.
- [x] **F4 Keine Pause beim Tab-Wechsel** (gelesen). Das Bild steht, Wind und Publikum laufen weiter.
- [x] **F5 Schatten im Übersichtsfeld** (gelesen). Bei 3 Spielern folgt der Schatten im vierten Feld Spieler 1
  statt dem Führenden. Beim Start verdeckt zudem das START-Banner die Sicht.
- [x] **F6 Stürze nach dem Ziel** zählen im Ergebnis mit (gelesen).
- [x] **S2 Fehlende Dateien unter `/assets/`** liefern die Startseite mit Status 200 statt 404 (gemessen). Nach
  einem Update lädt ein alter Tab so HTML statt JavaScript.
- [x] **G0 „Weiche Schatten“ auf Hoch gibt es nicht mehr** (gemessen). Three.js 0.187 meldet, dass
  `PCFSoftShadowMap` entfernt ist und nimmt normale Schatten. Code und Menütext anpassen.
- [x] **A1 Aufräumen** (gelesen). `InstancedMesh` und die Schattenkarte werden beim Verlassen einer Piste nicht
  freigegeben. Speicherverlauf über mehrere Rennen messen, dann `dispose()` ergänzen.

## 0.5.2 – Bildqualität

Umgesetzt mit Version 0.5.2, **Freigabe durch Adrian offen**. Vergleich mit 0.5.0: [vergleich-0.5.2.jpg](vergleich-0.5.2.jpg).

- [x] **G1 Graue Wand unter den Bergen** (gemessen, auf allen drei Pisten). Unter der Schneegrenze ist das
  Panorama eine einfarbige Fläche und füllt bis zu einem Drittel des Bildes. Lösung: Berge mit echtem Relief
  und Licht, der Fuss verschwindet im Talnebel, Himmel, Nebel und Horizont in einer Farbe.
- [x] **G2 Tore kaum sichtbar** (gemessen). 35 m vor dem Tor ist ein Torflag rund 8 Pixel breit (Bild 960 px),
  das Rennen besteht aber aus Toren. Lösung: grössere Torflaggen, Farbe auf dem Schnee, nächstes Tor
  hervorgehoben, Richtungshinweis im HUD. Betrifft auch die Spielbarkeit, darum fast so wichtig wie G1.
- [x] **G3 Harte weisse Kante** am Rand des Geländes, vor allem am Gletscherblick (gemessen).
- [x] **G4 Schnee ohne Struktur** (gemessen). Rillen, Steilheit und Wellen sind kaum zu sehen, dadurch fehlt das
  Tempogefühl. Lösung: tieferer Sonnenstand, stärkere Rillen, farbige Schatten.
- [x] **G5 Pulverwolke verdeckt die Figur** (gemessen). Feinere Körner, die hinter dem Fahrer bleiben.
- [x] **G6 Figur wirkt wie eine Gliederpuppe** (gemessen). Startnummer, zweite Farbe, Brille, tiefere Grundhaltung.
- [x] **Ursache von G4 gefunden**: Die gewalzte Piste war seit M1 unsichtbar, weil ihre Dreiecke nach unten zeigten.
  Ein Test prüft das jetzt auf allen Pisten.
- [ ] **Rechenlast** (gemessen mit Software-Rendering, 640×360, ein Fahrer): Niedrig 101 → 140 ms, Mittel 320 → 628 ms
  pro Bild. Auf einer echten Grafikkarte ist das Verhältnis ein anderes, darum dort FPS prüfen, vor allem im Splitscreen.
- [ ] **G7 Bloom** nochmals prüfen. Im CHANGELOG stand der Himmel als Ursache für den Grauschleier. Das war eine
  Vermutung, nachgewiesen ist nur, dass der Schleier ohne Bloom-Durchgang verschwindet. In 0.5.2 nicht geprüft: Der
  Himmel ist neu, und jeder Zusatzdurchgang kostet im Splitscreen viermal. Erst nach der FPS-Messung sinnvoll.
- [x] **G8 README-Bilder** erneuern: Das Menübild stammt noch aus v0.1.0, der Splitscreen aus v0.4.0.

Abnahme: feste Kamerapunkte auf jeder Piste, Vorher-Nachher-Bilder im PR, Freigabe durch Adrian auf echter Grafikkarte.

## Architektur

**Bewährt**
- `shared/` ohne DOM und Three.js, eine Höhenfunktion für Physik, Server und Bild.
- **Die Simulation ist numerisch robust** (gemessen). Mit künstlichen Rundungsfehlern in `sin`, `cos`, `atan2` und
  `hypot`, wie sie zwischen Browsern vorkommen, bleibt der Hash auf allen Pisten gleich, die Zeit weicht um
  weniger als 0,000001 ms ab. In Firefox 159 und Chromium 161 nachgemessen (2026-12-23): gleiche Hashes auf allen 9 Kursen. Safari ist offen.
- **Sie ist schnell** (gemessen). Eine ganze Abfahrt rechnet in 16 bis 76 ms.

**Vor M5**
- [x] `game.ts` aufteilen: Simulationsschritt, Darstellung pro Fahrer, Rennablauf. Fremde Fahrer aus dem Netz
  brauchen einen zweiten Datenweg.
- [x] **Schiedsrichter-Modell entscheiden** (0.6.0: Server rechnet nach). Das Konzept lässt Clients Positionen melden und prüft sie auf
  Plausibilität. Weil die Simulation so schnell und robust ist, kann der Server die **Eingaben** selbst
  nachrechnen. Das ist sicherer, spart die Plausibilitätsregeln und nimmt die Replay-Prüfung von M6 vorweg.

## Sicherheit

In Ordnung: Escaping in `html.ts`, CSP ohne fremde Skripte, Schutz vor Pfad-Tricks, gehärteter Container
(read-only, ohne Capabilities, User `node`), `npm audit` ohne Befund. Dependabot-Warnungen sind auf GitHub
ausgeschaltet (Einstellung im Repo).

Für M5 und M6 als Abnahmekriterium:
- [x] WebSocket: Origin-Prüfung, maximale Nachrichtengrösse, Nachrichten pro Sekunde, maximale Räume und
  Verbindungen pro IP, Timeout. Jede Nachricht über `protocol.ts` geprüft, mit Tests für kaputte Eingaben.
- [x] Ein Fehler in einem Raum darf den Prozess nicht beenden.
- [x] Replays: Länge begrenzen, immer mit `DEFAULT_TUNING` nachrechnen, Prüfungen pro IP begrenzen.
- [x] Kein Internet-Betrieb (entschieden am 2026-12-26): Der Server weist Adressen ausserhalb des Heimnetzes ab (1.13.0).

## Abweichungen vom Konzept

| Punkt | Konzept | Stand 0.5.0 | Nächster Schritt |
| --- | --- | --- | --- |
| Windschatten | Kap. 3.2 | erledigt in 0.6.0 | – |
| Kinder-Hilfsmodus | Kap. 1 und 3.3 | erledigt in 0.6.0, Schalter in der Lobby | – |
| Baum-Kollision | Kap. 3.2 | nicht nötig, die Netze halten vorher auf | Konzept so belassen oder Lücken in den Netzen |
| Riesenslalom, Super-G | Kap. 3.1 | erledigt in 1.0.0 | – |
| Weltcup im Netzwerk | Kap. 6.1 | Weltcup gibt es nur an einem Gerät | bei Bedarf |
| Bäume mit LOD | Kap. 7.4 | Blöcke, keine Billboards | erst nach FPS-Messung |
| Bloom | Kap. 9 | Vignette | G7 |
| CC0-Assets | Kap. 9 | alles prozedural | offen lassen |

## Selbst prüfen (hier nicht möglich)

Die Entwicklungsumgebung hat keine Grafikkarte und keine Gamepads.

- [ ] 60 FPS auf dem Laptop mit 4 Spielern (Mittel), 30 FPS auf dem Handy (Abnahme M3).
- [ ] 4 Gamepads gleichzeitig, PlayStation und Xbox (Abnahme M3).
- [ ] Fahrgefühl der zwei neuen Pisten, Lautstärke und Klang (Abnahme M4).
- [ ] Neigungssteuerung auf iPhone und Android über HTTPS.
- [ ] Netzwerk-Rennen mit 2 echten Geräten × 2 Spielern im LAN (Abnahme M5). Geprüft sind bisher zwei Browser-Fenster auf einem Rechner.
- [ ] Rangliste in Safari (iPhone, iPad oder Mac): Ein Rennen fahren, die Zeit muss einen Rang bekommen (Abnahme M6).
- [x] Stimmung im Ziel und Musik (Abnahme M8), freigegeben am 2026-12-26.
- [ ] Bildzeit von Tribüne und Fahnen auf „Mittel“, höchstens 10 % (Abnahme M8). Mit Software-Rendering gemessen: 9 bis 11 %, mit starker Streuung, also an der Grenze. Mit der runden Tribüne (1.3.0) sind es dort rund 22 %, also über der Grenze. Auf einer echten Grafikkarte nachmessen; wenn nötig, auf „Mittel“ weniger Zuschauer.
- [ ] Fahrgefühl: Startrampe und Abstossen, Sturzgrenzen an Toren und Netzen, Stärke der Computergegner.
- [ ] Originalpisten (Abnahme M9): Fahrgefühl der vier Strecken, Bildrate und Ladezeit, vor allem am Lauberhorn.
- [x] Klang im Zielstadion und des Helikopters (Abnahme M10), freigegeben am 2026-12-26. Der Jubel war in 1.4.0 zu leise und liegt seit 1.4.1 bei der Einfahrt rund 16 dB statt 8 dB über dem Fahrtwind (gemessen).
- [ ] Lauberhorn: Fahrgefühl über die Brücke und durch die Unterführung, Bildrate auf „Mittel“ (Abnahme M10).
- [x] Streif: Strecke und Klang der echten Kuhglocken (Abnahme M11).
- [ ] Streif: Bildrate auf „Mittel“.
- [x] Jubel im Ziel (Abnahme M12).
- [ ] Bildrate mit Gämsen und Steinböcken (Abnahme M12).
- [ ] Chuenisbärgli fahren, vor allem Giisbrunni und Zielhang; ruhigere Tiere ansehen; Bild auf dem iPhone nach dem Drehen (Abnahme M13).
- [ ] Zwei Gamepads (PS3 und Logitech) über mehrere Rennen: Beim Test am 2026-12-25 nahmen sie im zweiten Rennen keine Befehle mehr an. Seit 1.8.0 behält jedes Gamepad seinen Platz, geprüft mit simulierten Gamepads.
- [ ] Funpark: Fahrgefühl der Tricks, Höhe der Schanzen, Punkte für die Medaillen (Abnahme M14). Regler unter `?debug=1`.
- [ ] Funpark gegen Computergegner (Abnahme M21): Passt die Stärke der drei Stufen, stehen sie im Weg? Dazu ein Lauf mit zwei Geräten im LAN. Geprüft sind zwei Browser-Fenster auf einem Rechner.
- [ ] 3 Spieler im Splitscreen mit Computergegnern: Das Bild blieb bis 1.14.0 stehen, behoben in 1.15.0.
- [ ] Beaver Creek fahren, vor allem Talon, Golden Eagle und Red Tail (Abnahme M15).
- [ ] Ghost «eigene Bestzeit»: Nach einer Fahrt ins Ziel fährt er im nächsten Rennen mit (Fehler vom 2026-12-26, behoben in 1.8.1).
- [ ] Android-App auf einem eigenen Handy oder Tablet: Touch, Neigen, Gamepad, Ton, Bildrate, Verbindung zum eigenen Server (Abnahme M16). Start und Bedienung prüft GitHub Actions im Emulator.
- [ ] Update-Knopf auf dem eigenen Windows und mit Docker (Abnahme M16). Geht erst ab der Version nach 1.10.0, weil 1.10.0 die erste mit dem Knopf ist.
- [ ] Siegerehrung ansehen: Ablauf, Länge und Bildrate auf Laptop und Handy, nach Einzelrennen, Splitscreen, Weltcup und Netzwerk (Abnahme M17). Zum Ansehen ohne Rennen: `?debug=1&race=uebungshang`, Knopf «Siegerehrung».
- [x] Nebel und Nachtrennen (Abnahme M18), freigegeben am 2026-12-26.
- [ ] Schneefall (Abnahme M18): genug Flocken? Bildrate bei Wetter und Nacht auf Laptop und Handy; mit Software-Rendering gemessen 5 bis 8 % mehr Bildzeit.
- [ ] Murmeli, Lotti und Flöckli im Ziel (Abnahme M20): Platz, Grösse und Jubel. Unter `?debug=1` zeigt die Zeile «Fans» die Stimmung.
- [ ] Neuer Rettungshelikopter (Abnahme M22): Aussehen am Pistenrand und im Film nach drei Stürzen, Bildrate auf Laptop und Handy.
- [x] Davoser Schlitten (Abnahme M23), freigegeben am 2026-12-29.
- [x] Drei Stürze im Splitscreen (Abnahme M23), geprüft am 2026-12-30.
- [ ] Drei Stürze mit zwei Geräten im LAN (Abnahme M23).
- [ ] Anspruchsvollere Rennen (Abnahme M24): Tempo, Lenken in der Hocke, neue Tore, Brüggli und Ziel-S am Lauberhorn, Stärke der Gegner. Regler unter `?debug=1`.
- [ ] Bildrate und Bild mit Three.js 0.188 auf einer echten Grafikkarte, vor allem im Splitscreen.
- [ ] Zusammenstösse: Fühlt sich die Grenze zwischen Abprallen und Sturz richtig an? Regler unter `?debug=1`.
- [ ] Wahl der Steuerung in der Lobby mit echten Gamepads, auch Aus- und Einstecken. Geprüft ist sie mit simulierten.
- [ ] Windows-App auf Windows 11 installieren, mit Gamepad und Splitscreen fahren (Abnahme M7). Installation und Start prüft GitHub Actions auf Windows Server.
