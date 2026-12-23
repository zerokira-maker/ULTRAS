---
name: fase-m8
description: Avvia la fase M8 di ULTRAS (economia completa, sede, meteo, politica). Dopo l'MVP. Interamente su Sonnet.
disable-model-invocation: true
argument-hint: "[note facoltative]"
model: sonnet
effort: medium
---

# Fase M8 — Economia, sede, meteo, politica (dopo l'MVP)

**Prerequisito aggiuntivo:** M6 completata.
**Sezioni di CLAUDE.md da leggere:** 12, 21, 22.

**Carico → `ultras-dev-sonnet`**
- Economia completa: merchandising, bilanci, cassa legale, finanze personali, appropriazione di fondi.
- Sede a livelli e inventario con capacità.
- Meteo per area e mese con effetti da `balance/weather.json`.
- Misure governative dinamiche ed eventi nazionali.
- Schermate ed eventuali indicatori; test sulla contabilità e sugli effetti.

**Testi → `ultras-content`**
- Eventi e notizie legati a economia, meteo e misure politiche.

Se emerge un problema di struttura, fermati e proponi all'utente di affidarlo a `ultras-dev-sonnet`.

Segui la procedura della sez. 28.3 di CLAUDE.md (punto 4 non necessario).

Note dell'utente: $ARGUMENTS
