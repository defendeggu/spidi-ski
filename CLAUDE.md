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
- cd desktop && npm start   # Windows-App lokal (Electron, eigenes package.json)
- node android/build.mjs --test   # Android-App (braucht Android-SDK und JDK; sonst baut sie der Workflow apps.yml im PR)
- npm run assets     # CC0-Assets laden (ab M4)
- node scripts/import-track.mjs [id]   # Originalpisten aus Geodaten erzeugen (shared/src/tracks/geo/, nicht von Hand ändern)

## Regeln
- Spiellogik gehört nach shared/, ohne DOM- oder Three.js-Import. Feste 60 Hz, deterministisch.
- Alle Fahrgefühl-Werte in shared/src/skier/tuning.ts, keine Magic Numbers in der Logik.
- Pisten sind Daten in shared/src/tracks/. Nach jeder Pistenänderung: npm test (Validierung + Bot-Fahrt).
- Der Referenz-Hash in shared/src/sim/sim.test.ts ändert sich bei jeder Physik- oder Pistenänderung:
  bewusst mit `npx vitest run -u` erneuern und `PHYSICS` in shared/src/leaderboard.ts erhöhen (alte Replays werden ungültig).
- Splitscreen: ein Renderer, Scissor-Viewports. Keine zweite WebGL-Instanz.
- UI-Texte auf Deutsch (Schweizer Schreibweise: "ss" statt "ß"). HTML nur über html.ts (Escaping).
- Keine neuen Laufzeit-Abhängigkeiten ohne Rückfrage. Keine Assets aus dem Internet zur Laufzeit.
- Nur CC0-Assets. Keine Marken, Logos oder echten Personen. Spitznamen sind erlaubt.
- Netzwerknachrichten immer validieren (protocol.ts). Server entscheidet über Tore und Zeiten.
- Vor jedem Commit: typecheck + test grün. CHANGELOG.md pflegen (SemVer).
- Versionen in allen package.json gleich halten, auch desktop/ (der Release-Workflow bricht sonst ab).
- Neue Mechanik = Test in shared/ + Eintrag im Debug-Overlay (client/src/ui/debug.ts).
