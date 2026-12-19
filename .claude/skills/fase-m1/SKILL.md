---
name: fase-m1
description: Avvia la fase M1 di ULTRAS (mondo e calcio). Pianificazione su Opus.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: opus
effort: medium
---

# Fase M1 — Mondo e calcio (MVP)

**Sezioni di CLAUDE.md da leggere:** 4, 8.2, 15, 25, 27.

**Struttura → `ultras-dev-opus`**
- Modello di club, campionati, calciatori, staff.
- Calendario, motore risultati (senza vista grafica), classifiche, coppa nazionale.
- Promozioni, retrocessioni, passaggio di stagione.

**Carico → `ultras-dev-sonnet`**
- Schermate classifiche, risultati, calendario.
- Test: 5 stagioni simulate senza errori, determinismo, statistiche plausibili.

**Testi e dati → `ultras-content`**
- Dataset di club (tre serie, 20/20/60) con nomi alterati e colori reali, nomi dei campionati configurabili, nomi di calciatori e staff.
- Prima di generare i nomi dei club, mostra all'utente le regole di alterazione che userai.

**Completata quando:** il mondo calcistico gira da solo per più stagioni.

Segui la procedura della sez. 28.3 di CLAUDE.md.

Note dell'utente: $ARGUMENTS
