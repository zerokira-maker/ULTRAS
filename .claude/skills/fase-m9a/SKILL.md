---
name: fase-m9a
description: Avvia la fase M9a di ULTRAS (grafica, vista partita 2D). Dopo l'MVP. Interamente su Sonnet.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: sonnet
effort: medium
---

# Fase M9a — Grafica e vista partita 2D (dopo l'MVP)

**Prerequisito aggiuntivo:** M6 completata.
**Sezioni di CLAUDE.md da leggere:** 5, 16.2, 26.

**Carico → `ultras-dev-sonnet`**
- Vista partita 2D su canvas collegata agli eventi del motore: campo essenziale, calciatori come pallini, palla, interpolazione fluida a 60 fps. La cronaca testuale resta disponibile.
- Rifinitura visiva dell'interfaccia (sez. 26, "dopo l'MVP").
- Misura dei frame su un profilo di hardware modesto.

Se le prestazioni non si raggiungono senza cambiare la struttura, fermati e proponi all'utente di affidare quella parte a `ultras-dev-sonnet`.

Segui la procedura della sez. 28.3 di CLAUDE.md (punto 4 non necessario).

Note dell'utente: $ARGUMENTS
