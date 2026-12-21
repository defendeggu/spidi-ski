# Changelog

Alle wichtigen Änderungen an Spidi Ski. Versionen nach [SemVer](https://semver.org/lang/de/).

## [0.2.1] – 2026-12-21

### Geändert
- **Realistischere Skifahrer-Figur**: Gelenk-Skelett mit menschlichen Proportionen (ca. 1,75 m), abgerundete Gliedmassen, Beine per Zwei-Knochen-IK (die Schuhe bleiben auf den Ski), Rennanzug mit weissen Seitenstreifen, Helm mit verspiegelter Brille, Handschuhe, Skischuhe mit Schnallen, Stöcke mit Teller, Ski mit Belag, Bindung und aufgebogener Schaufel. Sportlichere Grundhaltung (Knie und Hüfte gebeugt).
- **Tastatur lenkt weich**: Der Einschlag baut sich in 0,3 s auf und geht in 0,12 s zurück. Kurzes Antippen lenkt fein, Halten voll – bei Tempo rutscht man nicht mehr sofort weg.

### Behoben
- Pflug: die Skispitzen gingen auseinander statt zusammen.
- Die Arme waren nach innen abgespreizt, die Stöcke kreuzten sich vor den Beinen.

### Neu
- Entwickler-Ansicht `?figur=1`: die Figur aus der Nähe, Haltungen im Wechsel (`&p=0..5` hält eine Haltung, `&a=<Grad>` einen Blickwinkel, `&z=1` Nahaufnahme Kopf).

## [0.2.0] – 2026-12-21 · M1 Fahren auf der Testpiste

### Neu
- **Pisten-Format** nach Konzept Kap. 8 (`shared/src/trackSchema.ts`): 3D-Spline mit Breite, Querneigung, Wellen, Sprüngen (ab M2), Toren und Zwischenzeiten (ab M2), Deko-Dichte. Validierung: Piste läuft abwärts (flache Ziehwege erlaubt), Kurven weit genug für die Breite, Werte im Rahmen.
- **Pisten-Geometrie** (`shared/src/track/`): zentripetaler Catmull-Rom-Spline, alle 1 m abgetastet; Höhenabfrage für jeden Weltpunkt (Piste mit Querneigung, Wall am Rand, hügeliges Gelände mit Rauschen, Berg hinter dem Start); deterministische Platzierung von Wald und Felsen.
- **Übungshang „Seetal“**: 920 m, 176 m Höhendifferenz, breit und flach, mit Kurven und Wellen.
- **Fahrphysik** (`shared/src/skier/`): Hangabtrieb, Kantengriff mit Carven und Rutschen (Tempoverlust, Rutsch-Wert für Spray/Ton), Hocke (weniger Luftwiderstand, träger), Pflug-Bremse, Abstossen mit den Stöcken, Tiefschnee neben der Piste, Abheben über Kanten und Landung, Sicherheitsnetze (federn zurück, kosten Tempo, drehen die Ski entlang des Netzes). Startwerte aus Konzept 3.3 in `tuning.ts`: 120 km/h Hocke, 85 km/h aufrecht, Kantengriff 0,85, Lenkrate 2,2 rad/s.
- **Simulation** mit fester Rate 60 Hz, quantisierte Eingaben (Lenken, Hocke, Bremse analog), Zustands-Hash; mehrere Fahrer nebeneinander ohne Kollision.
- **3D-Darstellung**: Gelände-Mesh aus derselben Höhenfunktion, präparierte Piste mit Rillen, Pistenmarkierungen, Netze, Wald und Felsen per Instancing, Start- und Zielbogen, Starthütte, Himmel mit Sonne, Bergpanorama, Schatten (Grafik Mittel/Hoch), ACES-Tonemapping.
- **Skifahrer-Figur** (eigene Low-Poly-Figur): Haltungs-Blending aufrecht ↔ Hocke, Kurvenlage, Kanten, Pflug, Stockeinsatz, Arme in der Luft.
- **Kameras**: Verfolgerkamera (Abstand und Blickwinkel wachsen mit dem Tempo, hält Abstand zum Hang) und Helmkamera; Wechsel mit `C` / △ / Y, gespeichert.
- Steuerung mit Tastatur und Gamepad (Hocke und Bremse analog an R2/L2), Vibration bei Landung, Netz und Rutschen.
- HUD: Piste, Zeit, Fortschritt, Tempo; Meldung im Ziel. Pause-Menü mit Neustart.
- Hauptmenü: *Training* mit Pistenwahl, im Hintergrund fährt ein Bot den Übungshang hinunter. `?track=<id>` startet direkt eine Piste.
- Ton: Wind abhängig vom Tempo, Kratzen der Kanten beim Rutschen, Stockeinsatz, Landung, Netz, Zielglocken.
- **Debug-Overlay** (`?debug=1`): FPS, Zustand, Tempo, Hangneigung, Position auf der Piste, Rutschen; alle Fahrgefühl-Werte live verstellbar, als JSON kopierbar; Ideallinie; Sprung an Start, Mitte oder vor das Ziel.
- Tests: Spline und Höhenabfrage, Querneigung, Validierung, Deko, Höchsttempo aufrecht/Hocke, Bremsen, Abstossen, Carven vs. Rutschen, Lenken bei Tempo, Netze, Tiefschnee, Abheben/Landen, Determinismus mit Referenz-Hash, **Bot fährt jede Piste ohne Netzkontakt ins Ziel**, Kamera, Splitscreen-Aufteilung.

### Konzept
- Offene Entscheidungen festgehalten: realistisch-arcadig, eigene Low-Poly-Figuren, 2er-Splitscreen übereinander, Lenkfeld auf dem Handy.
- Neue Meilensteine: **M7 Releases + Windows-App** (1.1.0, wie Spidi Race) und **M8 Originalpisten** (1.2.0: Kitzbühel, Beaver Creek, Adelboden, Wengen nach offenen Geodaten, ohne Marken und Personen).

## [0.1.0] – 2026-12-21 · M0 Gerüst

### Neu
- Monorepo `shared/ client/ server/` nach dem Vorbild von Spidi Race und Spidi Run (npm-Workspaces, `tsconfig.base.json`, `.nvmrc` = Node 22).
- Client mit Vite + Three.js: ein WebGL-Renderer für Menüs und Rennen mit Scissor-Viewports (Splitscreen-fähig), Grafikstufen Auto / Hoch / Mittel / Niedrig.
- Hauptmenü mit Winterszene im Hintergrund, Steuerung, Credits; Menüs mit Gamepad und Pfeiltasten bedienbar.
- Gamepad-Erkennung aus Spidi Run übernommen (Standard-Belegung, rohe DualShock-3-, Logitech-Chillstream- und Xbox-Belegung unter Firefox/Linux) und auf Ski-Aktionen umgestellt: Lenken, Hocke und Bremsen analog (R2/L2), Abstossen, Kamera, Pause.
- Tastaturbelegung für zwei Spieler (WASD + Leertaste, Pfeile + Enter) nach Konzept 5.1.
- Server (Node, ohne Abhängigkeiten): statischer Client mit gzip, ETag, strikter CSP (ohne WebAssembly), `GET /health`.
- Docker: zweistufiges Image (Tests + Build, dann nur Node + `dist`), User `node`, read-only, keine Capabilities, 512 MB, Port 8092 (`SPIDI_SKI_PORT`).
- CI (GitHub Actions): typecheck, test, build, Docker-Build. Dependabot für npm, Actions und Docker.
