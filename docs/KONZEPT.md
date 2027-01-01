# Spidi Ski ⛷️ – Konzept

> Ein Ski-Abfahrtsrennen im Browser, im gleichen Stil und mit der gleichen Technik wie [Spidi Race](https://github.com/defendeggu/spidi-race) und [Spidi Run](https://github.com/defendeggu/spidi-run): Three.js, TypeScript, Vite, Node/ws, Docker, Splitscreen für 1, 2 oder 4 Spieler, Netzwerk-Modus, permanente Rangliste.
> Steuerung per Tastatur, Gamepad (PlayStation & Xbox) und Touchscreen.
>
> Dieses Dokument ist die Vorlage für die Umsetzung mit **Claude Code**. Es beschreibt das Was und das Warum, setzt Leitplanken für die Technik und teilt die Arbeit in Meilensteine mit Abnahmekriterien.

---

## Inhalt

1. [1. Vision und Leitlinien](#1-vision-und-leitlinien)
2. [2. Übernahme aus Spidi Race / Spidi Run](#2-übernahme-aus-spidi-race--spidi-run)
3. [3. Gameplay](#3-gameplay)
4. [4. Pisten](#4-pisten)
5. [5. Steuerung](#5-steuerung)
6. [6. Spielmodi, Netzwerk und Rangliste](#6-spielmodi-netzwerk-und-rangliste)
7. [7. Technik und Architektur](#7-technik-und-architektur)
8. [8. Pisten-Format](#8-pisten-format)
9. [9. Grafik und Assets](#9-grafik-und-assets)
10. [10. Tests und Qualität](#10-tests-und-qualität)
11. [11. Docker und Betrieb](#11-docker-und-betrieb)
12. [12. Meilensteine](#12-meilensteine)
13. [13. CLAUDE.md für das neue Repo](#13-claudemd-für-das-neue-repo)
14. [14. Offene Entscheidungen](#14-offene-entscheidungen)

---

## 1. Vision und Leitlinien

- **Sofort Spass**: Nach 10 Sekunden auf der Piste. Lenken und Hocke reichen zum Mitfahren, Carving und Sprünge machen schnell.
- **Couch-Rennen**: Bis zu 4 Spieler an einem Bildschirm (Splitscreen), zusätzlich mehrere Geräte im LAN gegeneinander.
- **Familientauglich**: Kein Gewalt-Element, Stürze sind lustig statt frustrierend (Schneewolke, kurzer Neustart). Hilfsmodus für Kinder (Auto-Lenkhilfe zur Ideallinie, kein Sturz).
- **Moderne Grafik, flüssig**: 60 FPS auf dem Laptop mit 4 Spielern (Grafik Mittel), 30 FPS auf dem Handy.
- **Arcade statt Simulation**: Glaubwürdige Ski-Physik, aber auf Fahrgefühl getunt, nicht auf Realismus.

---

## 2. Übernahme aus Spidi Race / Spidi Run

Spidi Ski wird ein **eigenes Repo** (`defendeggu/spidi-ski`) mit derselben Struktur. Bewährte Module werden **kopiert und angepasst**, nicht als Abhängigkeit eingebunden.

| Aus Spidi Race / Run | Übernahme | Anpassung |
| --- | --- | --- |
| Monorepo `shared/ client/ server/`, `tsconfig.base.json`, `.nvmrc`, npm-Skripte | 1:1 | Namen |
| Gamepad-Erkennung inkl. PS3/DsHidMini, Logitech, Firefox-Rohbelegung | 1:1 | Aktionen Lenken, Hocke, Abstossen, Sprung/Trick |
| Touch-Steuerung, Vollbild, Grafikstufen, `prefs` | 1:1 | Neigungssteuerung zusätzlich |
| `html.ts`, Menüs, Widgets, Splitscreen per Scissor-Viewports | 1:1 | 4er-Layout, Lobby-Beitritt pro Gerät |
| Server: `app.ts` (HTTP, Statik, CSP, Health), WebSocket mit Origin-Prüfung, Lobby/Host-Logik | übernehmen | Raumlogik für Ski-Rennen |
| Rangliste `leaderboard.ts`, Rate-Limit pro IP, Replay-Prüfung | übernehmen | Zeiten pro Piste und Disziplin |
| Ghost/Replay (`replay.ts`) | übernehmen | Ghost-Fahrer im Einzelspieler |
| `scripts/fetch-assets.mjs`, `CREDITS.md`, Fallback auf prozedurale Grafik | übernehmen | Winter-Assets |
| WebAudio-Synth-Sounds, Docker (zweistufig, read-only, User `node`, 512 MB), CI | 1:1 | Port 8092 |

---

## 3. Gameplay

### 3.1 Disziplinen

| Disziplin | Beschreibung | Meilenstein |
| --- | --- | --- |
| **Abfahrt** | Lange, schnelle Piste mit Kurven, Wellen, Sprüngen. Wenige, breite Richtungstore. | M1–M3 |
| **Riesenslalom** | Tore rot/blau im Wechsel. Verpasstes Tor = +3 s (Arcade) oder Disqualifikation (Profi). | M5 |
| **Super-G** | Mischung, schnelle Tore, grössere Abstände. | M5 |
| **Funpark** | Schanzen, Rails, Tricks für Punkte statt Zeit, auch gegen den Computer und im Netzwerk. | M14, M21 |

### 3.2 Fahrphysik (Arcade)

Eigene Physik, **kein Physik-Engine-Zwang**: Der Fahrer ist ein Punkt mit Ausrichtung auf einem Höhenfeld.

- **Hangabtrieb**: Schwerkraftanteil entlang der Hangneigung.
- **Kantengriff (Carving)**: Ski-Richtung und Bewegungsrichtung werden über einen Griffwert angeglichen. Starkes Lenken bei hohem Tempo → Rutschen (Driften) mit Tempoverlust und Schneespray.
- **Hocke**: weniger Luftwiderstand, schneller, aber sie hält keine engen Kurven und Tore (seit M24).
- **Bremsen/Schwingen**: Pflug/Querstellen, starker Tempoverlust.
- **Abstossen**: Am Start und auf flachen Stücken mit Stockeinsatz-Taste beschleunigen.
- **Sprünge**: Abheben, wenn die Gelände-Krümmung den Fahrer „abwirft“ und daraus ein echter Sprung wird; kleine Wellen schlucken die Beine (seit 1.16.1). Sprungtaste kurz vor Kante = höher (Pre-Jump). Landung schräg → Tempoverlust oder Sturz.
- **Sturz**: Bei zu harter/schräger Landung, beim Einfädeln an einer Torstange oder im Netz (ab 6 m/s quer dazu). Eine Stange nur mit der Schulter streifen kostet Tempo. Ragdoll-artige Rolle (einfach, gescriptet), nach 1,5 s Neustart auf der Piste, Zeit läuft weiter.
- **Windschatten**: Hinter einem Gegner leicht schneller (fördert enge Rennen).

### 3.3 Spielgefühl – Startwerte

Alle Werte in `shared/src/skier/tuning.ts`, im Debug-Overlay (`?debug=1`) live verstellbar.

| Wert | Startwert |
| --- | --- |
| Höchsttempo Hocke | ca. 150 km/h auf 25° (bis 1.17.0: 120) |
| Höchsttempo aufrecht | ca. 103 km/h auf 25° (bis 1.17.0: 85) |
| Kantengriff | 0,85 (0 = Eis, 1 = Schiene) |
| Lenkrate | 2,2 rad/s, sinkt mit Tempo |
| Sturzgrenze Landewinkel | 35° |
| Pre-Jump-Fenster | 150 ms |
| Hilfsmodus Lenkhilfe | 40 % zur Ideallinie |

### 3.4 Hindernisse und Elemente

- Richtungs- und Slalomtore (Stangen mit Kollision: Einfädeln = Sturz)
- Sicherheitsnetze am Rand (federn bei wenig Tempo zurück, sonst Sturz)
- Bäume, Felsen, Schneekanonen, Pistenfahrzeuge (Sturz bei Kontakt)
- Schanzen, Wellen, Steilhänge, Ziehwege
- Optional: Booster-Felder (nur Arcade-Modus), Abkürzungen durch den Wald

---

## 4. Pisten

### 4.1 Aufbau

Eine Piste ist ein **3D-Spline (Mittellinie)** mit Breite, Querneigung und Elementen. Daraus entstehen:

1. **Pistenoberfläche** als Mesh entlang des Splines (präpariert, Rillen-Textur)
2. **Umgebungsgelände** als Höhenfeld (Tiefschnee, Hügel, Wald), sanft an die Piste angeblendet
3. **Deko** per Instancing: Bäume, Felsen, Netze, Zuschauer, Lift-Masten, Zielraum

### 4.2 Pistenliste (Start)

| Piste | Charakter |
| --- | --- |
| Übungshang „Seetal“ | kurz, breit, flach – für Kinder und zum Lernen |
| „Lauberhorn-Stil“ | lang, Sprünge, enge Kurve, Ziel-S |
| „Gletscherblick“ | steil, schmal, hohe Tempi |
| Nachtrennen | Flutlicht, Fackeln |

Fantasienamen für die eigenen Pisten. Ab M9 zusätzlich **echte Weltcup-Strecken** nach offenen Geodaten (siehe M9) – Orts- und Pistennamen ja, aber keine Veranstaltungsnamen, Marken, Logos, Sponsoren oder echten Personen.

### 4.3 Prozedurale Pisten (Ausbau)

Pistengenerator aus Seed + Schwierigkeit. Seed teilen = gleiche Piste für alle (auch Rangliste pro Seed-Woche: „Piste der Woche“).

---

## 5. Steuerung

### 5.1 Tastatur

| Aktion | Spieler 1 | Spieler 2 |
| --- | --- | --- |
| Lenken | ← / → | A / D |
| Hocke | ↑ | W |
| Bremsen | ↓ | S |
| Abstossen / Sprung | Enter / rechte Strg | Leertaste |
| Kamera | Shift rechts | C |
| Pause | Esc | Esc |

Wer allein fährt, kann beide Tastensätze benutzen. Mehr als 2 Spieler auf einer Tastatur sind nicht vorgesehen; Spieler 3 und 4 brauchen Gamepads.

### 5.2 Gamepad

| Aktion | Belegung |
| --- | --- |
| Lenken | linker Stick (analog, mit Totzone) |
| Hocke | R2 / RT (analog: stärker = tiefer) |
| Bremsen | L2 / LT |
| Abstossen / Sprung | A / ✕ |
| Trick (Funpark) | rechter Stick, oder lenken und Hocke / Bremse in der Luft |
| Kamera wechseln | Y / △ |
| Pause | Start / Options |

Vibration bei Landung, Drift und Sturz (`vibrationActuator`, falls vorhanden).

### 5.3 Touch

- **Neigungssteuerung** (DeviceOrientation, Erlaubnis-Dialog auf iOS) **oder** virtuelles Lenkfeld links
- Buttons rechts: Hocke (halten), Bremsen, Sprung
- Im Splitscreen auf Tablet: zwei Lenkfelder (links/rechts), je Hälfte ein Spieler

### 5.4 Lobby und Gerätezuweisung

- Bildschirm „Drücke ✕ / A / Enter / Leertaste / tippe zum Beitreten“
- Jedes Eingabegerät, das drückt, bekommt den nächsten freien Slot (Farbe + Name + Figur)
- Spieler können mit Kreis/B wieder austreten
- Seit 1.3.0 wählt jeder Spieler seine Steuerung in der Lobby (Pfeiltasten, WASD, Gamepad, Touch). Ein vergebenes Gerät wird getauscht
- Splitscreen-Layout passt sich automatisch an: 1 = Vollbild, 2 = horizontal oder vertikal (Einstellung), 3–4 = 2×2 (bei 3 Spielern zeigt das vierte Feld Karte und Rangliste)

### 5.5 Kamera

- Verfolgerkamera hinter dem Fahrer, Abstand und FOV wachsen mit dem Tempo (Speed-Gefühl)
- Alternativ: Helmkamera (Ego-Sicht)
- Sanftes Nachführen in Kurven, keine Kollision mit Bäumen (Kamera wird nach oben gezogen)

---

## 6. Spielmodi, Netzwerk und Rangliste

### 6.1 Modi

| Modus | Beschreibung |
| --- | --- |
| **Einzelrennen** | 1 Spieler, mit einem Knopf aus dem Hauptmenü, gegen bis zu 3 Computergegner (leicht, mittel, stark), optional gegen eigenen Ghost oder Bestzeit-Ghost der Rangliste |
| **Splitscreen-Rennen** | 2–4 Spieler gleichzeitig am selben Gerät |
| **Netzwerk-Rennen** | mehrere Geräte, pro Gerät 1–2 Spieler (Splitscreen + Netz kombinierbar), bis 8 Fahrer |
| **Weltcup** | mehrere Pisten nacheinander, Punkte wie im Weltcup (100, 80, 60 …) |
| **Training** | freie Fahrt, Rücksetzpunkte, Ideallinie einblendbar |

Seit 1.3.0 **kollidieren** Fahrer miteinander: leichtes Berühren = leichtes Abprallen, harter Aufprall = beide stürzen, danach kurzer Schutz. Fahrer mit Hilfe stürzen nicht, Ghosts sind durchlässig. Im Netzwerk entscheidet der Server. Fahrer nahe an der Kamera werden halbtransparent.

### 6.2 Netzwerk (wie Spidi Race)

- Lobby, erster ist Host, „Bereit ✔“, Host wählt Piste/Disziplin und startet
- **Gemeinsamer Startzeitpunkt**: Server sendet Startzeit in Server-Zeit, Clients gleichen Uhr per Ping-Pong ab (NTP-artig) → Countdown startet überall gleich
- Jeder Client simuliert seine eigenen Fahrer und sendet 30× pro Sekunde deren Eingaben
- Fremde Fahrer werden mit ca. 110 ms Verzögerung interpoliert
- **Server ist Schiedsrichter** für Tore, Zieleinlauf und Zeiten: Er rechnet die Eingaben mit der gleichen Simulation nach und verteilt die Positionen. Weicht ein Client ab (z. B. Windschatten, den es nicht gab), bekommt er eine Korrektur
- Räume mit vierstelligem Code, damit mehrere Gruppen gleichzeitig spielen können
- Verbindungsabbruch: Fahrer wird als DNF gewertet, Rennen läuft weiter
- Live-Rangliste während des Rennens (Zwischenzeiten an Messpunkten)

### 6.3 Rangliste

- Bestzeiten pro Piste und Disziplin, Top 50, permanent in `data/leaderboard.json`
- Eintrag nur mit Replay (Eingabefolge), das der Server nachsimuliert (`replayVerify.ts`, deterministische Simulation aus `shared/`)
- Ghost der Bestzeit ladbar
- Weiteste Sprünge pro Piste in einer eigenen Liste (`data/jumps.json`), die Weite ermittelt der Server aus dem Replay
- Beste Läufe im Funpark nach Punkten in `data/park.json` (seit M21)
- Rate-Limit pro IP, Namensfilter

### 6.4 Profile

- Mehrere Spielerprofile (z. B. für die Kinder): Name, Farbe, Figur, Ausrüstung
- Lokal im Browser + optional auf dem Server (`data/profiles.json`)
- Freischaltbares: Anzüge, Helme, Ski-Farben (für Medaillen), keine Käufe

---

## 7. Technik und Architektur

### 7.1 Stack

| Bereich | Wahl | Begründung |
| --- | --- | --- |
| Sprache | TypeScript (strict) | wie Spidi Race |
| Rendering | Three.js (WebGL2), WebGPU optional später | wie Spidi Race, glTF, Instancing, Post-Processing |
| Build | Vite | wie Spidi Race |
| Physik | **eigene Arcade-Ski-Physik** in `shared/` | Höhenfeld + Spline genügen; deterministisch, einfach für Replays und Server-Prüfung. Kein Rapier nötig (keine WASM-CSP-Ausnahme) |
| Server | Node 22 + `ws` | wie Spidi Race |
| Tests | Vitest | wie Spidi Race |
| Audio | WebAudio (Wind tempoabhängig, Kantenkratzen, Landung, Zuschauer, Glocken im Ziel) | synthetisch + CC0-Samples |

### 7.2 Ordnerstruktur

```
spidi-ski/
├─ shared/src/
│  ├─ sim/            step(state, inputs, dt) – fest 60 Hz, ohne DOM
│  ├─ skier/          Fahrphysik, Zustände (fahren, Hocke, Luft, Sturz), tuning.ts
│  ├─ track/          Spline, Querschnitt, Höhenabfrage, Tore, Messpunkte
│  ├─ tracks/         Pisten-Daten (eine Datei pro Piste) + index.ts
│  ├─ trackSchema.ts  Typen + Validierung
│  ├─ race.ts         Rennablauf, Zeiten, Strafen, Weltcup-Punkte
│  ├─ replay.ts       Eingabeaufzeichnung + Wiedergabe
│  └─ protocol.ts     Netzwerkprotokoll
├─ client/src/
│  ├─ render/         Pisten-Mesh, Gelände, Instancing, Schnee-Shader, Partikel, Himmel, Post-FX
│  ├─ camera/         Verfolger- und Helmkamera
│  ├─ input/          Tastatur, Gamepad, Touch/Neigung, Geräte-Slot-Zuweisung
│  ├─ ui/             Menüs, Lobby, HUD, Ergebnisse, Rangliste, prefs, html.ts
│  ├─ audio/
│  └─ game.ts         Spielschleife, Splitscreen, Interpolation, Netz-Sync
├─ server/src/        app.ts, room.ts, clock.ts, leaderboard.ts, profiles.ts, replayVerify.ts
├─ scripts/           fetch-assets.mjs, track-preview.mjs
├─ data/              leaderboard.template.json, profiles.template.json
├─ Dockerfile, docker-compose.yml, CHANGELOG.md, README.md, CLAUDE.md
```

### 7.3 Simulation

- Feste 60 Hz, deterministisch (keine `Math.random` ohne Seed, keine Zeit aus dem DOM)
- Eingaben werden pro Tick als kompakter Zustand gespeichert → Replay, Ghost, Server-Prüfung
- Rendering interpoliert zwischen zwei Simulationsständen

### 7.4 Rendering und Splitscreen

- **Ein** `WebGLRenderer`, pro Spieler eine Kamera, `setViewport` + `setScissor` pro Feld
- Gemeinsame Szene, pro Feld eigenes HUD (HTML-Overlay, absolut positioniert)
- Performance bei 4 Feldern:
  - Dynamische Auflösung (Render-Scale 0,6–1,0 nach FPS)
  - Schatten: eine Kaskade, nur nahe Umgebung, bei 4 Spielern Schatten-Update nur jedes 2. Frame
  - Bäume als `InstancedMesh` mit LOD (Modell → Billboard)
  - Partikel (Schneespray) mit GPU-Instancing, Obergrenze pro Feld
  - Post-FX (Bloom, Tonemapping) bei 4 Feldern auf Stufe Niedrig automatisch reduziert

---

## 8. Pisten-Format

```ts
// shared/src/tracks/uebungshang.ts
export const uebungshang: TrackDef = {
  id: 'uebungshang',
  name: 'Übungshang Seetal',
  seed: 4711,
  disciplines: ['abfahrt', 'riesenslalom'],
  spline: [ // Kontrollpunkte [x, y, z], y = Höhe
    [0, 400, 0], [20, 380, -150], [-30, 340, -320], /* … */
  ],
  startRamp: { height: 4.5, length: 30 },              // steile Rampe unter dem Starthaus, optional
  width: [{ at: 0, w: 40 }, { at: 0.5, w: 28 }],      // at = 0..1 entlang Piste
  bank: [{ at: 0.3, deg: 8 }],                         // Querneigung in Kurven
  features: [
    { type: 'jump', at: 0.42, height: 2.5, length: 12 },
    { type: 'waves', from: 0.6, to: 0.7, amp: 1.2 },
  ],
  gates: {
    abfahrt: [{ at: 0.2, offset: -5 }, /* … */],
    riesenslalom: 'auto',                              // aus Ideallinie generieren
  },
  splits: [0.25, 0.5, 0.75],                           // Zwischenzeiten
  // Originalpisten: geo (Linie und Gelände aus scripts/import-track.mjs), gateBends (in engen Kurven steht das 'auto'-Tor in der Mitte), gateKeys (von Hand gesteckte Tore an Schlüsselstellen)
  decor: { forest: 0.7, rocks: 0.2, spectators: 'ziel', time: 'tag' },
};
```

Validierung (`trackSchema.ts`) prüft: Spline monoton abwärts (ausser Ziehwege), Tore auf der Piste, Sprünge landbar (Simulation mit Standard-Tempo).

---

## 9. Grafik und Assets

**Look**: stilisiert-modern, „Low-Poly mit gutem Licht“. Klare Farben, weicher Schnee mit Glitzer, blauer Himmel, Berge im Hintergrund.

- **Schnee-Shader**: Grundweiss mit leichtem Blau in Schatten, Glitzer (Noise + Blickwinkel), präparierte Rillen auf der Piste, Spuren der Fahrer (Decal/Trail-Textur)
- **Himmel**: Sky-Shader mit Sonnenstand, Bergpanorama als Silhouetten-Ebenen
- **Partikel**: Schneespray beim Carven/Bremsen, Pulverwolke bei Sturz, Schneefall (Wetter)
- **Post-FX**: Tonemapping (ACES), leichter Bloom, Bewegungsunschärfe/Speedlines ab hohem Tempo
- **Figuren**: eigene, im Code modellierte Skifahrer: eine glatte Körperoberfläche mit Knochengerüst, Arme und Beine per IK, Haltungs-Blending (aufrecht ↔ Hocke, Kurve, Stoss, Luft, Sturz). Seit 0.5.2, vorher Low-Poly.
- **Assets**: nur CC0 (Kenney Winter-/Nature-Kits, Quaternius, ambientCG-Texturen), über `scripts/fetch-assets.mjs` zur Build-Zeit, Fallback auf prozedurale Formen
- Keine Marken, keine echten Weltcup-Logos oder Personen (Spitznamen sind erlaubt, entschieden 2026-12-23)

---

## 10. Tests und Qualität

- **Vitest in `shared/`**: Physik (Tempo auf Gerade, Kurvengriff, Sprungweite), Tore-Erkennung, Zeitmessung, Replay-Determinismus (gleiches Replay → gleiche Zeit auf Client und Server)
- **Pisten-Test**: Bot fährt jede Piste mit Ideallinie ins Ziel, alle Tore, kein Sturz
- **Netz-Test**: zwei simulierte Clients, gemeinsamer Start, Zieleinlauf-Reihenfolge korrekt
- **Debug-Overlay** (`?debug=1`): Tuning-Regler, Ideallinie, Kollisionsformen, FPS pro Feld
- **CI** (GitHub Actions): typecheck, test, build, Docker-Build

---

## 11. Docker und Betrieb

Identisch zu Spidi Race, eigener Port, damit alle Spiele nebeneinander laufen:

```bash
git clone https://github.com/defendeggu/spidi-ski.git
cd spidi-ski
docker compose up -d --build
# → http://localhost:8092
```

| Einstellung | Wert |
| --- | --- |
| Port | 8092 (`SPIDI_SKI_PORT=…` für anderen Host-Port) |
| Healthcheck | `GET /health` |
| Daten | `./data/leaderboard.json`, `./data/profiles.json` (Volume, UID 1000 beschreibbar) |
| Container | User `node`, read-only Dateisystem, keine Capabilities, max. 512 MB |
| Image | zweistufig (Node 22): Tests + Build im ersten, nur Node + `dist` im zweiten |

Sicherheit: Validierung aller Netzwerknachrichten, Origin-Prüfung WebSocket, Timeout stummer Verbindungen, CSP. Nur im LAN: `server/src/lan.ts` weist Adressen aus dem Internet ab, auch hinter einem Reverse-Proxy mit `X-Forwarded-For`.

Hinweis: Neigungssteuerung auf dem Handy (DeviceOrientation) und Vollbild brauchen **HTTPS** – im LAN also über den Reverse-Proxy mit Zertifikat aufrufen.

---

## 12. Meilensteine

**Stand 2026-12-26: Version 1.8.0.** Offene Punkte aus dem Review: [OFFENE-PUNKTE.md](OFFENE-PUNKTE.md).

| Meilenstein | Version | Stand |
| --- | --- | --- |
| M0 Gerüst | 0.1.0 | ✅ erledigt |
| M1 Fahren | 0.2.0 | ✅ erledigt |
| M2 Sprünge, Rennen | 0.3.0 | ✅ erledigt |
| M3 Splitscreen, Lobby | 0.4.0 | ✅ umgesetzt, FPS und 4 Gamepads noch selbst prüfen |
| M4 Grafik, Sound | 0.5.0 | 🟡 umgesetzt, Abnahme „sieht modern aus“ offen |
| M4.1 Fehler beheben | 0.5.1 | ✅ erledigt |
| M4.2 Bildqualität | 0.5.2 | 🟡 umgesetzt, Freigabe durch Adrian offen |
| M5 Netzwerk | 0.6.0 | 🟡 umgesetzt, Test mit echten Geräten im LAN offen |
| M6 Rangliste, Ghosts, Profile | 1.0.0 | 🟡 umgesetzt, gleiche Zeit in Safari noch prüfen |
| M7 Releases, Windows-App | 1.1.0 | 🟡 umgesetzt, Test auf eigenem Windows 11 mit Gamepad offen |
| M8 Rennstimmung und Einzelspieler | 1.2.0 | 🟡 umgesetzt, Musik und Klang von Adrian freigegeben; Bildzeit auf echter Grafikkarte offen |
| M9 Originalpisten | 1.3.0 | 🟡 umgesetzt, Abnahme per Test erfüllt; Fahrgefühl, Bildrate und Gamepads auf echten Geräten offen |
| M10 Lauberhorn und Rettung | 1.4.0 | 🟡 umgesetzt, Klang von Adrian freigegeben; Fahrgefühl und Bildrate auf echten Geräten offen |
| M11 Streif wie in echt | 1.5.0 | 🟡 umgesetzt, Strecke und Glocken von Adrian freigegeben; Bildrate auf echten Geräten offen |
| M12 Wildtiere und Jubel | 1.6.0 | 🟡 umgesetzt, Jubel und Glocken von Adrian freigegeben; Bildrate auf echten Geräten offen |
| M13 Chuenisbärgli wie in echt | 1.7.0 | 🟡 umgesetzt, Fahrgefühl und Bildrate auf echten Geräten offen |
| M14 Funpark | 1.8.0 | 🟡 umgesetzt, Fahrgefühl der Tricks und zwei Gamepads über mehrere Rennen offen |
| M15 Beaver Creek wie in echt | 1.9.0 | 🟡 umgesetzt, Fahrgefühl und Bildrate auf echten Geräten offen |
| M16 Android-App und Update-Knopf | 1.10.0 | 🟡 umgesetzt, Test auf eigenem Android-Gerät und eigenem Windows offen |
| M17 Siegerehrung | 1.11.0 | 🟡 umgesetzt, Freigabe des Films durch Adrian offen |
| M18 Wetter und Nachtrennen | 1.12.0 | 🟡 umgesetzt, Nebel und Nacht von Adrian freigegeben; Schneefall und Bildrate offen |
| M19 Nur im Heimnetz | 1.13.0 | 🟡 umgesetzt, Test mit einem zweiten Gerät im LAN offen |
| M20 Fans aus Spidi Run | 1.14.0 | 🟡 umgesetzt, Freigabe durch Adrian offen |
| M21 Funpark-Ausbau | 1.15.0 | 🟡 umgesetzt, Stärke der Gegner und Test mit zwei Geräten im LAN offen |
| M22 Neuer Rettungshelikopter | 1.16.0 | 🟡 umgesetzt, Freigabe durch Adrian offen |
| M23 Davoser Schlitten | 1.17.0 | 🟡 umgesetzt, Schlitten und Rettung im Splitscreen von Adrian freigegeben; Test mit zwei Geräten im LAN offen |
| M24 Anspruchsvollere Rennen | 1.18.0 | 🟡 umgesetzt, Fahrgefühl auf echten Geräten offen |

### M0 – Gerüst (0.1.0)
Monorepo aus Spidi Race kopiert und umbenannt, Vite + Three.js, Server mit `/health`, Docker, CI.
**Abnahme**: `docker compose up -d --build` → Menü auf :8092, CI grün.

### M1 – Fahren auf der Testpiste (0.2.0)
Spline-Piste + Gelände, Fahrphysik (Lenken, Carving, Hocke, Bremsen), Verfolgerkamera, Tastatur + Gamepad.
**Abnahme**: Übungshang fährt sich mit Gamepad flüssig, Tuning im Debug-Overlay, Physik-Tests grün.

### M2 – Sprünge, Stürze, Rennen (0.3.0)
Sprünge, Landung, Sturz + Neustart, Start-Countdown, Tore, Zwischenzeiten, Ziel, Ergebnis-Bildschirm.
**Abnahme**: Bot fährt Übungshang fehlerfrei ins Ziel, eigene Fahrt mit Zeit.

### M3 – Splitscreen + Lobby (0.4.0)
Geräte-Slot-Zuweisung, 2- und 4-Felder-Layout, HUD pro Feld, Touch-Steuerung, Grafikstufen.
**Abnahme**: 4 Gamepads gleichzeitig, 60 FPS (Mittel) auf Laptop; Handy 30 FPS (Niedrig).

### M4 – Grafik-Polish + Sound (0.5.0)
Schnee-Shader, Spuren, Partikel, Himmel/Berge, Post-FX, Figuren-Animation, Audio. Zweite und dritte Piste.
**Abnahme**: Screenshots im README, subjektive Abnahme „sieht modern aus“.

### M4.1 – Fehler beheben (0.5.1)
Befunde aus dem Review: Server-Absturz durch abgebrochene Downloads, DNF und Zeitlimit, keine Bestzeiten im Debug-Modus, Ton-Schalter, Pause beim Tab-Wechsel, Aufräumen.
**Abnahme**: 2000 abgebrochene Downloads ohne Leck und Absturz (Test), ein Splitscreen-Rennen endet auch, wenn ein Fahrer stehen bleibt.

### M4.2 – Bildqualität (0.5.2)
Berge mit Relief und Talnebel statt grauer Wand, gut sichtbare Tore mit Richtungshinweis, Schnee mit Struktur und tieferer Sonne, bessere Figur, README-Bilder neu.
**Abnahme**: Vorher-Nachher-Bilder von festen Kamerapunkten auf allen Pisten, Tore aus 80 m erkennbar, Freigabe durch Adrian auf echter Grafikkarte.

### M5 – Netzwerk-Modus (0.6.0)
Lobby/Host, Uhr-Abgleich, gemeinsamer Start, Interpolation, Server-Schiedsrichter, Splitscreen + Netz kombiniert.
Vorher: `game.ts` aufteilen, Schiedsrichter-Modell entscheiden (Kap. 14). Dazu Windschatten (Kap. 3.2).
**Abnahme**: 2 Geräte × 2 Spieler im LAN, Zieleinlauf überall gleich, Abbruch eines Clients stört nicht. Grenzen für Nachrichtengrösse, Rate, Räume und Verbindungen greifen, kaputte Nachrichten beenden den Server nicht (Tests).

### M6 – Rangliste, Ghosts, Profile (1.0.0)
Replay-Prüfung auf dem Server, Top 50, Ghost-Fahrer, Profile, Weltcup-Modus, Riesenslalom und Super-G.
**Abnahme**: Manipulierte Zeit wird abgelehnt, überlange Replays auch, gleiches Replay ergibt in Chrome, Firefox und Safari die gleiche Zeit, Ghost läuft synchron, Weltcup über 3 Pisten.

### M7 – Releases + Windows-App (1.1.0)
Wie Spidi Race: GitHub-Releases pro Versions-Tag und eine installierbare Windows-App.
- `desktop/`: Electron-App, bündelt Server (`server/`) und Client (`client/dist`), startet lokal auf einem freien Port; Rangliste/Profile im Benutzerordner
- `.github/workflows/apps.yml` (bis 1.9.1 `desktop.yml`): bei Tag `v*` auf `windows-latest` testen, bauen, Installer (`.exe`, electron-builder/NSIS) erzeugen und ans GitHub-Release hängen; Release-Notes aus dem passenden CHANGELOG-Abschnitt; manuell startbar (`workflow_dispatch`)
- CI prüft die Desktop-App zusätzlich (typecheck + Bundle ohne Electron-Binary)
- Release-Ablauf dokumentiert (README): Version in `package.json` + CHANGELOG, Tag `vX.Y.Z` pushen
**Abnahme**: Tag `v1.1.0` erzeugt ein GitHub-Release mit Windows-Installer; Installation auf Windows 11 startet das Spiel mit Gamepad und Splitscreen.

### M8 – Rennstimmung und Einzelspieler (1.2.0)
Wunsch von Adrian (2026-12-23): mehr Stimmung im Ziel und am Start, allein schnell in ein Rennen kommen, mehr Risiko beim Fahren und ein Rekord für Sprünge.
- **Zielhang**: Tribüne mit Publikum, das jubelt und Fahnen schwenkt. Fantasie-Fahnen in den Anzugfarben, keine Vereine oder Sponsoren. Der Jubel wächst beim Heranfahren und bei einer Bestzeit
- **Musik**: im Menü, vor dem Start und im Ziel, eigener Lautstärke-Regler. Selbst erzeugt (Web Audio) oder CC0
- **Einzelrennen direkt**: ein Knopf im Hauptmenü startet ohne Lobby, mit dem zuletzt gewählten Profil, Gerät und der letzten Piste
- **Computergegner**: bis zu 3 im Rennen, drei Stärken (leicht, mittel, stark). Sie fahren mit der gleichen Simulation und Physik wie die Spieler und machen Fehler. Grundlage ist der Bot aus den Pistentests. Rennen gegen sie zählen für die Rangliste nur, wenn der Server sie nachrechnen kann
- **Start aus dem Starthäuschen**: steile Startrampe, Starthaus mit Startbalken und Uhr, Abstossen im richtigen Moment gibt Tempo. Im Wettrennen starten alle gleichzeitig aus eigenen Startboxen nebeneinander
- **Stürze** in Rennen und Weltcup:
  - Einfädeln: Wer mit einem Ski oder dem Körper eine Torstange trifft, stürzt. Streifen mit der Schulter kostet nur Tempo. Bisher sind Tore ohne Kollision
  - Netze: Berührung führt schon bei weniger Tempo zum Sturz. Bisher erst ab 11 m/s quer zum Netz (`netCrashSpeed`), darunter federt das Netz zurück. Langsames Anlehnen bleibt ohne Sturz
  - Mit eingeschalteter Hilfe weiterhin keine Stürze. Im Netzwerk entscheidet der Server, weil er die gleiche Simulation rechnet
- **Sprungweiten**: von der Absprungkante bis zur Landung in Metern messen, nach der Landung gross anzeigen, die weiteste im Ergebnis. Eigene Rekordliste pro Piste, neben der Zeiten-Rangliste. Es zählen nur gestandene Sprünge, und der Server ermittelt die Weite aus dem Replay
- **Tastatur getauscht**: Spieler 1 fährt mit den Pfeiltasten (Enter abstossen, Shift rechts Kamera), Spieler 2 mit WASD (Leertaste, C). Hinweise in Lobby, Steuerung, HUD und README sowie Kap. 5.1 anpassen
- **Weibliche Figuren**: im Profil wählbar, für grosse und kleine Figur, mit eigener Körperform und Haaren unter dem Helm (Zopf). Gleiche Fahrwerte wie die anderen Figuren. Auch Computergegner fahren gemischt
- **Käse-Dress im Stil der 90er-Jahre**: gelber Rennanzug mit Käselöchern, im Profil wählbar. Eigenes Muster, ohne Logos, Verbandsnamen und Sponsoren
- Ändert Pisten und Physik: Referenz-Hash erneuern, `PHYSICS` erhöhen, alte Ghosts werden ungültig
**Abnahme**: vom Hauptmenü mit einem Knopf ins Rennen; ein Rennen gegen 3 Computergegner läuft in jeder Stärke bis ins Ziel, „stark“ ist schneller als „leicht“ (Test); die Bots fahren alle Pisten mit dem neuen Start und den neuen Sturzregeln fehlerfrei; Tests für Einfädeln, Netzsturz und Hilfe ohne Sturz; angezeigte Sprungweite und Rekord auf dem Server stimmen überein (Test); Tribüne und Fahnen kosten auf „Mittel“ höchstens 10 % der Bildzeit; Stimmung und Musik von Adrian freigegeben.

### M9 – Originalpisten (1.3.0)
Echte Rennstrecken nachgestellt: Kitzbühel (Streif), Beaver Creek, Adelboden (Chuenisbärgli), Wengen (Lauberhorn).
- Linienführung aus OpenStreetMap (`piste:type=downhill`, ODbL → Quellenangabe in Credits), Höhen aus offenen Höhenmodellen (swisstopo swissALTI3D für CH, Land Tirol für AT, USGS 3DEP für US; statt Copernicus DEM, weil dieses Bäume und Häuser enthält)
- `scripts/import-track.mjs`: GPX/OSM-Linie + Höhenmodell → `TrackDef` (Kontrollpunkte, Breite, Querneigung, Sprünge an markanten Kanten); Gelände als echtes Höhenfeld (`TrackDef.geo`), die gewalzte Piste geht weich darin über
- Markante Passagen als Features (z. B. Mausefalle, Hundschopf, Ziel-S), Torsetzung nach Rennprofil
- Zusätzlich: runde Tribüne um den Zielraum, Zusammenstösse zwischen Fahrern, Karte oben rechts, Wahl der Steuerung in der Lobby, eigener Start-Knopf in der Pistenwahl
- Namen: Ort + Pistenname; keine Veranstaltungsnamen, Marken, Logos, Sponsoren oder echten Fahrer
**Abnahme**: Strecke im Overlay deckungsgleich mit der OSM-Linie (±5 m), Höhendifferenz Start–Ziel ±2 %, Bot fährt alle vier Pisten fehlerfrei ins Ziel.

### M10 – Lauberhorn und Rettung (1.4.0)
- Bauwerke als Pistendaten (`TrackDef.landmarks`): Brücke im Brüggli-S über einen Graben mit Bach, Unterführung der Bergbahn bei der Wasserstation. Lage aus OpenStreetMap, Aussehen nach Fotos nachempfunden
- Stellen der Strecke (`TrackDef.sections`) mit Namen beim Fortschrittsbalken, wenn jemand allein fährt
- Einzelrennen endet nach dem dritten Sturz (`RACE.maxCrashes`), dann ein kurzer, live gerenderter Film mit dem Rettungshelikopter; nicht im Weltcup (Splitscreen und Netzwerk seit M23)
- Geparkter Rettungshelikopter auf jeder Piste, rot-weiss, ohne Namen und Logo einer Organisation (Regel zu Marken); seit M22 mit neuem Modell und der Aufschrift «RETTUNG»
- Rote Ziellinie, Jubel und Kuhglocken bei der Einfahrt ins Stadion
**Abnahme**: Bot fährt das Lauberhorn in allen Disziplinen fehlerfrei; Test für die drei Stürze; jede Piste hat einen Landeplatz hinter dem Netz (Test); Klang von Adrian freigegeben.

### M11 – Streif wie in echt (1.5.0)
- 15 Stellen mit Namen, Lage aus OpenStreetMap, dazu Tafeln am Pistenrand (`TrackDef.sectionBoards`)
- `scripts/import-track.mjs` holt für die Streif auch Wald und Häuser (`GeoData.woods`, `houses`); wo die Karte Lücken hat, ergänzt `decor.groves` nach Foto und Streckenplan
- Sprünge an den Kanten des Höhenmodells, Breiten nach Fotos, Lärchen, Schutzwand an der Mausefalle
- Kuhglocken als CC0-Aufnahmen im Build
**Abnahme**: Bot fährt die Abfahrt in jeder Stärke ohne Sturz; Tests für Namen, Sprungkanten, Wald und Häuser; Klang von Adrian freigegeben.

### M12 – Wildtiere und Jubel (1.6.0)
- Gämsen und Steinböcke in Rudeln hinter dem Netz, etwa alle 180 m; Plätze mit freier Sicht von der Piste (`client/src/render/wildlifePlan.ts`)
- Reine Zierde im Client: kein Einfluss auf Physik, Replays oder Netzwerk
- Jubel und Pfiffe als CC0-Aufnahmen mit eigenem Kanal, die Glocken bleiben unverändert
**Abnahme**: Tests, dass beide Arten auf jeder Piste vorkommen, hinter dem Netz bleiben und meist sichtbar sind; Klang von Adrian freigegeben.

### M13 – Chuenisbärgli wie in echt (1.7.0)
- 7 Stellen mit Namen; Lage, Breiten und Zielhang an einem Foto des Veranstalters eingemessen (Kamera an rund 50 Häusern der Karte ausgerichtet). OpenStreetMap zeigt am Schluss nur die Umfahrung für Touristen
- Wald, Häuser und Sessellift aus OpenStreetMap (`GeoData.lift`), Querneigung im Wintertal (`TrackDef.tilt`)
- Bild folgt der echten Grösse der Zeichenfläche (iPhone nach dem Drehen)
**Abnahme**: Länge, grösstes und kleinstes Gefälle wie beim Veranstalter (Test), Bot fährt alle Disziplinen allein ohne Sturz; Fahrgefühl und Bild auf dem iPhone von Adrian freigegeben.

### M14 – Funpark (1.8.0)
- Eigener Park mit vier Reihen Schanzen und drei Reihen Rails und Boxen, je links leicht, rechts schwer (`shared/src/tracks/funpark.ts`)
- Drehungen, Saltos, Grabs und Rails geben Punkte statt Zeit (`shared/src/skier/tricks.ts`); Wiederholungen zählen weniger, ein Sturz kostet den Trick
- Eigener Modus für 1 bis 4 Spieler im Splitscreen, Bestenliste auf dem Gerät. Nicht im Weltcup. Netzwerk und Server-Rangliste seit M21
- Voralpine Hügel statt Gebirge hinter dem Übungshang Seetal (`decor.scenery: 'huegel'`)
- Physik der Rennpisten unverändert: Zeiten und Ghosts bleiben gültig
- Gamepads behalten ihren Platz, wenn eines kurz ausfällt; das Spiel hält an und meldet es
**Abnahme**: Jede Spur ist ohne Sturz fahrbar, auch in der Hocke (Test); Tricks und Fahrgefühl von Adrian freigegeben; zwei Rennen nacheinander mit PS3- und Logitech-Pad.

### M15 – Beaver Creek wie in echt (1.9.0)
- Rennlinie, Pistenrand und Marken aus dem Streckenplan des Veranstalters, eingepasst über drei Lifte (OpenStreetMap) und den Waldrand im Luftbild des USGS; oben der Flyway aus OpenStreetMap
- 15 Stellen mit Namen wie auf dem Streckenplan (drei davon seit 1.9.1, auf Wunsch von Adrian), sechs Sprünge auf den Höhen des offiziellen Längsprofils
- Fehler im Import behoben: Der Höhendienst des USGS verzerrt den Ausschnitt ohne `adjustAspectRatio=false`
- Wald und Häuser aus OpenStreetMap, Querneigung am Talon und im Abyss, Hügel statt Gebirge im Hintergrund
- `PHYSICS` 8: Ghosts werden ungültig, in Beaver Creek beginnen die Zeiten neu
**Abnahme**: Länge, Höhen der Abschnitte und der Sprünge wie beim Veranstalter (Test), Bot fährt alle Disziplinen ohne Sturz und Torfehler; Fahrgefühl von Adrian freigegeben.

### M16 – Android-App und Update-Knopf (1.10.0)
Wünsche von Adrian vom 2026-12-26.
- **Update-Knopf** in den Credits: fragt GitHub erst beim Drücken nach dem neuesten Release (seit 1.19.0 in allen Spidi-Spielen gleich, als Kopie aus dem Spidi Kit)
  - Windows: Die App lädt den Installer selbst, prüft Adresse, Grösse und SHA-256, installiert still und startet neu
  - Docker: kein Zugriff auf den Docker-Socket. Der Server legt nach Passwort nur eine leere Anfrage ab; der Helfer auf dem Host (`scripts/update-docker.sh`, systemd) entscheidet selbst, baut das neueste Release und geht bei einem Fehlstart zurück. Ohne Passwort oder Helfer ausgeschaltet
  - Android: Link auf die neue APK, installieren muss man selbst
- **Android-App** (`android/`): WebView in Java ohne Bibliotheken, Spiel in der App, läuft ohne Server. Für Netzwerk, Rangliste und Profile öffnet sie die Seite des eigenen Servers (Hauptmenü → Server)
- Ein Workflow (`apps.yml`) baut und testet Installer und APK und erstellt das Release mit beiden Dateien auf einmal; «Latest» ist immer die höchste Version
**Abnahme**: Smoke-Tests auf Windows (mit echtem Update) und im Android-Emulator grün; Update auf eigenem Windows und mit Docker; Rennen auf einem eigenen Android-Gerät.

### M17 – Siegerehrung (1.11.0)
Idee von Adrian vom 2026-12-23.
- Kurzer Film (13 s) im Zielraum, live gerendert wie die Rettung: Eine Frau hängt dem Sieger die Medaille um und überreicht den Blumenstrauss. Weiter mit Taste, Gamepad oder Klick
- Mehrere Fahrer: Podest mit den drei Schnellsten, wenn mindestens ein Mensch darunter ist. Allein: nur mit einer Medaillenzeit, dann mit dieser Medaille
- Weltcup: einmal am Schluss, für die Gesamtwertung. Netzwerk: jedes Gerät zeigt den Film für sich, niemand wartet auf andere. Nicht im Training und Funpark
- Abschaltbar unter Steuerung; unter `?debug=1` direkt abspielbar
- Nur Darstellung: Simulation, Zeiten und Ghosts bleiben unberührt
**Abnahme**: Film nach Einzelrennen, Splitscreen, Weltcup und Netzwerk, überspringbar; Freigabe durch Adrian auf echter Grafikkarte.

### M18 – Wetter und Nachtrennen (1.12.0)
- Wetter klar, Schneefall oder Nebel, Tag oder Nacht, je mit «Zufall» (`shared/src/conditions.ts`). Wahl bei der Piste und im Funpark, im Netzwerk durch den Host; der Server lost aus, damit alle dasselbe sehen
- **Nur Darstellung**: Die Simulation kennt das Wetter nicht. Sonst wären Zeiten, Medaillen, Rangliste und Ghosts nicht mehr vergleichbar
- Alle Farben, Lichter und Sichtweiten in einer Tabelle (`client/src/render/atmosphere.ts`). Tore bleiben aus 80 m bei jedem Wetter erkennbar (Test)
- Flutlicht: Masten hinter den Netzen (`floodPlan.ts`). Ihr Licht liegt in den Farben von Schnee, Bäumen und Felsen, denn Dutzende echte Lampen wären zu teuer; Schatten wirft eine einzige Lichtquelle
- Schneefall: ein Würfel voller Flocken, der sich um jede Kamera wiederholt, gerechnet auf der Grafikkarte
**Abnahme**: Alle sechs Kombinationen auf jeder Piste, im Splitscreen und Netzwerk; höchstens 10 % mehr Bildzeit; Freigabe durch Adrian auf echter Grafikkarte.

### M19 – Nur im Heimnetz (1.13.0)
Der Server bedient nur private Adressen und das eigene IPv6-Netz: Seite, API und WebSocket. Gilt für Docker und Windows-App.
**Abnahme**: Eine öffentliche Adresse bekommt 403, auch hinter einem Proxy ohne `TRUST_PROXY`; Geräte im LAN spielen wie bisher.

### M20 – Fans aus Spidi Run (1.14.0)
Idee von Adrian vom 2026-12-26.
- Murmeli, Lotti und Flöckli stehen 22 m hinter der Ziellinie neben der Spur (`client/src/render/fans.ts`, Figuren aus Spidi Run). Sie sind etwas grösser als die Fahrer, damit man sie von der Ziellinie aus erkennt
- Ruhe, Winken und Hüpfen folgen der Lautstärke der Tribüne; jede Figur hat ihren eigenen Takt (`fansPlan.ts`)
- **Nur Darstellung**: Sie sind kein Hindernis und springen zur Seite, wenn jemand auf sie zufährt (Test)
**Abnahme**: Auf jeder Piste im Netz, vor der Siegerehrung und nie im Weg; Freigabe durch Adrian.

### M21 – Funpark-Ausbau (1.15.0)
- **Computergegner** (`shared/src/sim/parkBot.ts`): gleiche Physik und Punkte wie die Spieler. Sie rechnen die Flugzeit aus, nehmen den Trick mit den meisten Punkten, der hineinpasst, und meiden Wiederholungen. Leicht holt im Schnitt rund 1450 Punkte, mittel 2900, stark 4700 (Medaillen: 1500 / 3500 / 6500)
- Jeder Gegner bleibt auf seiner Spur und fährt neben der Mitte der Schanze, damit niemand im Weg ist. Die Spur wechselt er erst, wenn neben ihm Platz ist
- **Netzwerk**: Der Funpark ist eine Piste mehr (`VENUES`), nicht aber im Weltcup. Drehung, Salto, Grab und Punkte stehen in den Zustandsmeldungen, der Server zählt
- **Rangliste** (`server/src/parkBoard.ts`, `GET /api/park`): nur nachgefahrene Läufe, ohne Hilfe, bester Lauf pro Name. Keine Ghosts
- Rangfolge überall gleich (`parkOrder`): im Ziel nach Punkten, danach alle, die nicht ins Ziel kommen. Hinter der Ziellinie zählt nichts mehr
- Eine Siegerehrung gibt es im Funpark weiterhin nicht
**Abnahme**: Alle Stufen kommen ins Ziel, stärkere holen mehr Punkte (Test); Server und Gerät kommen auf die gleichen Punkte (Test); Freigabe der Stärke durch Adrian, Lauf mit zwei Geräten im LAN.

### M22 – Neuer Rettungshelikopter (1.16.0)
- Modell aus Spidi Flight (`client/src/render/helicopter.ts`), Rumpf aus Querschnitten (`loft.ts`), Bemalung mit ausgeschnittenen Fenstern (`hullKit.ts`). Übernommen ist nur, was der Helikopter braucht
- Gegenüber der Vorlage berichtigt: Flächen der Heckflosse zeigten nach innen, der Kabinenboden schaute unter der Nase heraus
- Lack und Scheiben spiegeln einen einfachen Himmel passend zu Wetter und Tageszeit. Die Spiegelung gilt nur für den Helikopter, Schnee und Fahrer sehen aus wie vorher
- Der Film leiht sich den Helikopter vom Landeplatz und stellt ihn danach zurück. 21 520 Dreiecke in 18 Meshes
**Abnahme**: Kufen am Boden, Rotor über dem Landeplatz, höchstens 25 000 Dreiecke (Test); Freigabe des Aussehens durch Adrian.

### M23 – Davoser Schlitten (1.17.0)
- **Vierte Disziplin** `schlitten`, nur auf Pisten, die sie anbieten (vorerst der Übungshang). Damit kommen Tore, Medaillen, Bestzeit, Rangliste, Ghost, Gegner und Netzwerk ohne eigene Logik mit. Der Weltcup fährt nur, was es auf jeder Piste gibt (`CUP_DISCIPLINES`)
- **Fahrwerte** `SLED_TUNING`: langsamer, träger, weniger Kantengriff, kaum Windschatten, kein Hüpfer und kein Pre-Jump. Die Gegner trauen sich entsprechend weniger zu
- **Figur** (`sledPose.ts`): sitzt, Hände am Seil, der kurveninnere Fuss lenkt. Im Sturz rutscht der Schlitten allein weiter
- **Drei Stürze auch zu mehreren**: Der Rettungsfilm läuft im Feld des Gestürzten, danach sieht er den Führenden von oben. Es gibt einen Helikopter, er holt einen nach dem anderen. Im Netzwerk entscheidet der Server, beim Nachrechnen für die Rangliste gilt die gleiche Regel (`rescue`)
**Abnahme**: Bot und Gegner kommen auf dem Schlitten fehlerfrei ins Ziel, er ist langsamer und rutscht früher als Ski (Test); drei Stürze auf Server und Gerät gleich (Test); Freigabe von Fahrgefühl und Aussehen durch Adrian.

### M24 – Anspruchsvollere Rennen (1.18.0)
- Anlass: Feedback eines Gamers. Gemessen mit zwei Bots, einer fährt sauber, einer immer in der Hocke: Bis 1.17.0 war der zweite fast überall schneller
- **Tempo** aus der Physik statt aus dem Gelände (`topSpeedTuck`, `topSpeedUpright`, `snowFriction`): Die Originalpisten behalten ihre echten Höhen, nur Felsenegg ist steiler
- **Hocke** verliert 60 % Griff und 55 % Lenkung (`tuckGripLoss`, `tuckSteerLoss`); mit den Stöcken schiebt man nur aufrecht (`pushTuckMax`)
- **Tore** (`RACE.autoOffset`, `autoRhythm`, `autoWidth`): Versatz grösser als die halbe Torbreite; in der Abfahrt Gleitstück, dann ein S aus drei Toren; auf schmalen Pisten schmalere Tore; keine in hohen Wellen und bis 75 m nach Schanzen
- **Schlüsselstellen** von Hand (`TrackDef.gateKeys`): Brüggli und Ziel-S am Lauberhorn
- Schlitten und Funpark behalten ihre Fahrwerte
**Abnahme**: Auf jeder Piste ist sauberes Fahren schneller als dauernde Hocke, der Bot fährt ohne Fehler, im Riesenslalom unter der Hälfte der Zeit in der Hocke (Test); Freigabe des Fahrgefühls durch Adrian.

### Ausbau (später)
- Schlitten auf weiteren Pisten
- Prozedurale Pisten + „Piste der Woche“
- Kinder-Hilfsmodus erweitert, Freischaltungen
- WebGPU-Renderer

---

## 13. CLAUDE.md für das neue Repo

```markdown
# Spidi Ski – Hinweise für Claude Code

## Projekt
Ski-Abfahrtsrennen im Browser (Three.js, TypeScript, Vite, Node/ws). Schwesterprojekt von
Spidi Race (github.com/defendeggu/spidi-race) und Spidi Run – gleicher Stil, gleiche Struktur.
Konzept: docs/KONZEPT.md.

## Befehle
- npm run dev        # Client :5173 + Server :8092
- npm test           # Vitest
- npm run typecheck
- npm run build
- npm run assets     # CC0-Assets laden

## Regeln
- Spiellogik gehört nach shared/, ohne DOM- oder Three.js-Import. Feste 60 Hz, deterministisch.
- Alle Fahrgefühl-Werte in shared/src/skier/tuning.ts, keine Magic Numbers in der Logik.
- Pisten sind Daten in shared/src/tracks/. Nach jeder Pistenänderung: npm test (Validierung + Bot-Fahrt).
- Splitscreen: ein Renderer, Scissor-Viewports. Keine zweite WebGL-Instanz.
- UI-Texte auf Deutsch (Schweizer Schreibweise: "ss" statt "ß"). HTML nur über html.ts (Escaping).
- Keine neuen Laufzeit-Abhängigkeiten ohne Rückfrage. Keine Assets aus dem Internet zur Laufzeit.
- Nur CC0-Assets. Keine Marken, Logos oder echten Personen. Spitznamen sind erlaubt.
- Netzwerknachrichten immer validieren (protocol.ts). Server entscheidet über Tore und Zeiten.
- Vor jedem Commit: typecheck + test grün. CHANGELOG.md pflegen (SemVer).
```

**Arbeitsweise mit Claude Code**: Pro Meilenstein eine Sitzung im Plan-Modus starten („Lies docs/KONZEPT.md, Kapitel 12, Meilenstein M1. Erstelle einen Plan.“), Plan prüfen, dann umsetzen lassen. Fahrgefühl immer selbst mit Gamepad testen und Tuning-Werte gezielt zurückmelden („Kurven greifen zu stark, Kantengriff runter“).

---

## 14. Offene Entscheidungen

- [x] Arcade (Booster, Tricks) oder eher realistisch? → **Entschieden (2026-12-21): realistisch-arcadig**, Booster nur als Option
- [x] Figuren: eigene Low-Poly-Skifahrer oder CC0-Modelle anpassen? → **Entschieden: eigene Low-Poly-Skifahrer** (prozedural, Haltungs-Blending)
- [x] Splitscreen bei 2 Spielern: horizontal oder vertikal als Standard? → **Entschieden: übereinander (horizontal geteilt)**
- [x] Neigungssteuerung oder Lenkfeld als Standard auf dem Handy? → **Entschieden: Lenkfeld**, Neigung als Option
- [x] Internet-Betrieb oder nur LAN? → **Entschieden (2026-12-26): nur LAN**, der Server weist Besucher aus dem Internet ab (M19)
- [x] Maximale Spielerzahl im Netz → **umgesetzt mit 8** (Vorschlag übernommen, 2026-12-23)
- [x] Schiedsrichter im Netz → **Server rechnet die Eingaben selbst nach** (Vorschlag übernommen, 2026-12-23)
- [x] Kinder-Hilfsmodus → **Schalter pro Spieler in der Lobby, mit 0.6.0** (Vorschlag übernommen, 2026-12-23)
- [x] Releases mit Windows-Installer? → **Entschieden (2026-12-21): ja, Meilenstein M7** (wie Spidi Race, GitHub Actions)
- [x] Originalpisten? → **Entschieden (2026-12-21): ja, als eigener Meilenstein** am Schluss, seit 2026-12-23 M9 (echte Strecken, keine Marken/Personen)
