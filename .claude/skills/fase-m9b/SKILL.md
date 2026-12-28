---
name: fase-m9b
description: Avvia la fase M9b di ULTRAS (piattaforme e prestazioni). Dopo l'MVP. Interamente su Opus.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: opus
effort: medium
---

# Fase M9b — Piattaforme e prestazioni (dopo l'MVP)

**Prerequisito aggiuntivo:** M10 completata.
**Sezioni di CLAUDE.md da leggere:** 5, 26, 29.

**Carico → `ultras-dev-opus`**
- Smartphone esclusi (David, 28/12/2026): nessun lavoro sotto 1280×720.
- Controller verificato con profilo Xbox Edge e Steam Deck.
- PWA installabile e funzionante offline.
- Prestazioni: giorno simulato sotto i 200 ms, nessuna crescita di memoria su 20 stagioni.
- Smoke test Playwright su tutte le piattaforme previste.

Se serve un intervento di struttura per le prestazioni, fermati e proponi all'utente di affidarlo a `ultras-dev-opus`.

Segui la procedura della sez. 28.3 di CLAUDE.md (punto 4 non necessario).

Note dell'utente: $ARGUMENTS
