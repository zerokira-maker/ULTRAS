---
name: fase-m9c
description: Avvia la fase M9c di ULTRAS (bilanciamento). Dopo l'MVP. Pianificazione e analisi su Opus.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: opus
effort: medium
---

# Fase M9c — Bilanciamento (dopo l'MVP)

**Prerequisito aggiuntivo:** M6 completata.
**Sezioni di CLAUDE.md da leggere:** 2, 14.1, 29, 30.

**Carico → `ultras-dev-sonnet`**
- Script di simulazione automatica su 20 stagioni con strategie diverse (prudente, aggressiva, politicizzata, apolitica) e report statistico.

**Struttura → `ultras-dev-opus`**
- Analisi dei report: strategie dominanti, conseguenze troppo deboli o troppo forti, tempi di carriera, simmetria dell'orientamento politico.
- Tuning dei file in `/src/data/balance/` con le motivazioni annotate.

Le modifiche si limitano a `/src/data/balance/`, salvo correzioni di bug approvate dall'utente. Ordine inverso rispetto alle altre fasi: prima Sonnet produce i dati, poi Opus li analizza.

Segui la procedura della sez. 28.3 di CLAUDE.md.

Note dell'utente: $ARGUMENTS
