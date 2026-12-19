---
name: fase-m6
description: Avvia la fase M6 di ULTRAS (testi e chiusura dell'MVP). Interamente su Sonnet.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: sonnet
effort: medium
---

# Fase M6 — Testi e chiusura dell'MVP

**Sezioni di CLAUDE.md da leggere:** 1, 3, 4, 26.1, 29.

**Testi → `ultras-content`**
- Verifica dei volumi minimi della sez. 26.1 e completamento di quelli mancanti (inclusi 15 modelli di notizia ancora da fare).
- Revisione di tutti i testi italiani: tono, ripetizioni, voci dei personaggi, coerenza del lessico. Glossario in `/src/i18n/glossary.md`.
- Traduzione inglese completa.

**Carico → `ultras-dev-sonnet`**
- Correzione dei problemi aperti delle fasi precedenti.
- Smoke test Playwright completi (sez. 29) e test sulle chiavi i18n in entrambe le lingue.

**Completata quando:** l'MVP è giocabile dall'inizio a più stagioni, in italiano e inglese, senza errori bloccanti.

Segui la procedura della sez. 28.3 di CLAUDE.md (punto 4 non necessario). A fine fase proponi all'utente una partita di prova guidata per raccogliere le sue impressioni.

Note dell'utente: $ARGUMENTS
