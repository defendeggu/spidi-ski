# Spidi Ski ⛷️

Ski-Abfahrtsrennen im Browser – Schwesterprojekt von [Spidi Race](https://github.com/defendeggu/spidi-race)
und [Spidi Run](https://github.com/defendeggu/spidi-run), im gleichen Stil und mit der gleichen Technik:
Three.js, TypeScript, Vite, Node, Docker, Splitscreen für bis zu 4 Spieler, Gamepad (PlayStation & Xbox).

Das Konzept mit allen Meilensteinen: [docs/KONZEPT.md](docs/KONZEPT.md) · Änderungen: [CHANGELOG.md](CHANGELOG.md)

![Übungshang Seetal](docs/uebungshang.png)

## Stand: Version 0.2.1 (Meilensteine M0 und M1)

**Training auf dem Übungshang „Seetal“**: freie Fahrt mit Carven, Rutschen, Hocke, Pflug, Abstossen, kleinen
Sprüngen über Wellen, Tiefschnee und Sicherheitsnetzen; Verfolger- und Helmkamera; Tastatur und Gamepad.
Countdown, Tore, Zeiten und Ergebnis folgen mit M2, Splitscreen mit M3.

| Aktion | Tastatur | PlayStation | Xbox |
| --- | --- | --- | --- |
| Lenken | `A` / `D` | linker Stick | linker Stick |
| Hocke | `W` | R2 (analog) | RT (analog) |
| Bremsen | `S` | L2 | LT |
| Abstossen | Leertaste | ✕ | A |
| Kamera | `C` | △ | Y |
| Pause | `Esc` | Start | Start |

Entwickler-Hilfen: `?debug=1` (Fahrgefühl-Regler, Ideallinie, Zustand), `?track=uebungshang` (direkt auf die Piste) und `?figur=1` (Figur aus der Nähe).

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
