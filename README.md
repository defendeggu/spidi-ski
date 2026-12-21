# Spidi Ski ⛷️

Ski-Abfahrtsrennen im Browser – Schwesterprojekt von [Spidi Race](https://github.com/defendeggu/spidi-race)
und [Spidi Run](https://github.com/defendeggu/spidi-run), im gleichen Stil und mit der gleichen Technik:
Three.js, TypeScript, Vite, Node, Docker, Splitscreen für bis zu 4 Spieler, Gamepad (PlayStation & Xbox).

Das Konzept mit allen Meilensteinen: [docs/KONZEPT.md](docs/KONZEPT.md) · Änderungen: [CHANGELOG.md](CHANGELOG.md)

## Stand: Version 0.1.0 (Meilenstein M0)

Gerüst: Menü, Grafikstufen, Gamepad-Erkennung, Server mit Health-Check, Docker und CI.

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
