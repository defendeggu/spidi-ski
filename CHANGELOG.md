# Changelog

Alle wichtigen Änderungen an Spidi Ski. Versionen nach [SemVer](https://semver.org/lang/de/).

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
