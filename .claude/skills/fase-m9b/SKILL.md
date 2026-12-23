---
name: fase-m9b
description: Avvia la fase M9b di ULTRAS (piattaforme e prestazioni). Dopo l'MVP. Interamente su Sonnet.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: sonnet
effort: medium
---

# Fase M9b — Piattaforme e prestazioni (dopo l'MVP)

**Prerequisito aggiuntivo:** M6 completata.
**Sezioni di CLAUDE.md da leggere:** 5, 26, 29.

**Carico → `ultras-dev-sonnet`**
- Mobile in orizzontale con messaggio in verticale, target touch da 44px.
- Controller verificato con profilo Xbox Edge e Steam Deck.
- PWA installabile e funzionante offline.
- Prestazioni: giorno simulato sotto i 200 ms, nessuna crescita di memoria su 20 stagioni.
- Smoke test Playwright su tutte le piattaforme previste.

Se serve un intervento di struttura per le prestazioni, fermati e proponi all'utente di affidarlo a `ultras-dev-sonnet`.

Segui la procedura della sez. 28.3 di CLAUDE.md (punto 4 non necessario).

Note dell'utente: $ARGUMENTS
