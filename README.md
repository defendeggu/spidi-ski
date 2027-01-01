# Spidi Ski ⛷️

Ski-Abfahrtsrennen im Browser – Schwesterprojekt von [Spidi Race](https://github.com/defendeggu/spidi-race),
[Spidi Run](https://github.com/defendeggu/spidi-run) und [Spidi Flight](https://github.com/defendeggu/spidi-flight), im gleichen Stil und mit der gleichen Technik:
Three.js, TypeScript, Vite, Node, Docker, Splitscreen für bis zu 4 Spieler, Netzwerk für bis zu 8, Gamepad (PlayStation & Xbox).
Spielbar im Browser, als [Windows-App](#windows-app) oder als [Android-App](#android-app).

Das Konzept mit allen Meilensteinen: [docs/KONZEPT.md](docs/KONZEPT.md) · Änderungen: [CHANGELOG.md](CHANGELOG.md) · [Offene Punkte](docs/OFFENE-PUNKTE.md)

![Gletscherblick](docs/gletscherblick.png)

## Stand: Version 1.17.0 (Meilensteine M0 bis M23)

**Einzelrennen mit einem Knopf** direkt aus dem Hauptmenü, gegen bis zu 3 Computergegner in drei Stärken.
Gestartet wird aus dem Starthäuschen über eine steile Rampe: Wer im richtigen Moment abstösst, gewinnt Tempo.
Im Ziel warten eine runde Tribüne, Fahnen, Jubel und Musik. Sprünge werden gemessen, die weitesten stehen in einer eigenen Rekordliste.
Wer dreimal stürzt, scheidet aus und wird vom Rettungshelikopter ausgeflogen, auch im Splitscreen und im Netzwerk; die anderen fahren weiter.
Nach dem Rennen folgt die **Siegerehrung**: Die drei Schnellsten stehen auf dem Podest, der Sieger bekommt Medaille und Blumenstrauss.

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

**Davoser Schlitten**: Auf dem *Übungshang Seetal* gibt es ein Rennen auf dem Holzschlitten, mit eigener Rangliste, Medaillen und Gegnern.
Er lenkt träger als Ski und rutscht früher; Hocke heisst hier zurücklehnen, gebremst wird mit den Fersen.

![Rennen auf dem Davoser Schlitten](docs/schlitten.png)

**Funpark**: Schanzen, Rails und Boxen für 1 bis 4 Spieler. Drehungen, Saltos, Grabs und Slides geben Punkte.
In der Luft dreht Lenken den Fahrer, Hocke und Bremse machen Saltos, Sprungtaste halten ist ein Grab.
Auf Wunsch gegen bis zu drei Computergegner oder im Netzwerk, mit eigener Rangliste nach Punkten.

**Wetter und Nachtrennen**: klar, Schneefall oder Nebel, bei Tag oder nachts unter Flutlicht, auf allen Pisten und im Funpark.
Auf Wunsch entscheidet der Zufall. Die Zeiten bleiben vergleichbar, denn nur das Bild ändert sich.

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

![Nachtrennen unter Flutlicht](docs/nachtrennen.png)

![Schneefall auf der Streif](docs/schneefall.png)

![Siegerehrung auf dem Podest](docs/siegerehrung.png)

Murmeli, Lotti und Flöckli aus Spidi Run jubeln im Ziel:

![Flöckli, Lotti und Murmeli in der Ziel-Arena](docs/ziel-fans.png)

![Funpark: quer über das Rail](docs/funpark.png)

![Funpark: Computergegner in der Luft](docs/funpark-gegner.png)

![Zielraum mit runder Tribüne](docs/zielarena.png)

![Adelboden · Chuenisbärgli: Zielhang mit Sessellift](docs/chuenisbaergli.png)

![Kitzbühel · Streif: Mausefalle](docs/streif.png)

![Kitzbühel · Streif: Alte Schneise](docs/schneise.png)

![Lauberhorn: Unterführung bei der Wasserstation](docs/wasserstation.png)

![Lauberhorn: Brüggli-S mit Brücke](docs/brueggli.png)

![Nach drei Stürzen fliegt der Helikopter den Patienten aus](docs/rettung.png)

![Der Rettungshelikopter aus Spidi Flight auf seinem Landeplatz](docs/helikopter.png)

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
- **Update:** im Hauptmenü unter **Credits → Nach Update suchen**. Die App lädt den Installer von GitHub, prüft die Prüfsumme,
  installiert und startet neu. Von Hand geht es auch: die neue Setup-Datei einfach darüber installieren.

## Android-App

Für Handys und Tablets ab Android 7. Das Spiel steckt in der App: Einzelrennen, Splitscreen, Weltcup, Funpark und Training gehen ohne Internet.

1. Bei den [Releases](https://github.com/defendeggu/spidi-ski/releases) auf dem Gerät die Datei `Spidi-Ski-<Version>.apk` herunterladen und öffnen.
2. Android fragt beim ersten Mal, ob der Browser Apps installieren darf: erlauben und die Installation bestätigen.

- **Netzwerk, Rangliste und Profile** kommen von einem eigenen Server im gleichen Netz (Windows-App oder Docker):
  im Hauptmenü **Server** öffnen und dessen Adresse eingeben, zum Beispiel `192.168.1.20:8092`.
- Namen, Einstellungen und Bestzeiten speichert das Gerät für die App und für jeden Server getrennt.
- Die Zurück-Taste wirkt wie `Esc`: Pause, ein Menü zurück; im Hauptmenü zweimal drücken beendet das Spiel.
- **Update:** Credits → Nach Update suchen. Die neue APK öffnet sich im Browser und wird darüber installiert.
- Bleibt der Bildschirm leer, ist «Android System WebView» zu alt (ab Version 111): im Play Store aktualisieren.

## Mit Docker starten

```bash
docker compose up -d --build
# → http://localhost:8092   (anderer Port: SPIDI_SKI_PORT=9000 docker compose up -d)
```

**Nur im Heimnetz:** Der Server antwortet nur Geräten mit privater Adresse (`192.168.…`, `10.…`, `172.16.…` bis `172.31.…`) und
IPv6-Geräten im gleichen Netz. Besucher aus dem Internet bekommen eine Absage (403), auch über einen Reverse-Proxy oder Tunnel, der
`X-Forwarded-For` setzt. Ohne diesen Kopf sieht der Server nur den Proxy: das Spiel also nirgends nach aussen freigeben. Ein VPN nach Hause mit privaten Adressen geht.

Hinter einem Reverse-Proxy im Heimnetz (für HTTPS, zum Beispiel für die Neigungssteuerung): dessen Adresse als `TRUST_PROXY` setzen (mehrere mit Komma), damit die Grenzen pro
Besucher gelten und nicht für alle zusammen. Der Proxy muss `/ws` als WebSocket sowie die Header `Host` und `X-Forwarded-For` durchreichen.

Rangliste, Replays und Profile liegen in `./data`. `PROFILES=off` schaltet Profile auf dem Server aus:
Wer die Seite im Heimnetz öffnet, sieht sonst die Namen und kann die Profile ändern.

Mit Docker gleichen alle Geräte ihre Profile von selbst mit dem Server ab, die besseren Medaillen bleiben.

**Spidi Hub (freiwillig):** Mit `SPIDI_HUB_URL` und `SPIDI_HUB_KEY` in der `.env` meldet der Server die Medaillen an den Spidi Hub und holt Extras aus den anderen Spidi-Spielen. Leer (Standard) läuft das Spiel für sich allein.

**Update aus den Credits** (Linux mit systemd, in allen Spidi-Spielen gleich): Der Container darf sich nicht selbst ersetzen und bekommt
keinen Zugriff auf Docker. Das macht ein kleiner Helfer auf dem Host, einmal einrichten:

```bash
scripts/update-docker.sh install   # legt Port und Passwort in .env ab und richtet einen Dienst des Benutzers ein
docker compose up -d --build       # der Server lernt das Passwort (UPDATE_PASSWORD in .env)
```

Danach fragt **Nach Update suchen** nach dem Passwort. Der Helfer holt das neueste Release von GitHub, baut es
samt Tests in einem eigenen Ordner und startet den Server neu.
Startet die neue Version nicht, läuft die alte weiter. Nach zehn falschen Passwörtern ist der Knopf eine Viertelstunde gesperrt.
Ohne Passwort oder ohne Helfer zeigt er nur, ob es eine neue Version gibt. `scripts/update-docker.sh run` aktualisiert von der
Kommandozeile, `… uninstall` entfernt den Helfer. Das Passwort geht im Heimnetz unverschlüsselt über die Leitung, nimm also keines,
das du auch anderswo brauchst. Der Arbeitsordner selbst bleibt auf seinem Stand; vor einem Build von Hand `git pull`.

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

Android-App (`android/`, dünne Hülle in Java ohne Bibliotheken und ohne Gradle; braucht JDK, `zip` und das Android-SDK in `ANDROID_HOME`):

```bash
npm run build                  # die App enthält client/dist
node android/build.mjs --test  # android/release/Spidi-Ski-<Version>-test.apk mit Wegwerf-Schlüssel
node android/smoke.mjs android/release/*-test.apk 10.0.2.2:8092   # Probelauf auf Gerät oder Emulator, Server muss laufen
```

## Versionen

Spidi Ski folgt [Semantic Versioning](https://semver.org/lang/de/). Jeder Meilenstein des Konzepts hebt die
Minor-Version (M0 = 0.1.0, M1 = 0.2.0, …, M6 = 1.0.0, M7 = 1.1.0, M8 = 1.2.0, M9 = 1.3.0, M10 = 1.4.0, M11 = 1.5.0, M12 = 1.6.0, M13 = 1.7.0, M14 = 1.8.0, M15 = 1.9.0, M16 = 1.10.0, M17 = 1.11.0, M18 = 1.12.0, M19 = 1.13.0, M20 = 1.14.0, M21 = 1.15.0, M22 = 1.16.0, M23 = 1.17.0).

**Release erstellen:**

1. Die neue Version in allen `package.json` eintragen (Root, `shared`, `client`, `server`, `desktop`), danach `npm install`
   im Root und in `desktop/`, damit die Lockfiles stimmen.
2. Im [CHANGELOG](CHANGELOG.md) einen Abschnitt `## [X.Y.Z]` schreiben. Er wird zum Text des Releases.
3. Nach dem Merge den Tag pushen: `git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z`.

Der Workflow **Apps** baut und testet dann den Windows-Installer und die APK und erstellt damit das GitHub-Release. Passen Tag,
Version und CHANGELOG nicht zusammen, bricht er ab.

**Signaturschlüssel der APK:** Android installiert ein Update nur, wenn es mit dem gleichen Schlüssel signiert ist. Er liegt als
Secret `ANDROID_KEYSTORE_BASE64` mit `ANDROID_KEYSTORE_PASSWORD` im GitHub-Repo, nie im Code. Eine Sicherungskopie ausserhalb von GitHub
ist Pflicht: Geht der Schlüssel verloren, müssen alle die App deinstallieren und neu installieren. Einmalig erzeugen (Alias `spidi-ski`):

```bash
keytool -genkeypair -keystore spidi-ski.p12 -storetype PKCS12 -alias spidi-ski -keyalg RSA -keysize 4096 -validity 20000 -dname "CN=Spidi Ski"
base64 -w0 spidi-ski.p12 | gh secret set ANDROID_KEYSTORE_BASE64
gh secret set ANDROID_KEYSTORE_PASSWORD
```

## Geodaten der Originalpisten

- **Linien, Wald und Häuser**: © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL 1.0. Die daraus erzeugten Daten in `shared/src/tracks/geo/` stehen ebenfalls unter der ODbL.
- **Höhen**: swisstopo, swissALTI3D (Wengen, Adelboden) · Land Tirol, Geländemodell, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de), vereinfacht (Kitzbühel) · USGS 3DEP (Beaver Creek)
- **Beaver Creek**: Rennlinie, Sprünge und Namen nach dem Streckenplan des Veranstalters eingemessen, abgeglichen mit dem Luftbild des USGS (NAIP)

## Aufnahmen

Kuhglocken (Sadiquecat, Kinoton) und Jubel (FoolBoyMedia, kyles) sind Aufnahmen von Freesound, alle CC0. Quellen: [client/src/audio/samples](client/src/audio/samples/README.md).

Die Pisten sind nachempfunden. Es gibt keine Verbindung zu Veranstaltern, Skigebieten oder Marken.

## Lizenz

MIT – siehe [LICENSE](LICENSE). Created by Adrian S. and Anthropic Claude.
