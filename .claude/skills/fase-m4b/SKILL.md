---
name: fase-m4b
description: Avvia la fase M4b di ULTRAS (giorno della partita e curva). Interamente su Sonnet.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: sonnet
effort: medium
---

# Fase M4b — Giorno della partita e curva (MVP)

**Sezioni di CLAUDE.md da leggere:** 16.1, 16.2, 16.3, 20.

Fase senza parti strutturali nuove: si costruisce sulla struttura di M4a. Se emerge un problema di struttura, fermati e proponi all'utente di affidarlo a `ultras-dev-opus`.

**Carico → `ultras-dev-sonnet`**
- Piano partita: coreografia, scaletta dei cori, striscioni, assegnazioni, contestazione.
- Pre-partita (raduno, corteo, ingresso, confische) e post-partita (deflusso, reazioni).
- Pannello della curva nella schermata partita: azioni, energia della curva, eventi della curva.
- Striscioni a messaggio con filtro; effetti su indice di tifo, rispetto, reputazione, sanzioni.
- Test sulle formule e smoke test Playwright di una partita giocata.

**Testi → `ultras-content`**
- 40 cori, 12 coreografie, 20 eventi del giorno della partita, 15 messaggi di inbox.

**Completata quando:** il giorno della partita è completo dal raduno al deflusso.

Segui la procedura della sez. 28.3 di CLAUDE.md (punto 4 non necessario).

Note dell'utente: $ARGUMENTS
