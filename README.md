# Spidi Ski ⛷️

Ski-Abfahrtsrennen im Browser – Schwesterprojekt von [Spidi Race](https://github.com/defendeggu/spidi-race)
und [Spidi Run](https://github.com/defendeggu/spidi-run), im gleichen Stil und mit der gleichen Technik:
Three.js, TypeScript, Vite, Node, Docker, Splitscreen für bis zu 4 Spieler, Netzwerk für bis zu 8, Gamepad (PlayStation & Xbox).
Spielbar im Browser oder als [Windows-App](#windows-app).

Das Konzept mit allen Meilensteinen: [docs/KONZEPT.md](docs/KONZEPT.md) · Änderungen: [CHANGELOG.md](CHANGELOG.md) · [Offene Punkte](docs/OFFENE-PUNKTE.md)

![Gletscherblick](docs/gletscherblick.png)

## Stand: Version 1.9.1 (Meilensteine M0 bis M15)

**Einzelrennen mit einem Knopf** direkt aus dem Hauptmenü, gegen bis zu 3 Computergegner in drei Stärken.
Gestartet wird aus dem Starthäuschen über eine steile Rampe: Wer im richtigen Moment abstösst, gewinnt Tempo.
Im Ziel warten eine runde Tribüne, Fahnen, Jubel und Musik. Sprünge werden gemessen, die weitesten stehen in einer eigenen Rekordliste.
Wer im Einzelrennen dreimal stürzt, scheidet aus und wird vom Rettungshelikopter ausgeflogen.

**Rennen und Training für 1 bis 4 Spieler im Splitscreen.** In der Lobby drückt jeder seine Taste zum Beitreten
und wählt seine Steuerung: Pfeiltasten, WASD, ein Gamepad oder Touch. Eine Karte oben rechts zeigt, wo alle fahren. Dazu kommen Countdown, Richtungstore (verpasst = +3 s),
Zwischenzeiten und Ergebnis mit Rangliste. Schanze mit Pre-Jump, Stürze mit Neustart (auch beim Einfädeln
am Tor und im Netz), Carven, Hocke, Pflug und Tiefschnee. Auf Handy und Tablet steuert man mit Lenkfeld oder durch Neigen.

**Netzwerk-Rennen für bis zu 8 Fahrer**, pro Gerät 1 bis 2 Spieler: Alle öffnen die gleiche Adresse, jemand eröffnet
einen Raum, die anderen treten bei. Der Server rechnet jede Fahrt nach und entscheidet über Tore und Zeiten.
Dicht hinter einem anderen Fahrer hilft der Windschatten. Wer ihn leicht berührt, prallt ab. Bei einem harten Aufprall stürzen beide.

**Abfahrt, Super-G und Riesenslalom** auf jeder Piste, einzeln oder als **Weltcup** über alle Pisten. Die **Rangliste**
auf dem Server nimmt nur Zeiten, die er selbst nachgerechnet hat. Gegen die besten Fahrten kann man als **Ghost** antreten.
**Profile** merken sich Name, Ausrüstung und Medaillen.

**Funpark**: Schanzen, Rails und Boxen für 1 bis 4 Spieler. Drehungen, Saltos, Grabs und Slides geben Punkte.
In der Luft dreht Lenken den Fahrer, Hocke und Bremse machen Saltos, Sprungtaste halten ist ein Grab.

**Hilfe für Kinder**: Schalter pro Spieler in der Lobby, mit Lenkhilfe und ohne Stürze.

Sieben Pisten: *Übungshang Seetal*, *Abfahrt Felsenegg* und *Gletscherblick*, dazu vier **Originalpisten** nach offenen
Geodaten: *Kitzbühel · Streif*, *Wengen · Lauberhorn*, *Adelboden · Chuenisbärgli* und *Beaver Creek · Golden Eagle*. Gewalzte Pisten mit Skispuren,
Schneegischt, ein Bergpanorama, am Lauberhorn das Brüggli-S mit Brücke und die Unterführung der Bergbahn, Rennläufer mit Startnummer, eine Zielarena mit Publikum und Ton.
Neben den Pisten springen Gämsen und Steinböcke herum.

| Aktion | Tastatur | PlayStation | Xbox |
| --- | --- | --- | --- |
| Lenken | `←` / `→` | linker Stick | linker Stick |
| Hocke | `↑` | R2 (analog) | RT (analog) |
| Bremsen | `↓` | L2 | LT |
| Abstossen / Sprung | `Enter` | ✕ | A |
| Kamera | `Shift rechts` | △ | Y |
| Pause | `Esc` | Start | Start |

Spieler 2 auf der Tastatur: `W` `A` `S` `D`, Leertaste (abstossen/springen), `C` (Kamera). Wer allein fährt, kann beide Tastensätze benutzen. Spieler 3 und 4 brauchen ein Gamepad.

Entwickler-Hilfen: `?debug=1` (Fahrgefühl-Regler, Ideallinie, Zustand), `?track=felsenegg` (direkt ins Training), `?race=felsenegg` (direkt ins Rennen; auch `uebungshang`, `gletscherblick`, `streif`, `lauberhorn`, `chuenisbaergli`, `beaver-creek`, `funpark`) und `?figur=1` (Figur aus der Nähe).

![Skifahrer: Grundhaltung, Hocke, Kurve, Sprung](docs/figuren.png)

![Starthäuschen der Abfahrt Felsenegg](docs/starthaus.png)

![Funpark: quer über das Rail](docs/funpark.png)

![Zielraum mit runder Tribüne](docs/zielarena.png)

![Adelboden · Chuenisbärgli: Zielhang mit Sessellift](docs/chuenisbaergli.png)

![Kitzbühel · Streif: Mausefalle](docs/streif.png)

![Kitzbühel · Streif: Alte Schneise](docs/schneise.png)

![Lauberhorn: Unterführung bei der Wasserstation](docs/wasserstation.png)

![Lauberhorn: Brüggli-S mit Brücke](docs/brueggli.png)

![Nach drei Stürzen fliegt der Helikopter den Patienten aus](docs/rettung.png)

![Skispuren im Schnee](docs/skispuren.png)

![Splitscreen mit 3 Spielern](docs/splitscreen.png)

![Übungshang Seetal](docs/uebungshang.png)

![Hauptmenü](docs/menu.png)

## Windows-App

Für Windows gibt es Spidi Ski als normale App. Spiel und Server laufen in einem eigenen Fenster, ohne Docker und ohne Browser.

1. Bei den [Releases](https://github.com/defendeggu/spidi-ski/releases) die Datei `Spidi-Ski-Setup-<Version>.exe` herunterladen und starten.
2. Windows SmartScreen meldet beim ersten Mal „Der Computer wurde durch Windows geschützt“, weil der Installer nicht
   kostenpflichtig signiert ist: **Weitere Informationen → Trotzdem ausführen**.
3. Installationsordner wählen. Spidi Ski steht danach im Startmenü und auf dem Desktop.

- `F11` schaltet das Vollbild ein und aus. Gamepads funktionieren wie im Browser.
- **Netzwerk-Rennen:** Die App ist auch der Server. Fragt die Windows-Firewall beim ersten Start, private Netzwerke zulassen.
  Die Netzwerk-Lobby zeigt die Adresse, die die anderen Geräte im Browser öffnen. Ist Port 8092 belegt, nimmt die App den nächsten freien.
- **Rangliste, Profile und Einstellungen** liegen unter `%APPDATA%\Spidi Ski` und bleiben bei Updates und beim Deinstallieren erhalten.
- **Update:** die neue Setup-Datei einfach darüber installieren.

## Mit Docker starten

```bash
docker compose up -d --build
# → http://localhost:8092   (anderer Port: SPIDI_SKI_PORT=9000 docker compose up -d)
```

Hinter einem Reverse-Proxy: dessen Adresse als `TRUST_PROXY` setzen (mehrere mit Komma), damit die Grenzen pro
Besucher gelten und nicht für alle zusammen. Der Proxy muss `/ws` als WebSocket und den `Host`-Header durchreichen.

Rangliste, Replays und Profile liegen in `./data`. `PROFILES=off` schaltet Profile auf dem Server aus, zum Beispiel
im Internet: Wer die Seite öffnet, sieht sonst die Namen und kann die Profile ändern.

Entwicklung (Node 22):

```bash
npm install
npm run dev        # Client http://localhost:5173, Server :8092
npm test
npm run typecheck
npm run build && npm start
node scripts/import-track.mjs   # Originalpisten neu aus den Geodaten erzeugen (nur bei Bedarf, braucht Internet)
```

Windows-App (`desktop/`, eigenes `package.json`, damit Docker und CI kein Electron laden):

```bash
npm run build -w client   # die App liefert client/dist aus
cd desktop
npm install
npm start                 # App lokal starten, auch unter Linux und macOS
npm run dist              # Installer bauen, nur unter Windows
```

## Versionen

Spidi Ski folgt [Semantic Versioning](https://semver.org/lang/de/). Jeder Meilenstein des Konzepts hebt die
Minor-Version (M0 = 0.1.0, M1 = 0.2.0, …, M6 = 1.0.0, M7 = 1.1.0, M8 = 1.2.0, M9 = 1.3.0, M10 = 1.4.0, M11 = 1.5.0, M12 = 1.6.0, M13 = 1.7.0, M14 = 1.8.0, M15 = 1.9.0).

**Release erstellen:**

1. Die neue Version in allen `package.json` eintragen (Root, `shared`, `client`, `server`, `desktop`), danach `npm install`
   im Root und in `desktop/`, damit die Lockfiles stimmen.
2. Im [CHANGELOG](CHANGELOG.md) einen Abschnitt `## [X.Y.Z]` schreiben. Er wird zum Text des Releases.
3. Nach dem Merge den Tag pushen: `git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z`.

Der Workflow **Windows-App** baut und testet dann den Installer und hängt ihn ans GitHub-Release. Passen Tag, Version
und CHANGELOG nicht zusammen, bricht er ab.

## Geodaten der Originalpisten

- **Linien, Wald und Häuser**: © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL 1.0. Die daraus erzeugten Daten in `shared/src/tracks/geo/` stehen ebenfalls unter der ODbL.
- **Höhen**: swisstopo, swissALTI3D (Wengen, Adelboden) · Land Tirol, Geländemodell, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de), vereinfacht (Kitzbühel) · USGS 3DEP (Beaver Creek)
- **Beaver Creek**: Rennlinie, Sprünge und Namen nach dem Streckenplan des Veranstalters eingemessen, abgeglichen mit dem Luftbild des USGS (NAIP)

## Aufnahmen

Kuhglocken (Sadiquecat, Kinoton) und Jubel (FoolBoyMedia, kyles) sind Aufnahmen von Freesound, alle CC0. Quellen: [client/src/audio/samples](client/src/audio/samples/README.md).

Die Pisten sind nachempfunden. Es gibt keine Verbindung zu Veranstaltern, Skigebieten oder Marken.

## Lizenz

MIT – siehe [LICENSE](LICENSE). Created by Adrian S. and Anthropic Claude.
