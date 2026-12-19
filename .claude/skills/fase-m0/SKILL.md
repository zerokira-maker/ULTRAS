---
name: fase-m0
description: Avvia la fase M0 di ULTRAS (fondamenta). Pianificazione su Opus.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: opus
effort: high
---

# Fase M0 — Fondamenta (MVP)

**Sezioni di CLAUDE.md da leggere:** 0, 5, 6, 7, 8.1, 26, 28, 29.

**Struttura → `ultras-dev-opus`**
- Setup Vite + TypeScript strict + React, lint, typecheck, Vitest.
- Worker di simulazione con Comlink, RNG seedabile salvato nello stato, scheduler dei sistemi con ordine unico.
- Tempo giorno per giorno, "Continua" e interruzioni.
- Salvataggi su IndexedDB, esportazione e importazione, versione e migrazioni.
- Base degli schemi zod e caricamento validato dei dati; struttura i18n.

**Carico → `ultras-dev-sonnet`**
- Shell UI essenziale stile FM (barra laterale, barra superiore con data e "Continua", area contenuti), tema scuro.
- Navigazione completa con controller, touch e tastiera; schermate impostazioni e salvataggi.
- Test di determinismo di base.

**Completata quando:** il progetto si avvia, il tempo avanza, si salva e si ricarica, tutto si usa col controller, test verdi.

Segui la procedura della sez. 28.3 di CLAUDE.md. Prima fase: i prerequisiti sono solo Node.js e Git.

Note dell'utente: $ARGUMENTS
