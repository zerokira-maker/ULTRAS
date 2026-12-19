---
name: fase-m2
description: Avvia la fase M2 di ULTRAS (protagonista, carriera iniziale, eventi). Pianificazione su Opus.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: opus
effort: medium
---

# Fase M2 — Protagonista, carriera iniziale, eventi (MVP)

**Sezioni di CLAUDE.md da leggere:** 9, 9.3, 10, 14.1, 24, 25, 26.1.

**Struttura → `ultras-dev-opus`**
- Motore eventi data-driven: condizioni, scelte, effetti anche probabilistici e ritardati, indicazione del rischio.
- Sistema di testi a template con variabili, accordo e memoria anti-ripetizione (sez. 26.1).
- Modello del protagonista: attributi, stato, vita privata; carriera dei livelli 0–1 e compiti.

**Carico → `ultras-dev-sonnet`**
- Creazione nuova partita (squadra, nome, età, lavoro o studio, quartiere, orientamento politico, seed).
- Inbox, notizie di base, schermate home e profilo del protagonista.
- Test su eventi, compiti, determinismo.

**Testi → `ultras-content`**
- 60 eventi con scelte, 20 compiti dei livelli 0–1, 30 messaggi di inbox, 30 modelli di notizia.

**Completata quando:** si crea una partita e si vive la carriera da tifoso fino ai primi ruoli, con eventi e testi vari.

Segui la procedura della sez. 28.3 di CLAUDE.md.

Note dell'utente: $ARGUMENTS
