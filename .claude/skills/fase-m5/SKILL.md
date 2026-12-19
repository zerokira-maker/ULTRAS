---
name: fase-m5
description: Avvia la fase M5 di ULTRAS (trasferte e scontri, versione base). Pianificazione su Opus.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: opus
effort: medium
---

# Fase M5 — Trasferte e scontri, versione base (MVP)

**Sezioni di CLAUDE.md da leggere:** 3, 14 (solo rapporti di base), 17, 18, 19.

**Struttura → `ultras-dev-opus`**
- Motore scontri (sez. 18.3) con scelte di gruppo e individuali e intervento della polizia.
- Attenzione per membro e gruppo con decadimento, DASPO, conseguenze principali (feriti, arresti, bottino, perdita della pezza).
- Rapporti di base tra tifoserie (valori e tipi, seed da `rivalries.json`), con aggiornamento dopo gli scontri.

**Carico → `ultras-dev-sonnet`**
- Trasferte: mezzi, costi, biglietti, prescrizioni, divieti, presenze, reputazione.
- Oggetti illegali come inventario con statistiche (sez. 3 e 18.5).
- Schermate: trasferte, questura e DASPO.
- Test su probabilità degli scontri, decadimento dell'attenzione, durata dei DASPO.

**Testi → `ultras-content`**
- 30 eventi (viaggio, incontri, scontri, polizia), 15 modelli di notizia; seed dei rapporti tra tifoserie.

**Rinviato a dopo l'MVP:** processi completi, informatori, perquisizioni dettagliate.

**Completata quando:** trasferte e scontri funzionano come scelte con un prezzo e conseguenze visibili.

Segui la procedura della sez. 28.3 di CLAUDE.md.

Note dell'utente: $ARGUMENTS
