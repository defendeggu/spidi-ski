# Spidi Ski ⛷️

Ski-Abfahrtsrennen im Browser – Schwesterprojekt von [Spidi Race](https://github.com/defendeggu/spidi-race)
und [Spidi Run](https://github.com/defendeggu/spidi-run), im gleichen Stil und mit der gleichen Technik:
Three.js, TypeScript, Vite, Node, Docker, Splitscreen für bis zu 4 Spieler, Gamepad (PlayStation & Xbox).

Das Konzept mit allen Meilensteinen: [docs/KONZEPT.md](docs/KONZEPT.md) · Änderungen: [CHANGELOG.md](CHANGELOG.md)

![Übungshang Seetal](docs/uebungshang.png)

## Stand: Version 0.3.0 (Meilensteine M0 bis M2)

**Rennen und Training auf dem Übungshang „Seetal“**: Countdown, Richtungstore (verpasst = +3 s),
Zwischenzeiten, Ziel mit Ergebnis-Bildschirm und lokaler Bestzeit. Schanze mit Pre-Jump, Stürze bei schräger
oder harter Landung, danach Neustart auf der Piste. Dazu Carven, Rutschen, Hocke, Pflug, Abstossen,
Tiefschnee und Sicherheitsnetze; Verfolger- und Helmkamera; Tastatur und Gamepad. Splitscreen folgt mit M3.

| Aktion | Tastatur | PlayStation | Xbox |
| --- | --- | --- | --- |
| Lenken | `A` / `D` | linker Stick | linker Stick |
| Hocke | `W` | R2 (analog) | RT (analog) |
| Bremsen | `S` | L2 | LT |
| Abstossen / Sprung | Leertaste | ✕ | A |
| Kamera | `C` | △ | Y |
| Pause | `Esc` | Start | Start |

Entwickler-Hilfen: `?debug=1` (Fahrgefühl-Regler, Ideallinie, Zustand), `?track=uebungshang` (direkt ins Training), `?race=uebungshang` (direkt ins Rennen) und `?figur=1` (Figur aus der Nähe).

![Hauptmenü](docs/menu.png)

## Starten

```bash
docker compose up -d --build
# → http://localhost:8092   (anderer Port: SPIDI_SKI_PORT=9000 docker compose up -d)
```

Entwicklung (Node 22):

```bash
npm install
npm run dev        # Client http://localhost:5173, Server :8092
npm test
npm run typecheck
npm run build && npm start
```

## Versionen

Spidi Ski folgt [Semantic Versioning](https://semver.org/lang/de/). Jeder Meilenstein des Konzepts hebt die
Minor-Version (M0 = 0.1.0, M1 = 0.2.0, …, M6 = 1.0.0).

## Lizenz

MIT – siehe [LICENSE](LICENSE). Created by Adrian S. and Anthropic Claude.
