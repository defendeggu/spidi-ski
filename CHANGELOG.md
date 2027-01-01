# Changelog

Alle wichtigen Änderungen an Spidi Ski. Versionen nach [SemVer](https://semver.org/lang/de/).

## [Unveröffentlicht]

## [1.21.0] – 2027-01-01 · Ski mit Zielflagge

### Neu
- **Ski mit Zielflaggen-Muster** aus Spidi Race: für drei verschiedene Strecken. Zu wählen im Profil bei den Ski, sie passen zu jedem Anzug. Nur mit Docker und verbundenem Spidi Hub, sie ändern nur das Aussehen.

## [1.20.0] – 2027-01-01 · Badges über alle Spidi-Spiele

### Neu
- **Spidi-Badges:** Was man in mehreren Spidi-Spielen schafft, gibt Badges in Bronze, Silber und Gold. Sie stehen im Profil, neue meldet das Hauptmenü.
- **Lieblings-Badge:** Auf der Startseite des Spidi-Hubs gewählt, steht er neben dem Namen: im Profil, in der Lobby, in der Anzeige während der Fahrt, in den Ergebnissen und im Netzwerk. Die Rangliste zeigt weiterhin nur den Namen.
- Nur mit Docker und verbundenem Hub. Ohne Hub und in den Apps bleibt alles wie bisher.

### Intern
- Android-Probelauf: Nach einem Hänger von adb wartet das Testskript, bis das Gerät wieder antwortet, und macht erst dann den zweiten Versuch.

## [1.19.0] – 2027-01-01 · Extras aus den anderen Spidi-Spielen

### Neu
- **Verbindung zum Spidi Hub**, freiwillig und nur mit Docker: Erfolge in den anderen Spidi-Spielen geben hier Extras. Drei Landungen in Spidi Flight schalten den Anzug **«Flieger»** frei, himmelblau mit Flügeln auf den Armen. Ohne Hub ändert sich nichts, die Windows- und die Android-App bleiben ohne Extras.
- **Profile gleichen sich mit dem Docker-Server selbst ab.** Ein neues Profil und neue Medaillen erscheinen auf allen Geräten, «Auf dem Server sichern» und «Vom Server holen» braucht es dort nicht mehr.

### Behoben
- Beim Sichern ersetzte der Server das ganze Profil. Jetzt bleibt von beiden Ständen die bessere Medaille.

### Intern
- **Update-Knopf**: Der Ablauf ist jetzt in allen Spidi-Spielen gleich und kommt als Kopie aus dem Spidi Kit (`kit/` in client, server, desktop und scripts). Nach zehn falschen Passwörtern ist der Knopf eine Viertelstunde gesperrt. Ein eingerichteter Helfer läuft ohne Änderung weiter.
- Der Schnee und der Rettungshelikopter kommen neu als Kopie aus dem Spidi Kit (`client/src/kit/`), der Sammlung der gemeinsamen Modelle aller Spidi-Spiele. Am Aussehen ändert sich fast nichts, nur die Besatzung des Helikopters trägt neu eine Maske am Helm. `npm run kit:check` prüft die Kopien, auch in der CI.

### Hinweise
- Vor dem ersten Abgleich legt der Server eine Kopie `data/profiles.json.vor-abgleich` an.
- Physik und Bestzeiten sind unverändert.

## [1.18.1] – 2026-12-31

### Behoben
- **Die Ski verschwinden nicht mehr im Schnee.** Skispuren und Farblinien wurden über die Ski gemalt, am Pistenrand und auf der Startrampe (zum Beispiel am Lauberhorn) ragte zudem das grob gezeichnete Gelände durch die Piste. In Mulden steckten Spitzen und Enden der Ski im Schnee.

## [1.18.0] – 2026-12-31 · M24 Anspruchsvollere Rennen

Nach dem Feedback eines Gamers: Bisher war man in der Hocke von oben bis unten fast überall am schnellsten.

### Geändert
- **Mehr Tempo**: Ski gleiten besser und haben weniger Luftwiderstand, auch flache Stellen bremsen weniger. Auf 25° Gefälle sind es in der Hocke rund 150 statt 120 km/h, aufrecht 103 statt 85.
- **Die Hocke hält keine engen Kurven mehr**: Sie lenkt deutlich träger und rutscht früher. Wer nur in der Hocke fährt, ist auf keiner Piste mehr der Schnellste.
- **Alle Tore neu gesteckt**: schmaler und weiter versetzt. Im Riesenslalom und Super-G führt keine gerade Linie mehr hindurch, in der Abfahrt wechseln Gleitstücke mit engen S aus drei Toren.
- **Kleinere Tore**: Stangen und Fahnen sind niedriger als der Fahrer.
- **Lauberhorn**: schmale Tore vor dem Brüggli und ein Ziel-S, für das man aufstehen muss. Auch auf der Streif sind die Tore an den engen Stellen schmaler.
- **Felsenegg** ist 15 % steiler. Die Originalpisten behalten ihre echten Höhen.
- Mit den Stöcken anschieben geht nur noch aufrecht.
- Computergegner fahren die neue Ideallinie, stehen vor engen Toren auf und reagieren am Start verschieden schnell. Die Lenkhilfe für Kinder trifft auch enge Tore.
- Three.js 0.188 und Vite 8.4.6.

### Hinweise
- **Bestzeiten auf Ski beginnen neu**, in der Rangliste und auf dem Gerät. Die alten Zeiten bleiben gespeichert, zählen aber nicht mehr. Ghosts von früher fahren nicht mehr mit.
- Fahrgefühl und Zeiten auf dem Davoser Schlitten und das Tempo im Funpark bleiben gleich.

## [1.17.0] – 2026-12-29 · M23 Davoser Schlitten

### Neu
- **Rennen auf dem Davoser Schlitten**, vorerst nur auf dem Übungshang Seetal: als vierte Disziplin in Einzelrennen, Splitscreen, Netzwerk und Training. Der Fahrer sitzt auf dem Holzschlitten, lenkt mit den Füssen, lehnt sich für Tempo zurück und bremst mit den Fersen. Der Schlitten ist langsamer als Ski, lenkt träger, rutscht früher und kann nicht hüpfen, über die Schanze fliegt er trotzdem.
- Medaillen, Bestzeit, Rangliste, Ghost und Computergegner gibt es auch für den Schlitten. In den Weltcup gehört er nicht.
- **Drei Stürze gelten jetzt auch zu mehreren**, im Splitscreen und im Netzwerk: Wer zum dritten Mal stürzt, scheidet aus. Der Helikopter holt ihn in seinem Teil des Bildschirms ab, die anderen fahren weiter. Danach schaut er dem Führenden zu und sieht den Stand.

### Geändert
- Die Pistenwahl zeigt nur Pisten, auf denen die gewählte Disziplin gefahren wird.
- Wer im Netzwerk ausscheidet, verschwindet auf den anderen Geräten kurz danach von der Piste.

### Hinweise
- An der Physik der Ski ändert sich nichts, Zeiten und Ghosts bleiben gültig.
- Weltcup, Funpark und Training kennen die Grenze von drei Stürzen weiterhin nicht.

## [1.16.1] – 2026-12-28

### Behoben
- **Der Fahrer zuckt nicht mehr**: Auf unebenen Stellen hob er im schnellen Wechsel ab und setzte wieder auf. Dabei schlugen Arme und Stöcke, und er liess sich kaum lenken. Kleine Wellen schlucken jetzt die Beine, abgehoben wird nur noch für echte Sprünge. Damit fallen auch Stürze weg, die nach einem Mini-Hüpfer ohne sichtbaren Grund kamen.
- Release-Bau: Der Probelauf der Android-App blieb manchmal im Emulator hängen und hielt den Release auf. Jeder Aufruf hat jetzt ein Zeitlimit, die Installation der fertigen App einen zweiten Versuch.

### Hinweise
- Die Physik ändert sich: Bestzeiten bleiben, gespeicherte Ghosts sind ungültig. Die nächste Fahrt ins Ziel wird der neue Ghost.

## [1.16.0] – 2026-12-27 · M22 Neuer Rettungshelikopter

### Neu
- **Helikopter aus [Spidi Flight](https://github.com/defendeggu/spidi-flight)**: runde Kabine mit durchsichtigen Scheiben, zwei Piloten, ummantelter Heckrotor, Winde, Türen und Aufschrift «RETTUNG». Er steht auf jeder Piste am Rand und fliegt nach drei Stürzen den Patienten aus. In der Luft blinken die Lichter.

### Geändert
- Im Rettungsfilm fliegt der Helikopter vom Landeplatz selbst, statt dass ein zweiter gebaut wird.

### Hinweise
- An der Physik ändert sich nichts, Zeiten und Ghosts bleiben gültig. Der Klang ist gleich.

## [1.15.0] – 2026-12-27 · M21 Funpark-Ausbau

### Neu
- **Computergegner im Funpark**: bis zu drei, leicht, mittel oder stark. Sie zeigen Drehungen, Saltos, Grabs und Slides, wählen je nach Flugzeit einen Trick und stürzen auch einmal.
- **Funpark im Netzwerk**: Der Host wählt ihn wie eine Piste, bis zu 8 Fahrer. Tricks und Punkte der anderen sieht man auf jedem Gerät, gezählt werden sie auf dem Server.
- **Rangliste für den Funpark** auf dem Server: der beste Lauf pro Name mit dem besten Trick. Der Server fährt jeden Lauf nach. Zu finden unter «Rangliste» und am Eingang des Funparks.

### Geändert
- Punkte zählen nur noch bis zur Ziellinie.
- Wer im Funpark nicht ins Ziel kommt, steht am Schluss hinter allen anderen.
- Das vierte Feld bei 3 Spielern zeigt im Funpark die Punkte.

### Behoben
- Bei 3 Spielern mit Computergegnern blieb das Bild stehen.

### Hinweise
- An der Physik ändert sich nichts, Zeiten und Ghosts bleiben gültig. Die Bestenliste auf dem Gerät bleibt bestehen.

## [1.14.0] – 2026-12-26 · M20 Fans aus Spidi Run

### Neu
- **Murmeli, Lotti und Flöckli** aus [Spidi Run](https://github.com/defendeggu/spidi-run) stehen in der Ziel-Arena auf dem Schnee, auf jeder Piste und im Funpark. Sie winken, wenn jemand kommt, hüpfen bei der Zieleinfahrt mit beiden Armen in der Luft und schauen dem Fahrer nach. Bei der Siegerehrung jubeln sie zum Podest.
- Wer auf sie zufährt, dem machen sie Platz.

### Hinweise
- An der Physik ändert sich nichts, Zeiten und Ghosts bleiben gültig.

## [1.13.0] – 2026-12-26 · M19 Nur im Heimnetz

### Geändert
- **Das Spiel läuft nur noch im Heimnetz**: Der Server (Docker und Windows-App) antwortet nur Geräten im gleichen Netz. Besucher aus dem Internet bekommen eine Absage, auch über einen Reverse-Proxy oder Tunnel, der `X-Forwarded-For` setzt.
- Docker veröffentlicht den Port nur noch über IPv4, damit der Server die echte Adresse der Besucher sieht.

### Hinweise
- Der Update-Knopf fragt weiterhin bei GitHub nach.
- An der Physik ändert sich nichts, Zeiten und Ghosts bleiben gültig.

## [1.12.0] – 2026-12-26 · M18 Wetter und Nachtrennen

### Neu
- **Wetter**: klar, Schneefall oder Nebel. Im Nebel sieht man nur die nächsten Tore, die Pfeile darüber leuchten durch.
- **Nachtrennen** unter Flutlicht, mit Mond und Sternen, beleuchteten Tribünen und Licht in den Häusern.
- Beides wählt man bei der Piste und im Funpark, im Netzwerk wählt der Host. «Zufall» lost vor jedem Rennen neu aus, im Weltcup also für jede Piste. Das Einzelrennen übernimmt die letzte Wahl.

### Hinweise
- Wetter und Licht ändern nur das Bild. An der Physik ändert sich nichts: Zeiten, Medaillen, Rangliste und Ghosts gelten bei jedem Wetter.

## [1.11.0] – 2026-12-26 · M17 Siegerehrung

### Neu
- **Siegerehrung nach dem Rennen**: Die drei Schnellsten stehen im Zielraum auf dem Podest. Der Sieger bekommt die Medaille umgehängt und einen Blumenstrauss, dazu Konfetti und Jubel.
  - Wer allein fährt, wird geehrt, wenn die Zeit für eine Medaille reicht.
  - Im Weltcup gibt es sie am Schluss für die Gesamtwertung, im Netzwerk auf jedem Gerät.
  - Eine Taste, ein Knopf am Gamepad oder ein Klick überspringt den Film. Ganz ausschalten kann man ihn unter «Steuerung».

### Hinweise
- An der Physik ändert sich nichts, Zeiten und Ghosts bleiben gültig.

## [1.10.0] – 2026-12-26 · M16 Android-App und Update-Knopf

### Neu
- **Android-App**: Jedes Release enthält jetzt auch eine APK-Datei. Das Spiel läuft darin ohne Internet; für Netzwerk, Rangliste und Profile verbindet man sich im Hauptmenü unter «Server» mit dem eigenen Server.
- **Update-Knopf in den Credits**: sucht bei GitHub nach der neuesten Version.
  - Windows-App: lädt den Installer, prüft ihn, installiert und startet neu.
  - Docker: aktualisiert den Server nach Eingabe eines Passworts. Dafür braucht es einmal den Helfer auf dem Host (`scripts/update-docker.sh install`, siehe README). Ohne ihn zeigt der Knopf nur, ob es eine neue Version gibt.
  - Android: führt zur neuen APK.

### Hinweise
- Das Spiel fragt nie von selbst bei GitHub nach, nur beim Druck auf den Knopf.
- Wer 1.9.1 oder älter hat, installiert 1.10.0 noch von Hand.
- An der Physik ändert sich nichts, Zeiten und Ghosts bleiben gültig.

## [1.9.1] – 2026-12-26

### Neu
- **Beaver Creek**: drei weitere Stellen des offiziellen Streckenplans mit Namen und Tafeln, «Rahlves' Roll», «Ligety's Legacy» und «Miller's Revenge». Damit sind es alle 15.

### Hinweise
- An der Strecke ändert sich nichts, Zeiten und Ghosts bleiben gültig.

## [1.9.0] – 2026-12-26 · M15 Beaver Creek wie in echt

### Neu
- **Beaver Creek** folgt der Rennlinie der Männer-Abfahrt, eingemessen auf dem Streckenplan des Veranstalters: flacher Flyway durch den Wald, über den Brink in den Steilhang, die hängende Rechtskurve am Talon und die Senke Abyss.
- **Die sechs Sprünge** Peregrine, Goshawk, Screech Owl, Golden Eagle, Harrier und Red Tail liegen auf den Höhen des offiziellen Längsprofils.
- 12 Stellen mit Namen, im Rennen eingeblendet und auf Tafeln an der Piste.
- Wald und Häuser aus OpenStreetMap, im Hintergrund bewaldete Hügelzüge statt Felszacken.

### Behoben
- **Höhen in Beaver Creek**: Der Höhendienst hatte den Kartenausschnitt verzerrt, das Gelände lag bis zu 60 m daneben. Die anderen Originalpisten sind nicht betroffen.

### Hinweise
- In Beaver Creek beginnen Bestzeiten und Rangliste neu, weil die Strecke eine andere ist.
- Zeiten auf den anderen Pisten bleiben. Alle Ghosts werden ungültig; die nächste Fahrt ins Ziel wird der neue.

## [1.8.1] – 2026-12-26

### Behoben
- **Ghost «eigene Bestzeit» fuhr nicht mit**, wenn die Bestzeit aus einer älteren Version stammte: Ihre Aufzeichnung passt nicht mehr zur Physik, und eine neue gab es erst mit einer neuen Bestzeit. Jetzt wird die beste Fahrt seit der Umstellung zum Ghost, auch wenn sie langsamer ist.
- Beim Ghost aus der Rangliste fährt der Beste mit, der noch eine Aufzeichnung hat. Vorher fuhr niemand mit, wenn Platz 1 keine mehr hatte.

### Geändert
- Die Pistenwahl zeigt, mit welcher Zeit der eigene Ghost mitfährt, oder dass es noch keinen gibt.
- Die Tests haben mehr Zeit: Auf einem ausgelasteten Rechner brach sonst der Docker-Build ab.

## [1.8.0] – 2026-12-26 · M14 Funpark

### Neu
- **Funpark** im Hauptmenü, für 1 bis 4 Spieler im Splitscreen: vier Reihen Schanzen, dazwischen drei Reihen Rails und Boxen. Links ist es leicht, rechts schwer. Es zählen Punkte, nicht die Zeit.
- **Tricks**: Lenken dreht den Fahrer in der Luft, Hocke und Bremse machen Front- und Backflip, Sprungtaste halten ist ein Grab. Am Gamepad geht das auch mit dem rechten Stick. Wer rechtzeitig loslässt, landet sauber, sonst gibt es weniger Punkte oder einen Sturz.
- **Rails und Boxen**: gerade auffahren oder aufspringen. Quer rutschen gibt doppelte Punkte.
- Medaillen nach Punkten und eine Bestenliste auf dem Gerät. Der gleiche Trick gibt beim zweiten Mal die Hälfte, danach ein Viertel.
- **Gamepad weg?** Das Spiel hält an und sagt, wessen Gamepad fehlt. Im Netzwerk-Rennen erscheint nur der Hinweis.

### Geändert
- **Übungshang Seetal**: Im Hintergrund liegen jetzt voralpine Hügelzüge mit Wald auf den Kuppen statt Gebirge.

### Behoben
- Fiel ein Gamepad kurz aus (Standby, Funk), rutschten die anderen einen Platz nach vorn: Sie steuerten den falschen Fahrer, und einer hatte keine Steuerung mehr. Jedes Gamepad behält jetzt seinen Platz, auch wenn es wiederkommt.
- Hoch oder runter auf dem Steuerkreuz blockierte das Lenken mit dem Stick.

### Hinweise
- Der Funpark ist nicht im Weltcup, nicht im Netzwerk und nicht in der Rangliste des Servers.
- An den Rennpisten ändert sich nichts, alle Zeiten und Ghosts bleiben gültig.

## [1.7.1] – 2026-12-24

### Geändert
- **Riesenslalom am Chuenisbärgli** wie im echten Rennen gesteckt: 51 statt 33 Tore, weiter nach links und rechts versetzt. Ein guter Lauf dauert jetzt rund 1:15 statt 1:01.

### Hinweise
- Frühere Zeiten im Riesenslalom am Chuenisbärgli zählen nicht mehr. Alle anderen Zeiten bleiben, auch Abfahrt und Super-G auf dieser Piste.
- Ältere Einträge der Rangliste verlieren ihren Ghost (`PHYSICS` 7).

## [1.7.0] – 2026-12-24 · M13 Chuenisbärgli wie in echt

### Neu
- **Namen der Stellen am Chuenisbärgli**: Kanonenrohr, Schnittenmedli, Wintertal, Slalomstart, Chäla, Giisbrunni und Zielhang. Sie stehen beim Fortschrittsbalken, wenn man allein fährt, und auf roten Tafeln am Pistenrand.
- **Sessellift** über dem Start- und dem Zielhang, dazu Wald, Hütten und das Dorf hinter dem Ziel nach der Karte.

### Geändert
- Chuenisbärgli: Nach der Chäla geht es jetzt wie in Wirklichkeit in einer scharfen Rechtskurve über den Giisbrunni in den geraden, steilen Zielhang. Das Wintertal hängt nach rechts weg. Breiten und Zwischenzeiten entsprechen dem Original.
- Gämsen und Steinböcke sind ruhiger: Sie stehen meist da und springen weniger oft, weniger hoch und weniger weit.

### Behoben
- Auf dem iPhone war das Bild nach dem Drehen verzerrt, die Fahrer wirkten gestaucht.

### Hinweise
- Die Piste ist neu (`PHYSICS` 6): Ältere Einträge der Rangliste verlieren ihren Ghost.

## [1.6.0] – 2026-12-23 · M12 Wildtiere und Jubel

### Neu
- **Gämsen und Steinböcke** neben jeder Piste: Kleine Rudel stehen hinter dem Netz, äsen und springen davon, wenn jemand vorbeifährt. Auf die Piste kommen sie nie.
- **Echter Jubel** im Ziel: Aufnahmen von Publikum mit Pfiffen und Applaus statt künstlichem Rauschen.

### Geändert
- Der Jubel ist nochmals lauter, vor allem bei der Einfahrt ins Stadion und bei einer Bestzeit. Die Kuhglocken bleiben, wie sie sind.

## [1.5.0] – 2026-12-23 · M11 Streif wie in echt

### Neu
- **Namen der Stellen an der Streif**: Startschuss, Mausefalle, Karussell, Steilhang, Brückenschuss, Gschöss, Alte Schneise, Seidlalmsprung, Seidlalmkurve, Lärchenschuss, Oberhausberg, Hausbergkante, Querfahrt, Zielschuss und Zielsprung. Sie stehen beim Fortschrittsbalken, wenn man allein fährt, und auf roten Tafeln am Pistenrand.
- **Echte Umgebung an der Streif**: Wald und Häuser stehen dort, wo sie auf der Karte sind, auch die Seidlalm neben ihrem Sprung. Dazu kommen die Schneise durch den Wald, Lärchen und die Schutzwand an der Mausefalle.
- **Echte Kuhglocken** im Ziel: Aufnahmen statt künstlicher Töne.

### Geändert
- Streif: Die Sprünge liegen jetzt an den echten Geländekanten, neu sind Seidlalmsprung, Hausbergkante und Zielsprung. Die Piste ist an der Ausfahrt aus dem Steilhang und im Brückenschuss schmaler, in der Alten Schneise und im Zielschuss breiter.

### Hinweise
- Die Piste ist neu (`PHYSICS` 5): Ältere Einträge der Rangliste verlieren ihren Ghost.

## [1.4.1] – 2026-12-23

### Geändert
- Jubel und Kuhglocken im Ziel sind deutlich lauter, die Glocken heben sich besser vom Publikum ab.
- Sehr laute Stellen übersteuern auch bei voller Lautstärke nicht mehr.

## [1.4.0] – 2026-12-23 · M10 Lauberhorn und Rettung

### Neu
- **Brüggli-S mit Brücke**: Am Lauberhorn führt die Piste über eine schmale Brücke mit Geländer, darunter ein Graben mit Bach. Kurz danach, bei der Wasserstation, fährt man durch den Bogen unter der Bergbahn hindurch. Beide Stellen liegen dort, wo sie auch in Wirklichkeit sind.
- **Namen der Stellen**: Wer am Lauberhorn allein fährt, sieht oben beim Fortschrittsbalken, wo er gerade ist (Hundschopf, Minschkante, Brüggli-S, Haneggschuss, Ziel-S und weitere).
- **Drei Stürze**: Im Einzelrennen ist nach dem dritten Sturz Schluss. Ein kurzer Film zeigt, wie der Helikopter den Patienten am Seil ausfliegt. Eine Taste oder ein Klick überspringt ihn. Im Weltcup, im Splitscreen, im Netzwerk und für Computergegner gilt die Regel nicht.
- **Rettungshelikopter**: Auf jeder Piste steht er auf einem Landeplatz am Rand.
- **Rote Ziellinie** am Boden unter dem Ziel-Banner.

### Geändert
- **Jubel und Kuhglocken** sind schon bei der Einfahrt ins Zielstadion deutlich zu hören, lauter und voller als bisher.
- Lauberhorn: Zwei Sprünge liegen neu an ihrer richtigen Stelle, beim Brüggli-S und bei der Wasserstation ist die Piste enger.

### Hinweise
- Die Pisten sind neu (`PHYSICS` 4): Ältere Einträge der Rangliste verlieren ihren Ghost.

## [1.3.0] – 2026-12-23 · M9 Originalpisten

### Neu
- **Vier Originalpisten**: Kitzbühel (Streif), Wengen (Lauberhorn), Adelboden (Chuenisbärgli) und Beaver Creek. Die Linie stammt aus OpenStreetMap, das Gelände aus offenen Höhenmodellen. Breiten, Sprünge und Tore sind eigene Annahmen.
- **Zusammenstösse**: Wer einen anderen Fahrer leicht berührt, prallt leicht ab. Bei einem harten Aufprall stürzen beide. Nach einem Sturz ist man kurz geschützt. Gilt auch für Computergegner und im Netzwerk, dort entscheidet der Server. Mit Hilfe gibt es weiterhin keine Stürze.
- **Runde Tribüne**: Sie umschliesst den Zielraum jetzt ganz. Auch das Netz schliesst sich hinter dem Ziel im Halbkreis.
- **Karte** oben rechts mit der Piste und allen Fahrern, im Splitscreen in jedem Feld.
- **Steuerung wählen**: In der Lobby wählt jeder Spieler sein Gerät: Pfeiltasten, WASD, ein Gamepad oder Touch. Ist es schon vergeben, tauschen die beiden. „+ Spieler“ fügt jemanden hinzu, ohne dass er seine Taste drücken muss.

### Geändert
- **Pistenwahl**: Ein Klick wählt die Piste nur noch aus. Gestartet wird mit dem Knopf „Rennen starten“ oder „Training starten“.
- Der Weltcup führt über alle sieben Pisten.
- Nach dem ersten Zieleinlauf bleiben den anderen 90 statt 60 Sekunden, weil die neuen Pisten länger sind.

### Hinweise
- Physik und Pisten sind neu (`PHYSICS` 3): Ältere Einträge der Rangliste verlieren ihren Ghost.

### Intern
- `scripts/import-track.mjs` erzeugt Linie und Gelände der Originalpisten neu. Das Spiel selbst lädt nichts aus dem Internet.

## [1.2.0] – 2026-12-23 · M8 Rennstimmung und Einzelspieler

### Neu
- **Einzelrennen**: ein Knopf im Hauptmenü startet direkt, mit dem letzten Profil und der letzten Piste.
- **Computergegner**: bis zu 3, in den Stärken leicht, mittel und stark. Sie fahren mit der gleichen Physik wie die Spieler. Rennen gegen sie zählen für die Rangliste, der Server rechnet die Gegner mit.
- **Starthäuschen** mit steiler Rampe, Startboxen und Uhr. Abstossen im richtigen Moment gibt Tempo.
- **Zielhang** mit Tribüne, jubelndem Publikum und Fahnen.
- **Musik** im Menü, vor dem Start und im Ziel, mit eigenem Lautstärke-Regler.
- **Sprungweiten**: nach der Landung angezeigt, die weiteste im Ergebnis, dazu eine Rekordliste pro Piste. Die Weite ermittelt der Server.
- **Figuren**: weiblich oder männlich wählbar, neuer Anzug „Käse“ im Stil der 90er-Jahre.

### Geändert
- **Stürze**: Wer an einem Tor einfädelt, stürzt. Streifen kostet Tempo. Netze führen schon bei weniger Tempo zum Sturz. Mit Hilfe gibt es weiterhin keine Stürze.
- **Tastatur getauscht**: Spieler 1 fährt mit den Pfeiltasten, Spieler 2 mit WASD. Wer allein fährt, kann beides benutzen.
- Automatisch gesetzte Tore schwingen in engen Kurven weniger aus.

### Hinweise
- Physik und Pisten sind neu (`PHYSICS` 2): Ältere Einträge der Rangliste verlieren ihren Ghost.

## [1.1.0] – 2026-12-23 · M7 Releases und Windows-App

### Neu
- **Windows-App** mit Installer: Spiel und Server laufen in einem eigenen Fenster, ohne Docker und ohne Browser. `F11` schaltet das Vollbild um.
  - Andere Geräte im Heimnetz können mitspielen. Die Netzwerk-Lobby zeigt die Adresse, die sie im Browser öffnen.
  - Rangliste, Profile und Einstellungen bleiben bei Updates und beim Deinstallieren erhalten.
- **GitHub-Releases**: Jeder Versions-Tag baut den Installer auf Windows, installiert und startet ihn zur Probe und hängt ihn mit den Neuerungen ans Release.

### Intern
- Neuer Ordner `desktop/` (Electron, eigenes `package.json`). Docker und die Web-Version laden kein Electron.
- CI prüft Typen und Bundle der App.

## [1.0.0] – 2026-12-23 · M6 Rangliste, Ghosts, Profile

### Neu
- **Rangliste** auf dem Server: die besten 50 pro Piste und Disziplin, dauerhaft gespeichert. Es zählt die beste Fahrt pro Name.
  - Jede Zeit kommt mit den Eingaben der Fahrt zum Server, und der rechnet sie nach. Passt die Zeit nicht zur Fahrt, wird sie abgelehnt.
  - Netzwerk-Rennen kommen direkt vom Server in die Rangliste.
- **Ghosts**: allein gegen die eigene Bestzeit, gegen Platz 1 oder gegen eine Fahrt aus den besten 10 der Rangliste („Herausfordern“).
- **Super-G und Riesenslalom** auf allen Pisten, auch im Netzwerk.
- **Weltcup**: alle Pisten nacheinander für 1 bis 4 Spieler, mit Punkten nach Platz und Gesamtwertung.
- **Medaillen** in Bronze, Silber und Gold pro Piste und Disziplin.
- **Profile** für jeden Spieler: Name, Anzug, Helm, Ski, grosse oder kleine Figur, Hilfe und Medaillen. Medaillen schalten weitere Farben frei. Auf Wunsch auch auf dem Server gesichert (ausschalten mit `PROFILES=off`).

### Geändert
- Tore im Riesenslalom stehen etwas weiter auseinander, damit jede Piste ohne Fehler fahrbar ist.
- Das Hauptmenü hat Knöpfe für Weltcup, Rangliste und Profile.

### Sicherheit
- Replays: Länge begrenzt, immer mit den Standardwerten nachgerechnet, Anfragen pro Adresse begrenzt, eine Prüfung nach der anderen. Namensfilter für die Rangliste.

### Hinweise
- Mit Hilfe gefahrene Zeiten zählen nicht für die Rangliste und bringen höchstens Bronze.
- Bei Änderungen an Physik oder Pisten `PHYSICS` in `shared/src/leaderboard.ts` erhöhen, dann verlieren alte Einträge ihren Ghost.

## [0.6.0] – 2026-12-23 · M5 Netzwerk-Modus

### Neu
- **Netzwerk-Rennen** für bis zu 8 Fahrer auf mehreren Geräten, pro Gerät 1 bis 2 Spieler (Splitscreen und Netz zusammen).
  - Räume mit Code: Jemand eröffnet einen Raum und ist Host, die anderen treten bei und melden sich bereit. Der Host wählt die Piste und startet.
  - Gemeinsamer Start über abgeglichene Uhren, fremde Fahrer werden flüssig nachgeführt.
  - **Der Server ist Schiedsrichter**: Er rechnet die Eingaben jedes Fahrers mit der gleichen Simulation nach. Tore und Zeiten kommen nie vom Gerät eines Spielers.
  - Wer die Verbindung verliert, ist „nicht im Ziel“, das Rennen läuft weiter. Geht der Host, übernimmt der nächste.
- **Windschatten**: Knapp hinter einem anderen Fahrer sinkt der Luftwiderstand um bis zu 25 %, auch im Splitscreen.
- **Hilfe für Kinder**: Schalter pro Spieler in der Lobby. Lenkt sanft zur Ideallinie durch die Tore, keine Stürze. Zeiten mit Hilfe zählen nicht als Bestzeit.
- Acht Anzugfarben.
- Debug-Overlay: Windschatten, Hilfe, Ping, Uhr und Korrekturen im Netz.

### Sicherheit
- WebSocket nur von der eigenen Seite, Grenzen für Nachrichtengrösse und -rate, Verbindungen (gesamt und pro Adresse) und Räume. Jede Nachricht wird geprüft, ein Fehler in einem Raum beendet den Server nicht.
- `TRUST_PROXY`: Adresse des eigenen Reverse-Proxys. Nur ihm glaubt der Server die Adresse des Besuchers.

### Intern
- `game.ts` aufgeteilt: Fahrer im Bild, Rückmeldungen, Übersicht und fremde Fahrer liegen in `client/src/game/`.
- Neue Laufzeit-Abhängigkeit im Server: `ws` (wie im Konzept vorgesehen).

## [0.5.2] – 2026-12-22 · M4.2 Bildqualität

### Neu
- **Neue Skifahrer**: ein durchgehender, runder Körper statt einzelner Zylinder und Kugeln. Knie, Hüfte und Schultern biegen sich ohne Nähte.
  - Rennanzug mit Streifen, Startnummer pro Spieler, Helm mit Brille, Schalenschuhe, taillierte Ski, gebogene Stöcke.
  - Haltungen neu: flache Hocke, Kurvenlage mit gestrecktem Aussenbein, Stockstoss, Sturz mit rudernden Armen.
- **Berge als echtes Gelände** mit Licht, Fels, Wald und Dunst in den Tälern. Sie schliessen lückenlos an die Piste an.
- **Himmel, Sonne, Schatten**: tiefe Wintersonne von der Seite, blaue Schatten, eigener Himmel mit Schleierwolken.
- **Tore gut sichtbar**: grosse leuchtende Flaggen, rote Linie im Schnee, gelbe Pfeile über dem nächsten Tor und ein Richtungspfeil mit Distanz im HUD.
- Blaue Farblinien entlang der Rennlinie, wie auf echten Pisten.
- Tannen mit Ästen und Schnee.
- Das Hauptmenü zeigt den Skifahrer gross neben den Knöpfen.
- Debug-Overlay: nächstes Tor.
- Tests: Haltungen und Gelenke, geschlossene Körperoberfläche, sichtbare Pistenfläche.

### Behoben
- **Die gewalzte Piste war seit 0.2.0 unsichtbar**, ihre Fläche zeigte nach unten. Jetzt sieht man Rillen, Walzspuren und eisige Stellen. Auch die blauen Linien an den Schanzen waren betroffen.
- Schneestaub ist feiner und verdeckt den Fahrer nicht mehr.
- Graue Wand unter den Bergen und harte weisse Kante am Geländerand entfernt.
- Die Menükamera flog beim ersten Laden manchmal weg.

### Hinweise
- Das Bild braucht mehr Rechenleistung als 0.5.0. Bei zu wenig Bildern pro Sekunde sinkt die Auflösung automatisch, sonst hilft die Stufe *Niedrig*.

## [0.5.1] – 2026-12-22 · M4.1 Fehler beheben

### Behoben
- **Server-Absturz durch abgebrochene Downloads**: Jeder Abbruch liess eine Datei offen, bis der Prozess abstürzte. Dateien werden jetzt immer geschlossen, Lesefehler ergeben Status 503.
- **Rennen ohne Ende**: 60 Sekunden nach dem ersten Zieleinlauf, spätestens nach 10 Minuten, ist Schluss. Wer dann noch fährt, steht als „nicht im Ziel“ am Ende der Rangliste. Die letzte Minute zeigt das HUD an.
- **Bestzeiten** werden im Debug-Modus nicht mehr gespeichert (verstellte Regler, Teleport).
- Stürze nach der Ziellinie zählen nicht mehr.
- Fehlende Dateien unter `/assets/` ergeben 404 statt der Startseite.
- Splitscreen mit 3 Spielern: Der Schatten im Übersichtsfeld folgt dem Führenden, das Startbanner verdeckt die Sicht nicht mehr.
- Grafikspeicher wird beim Verlassen einer Piste vollständig freigegeben.
- Das Hauptmenü passt auf Handys im Querformat, hohe Menüs lassen sich scrollen.
- Grafikstufe Hoch: Die von Three.js entfernten weichen Schatten sind durch feinere ersetzt.

### Neu
- **Lautstärke** (Aus, Leise, Normal, Laut) im Hauptmenü und in der Pause, Taste **M** schaltet stumm.
- Das Spiel pausiert, wenn der Tab in den Hintergrund geht.
- Debug-Overlay: DNF und Zeitlimit.

## [0.5.0] – 2026-12-21 · M4 Grafik-Polish + Sound

### Neu
- **Zwei neue Pisten**:
  - *Abfahrt Felsenegg*: knapp 2 km, 600 m Höhenunterschied, zwei Schanzen, Wellenbahn, 8 Tore, 3 Zwischenzeiten, Wald im Ziel.
  - *Gletscherblick*: 1,4 km, steil und schnell (bis 130 km/h), eine Schanze, 4 Tore, Felsen im unteren Teil.
- **Skispuren**: Zwei feine Rillen hinter jedem Fahrer, die mit dem Alter verblassen. Unterbrochen bei Sprüngen, Stürzen und Neustart.
- **Schneegischt und Pulver**: Gischt beim Rutschen, Bremsen und im Tiefschnee, eine Pulverwolke beim Sturz und ein kleiner Schwall bei der Landung. Die Menge hängt von der Grafikstufe ab.
- **Glitzernder Schnee**: Einzelne Körner funkeln je nach Blickwinkel (auf Mittel und Hoch).
- **Berge am Horizont** in drei Ketten mit Schneegrenze und Dunst statt der bisherigen Kegel.
- **Zielarena**: Zuschauer hinter den Netzen, Banner „SPIDI SKI“ und „ZIEL“. Das Publikum wippt und jubelt, wenn jemand ins Ziel kommt.
- **Ton**: Publikum mit Kuhglocken in Zielnähe, Jubel beim Zieleinlauf.
- **Figur**: Die Knie federn harte Landungen ab.
- **Speed-Lines** ab 75 km/h und eine leichte Vignette pro Feld (Post-FX in CSS, auch im Splitscreen).
- Debug-Overlay: Anzahl Schneepartikel und Spurpunkte.
- Tests: Skispuren (Abstand, Unterbrechung, feste Länge).

### Hinweise
- Ein Bloom-Effekt war geplant. Er hat das ganze Bild verschleiert (Ursache nicht abschliessend geklärt) und wurde durch die Vignette ersetzt.
- `npm run assets` (CC0-Modelle) ist noch nicht nötig: Alle Modelle und Texturen entstehen weiterhin prozedural im Code.

## [0.4.0] – 2026-12-21 · M3 Splitscreen + Lobby

### Neu
- **Lobby mit Geräte-Zuweisung**: Nach *Rennen* oder *Training* drückt jeder seine Taste zum Beitreten.
  - Beitreten mit Leertaste (Tastatur links), Enter (Tastatur rechts), ✕ / A am Gamepad oder Tippen auf dem Handy.
  - Jedes Gerät bekommt den nächsten freien Platz mit Farbe, Name und Figur.
  - Austreten mit ○ / B, Rücktaste oder dem Knopf auf der Karte.
  - Nochmals drücken, Start / Options oder *Weiter* führt zur Pistenwahl.
  - Namen sind in der Lobby änderbar und werden gespeichert. Ein einzelner Spieler fährt wie bisher mit allen Geräten.
- **Splitscreen für 2 bis 4 Spieler**: ein Renderer mit einem Feld pro Spieler.
  - 2 Spieler übereinander oder nebeneinander (in der Lobby wählbar), 3 und 4 Spieler im 2×2-Raster.
  - Bei 3 Spielern zeigt das vierte Feld den Führenden von oben und den Stand.
- **HUD pro Feld** mit Name in der Spielerfarbe und Live-Platzierung. Hinweise passend zum Gerät.
- **Ergebnis** im Splitscreen: Rangliste mit Zeit, Abstand, Toren und Stürzen; die schnellste Zeit zählt als Bestzeit.
- **Geister-Fahrer**: Fahrer kollidieren nicht. Wer der Kamera nahe kommt, wird halbdurchsichtig.
- **Touch-Steuerung** für Handy und Tablet (quer):
  - Lenkfeld links (oder Neigen, unter *Steuerung* wählbar, mit iOS-Freigabe).
  - Knöpfe für Hocke, Bremse und Sprung/Abstossen, dazu Kamera und Pause.
  - Hinweis, das Gerät quer zu halten.
- **Dynamische Auflösung**: Fällt die Bildrate unter das Ziel (60 FPS, auf Niedrig 30 FPS), sinkt die Auflösung stufenweise bis 60 % und steigt wieder, wenn Luft ist. Die Anzeige steht im Debug-Overlay.
- **Schatten** pro Feld um den jeweiligen Spieler. Bei 3–4 Spielern auf Mittel werfen die Bäume keine Schatten mehr (ein Schattendurchgang pro Feld).
- Wald und Felsen in 120-m-Blöcken: Die Kamera überspringt, was sie nicht sieht.
- Esc pausiert auch, wenn niemand auf der Tastatur spielt.
- Tests: Plätze in der Lobby (Beitreten, Austreten, Gerätezuteilung), Platzierung, Neigungs-Lenkung, dynamische Auflösung, gespeicherte Einstellungen (auch das Namensfeld älterer Versionen).

### Behoben
- Ein Menü übernahm den gemerkten Fokus eines anderen Bildschirms (z. B. stand die Pistenwahl auf *Zurück*).
- Ein Gamepad-Knopf, der beim Bildschirmwechsel noch gedrückt war, löste im nächsten Menü sofort den ersten Knopf aus.

## [0.3.0] – 2026-12-21 · M2 Sprünge, Stürze, Rennen

### Neu
- **Schanzen (Kicker)** im Pistenformat: Anlauf, der zur Kante hin steiler wird, dahinter ein Buckel zurück auf den Hang. Die Schanze liegt nur auf der Piste und läuft am Rand aus. Wer über die Kante fährt, hebt ab. Blaue Farblinien markieren Anlauf und Kante.
- **Sprungtaste** (gleiche Taste wie Abstossen): Kurz vor der Kante gedrückt (Pre-Jump, Fenster 150 ms) springt man höher und weiter. Bei Tempo auf flachem Stück gibt es einen kleinen Hüpfer, langsam stösst man weiter mit den Stöcken ab.
- **Landung und Sturz**: Wer schräg landet, verliert Tempo. Ab 35° zwischen Ski und Flugrichtung oder bei zu hartem Aufprall stürzt man, ebenso bei einem schnellen Netz-Treffer. Der Sturz ist eine gespielte Rolle mit Liegen und Aufstehen. Nach 1,5 s geht es auf der Piste weiter, die Zeit läuft mit. Im Debug-Overlay lassen sich Stürze abschalten (Kindermodus).
- **Rennmodus** (Hauptmenü → *Rennen*): 3-s-Countdown mit Piepsern und „LOS!“, Richtungstore (rote Flaggen, 12 m breit, verpasst = +3 s), drei Zwischenzeiten mit Vergleich zur Bestzeit (grün schneller, rot langsamer), Ziellinie mit Zeitmessung zwischen zwei Ticks.
- **Ergebnis-Bildschirm**: Endzeit auf Hundertstel, neue Bestzeit, Zwischenzeiten mit Abstand, verpasste Tore, Stürze; *Nochmal*, *Andere Piste*, *Hauptmenü*.
- **Lokale Bestzeiten** pro Piste (im Browser gespeichert), sichtbar in der Pistenwahl.
- HUD: Countdown, Torzähler mit verpassten Toren, Zwischenzeit. Ton für Countdown, Tor, verpasstes Tor, Zwischenzeit, Sprung und Sturz.
- Ideallinie durch die Tore (`shared/src/race/race.ts`): Danach fahren der Bot und die Debug-Anzeige. Generierte Tore (`'auto'`) für spätere Disziplinen.
- Debug-Overlay: Sturz- und Sprung-Regler, Sturz-Zustand, Pre-Jump-Bereitschaft, Rennzeit und Tore; Knopf *Vor die Schanze*. Figuren-Ansicht `?figur=1&p=6` zeigt den Sturz. `?race=<id>` startet direkt ein Rennen.
- Tests: Schanze (Flugzeit, Pre-Jump weiter, zu früh gedrückt), Hüpfer, Sturz bei schräger oder harter Landung und am Netz, Neustart auf der Piste, Kindermodus, Countdown, Tore, Strafzeit, Zwischenzeiten, Zielzeit, lokale Bestzeiten. **Der Bot fährt den Übungshang durch alle Tore ohne Sturz ins Ziel.**

### Geändert
- Übungshang: Schanze 2 m hoch, sanftere Wellen (1 m, 30 m lang).
- Die Ziellinie (35 m vor dem Pistenende) ist jetzt Teil der gemeinsamen Spiellogik.
- Der Referenz-Hash der Simulation ist neu, alte Aufzeichnungen passen nicht mehr.

### Behoben
- Der Test der Tastatur-Lenkung (seit 0.2.1) lief in Node nicht, weil er das Eingabe-Modul mit Browser-Zugriff lud. Die Lenk-Rampe liegt jetzt in `client/src/input/keyRamp.ts` ohne DOM.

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
