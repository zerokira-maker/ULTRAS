---
name: fase-m4a
description: Avvia la fase M4a di ULTRAS (motore partita e cronaca testuale). Pianificazione su Opus.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: opus
effort: medium
---

# Fase M4a — Partita e cronaca (MVP)

**Sezioni di CLAUDE.md da leggere:** 16.2, 16.4, 26.1.

**Struttura → `ultras-dev-opus`**
- Motore partita a eventi (passaggi, tiri, falli, gol) che sostituisce il motore risultati di M1 mantenendo statistiche plausibili.
- Indice di tifo e vantaggio campo con tetto configurabile.
- Modalità simula e gioca, con velocità e pausa.

**Carico → `ultras-dev-sonnet`**
- Sistema di cronaca testuale a template con ritmo variabile, tabellino, barometro del tifo delle due curve.
- Schermata partita essenziale (niente vista 2D in questa fase).
- Test: determinismo, statistiche su 1.000 partite simulate.

**Testi → `ultras-content`**
- 400 righe di cronaca (azioni di gioco e vita della curva), 20 modelli di notizia sui risultati.

**Completata quando:** si può seguire una partita raccontata bene e il tifo pesa sul risultato in modo contenuto.

Segui la procedura della sez. 28.3 di CLAUDE.md.

Note dell'utente: $ARGUMENTS
