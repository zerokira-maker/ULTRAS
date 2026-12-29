# ULTRAS — Storico delle parti chiuse

> Spostato da `HANDOFF.md` il 2026-12-26, senza riscriverlo: i numeri delle sezioni sono quelli di allora.
> Non serve a ogni sessione. Le regole valide oggi sono in `HANDOFF.md`, 0.1: dove qui si legge «suite completa», «formato v11» o «migrazione», non vale più.

## 0. Righe tolte dallo stato attuale

- **Tutte le voci della prova del 2026-12-23 sono fatte e committate:** Blocco 0 e 1 (`67d94f1`), P7 e P4 (`2f3ddb3`), P11 (`9106553`), P9 e P1 (`fab9942`), P6 (`6321097`), P5 (`5872795`), P10 (`0e0addd`). Solo **P13 (allenamento) è rimandata**: non proporla se David non la chiede.
- **P14 (schermata partita) e P15 (ingrandimento con lo schermo), prova del 2026-12-24, sono fatte e committate** («Fit the match on one screen and scale the interface (P14, P15)»): vedi 0.8.
- **Verifiche all’ultima chiusura (M7, blocco 9):** typecheck ok, `eslint src tests e2e` pulito, Vitest 1077/1077 (94 file), Playwright 57/57, i 25 salvataggi di prova (formati da v7 a v11) si aprono, giocano 200 giorni e si risalvano identici. I test nuovi cadono tutti sul codice di prima.
- **Eventi allo stadio solo se ci vai: fatto e committato** (`b0ce301`, sez. 0.11), da provare.
- **Salvataggi:** i blocchi 2–3 non dovrebbero richiedere un formato nuovo (il meteo si ricava da seme, città e data). Dal blocco 4 si passa a v12, con migrazione e test sull’importazione vera.
- **Come si è lavorato nel blocco 1:** contratto breve in `prove.local/contratti/`, codice a `ultras-dev-opus` e testi a `ultras-content` in parallelo su file diversi, poi misura, verifiche e controllo nell’interfaccia.
| M7 | Evoluzione dei rapporti tra tifoserie, lasciata qui da P10 (oggi: riquadro nella Scheda club e aiuti negli scontri; gemellaggi iniziali 3). Attenzione del gruppo a ~90 (fatta, blocco 1). Partner del protagonista (sez. 6 e CLAUDE.md sez. 30, punto 7). Testo di uscita dal gruppo (fatto, blocco 1). **Piano e stato: sez. 0.10** |
| M8 | Cassa già rifatta (`moveCash` e `Group.ledger`, nota «Sistema dei soldi» in sez. 8): partire da lì. **Gli altri gruppi della curva pagano solo affitto e materiale, mai trasferte o coreografie**: la loro cassa cresce ogni anno e arriva a chi li accoglie (0.10, blocco 9). **Deciso da David (2026-12-26): in M8 spendono anche loro per trasferte e coreografie**; va messo nel piano della fase, poi si rimisura la cassa delle fusioni (`chiusura.sh`, campi `mergers` e `npcCash`) |

### 0.2 Blocco 0 — configurazione (serve l'OK di David)
`.claude/skills/fase-m7/SKILL.md` e `fase-m9c/SKILL.md` hanno `model: opus` e mandano la struttura a `ultras-dev-opus`; `fase-m8`, `m9a`, `m9b` propongono di usarlo. Portare tutto su Sonnet prima che David digiti `/fase-m7`.

**Stato: Fatto** (`67d94f1`): M7–M9c usano l'alias `sonnet` e mandano tutto a `ultras-dev-sonnet`; nota in CLAUDE.md 28.1. **Superato il 2026-12-24:** da M7 in poi tutto su Opus (0.1).

### 0.3 Blocco 1 — bug e ritocchi piccoli

| # | Richiesta di David | Puntatori | Stato |
|---|---|---|---|
| P12 | Profilo, «Infortunio»: la data di fine resta anche dopo che è passata. | `ProfileScreen.tsx:80` mostra la data se `injuryUntil` non è nullo; `isInjured` (`sim/members/people.ts:29`) confronta invece con la data di oggi. Controllare anche la scheda membro (`group/views.ts:366`) e il DASPO (`ProfileScreen.tsx:111`). | **Fatto** (`67d94f1`): le due viste passano la data solo se `isInjured`; salvataggi invariati. Il DASPO era già a posto (`expireDaspos` ogni giorno). Test: `tests/injuryDate.test.ts` |
| P3 | Dopo «Continua» ci si ritrova su un messaggio più in basso di quelli da leggere: deve andare sul **più vecchio non letto**. | `InboxScreen.tsx` conserva il messaggio selezionato; i nuovi entrano sopra. `continueGame` (`gameStore.ts:94`) non sposta la selezione. Una decisione che blocca ha la precedenza (già così). David dice «notizie»: confermare che intende l'inbox e non la schermata Notizie. | **Fatto** (`67d94f1`): David conferma l'inbox. Si apre, e dopo «Continua» si sposta, sul non letto più vecchio (prima la decisione che blocca); l'elenco ha un suo scorrimento. Test: `tests/inboxSelection.test.ts`, `e2e/inboxOldest.spec.ts` |
| P2 | Togliere «Segna come letto»: cliccando il messaggio diventa letto (non più in grassetto). | `InboxScreen.tsx:92-99` (pulsante) e `onPress` della riga → `markMessageRead`. Vale anche per tastiera e controller. Chiedere: è letto anche il messaggio selezionato in automatico? Cercare in `e2e/` chi usa il pulsante; togliere le chiavi i18n inutili. | **Fatto** (`67d94f1`): ogni messaggio mostrato diventa letto, anche quello aperto in automatico (scelta di David); pulsante e `inbox.markRead` tolti. La lettura passa da `markRead` (`gameStore.ts`), che non rende il gioco «occupato»: altrimenti un Continua premuto in quell'istante andava perso. Test: `e2e/inboxRead.spec.ts`, `tests/store.test.ts` |
| P8 | Nei risultati, la partita della propria squadra in **grassetto**. | `football/MatchRow.tsx` mette già `matchRowFollowed`, ma `football.module.css:153` colora solo lo sfondo. Verificare che il grassetto arrivi anche a `ClubLink` e che `ResultsScreen` usi `MatchRow`. | **Fatto** (`67d94f1`): tutta la riga in grassetto nei Risultati; la Coppa resta com'è (lì il grassetto indica il vincitore). Test: `e2e/resultsBold.spec.ts` |

**Blocco 1 chiuso:** typecheck, `eslint .`, Vitest 409/409, Playwright 24/24. Commit `67d94f1`, non ancora pubblicato (nessun push). Manca la nuova prova di David.

### 0.4 Blocco 2 — bug di simulazione

| # | Richiesta di David | Puntatori | Stato |
|---|---|---|---|
| P7 | Il morale dei membri scende a 2 o 0 (il suo è 95) e dopo una decina di partite il gruppo perde la curva. | Il morale dei membri cala con sconfitte, scontri, sanzioni, coreografie fallite, attrito politico (`ideology.json`: 6 al mese) ed eventi; **non ho trovato un ritorno verso un valore medio**. Sotto 35 scatta anche l'abbandono (`members.json`): possibile spirale. Il protagonista prende +6 a vittoria vista (`career.json`), i membri +2. Prima simulare ~20 partite e stampare morale medio e cause, poi proporre i numeri. | **Fatto:** cause = morale tolto a tutto il gruppo a ogni scontro e nessun recupero. Ora recupero settimanale del 15% verso 60 (NPC), a chi non c’era il 40% del malus, rispetto/reputazione/coesione al 40% se si perde con probabilità di vittoria < 25%. Su 20 partite simulate: morale medio minimo 41 (era 4), curva persa 0/20 (era 1/20). Test: `tests/morale.test.ts`. Da riprovare in gioco |
| P4 | Lavoro poco chiaro: richiamo del capo anche dopo aver saltato due o più partite di fila, con partite di domenica e a campionato finito. | Evento `boss-talk-absences` (`life-pressure.json:647`): parte se `jobStanding ≤ 45`, non se ci sono assenze recenti, e si ripete ogni 70 giorni; il punteggio recupera solo 3–4 al mese → torna anche d'estate. `rollAbsence` (`sim/career/job.ts`) può dare assenza anche nel weekend (disponibilità 95/85/55/80 secondo il lavoro). Chiedere a David che lavoro aveva, proporre la regola (richiamo solo dopo assenze recenti; domenica solo per i turnisti) e rendere visibile quando e perché si segna un'assenza. | **Fatto** (David: lavoratore dipendente): il richiamo richiede un’assenza negli ultimi 21 giorni (condizione `recentAbsence`, campo `job.lastAbsenceOn`); weekend solo per i turnisti (`absenceSlots` in `career.json`); il messaggio dice avversario, fascia e soglie; nel Profilo «Assenze in stagione». Test: `tests/jobAbsence.test.ts`. Da riprovare in gioco |
| P11 | Notizia di scontri con tifosi della Modenese mentre giocava contro altre squadre. | Due cause possibili: (a) incontro in viaggio con una terza tifoseria, voluto (`sim/trips/journey.ts`, `roadCandidates`: avversario, rivali, gemellati), ma il testo non dice dove e perché; (b) i modelli `news-clash-*` scattano col flag `clash.today` e usano `{opponent}` = avversario della partita, non quello dello scontro. Chiedere il testo letto, se lo ricorda. | **Fatto** (scelta di David «niente terzi»): la causa era l’incontro in autogrill con una rivale (Modenese, Fiorentia); ora in viaggio si incontrano solo l’avversaria di giornata o i gemellati. Test: `tests/roadClash.test.ts`. Le notizie `news-clash-city-night` e `news-clash-police-charge` («dopo la partita») ora escono solo per scontri al deflusso (flag `clash.outflow`) |

### 0.5 Blocco 3 — la scissione deve avvenire davvero

| # | Richiesta di David | Puntatori | Stato |
|---|---|---|---|
| P9 | A inizio secondo anno un membro dice che fonda un altro gruppo; David rifiuta, ma il gruppo nuovo non compare e il membro resta. Deve nascere davvero e, se non lo segue, di solito con una forte rivalità (ogni tanto no). | **Causa vista nel codice:** l'evento `sp-ultimatum` (`data/events/group-splits.json:121`) è solo narrativo; «stay» e «follow» cambiano relazioni e flag, non creano gruppi. La scissione vera esiste (`sim/group/split.ts`: `executeSplit`, `foundGroup`, rapporto `curva.relations.afterSplit`). Collegare l'evento a quella (nuovo effetto evento + schema zod). Con «follow» il protagonista passa al nuovo gruppo; con la mediazione riuscita non si stacca nessuno. Proporre la probabilità di rivalità (bilanciamento). Controllare anche `sp-ex-faction-contact`, `sp-reunion-offer` e le offerte del motore. | **Fatto** (`fab9942`): nuovo effetto evento `split` (`announcedSplit` in `sim/group/split.ts`). Il membro (livello ≤ 3) esce col 20–35% del gruppo il giorno dopo la prossima partita (subito se non ce n’è); con «follow» si riparte da tesserato; mediazione riuscita = nessuno se ne va. Rivalità 80% (conflitto ~13 mesi, tensione fino a ~33) per tutte le scissioni (`curva.relations.afterSplit`, campo facoltativo `grudge`, nessuna migrazione). `sp-reunion-offer` solo se si è rimasti, dopo 90 giorni. La curva può superare i 6 gruppi. Test: `tests/splitEvent.test.ts`. Da provare in gioco |

### 0.6 Blocco 4 — persone cliccabili ed ex membri

| # | Richiesta di David | Puntatori | Stato |
|---|---|---|---|
| P1 | Quando un compito è affidato da un personaggio, cliccare sul suo nome porta alla sua scheda. | Esiste già `uiStore.openMember(id, groupId)`. I messaggi portano il nome come testo: serve portare anche l'id (parametri del messaggio). Pensare la soluzione una volta sola, riusabile per P6. Controller e touch: elemento focalizzabile, 44 px. | **Fatto** (`fab9942`). Scelta di David: nomi cliccabili dentro le frasi; **giallo sottolineato = nome cliccabile**, persone e squadre (`--link`, `components/NameLink.tsx`). `InboxMessage.people` (facoltativo, nessuna migrazione) per compiti ed eventi; `NamedText` mette il link nel testo (riusabile per P6); dalla scheda «Torna al messaggio»/Esc/B. La scheda viene portata in vista (sta sotto la tabella membri). Test: `tests/nameLinks.test.ts`, `e2e/taskAssignerLink.spec.ts`. Da provare in gioco con un controller vero |
| P6 | Quando un membro lascia: dire **che ruolo aveva**, chiedere direttamente se candidarsi, nome cliccabile. Sezione **Ex membri** con scheda e valori fermi al momento dell'uscita. | Messaggio `memberLeft` in `sim/group/messages.ts:39-49` (solo se il rispetto supera `notableRespect`); i ruoli sono già tolti quando parte `members:left` (`membership.ts:65-75`) → conservarli nell'evento. Gli ex membri vengono cancellati dopo 2 stagioni (`formerMembersRetentionSeasons`): decidere quanti tenerne (sez. 29) e salvare un'istantanea (serve migrazione o campo facoltativo). La domanda «ti candidi?» solo se il ruolo è accessibile. Include chi passa a un altro gruppo? Chiedere. | **Fatto** (`6321097`). Scelte di David: chi passa con una scissione è un ex membro (senza messaggio singolo), si tengono 100 schede (`formerMembersKept`), il posto liberato aspetta 14 giorni (`group.messages.vacancyHoldDays`). Schede ferme in `world.formerMembers` (facoltativo, nessuna migrazione; nelle partite già iniziate la lista parte vuota). Il messaggio dice il ruolo, il nome apre la scheda, «Candidati» se il ruolo è a posti limitati e accessibile (il messaggio ferma Continua una volta). Posto riservato: flag `seat.<gruppo>.<ruolo>`, liberato a fine giornata (`releaseSeats`). Schermata Membri: Attuali / Ex membri. Test: `tests/formerMembers.test.ts`, `e2e/formerMembers.spec.ts`. Da provare in gioco |

### 0.7 Blocco 5 — scontri e alleanze (il più grande)

| # | Richiesta di David | Puntatori | Stato |
|---|---|---|---|
| P5 | La scelta sugli scontri arriva solo in trasferta e sempre in netta inferiorità; in casa vorrebbe poter fare **agguati**. | Gli scontri nascono solo da `sim/trips/journey.ts` e da `trips-encounters.json`; `canAmbush` è attivo in un solo evento. Inferiorità, ipotesi: avversari = tifoseria intera × `opponentTurnout`, noi = solo i partecipanti del nostro gruppo (`sim/clashes/open.ts`, `power.ts`). Verificare i numeri prima di toccare il bilanciamento. Sez. 3: agguati solo come decisione astratta. **Visto durante P7:** il gruppo si trova spesso con probabilità di vittoria 0–4%, sceglie «evita» e, se non ci riesce, fugge. | **Fatto** (`5872795`). In trasferta si affronta un contingente proporzionato (`opponent.contingent`: strada 0,6–1,8×, stadio 0,9–2,2×, mai oltre i numeri di prima). Agguato in casa (`sim/trips/visitors.ts`, `homeAmbush` 25% rivali, 5% neutrali; scelte agguato / affronto / rinforzi / lascia passare senza costo). Scelta di David «meno e più leggeri»: incontri in viaggio dimezzati, capo più prudente, feriti, fermi e arresti dimezzati. Test di equilibrio a due stagioni allargato a ±10. L’agguato attira molta meno polizia (`police.ambush` −0,45): in 8 carriere × 3 stagioni 30 agguati, polizia 14, vinti 13, persi 1, pari 2. Test: `tests/clashForces.test.ts`. Da provare in gioco |
| P10 | Rapporti con le altre curve che intervengono negli scontri (es. amici del Verona e nemici del Chievo: i veronesi ci aiutano contro il Chievo). | **In parte esiste:** `reinforcementsFor` (`sim/clashes/power.ts:209`) aggiunge gemellati (15%) e gruppi amici della curva se si sceglie «rinforzi». Mancano: rapporti visibili (non c'è la schermata «Tifoserie e rapporti», sez. 26 n. 12; verificare cosa mostra la scheda club), aiuto narrato col nome, peso di «il mio amico odia il mio avversario». **L'evoluzione dei rapporti è M7:** proporre a David di fare ora solo la parte visibile e l'intervento. Da P11 in viaggio non si incontrano più le rivali terze (solo avversaria di giornata e gemellati). | **Fatto** (`0e0addd`). Regole in `sim/clashes/allies.ts` (`choices.allies` in `clashes.json`): i gemellati vengono salvo se amici dell’avversario, gli amici solo contro un loro nemico (rivalità o odio); entro 200 km dal luogo (400 se l’avversario è loro nemico); ognuno porta 0,3–0,8 volte i nostri, in tutto mai oltre 0,8 (prima il 15% della tifoseria, da ovunque). Gli alleati sono fissati in `context.allies` (facoltativo, nessuna migrazione) e nominati nella scelta e nell’esito. Riquadro «Rapporti della tifoseria» nella Scheda club, nomi cliccabili. Gemellaggi iniziali non aggiunti (sono 3). Misurato alla stazione: probabilità +10–16 punti con gli alleati. Dove il gemellato è vicino (Brescia per il Verona) l’aiuto c’è sempre. Evoluzione dei rapporti: M7. Test: `tests/clashAllies.test.ts`, `e2e/clubRelations.spec.ts`. Da provare in gioco |
| P13 | **Allenamento del gruppo** (proposto da David il 2026-12-24, voce successiva): i membri si allenano per gradi, ogni grado richiede tempo, e si vincono più scontri col passare delle stagioni. | Proposta discussa, **piano da presentare e confermare**: due percorsi a 3 gradi (preparazione fisica = più vittorie; disciplina = meno feriti, fermi e arresti), si perde piano se si smette; costa ogni mese, qualcuno non ha tempo, la questura ci fa caso; decide il direttivo. Solo gradi ed effetti, nessuna descrizione di tecniche (sez. 3). Attenzione: `opponentProfile` fa copiare agli avversari metà dei progressi (`trackShare`), l’allenamento va escluso; i membri base (metà gruppo) non hanno attributi, il grado deve valere per tutto il gruppo. Da solo non riduce gli arresti (simulato). | Rimandata (David, 2026-12-24) |

### 0.8 Prova del 2026-12-24

| # | Richiesta di David | Causa | Stato |
|---|---|---|---|
| P14 | Schermata partita caotica, comandi impossibili da usare in tempo: tutto in una schermata fissa a riquadri, menù dei cori che si chiude da solo, piccolo campo 2D. (Voce fatta con Opus 5.6 per scelta di David, solo per questa.) | A 1280×720 c’erano 1114 px da scorrere (3856 con i cori aperti) e a 1× una partita durava ~80 secondi. | **Fatto**, committato. Riquadri fissi: scorre solo l’interno. Menù cori e striscione sopra i comandi, con la partita ferma finché sono aperti. A 1× ~4 minuti (`pacing.pauseMs` in `chronicle.json`). La simulazione avanza solo quando la riga è dovuta, e barometri e statistiche si aggiornano con la cronaca. Tolta «Istantanea» (doppione di «Simula fino alla fine»). Campo 2D in `src/render/` (`pitch.ts` modello puro, `pitchCanvas.ts` disegno, `PitchView.tsx`): solo visivo, posizioni indicative, la squadra di David attacca verso destra nel primo tempo e verso sinistra nel secondo (`attackingRight`; idem nei supplementari); ai rigori finali tirano tutti nella stessa porta. **Anticipa la vista 2D di M9a**: la fase parte da qui. Sotto 1100×640 la pagina scorre ancora (telefoni: M9b); col testo molto grande scorrono i comandi nel loro riquadro. Test: `tests/pitch.test.ts`, `e2e/matchLayout.spec.ts`. Da provare in gioco e con un controller vero |
| P15 | Il gioco a 1920×1080: testi e pulsanti che crescono con lo schermo, tenendo la scelta della dimensione testo. (Opus 5.6.) | L’interfaccia riempiva già lo schermo, ma la dimensione base era fissa a 16 px. | **Fatto**, committato. `rootFontSize` in `src/ui/prefs.ts`: base 1280×720, segue il lato più stretto della finestra, mai sotto 16 px, poi moltiplica per la dimensione testo scelta. Regola per il codice nuovo: misure in `rem`, mai in `px`. Effetto collaterale: lo zoom del browser su schermi grandi si compensa in parte, per ingrandire si usa «Dimensione testo». Test: `tests/screenScale.test.ts`, `e2e/screenScale.spec.ts` |

Blocchi chiusi. Dopo ogni nuovo blocco: suite completa + Playwright, poi nuova prova di David.

### 0.10 M7 — piano approvato e stato (David: «Confermo tutto», 2026-12-24)

Un blocco alla volta: alla fine di ognuno suite completa e Playwright, HANDOFF aggiornato, poi ci si ferma e si dice a David cosa guardare. Codice a `ultras-dev-opus`, testi a `ultras-content`, revisione finale a `ultras-reviewer`. Nessun commit o push se non lo chiede.

| # | Blocco | Stato |
|---|---|---|
| 1 | Valori che tornano verso la normalità; testo di uscita dal gruppo | **Fatto e committato, da provare** |
| 2 | Rapporti tra tifoserie che evolvono da soli in tutta Italia; schermata «Tifoserie» | **Fatto e committato, da provare** |
| 3 | Gemellaggi attivi: proporre, rompere, ospitalità | **Fatto e committato, da provare** |
| 4 | Curva viva: gli altri gruppi crescono e calano; poteri di portavoce e capo ultras | **Fatto e committato, da provare** |
| 5 | Società: schermata, SLO, richieste, chiusura del settore vera, pressione limitata su allenatore e presidente | **Fatto e committato, da provare** |
| 6 | Media e social: testate, tono, follower, comunicati (salvataggio v7→v8, con migrazione e test) | **Fatto e committato, da provare** |
| 7 | Processi, avvocato, informatori, perquisizioni a casa (salvataggio v8→v9, con migrazione e test) | **Fatto e committato, da provare** |
| 8 | Partner (salvataggio v9→v10), scelte e presenze allo stadio (v10→v11), con migrazioni e test | **Fatto e committato, da provare** |
| 8 bis | Eventi allo stadio solo se ci vai (sez. 0.11) | **Fatto e committato, da provare** |
| 9 | Chiusura: prova da 10 stagioni, `ultras-reviewer`, documenti (anche tabella 28.4) | Fatto (`7d304cc`), **da provare** |

Testi di tutta la fase (IT+EN), scritti: 54 eventi (10 blocco 3, 11 blocco 4, 9 blocco 5, 6 blocco 6, 6 blocco 7, 12 blocco 8), 36 notizie (`news.rivals`, `news.clubLife`, `news.media`, `news.law`), 15 comunicati, 42 post e 6 testate, più i messaggi sulla curva, sui media e sulla giustizia. Nel blocco 8 nessuna notizia: la vita privata non finisce sui giornali.

**Come si lavora a un blocco** (ha funzionato nei blocchi 4 e 5)
1. Guardare cosa esiste, poi misurare com’è adesso: serve il «prima».
2. Fissare insieme regole, numeri, tipi della vista e chiavi dei testi in un contratto breve, fuori dal progetto. Formule nell’intestazione dello schema in `src/data/schemas/`.
3. In parallelo, su file diversi: motore a `ultras-dev-opus` (prima i test), testi ed eventi a `ultras-content`. Poi la schermata a `ultras-dev-opus`, con il suo e2e.
4. Rileggere il codice, rimisurare, ritoccare i numeri, guardare le schermate a 1280×720 in italiano e inglese.
5. Typecheck, lint, suite completa in due metà parallele (`npx vitest run --shard=1/2 --maxWorkers=2` e `2/2`: circa 5 minuti), poi Playwright da solo (`--workers=3`, meno di 3 minuti). La macchina ha 4 core: niente misure di tempo mentre gira altro.
6. Salvataggi di prova in `prove.local/`, HANDOFF, poi fermarsi e dire a David cosa guardare e quali scelte confermare.

**Strumenti di misura** in `prove.local/strumenti/` (ignorata da git, solo su questo computer). Si lanciano con `npx vitest run --config prove.local/strumenti/vitest.config.ts <file>`:
- `stagioni.measure.ts`: stagioni simulate col protagonista passivo, capo che tratta o capo di una curva dura (`CLUB_MODE` = `passive`, `soft`, `hard`; poi `CLUB`, `SEASONS`, `TAG`); `node prove.local/strumenti/riassunto.cjs <TAG> 700 <modi>` stampa le medie di quattro squadre (`atalanda`, `romula`, `bolognia`, `neapolis`).
- Per il «prima»: `git archive <commit> src | tar -x -C <cartella>` dentro `prove.local/` e `SRC=<percorso assoluto>/src`.
- `salvataggi.measure.ts` crea i salvataggi `blocco5-*` (**li riscrive**), `verifica.measure.ts` apre salvataggi vecchi e nuovi e li fa avanzare di due mesi, `schermate.cjs <url> <cartella>` fa le schermate con Edge. Sono modelli da copiare per il blocco nuovo.
- Blocco 6: `media.measure.ts` (`MEDIA_MODE` = `passive`, `soft`, `hard`; `CLUB`, `SEED0`, `SEASONS`, `TAG`) con `node prove.local/strumenti/riassunto-media.cjs <TAG> <semi> <modi>`; `salvataggi6.measure.ts` crea i `blocco6-*` (**li riscrive**); `verifica6.measure.ts` apre **tutti** i salvataggi di `prove.local/`, li gioca due mesi, li risalva e misura il tempo di un giorno (va lanciato da solo); `schermate6.cjs <url> <cartella>` fotografa «Media» in italiano e inglese.
- Blocco 7: `giustizia.measure.ts` con `misura7.sh <TAG> "<semi>"` (passivo, capo, capo che paga gli avvocati e fa verifiche; quattro squadre, 3 stagioni) e `node prove.local/strumenti/riassunto-giustizia.cjs <TAG> <semi con la virgola> passive leader leadercare`; `salvataggi7.measure.ts` crea i `blocco7-*` (**li riscrive**); `schermate7.cjs <url> <cartella>` e `fogli7.cjs <cartella>` fotografano «Questura» e raccolgono le schermate quattro per foglio.
- Presenze: `presenze.sh` (stessi argomenti di `rinunce.sh`; `PLAN=0` = senza abbonamento né programmi) e `riassunto-presenze.cjs "PRIMA DOPO"`; `presenze-testi.cjs [parte/di]` elenca tutti gli eventi con scelte che parlano di partite, con i testi; `prima-presenze/src` è il codice prima della seconda correzione. `schermate-rinuncia.cjs <url> <cartella> [salvataggio] [scelta]`.
- Rinunce alla partita: `rinunce.sh <stagioni> "<semi>" "<squadre>" "TAG:STYLE[:cartella src[:ALL]] …"` (`STYLE` = `stay` rinuncia sempre, `go` mai) e `riassunto-rinunce.cjs "TAG-STYLE …"`; `prima-rinunce/src` è il codice prima della correzione. `vecchio.config.ts` lancia un file di `tests/` su una copia di `src` (`SRC`), per provare che un test cade col codice vecchio.
- Blocco 8: `partner.measure.ts` (`LOVE_MODE` = `single`, `couple`, `married`; `STYLE` = `curva`, `home`, `mixed`, `alone`; `TRAVEL=1` per chi va anche in trasferta) con `misura8.sh <TAG> <stagioni> "<semi>"` e `riassunto-partner.cjs <TAG> <modi> <stili> [log]`; `salvataggi8.measure.ts` crea i `blocco8-*` (**li riscrive**, `ONLY=<nome>` per uno); `verifica8.measure.ts` apre **tutti** i salvataggi, li gioca 200 giorni e li risalva (`PART=1/3` … per lanciarlo in parti); `schermate8.cjs <url> <cartella> [salvataggio]`. Non usare `MODE` come variabile: Vitest la riscrive.
- Blocco 9: `chiusura.sh <TAG> <stagioni> "<semi>" "<squadre>" "<modi>"` (`passive`, `leader` = tutto ciò che concilia appena può, `hard` = linea dura, `normal` = capo senza fretta) e `riassunto-chiusura.cjs <TAG> <semi con la virgola> <modi…>`: tutti i sistemi di M7 insieme. `CAUSE=1` registra quale funzione muove rispetto, reputazione, immagine, attenzione e rapporto con la società (campo `cause` dei file in `strumenti/out/`).
  I file in `strumenti/out/` hanno anche `mergers` (cassa arrivata a ogni fusione) e `npcCash` (cassa degli altri gruppi, per anno).
- Eventi allo stadio: `stadio.sh <TAG> [cartella src] ["semi"]` e `riassunto-stadio.cjs`; `prima-stadio/src` è il codice prima della regola. `salvataggi-presenza.measure.ts` crea i tre `stadio-*` (**li riscrive**), `schermate-stadio.cjs` li fotografa.

**Scelte già riferite a David, senza una risposta esplicita** (non riaprirle di iniziativa; se dice qualcosa, si cambia)
- Blocco 4: chi si unisce al tifo coordinato guadagna 1 punto di rispetto.
- Blocco 5: prezzo e durata degli accordi, colloquio con l’SLO, stanchezza da troppe proteste, recidiva delle multe (35%), presidenti che cambiano.
- Blocco 6: immagine neutra a 25, prezzo di toni e linee, voce di menu «Notizie» che diventa «Media», due funzioni spostate (vedi «Blocco 6, cosa c’è»).
- Blocco 7: spese di un arresto da 800 a 300 € (l’avvocato ora si paga a parte), avvocati a 400 e 1200 €, parole usate per l’informatore («parla con la questura», mai «infame»), a un innocente cacciato la verità arriva dopo 2–4 mesi.
- Blocco 8: età minima 18 anni, numeri della tolleranza, costi di nozze e separazione, nessuna notizia sulla vita privata.
- Eventi allo stadio: `transport-strike` e `heavy-rain` escono anche a chi ha scelto «Non ci vado»; `law-witness` dice «Tu eri lì» a chi non c’era; i messaggi sul viaggio del gruppo arrivano anche a chi resta a casa; chi non va mai allo stadio vede meno decisioni.

**Blocco 9, cosa c’è** (2026-12-26, `7d304cc`)
Nessuna funzione nuova (tranne la cassa dei gruppi che si uniscono, chiesta da David), nessun numero di bilanciamento cambiato, formato v11 invariato.

*Prova da 10 stagioni* (4 squadre, seme 900, medie a stagione; colonna «normale» = capo che tratta senza fretta: coreografia ogni 3 partite in casa, un post ogni 14 giorni, metà dei comunicati). Ultime due colonne: casi estremi, misurati prima delle correzioni; le prime due sono sul codice corretto.

| | Passivo | Capo normale | Capo che concilia sempre | Linea dura sempre (6 stagioni) |
|---|---|---|---|---|
| Rispetto | 83 | 70 | 36 (51 → 25) | 93 |
| Reputazione | 68 | 80 (dal 4º anno 88–92) | 90 (dal 4º anno 97) | 93 (dal 3º anno 98) |
| Immagine | 26 | 28 | 51 | 7 |
| Attenzione | 44 | 46 | 41 | 79 |
| Rapporto con la società | −25 | −17 | +8 | −93 |
| Coesione | 72 | 72 | 74 | – |
| Egemonia cambiata (partite su 4) | 2 | 3 | 4 | 0 |
| Scontri | 7,6 | 8,1 | 7,9 | 7,0 |
| Multe / chiusure | 3,5 / 0,2 | 3,0 / 0,1 | 3,5 / 0,1 | 7,5 / 1,5 |

- **In Italia, uguale per tutti:** 1–3 cambi di rapporto a stagione (media 2,2), odi 31–41, gemellaggi 2–5, amicizie 3–15, 15 episodi minori, 29 allenatori e 6–7 presidenti nuovi. Giustizia: arresti 1,6–2, processi 2,4–2,9, quattro esiti tutti presenti, informatori 0,2.
- **Risposta alla domanda del blocco:** per chi gioca da passivo o da capo normale niente resta fermo a 0 o a 100 e i valori stanno negli intervalli già misurati. Restano agli estremi solo gli stili spinti al massimo.
- **Da dove vengono gli estremi** (punti a stagione): *reputazione dei capi attivi*, trasferte +8/+12 e coreografie +11/+24 contro un ritorno di −24/−28; *rispetto di chi concilia sempre*, comunicati concilianti −9, richieste e colloqui con la società −6, eventi della curva −4, e sotto 60 il rispetto non risale da solo; *società con la linea dura*, partite con sciopero e fumogeni −93, comunicati e post −21, contro un ritorno di +109. Numeri non toccati: è materia di M9c.

*Revisione di tutta la fase* (`ultras-reviewer`, tre parti, `29f0ec9..37a18fb`): nessun problema bloccante. Ogni segnalazione è stata verificata nel codice. **Corretto, ognuno con il suo test:**
- **Inviti alla partita a chi non può entrare** (DASPO, infortunio, trasferta vietata): 9 eventi con effetto `attendMatch`. La regola è `shutOutOf` in `attendance.ts`, applicata a tutti in `prepareEvent`; un evento nuovo non deve fare niente. `away-trip-offer-followup` esce solo a chi c’era.
- **Soldi sotto zero:** bloccavano anche ciò che è gratis o già pagato (partita con abbonamento, compiti, sede). Ora si usa `canPay` (`members/people.ts`).
- **Domande al capo rimaste a chi non è più capo** (fusione, gemellaggi, voto comune, settore chiuso): campo `leaderOnly` negli eventi e `dropLeaderDecisions`; la decisione si ritira da sola e il gruppo decide senza di lui.
- **Perquisizione a casa:** con la polizia alla porta si poteva svuotare la casa dall’Inventario. Ora è bloccato.
- **Curva:** il gruppo nato da una scissione dal nostro non viene più a chiederci un posto; `curva-newcomers` esce solo se l’altro gruppo ha davvero sei persone da perdere.
- **Società:** `club-fine-bill` solo dopo una multa vera (non una chiusura); `club-coach-gate` non chiede conto della sconfitta a un allenatore appena arrivato.
- **`partner-daspo`** non esce a chi ha l’obbligo di firma (il testo parla di un pomeriggio libero).
- **Sospettato a cui si danno notizie false che lascia il gruppo:** adesso un messaggio (`lawMsg.fedGone`), che non rivela se parlava.
- **Testi** che potevano dire il falso, IT+EN (`tests/m7Texts.test.ts`): addii di allenatore e presidente, voto sulla contestazione («1 voti»), due post, durata degli accordi, chiusura a fine calendario, multa a un membro, colletta, voto comune.
- **Controller e tastiera:** la storia di una coppia in «Tifoserie» si scorre con le frecce.
- **Numeri nel codice** spostati nei JSON con gli stessi valori: `curva.json` → `phases.ages`, `common.npc.closeDays`.

*Un gruppo che si unisce a un altro gli porta cassa e materiale* (David, 2026-12-26: «Sì, passano»; prima sparivano)
- `handOver` in `sim/curva/lifecycle.ts`: cassa, cassa legale e tutto l’inventario, torce comprese, messo dove tiene il suo chi accoglie (in sede, o a casa se non ne ha una). Vale anche tra due gruppi guidati da altri. **Lo striscione no**: i testi dicono che lo piegano loro.
- Si vede nel messaggio («Cassa del gruppo: +1622 €»), in «Gruppo» → Movimenti di cassa («Gruppi uniti a noi», voce `merger` del registro) e nel resoconto del mese (`inbox.monthlyReport.detailMerger`, solo quel mese). Test in `tests/curvaLife.test.ts`.
- **Misura:** cassa arrivata 1.956–2.580 € nel primo anno, 5.942 € nel terzo, 18.702 € nell’ottavo, quando un capo normale tiene in media 2.700 €. Causa: gli altri gruppi non pagano trasferte né coreografie, quindi accumulano (mediana 1.000 € nel 2026, 9.000 € nel 2034; massimo 32.000 €). A noi capita circa una volta ogni 10–20 stagioni, più spesso nei primi anni (stima su poche carriere).
- Salvataggio `blocco9-fusione` (Genuense, capo, 1º gennaio 2027, la richiesta è già aperta; la situazione è stata messa a mano): `salvataggi9.measure.ts`. Guardato a 1280×720 in italiano con `schermate9.cjs`: cassa da 2.946 a 4.568 €, torce da 3 a 6.

**Blocco 9, domande per David** (cambi di gioco: non toccati)
1. `away-trip-offer` chiede 40 €, ma il 69% delle trasferte possibili costa di più (media 62, massimo 141): il resto si paga il giorno della partita, e chi non ce l’ha resta a casa. I 40 € devono coprire tutto?
2. I valori agli estremi per gli stili spinti: proposta, lasciarli a M9c.

Già deciso (2026-12-26): la cassa enorme delle fusioni tardive **non si tocca adesso**, niente tetto; si risolve in M8 facendo spendere anche gli altri gruppi («Lo vediamo in M8»).

**Da sapere:** un gruppo guidato da altri paga l’avvocato di un membro solo al terzo giorno del processo, e non riprova se quel giorno mancano i soldi (scritto nello schema, lasciato così).
**Non provato:** controller vero, touch, testo ingrandito; le correzioni sono coperte dai test, non guardate a schermo una per una.

**Decisioni di David**
1. Attenzione del gruppo: −6% a settimana. Rispetto sopra 60 e reputazione sopra 50: −5% al mese della parte in eccesso.
2. Odi storici e gemellaggi iniziali possono cambiare, ma di rado: 1–3 cambi di tipo a stagione in tutta Italia.
3. Gemellaggio: lo propone il responsabile relazioni esterne con voto del direttivo; il capo decide da solo.
4. Chiusura del settore vera: la curva resta fuori per quella partita e può scegliere di sostenere da fuori.
5. Processi del protagonista: archiviazione, assoluzione, multa o condanna con DASPO più lungo; mai un blocco del gioco.
6. Partner: scelta alla creazione (default single) più un evento in gioco; rottura e matrimonio possibili, figli rimandati. Nelle partite già iniziate arriva solo con l’evento. Il 2026-12-25: il partner ha un nome e il genere lo sceglie il giocatore; alla creazione solo single o in coppia, sposarsi si può solo giocando.

**Blocco 1, cosa c’è**
- `law.json` → `heat.weeklyDecayGroup { rate, min }` (`sim/law/heat.ts`); i membri restano a −1,5 fisso.
- `group.json` → `drift` (`sim/group/standing.ts`, a fine mese per ogni gruppo attivo): immagine verso 45 e rapporto col club verso 0 al 10%; rispetto e reputazione solo in calo sopra soglia. Nessun campo nuovo nel salvataggio, nessuna migrazione.
- `groupMsg.memberLeft.reason.*`: una frase per motivo. Le chiavi del corpo non cambiano, quindi si correggono anche i messaggi già ricevuti. I motivi `switched` e `dissolved` oggi non sono usati da nessuno.
- **Misura** (4 club, 10 stagioni, abbonato, sempre la prima scelta). Prima, dalla 2ª–3ª stagione: attenzione 80–95, immagine 0, rapporto −100, rispetto e reputazione 100. Ora, medie di stagione: attenzione 25–65, immagine 5–39, rapporto tra −6 e −38, rispetto 63–96, reputazione 46–87; perquisizioni 0–2 a stagione.
- **Da sapere:** l’immagine resta sotto il traguardo di 45 perché gli episodi pesano più del ritorno; una partita con attenzione a 90 scende sotto 55 in circa 8–9 settimane solo se tranquille. L’egemone non è mai cambiato e gli altri gruppi della curva hanno rispetto fermo: è il blocco 4.

**Blocco 2, cosa c’è**
- `sim/rivals/evolution.ts`, a fine mese, **solo coppie senza la tifoseria seguita** (la nostra storia cambia solo per ciò che succede a noi). Tutto con `lot()`: nessuno stato salvato, nessuna migrazione, RNG del motore non toccato.
  - *Svolte:* 1–3 cambi di tipo a stagione, per costruzione (`rivals.json` → `evolution`). Odi, rivalità e coppie neutrali cambiano solo se si sono affrontate in quel mese; dopo un cambio la coppia riposa due stagioni intere. Una svolta senza candidati è persa (mai successo nelle misure).
  - *Episodi minori:* incidenti e visite tra chi si è affrontato; muovono il valore ma mai il tipo.
- `relations.ts` → `recordEpisode` è l’unico punto che scrive la storia; `change {from, to}` (facoltativo) segna il cambio di tipo. Il ritorno mensile verso la base resta silenzioso: l’ultimo cambio in storia può dire «odio» mentre il rapporto è già tornato «rivalità». Lo stato attuale è sempre `type`.
- `news.ts`: il giorno dopo ogni cambio esce una notizia `news.rivals.<better|worse>-<tipo>` (3 varianti, IT+EN), «Importante» se riguarda noi. Vale anche per i cambi causati dagli scontri del giocatore.
- Schermata `fanbases` (menu dopo «Curva»): vista `sim/rivals/views.ts`, UI in `ui/screens/FanbasesScreen.tsx` e `ui/screens/fanbases/`. Scelta, filtro e coppia restano aperti andando alla Scheda club e tornando.
- **Misura** (4 club, 10 stagioni vere): 1–3 cambi in ogni stagione, media 2,1; 6–22 episodi minori; odi da 33 a 34–38, gemellaggi da 3 a 2–7, amicizie da 7 a 5–9; scontri a stagione invariati (7,4 contro 7,8 del blocco 1, dentro la variabilità).
- **Da sapere:** i nostri rapporti cambiano tipo di rado (3 volte in 40 stagioni misurate): per farli muovere serve il blocco 3. (fatto).
- **Non provato:** controller vero e touch; con il testo ingrandito a 1280 le ultime colonne di «I nostri rapporti» richiedono lo scorrimento della tabella.

**Blocco 3, cosa c’è**
- **Dove:** schermata «Tifoserie» → una coppia nostra → «Diplomazia» (`ui/screens/fanbases/Diplomacy.tsx`). Comandi `proposeTwinning` e `breakTie` (`sim/rivals/commands.ts`); regole in `sim/rivals/{ties,diplomacy}.ts`; numeri in `rivals.json` → `twinning`.
- **Chi:** il responsabile relazioni esterne propone e il direttivo vota subito, contando le teste; il capo (e il livello 5) decide da solo, ma chi era contrario se la prende (relazione −4, coesione fino a −4).
- **Proporre** solo da «amicizia»; al massimo 3 gemellaggi nostri, una proposta alla volta, 60 giorni tra due proposte, un anno con la stessa tifoseria. Risposta dopo 3–10 giorni. Accettato: reputazione +2, rispetto +1, morale +2, ma i nemici del nuovo gemellato peggiorano con noi. Rifiutato: reputazione −1.
- **Rompere** scende di un gradino (gemellaggio → amicizia → neutralità): reputazione −3, rispetto −1, morale −2 (metà per un’amicizia).
- I **nostri** gemellaggi nascono solo da un patto e finiscono solo per un atto: favori, ospitalità e tempo non superano mai la soglia (`recordEpisode`, `driftRivalries`).
- **Proposte degli altri:** al massimo una a stagione, tra ottobre e aprile. Dal direttivo si vota, da capo si decide (eventi `tie-motion-*`, `tie-leader-*`).
- **Ospitalità:** in trasferta da un gemellato ti aspettano sempre, da un’amica una volta su due (`trips.json` → `journey.hospitality`). 10 eventi in `data/events/fanbase-ties.json`. Condizione evento `rivalry`, effetti `rivalry` con `opponent: "friend"` e `tieVote`, parametro `{friend}`.
- `world.diplomacy` è facoltativo: formato v7 invariato, nessuna migrazione.
- `ui/components/Dialog.tsx`: chiusa una finestra, il focus torna al pulsante che l’aveva aperta (prima saltava al primo comando). Vale per tutte le finestre.
- **Misura** (4 club, 10 stagioni, 3 semi). Protagonista che non propone: scontri a stagione 8,3 contro 7,9 con gli eventi del blocco 2 (120 stagioni per parte, dentro la variabilità). Capo che propone appena può (7 partite da 10 stagioni): 1–3 patti e 0–6 rifiuti in 10 stagioni, scontri 5,6–8,4 a stagione, rispetto, reputazione e cassa negli stessi intervalli. Dopo le misure: `npc.breakChance` da 0,35 a 0,15 (in una partita il direttivo aveva sciolto da solo un gemellaggio storico) e pause più lunghe per tre eventi con gli amici, che si ripetevano.
- **Da sapere:** all’inizio, in 9 delle 14 amicizie di partenza il sì è sotto il 50% (dal 4% al 44%): prima servono favori e trasferte. Chi parte senza amici (es. `romula`) può restarci per anni: nella misura la prima amicizia è arrivata alla nona stagione.
- **Salvataggi di prova** in `prove.local/` (ignorata da git), da importare in «Salvataggi»: `blocco3-capo` e `blocco3-relazioni-esterne`, Genuense, 16 dicembre 2026, 4 giorni prima di Genuense–Atalanda.
- **Non provato:** controller vero, touch, schermata in inglese. A 1280×720 la scheda della coppia può superare lo schermo e la pagina scorre.

**Blocco 4, cosa c’è**
- **Dove:** `sim/curva/` (fasi, contesa, nascite e fusioni, aggregati, decisioni comuni, mediazione, conferma di giugno), numeri e formule in `curva.json` e `schemas/curvaBalance.ts`, 11 eventi in `data/events/curva-life.json`, schermata in `ui/screens/curva/`. `world.curva` è facoltativo: formato v7 invariato.
- **Regole:** propongono il capo del gruppo egemone e il portavoce, con voto dei capi per teste; il capo ultras decide da solo e chi era contrario se la prende. Una decisione a partita, 28 giorni tra due nostre. Coreografia, trasferta e contestazione comuni chiedono che quella cosa sia già nel piano partita. L’egemone NPC propone 1–2 volte a stagione; il protagonista che guida un altro gruppo vota con un evento. Mediazione solo per portavoce e capo ultras. A giugno gli altri gruppi confermano o tolgono i due ruoli.
- **Scelta da riferire a David:** il tifo coordinato passava quasi sempre e non costava nulla; ora i gruppi che si uniscono guadagnano 1 punto di rispetto (`common.support.respect`).
- **Misura, protagonista passivo** (12 partite da 10 stagioni, prima di questo ritocco e delle pause più lunghe di due eventi): egemonia cambiata in 8 partite su 12, sfidante entro 10 punti nel 10% dei giorni, 5–9 cambi a stagione in Italia, scontri 7,5 a stagione (prima 8,3 su 4 partite). Prima del blocco l’egemonia non cambiava mai.
- **Misura, portavoce con piani partita** (4 partite da 10 stagioni per parte): con le decisioni comuni scontri 289 contro 276, vinti 76 contro 56; rispetto medio 84 contro 80, reputazione 90 contro 88.
- **Tempi:** giorno più lento 115 ms misurato da solo (6 stagioni); con più simulazioni in parallelo i picchi salgono e non fanno testo.
- **Chiusura:** `curva-dispute` ha 300 giorni di pausa (nella partita peggiore da 11 a 5 volte in 10 stagioni). `curva-challenge-rank` resta raro (circa una volta in 10 stagioni): richiede livello 1–3 nel gruppo egemone con uno sfidante vicino.
- **Nomi che cominciano con «Gruppo»:** «il gruppo Gruppo Caruggi» diventa «il Gruppo Caruggi» in tutti i testi (`groupNames` in `src/i18n/index.ts`, test `tests/groupNames.test.ts`). Nei testi si continua a scrivere «il gruppo {group}».
- **Da sapere:** chi arriva al vertice trova quasi tutti i gruppi contrari: prima servono rapporti (mediazione, eventi, decisioni passate). Coreografia comune e trasferta comune sono state misurate, la contestazione comune solo nei test. Il nostro gruppo cresce molto in 10 stagioni (+47/+80% senza intervenire): c’era già prima, da vedere in M9c.
- **Salvataggi di prova** in `prove.local/`: `blocco4-centro-conteso`, `blocco4-portavoce`, `blocco4-capo-ultras`, Genuense, 2 dicembre 2026, 4 giorni prima di Genuense–Romula in casa. Importati e fatti avanzare di due mesi via codice, controllati anche a schermo.
- **Non provato:** controller vero, touch, voto su una proposta altrui visto nell’interfaccia (coperto dai test).

**Blocco 5, cosa c’è**
- **Dove:** `sim/club/` (richieste e colloquio con l’SLO, accordi, contestazione, persone, settore chiuso, capo NPC, altri gruppi), numeri in `club.json`, formule nell’intestazione di `schemas/clubBalance.ts`, recidiva in `matchday.json` (`sanctions.repeat`), 9 eventi in `data/events/club-life.json`, schermata in `ui/screens/society/`. `world.clubAffairs` è facoltativo: formato v7 invariato, nessuna migrazione.
- **Chi decide:** richieste e colloqui il responsabile dei rapporti istituzionali, il vice capo o il capo; contestazione, presidio e settore chiuso solo il capo. Se non guida il protagonista fa il capo NPC, con voto in direttivo sulla contestazione.
- **Accordi:** biglietti, spazio per il materiale, via libera alle coreografie, striscioni ai varchi. Una richiesta alla volta, costano 1 punto di rispetto, valgono fino al 30 giugno (se ottenuti negli ultimi 60 giorni, fino alla fine della stagione dopo) e possono saltare dopo multe, chiusure e proteste.
- **Contestazione:** dà un bersaglio alle proteste. Alza di poco la probabilità di un addio, solo se i risultati danno ragione a chi contesta; finisce comunque a fine stagione. Senza contestazione le proteste non fanno pressione. Dalla quarta partita di protesta in 60 giorni rendono un quarto e costano coesione.
- **Settore chiuso:** `sim/club/sector.ts` è l’unico punto che dice se la curva è fuori. Quel giorno niente piano, pannello, striscioni, compiti ed eventi dello stadio; il tifo di casa vale 10, più un quarto del solito se il gruppo canta fuori. La cronaca usa le righe `chronicle.closed.*` (elenco in `chronicle.json`, `closedFamilies`): una famiglia nuova che nomina la nostra curva va aggiunta lì.
- **Presidenti:** adesso cambiano, per età in tutta Italia e per pressione da noi; chi arriva dimezza i rapporti e può ritirare gli accordi.
- **Misura** (4 squadre da 4 stagioni per stile, medie a stagione; tra parentesi prima del blocco):

| Stile | Multe | Chiusure | Cambi in panchina | Rapporto | Rispetto | Tifo in casa |
|---|---|---|---|---|---|---|
| Senza intervenire | 3,1 (3,2) | 0,06 (0) | 0,13 (0,19) | −17 (−17) | 77 (75) | 47 (47) |
| Chi tratta | 2,9 | 0,06 | 0,25 | −2 | 67 | 52 |
| Curva dura: sciopero e fumogeni a ogni partita, contro l’allenatore | 7,1 (9,2) | 1,25 (0,5) | 0,56 (0,31) | −86 (−87) | 88 (96) | 49 (50) |

- **Tempi:** giorno più lento 80 ms misurato da solo (2 stagioni).
- **Contro il presidente** (misurato prima degli ultimi ritocchi, che accorciano la contestazione all’estate): 3 addii in 16 stagioni, contro 2 senza contestare.
- **Corretto per strada:** «Saranno 1 i minuti di recupero» in tutte le righe del recupero, italiano e inglese.
- **Salvataggi di prova** in `prove.local/`, Genuense: `blocco5-rapporti-istituzionali` e `blocco5-settore-chiuso` (15 novembre 2026, Genuense–Pisana in casa il 22), `blocco5-capo-contesta` (1º dicembre 2026, squadra sotto le attese, Genuense–Romula il 6). Importati e fatti avanzare di due mesi via codice; la partita a settore chiuso è stata giocata nel browser con tutte e due le scelte.
- **Non provato:** controller vero, touch, voto del direttivo sulla contestazione visto nell’interfaccia (coperto dai test), chiusura arrivata a calendario finito.
- **Da sapere:** se l’allenatore va via senza una contestazione vinta esce solo il messaggio che c’era già, non una notizia; gli ospiti possono ancora tendere un agguato anche a settore chiuso.

**Blocco 6, cosa c’è**
- **Dove:** `sim/media/` (testate e tono in `desk.ts`, pagina in `social.ts` e `posts.ts`, `statements.ts`, `crisis.ts`, gruppo guidato da altri in `npc.ts`), numeri in `media.json`, testate in `data/world/outlets.json`, formule nell’intestazione di `schemas/mediaBalance.ts`, 6 eventi in `data/events/media-life.json`. La schermata `news` ora si chiama «Media»: `ui/screens/NewsScreen.tsx` e `ui/screens/media/`, schede Notizie, Social e Comunicati.
- **Salvataggio v8:** `world.media` è obbligatorio; la migrazione `v7-to-v8.ts` lo crea e dà una testata alle notizie già uscite, senza tono. Test: `tests/mediaSave.test.ts`.
- **Testate:** 4 locali e 2 nazionali. Solo le notizie sul nostro gruppo hanno un tono (critica, neutra, favorevole), che muove l’immagine pubblica: 0,3 punti le locali, 0,8 le nazionali. Un testo nuovo che nomina una testata va legato a quella in `pins`; un argomento nuovo che parla di noi va in `topics`.
- **Chi:** post il social media manager, il responsabile comunicazione, il vice capo o il capo; comunicati gli stessi tranne il social media manager. Altrimenti fanno da soli (post dopo 10 giorni di silenzio, comunicati 1–3 giorni dopo il fatto).
- **Post:** 7 argomenti e 3 toni, uno ogni 6 giorni. **Comunicati:** scontri, sanzioni, limiti alla trasferta, società, crisi, con 3 linee; uno ogni 5 giorni, un fatto si commenta una volta sola e tanti comunicati ravvicinati pesano meno. **Crisi:** può nascere da un post o da un evento, dura 28 giorni o finisce prima con un comunicato.
- **Follower:** quelli attesi dipendono da grandezza e reputazione del gruppo. Chi ne ha più del previsto pesa di più con post e comunicati, e ha qualche candidato in più a luglio.
- **Effetti a catena dell’immagine pubblica** (prima contava solo nel reclutamento): severità di polizia e DASPO da +10% (immagine 0) a −30% (immagine 100), e un traguardo per il rapporto con la società da −10 a +30. Neutra a 25, la media di una carriera senza interventi. Le variazioni pesano meno vicino a 0 e a 100.
- **Misura** (medie a stagione su carriere da 5 stagioni; 40 stagioni per le prime due colonne, 10 per le altre due, quindi più incerte):

| | Prima del blocco | Senza intervenire | Chi dialoga | Linea dura |
|---|---|---|---|---|
| Immagine | 26 | 28 | 47 | 13 |
| Attenzione | 41 | 41 | 40 | 54 |
| Rapporto con la società | −21 | −20 | +5 | −44 |
| Rispetto | 70 | 74 | 61 | 85 |
| Reputazione | 61 | 64 | 66 | 74 |
| Scontri | 7,7 | 7,6 | 8,7 | 7,1 |
| DASPO | 5,1 | 4,2 | 2,6 | 4,6 |
| Giorni in crisi | – | 5 | 7 | 51 |
| Follower | – | 9.500 | 9.800 | 12.100 |

  «Chi dialoga» e «Linea dura» sono un capo che pubblica appena può (59 post e 21 comunicati a stagione), quindi il caso estremo.
- **Tempi:** giorno più lento 92 ms, metà dei giorni sotto 4 ms (660 giorni misurati da soli).
- **Fuori piano:** `activeGroup` e `protagonistLeads` sono passati da `rivals/ties.ts` a `group/queries.ts`, per evitare import circolari. Comportamento invariato.
- **Salvataggi di prova** in `prove.local/`, Genuense: `blocco6-pagina` (social media manager, 15 ottobre 2026, 3 giorni prima di Genuense–Ellas Verona), `blocco6-capo-comunicati` (capo, 25 gennaio 2027, scontro e multa a cui rispondere), `blocco6-crisi` (responsabile comunicazione, 2 novembre 2026, crisi appena iniziata; la crisi è stata avviata a mano). Tutti gli 11 salvataggi di prova, compresi gli 8 in formato v7, si aprono, giocano due mesi e si risalvano identici. Lo stesso per una partita creata col codice pubblicato (`f4916fb`, formato v7): `pubblicata-f4916fb`, da `pubblicata.measure.ts`.
- **Schermate** guardate a 1280×720 in italiano e inglese.
- **Non provato:** controller vero, touch, testo ingrandito.
- **Da sapere:** le schede di «Media» si cambiano col focus, non con i dorsali (in tutto il gioco non c’è ancora il cambio scheda coi dorsali: M9b). In tutte le finestre di conferma il testo sta attaccato ai pulsanti, perché `FocusRegion` annulla lo spazio di `.dialog`: c’era già prima, da rifinire in M9a.

**Blocco 7, cosa c’è**
- **Dove:** `sim/law/` (processi in `trials.ts`, `odds.ts`, `verdict.ts`, avvocati in `lawyers.ts`, informatore in `informer.ts`, verifica in `check.ts` e `suspect.ts`, perquisizione in casa in `homeSearch.ts`, comandi in `commands.ts`), numeri in `justice.json`, **tutte le regole nell’intestazione di `schemas/justiceBalance.ts`**, 6 eventi in `data/events/law-justice.json`, `lw-home-search` rifatto. Schermata `ui/screens/JusticeScreen.tsx` e `ui/screens/justice/`: schede Situazione, Processi, Gruppo (l’ultima solo per chi decide).
- **Salvataggio v9:** `world.law` ha `trials`, `security`, `lastHomeSearch`. La migrazione `v8-to-v9.ts` dà un processo a ogni arresto del protagonista rimasto aperto, in giorni diversi. Test: `tests/justiceSave.test.ts`.
- **Processi:** nascono da un arresto, da un fermo con denuncia (20%) o da materiale trovato in una perquisizione, per il protagonista e per i membri del nostro gruppo. Indagini (50–120 giorni), poi archiviazione o udienza (60–150 giorni): assoluzione, multa, condanna con DASPO e obbligo di firma di 6–18 mesi in coda a quello già in corso, mai oltre il tetto di `law.json`. **Nessun esito ferma il gioco**, nemmeno senza soldi o fuori dai gruppi. Contano gravità, precedenti, questore, immagine pubblica e avvocato.
- **Avvocati:** d’ufficio (gratis), di fiducia (400 €), noto penalista (1200 €); si cambia solo in meglio, fino a 7 giorni prima della data. Per sé: cassa legale fino a 400 €, il resto di tasca propria. Per i membri decide il responsabile legale, il vice o il capo (cassa legale, poi cassa del gruppo); un membro lasciato con l’avvocato d’ufficio quando si poteva pagare se la prende. Le prospettive hanno 5 gradi larghi quanto il salto tra due avvocati: chi paga di più vede cosa cambia.
- **Informatore:** al massimo uno, tra chi ha `informantRisk` alto, più facile se è sotto processo o giù di morale. Porta perquisizioni e polizia. **Il giocatore vede solo i sospetti**, che possono salire anche per coincidenza; nessuna vista contiene il nome. Verifica interna (10 giorni, costa coesione e morale) → un nome, giusto o sbagliato, con indizi forti o deboli → cacciarlo, affrontarlo, usarlo per far sapere quello che si vuole, lasciar perdere. Messaggi uguali per colpevole e innocente finché non esce la verità.
- **Perquisizioni a casa:** il materiale «a casa» sta dal responsabile materiale (o dal capo). Se è il protagonista si trovano le scorte vere; chi non custodisce niente non rischia niente. Quelle di fine settimana sono al massimo una ogni 120 giorni; quella che nasce da una perquisizione al gruppo può arrivare anche prima.
- **Misura** (medie a stagione, 24 stagioni per colonna: le differenze piccole sono caso):

| | Prima, senza intervenire | Prima, capo | Senza intervenire | Capo che non paga avvocati | Capo che paga e fa verifiche |
|---|---|---|---|---|---|
| Arresti | 1,6 | 1,5 | 1,8 | 1,8 | 2,3 |
| DASPO | 1,8 | 2,1 | 2,0 | 2,8 | 3,4 |
| Diffidati in media | 2,0 | 3,2 | 1,9 | 3,0 | 3,8 |
| Scontri | 7,8 | 8,4 | 8,5 | 8,6 | 8,5 |
| Attenzione | 39 | 41 | 42 | 44 | 45 |
| Coesione | 71 | 70 | 72 | 69 | 68 |
| Cassa del gruppo | 4.870 | 4.470 | 4.180 | 4.760 | 2.830 |
| Cassa legale | 385 | 380 | 220 | 300 | 190 |
| Processi aperti | – | – | 3,0 | 2,6 | 3,3 |
| Archiviati o assolti | – | – | 71% | 49% | 73% |
| Informatori nati | – | – | 0,3 | 0,25 | 0,3 |
| Perquisizioni a casa | – | – | 0,1 | 0,5 | 0,6 |

  Misurato prima di due ritocchi piccoli: la prova di `law-witness` da 12 a 10 (testimoniare andava male 20 volte su 21) e l’evento limitato a fermi e arresti.
- **Tempi:** giorno più lento 123 ms, metà dei giorni sotto 7 ms (1.440 giorni misurati da soli, con tutti i salvataggi di prova).
- **Equilibrio degli scontri:** `tests/clashBalance.test.ts` guardava una sola carriera e superava la soglia per caso. Misurate 8 carriere (`equilibrio.measure.ts`): a parità di numeri si vince il 57,8% prima del blocco e il 56,5% dopo, nessuna deriva. Il test ora fa la media di 4 carriere, **stessa soglia**.
- **Fuori piano:** nove testi inglesi mostravano la data grezza («2026-07-01») in Questura, Profilo, Inventario, Home, Inbox e Gruppo: corretti con `{date, day}`.
- **Salvataggi di prova** in `prove.local/`, Genuense, protagonista Michele Martini: `blocco7-processo` (membro attivo, 19 ottobre 2026, appena arrestato), `blocco7-responsabile-legale` (9 novembre 2026, tre membri da difendere e sospetti forti: l’informatore c’è davvero, è Ferrari), `blocco7-perquisizione` (responsabile materiale, 23 novembre 2026, polizia alla porta con 6 torce in casa). Le situazioni sono state messe a mano. Tutti i 15 salvataggi di prova (formati v7, v8 e v9) si aprono, avanzano (due mesi; otto i `blocco7-*`, fino alle sentenze) e si risalvano identici: `verifica7.measure.ts`.
- **Schermate** guardate a 1280×720 in italiano e inglese.
- **Non provato:** controller vero, touch, testo ingrandito. La revisione di `ultras-reviewer` è prevista nel blocco 9 per tutta la fase.

**Blocco 8, cosa c’è**
- **Dove:** `sim/career/partner.ts`, numeri in `career.json` → `partner`, **regole nel commento di quella sezione in `schemas/peopleBalance.ts`**, 12 eventi in `data/events/partner-life.json`. Scelta in `NewGameForm.tsx` («Vita privata»: single, con una compagna, con un compagno; nascosta sotto i 18 anni), riquadro «Vita privata» nel Profilo.
- **Salvataggio v10:** `personalLife` ha `person` (nome, cognome, genere) e `since`. La migrazione `v9-to-v10.ts` lascia single le partite già iniziate. Test: `tests/partnerSave.test.ts`.
- **Incontro** (`partner-meet`): dal 75º giorno, da single da almeno 90 giorni, ogni 180 giorni al massimo. Si conoscono una donna e un uomo e si sceglie a chi scrivere, o si lascia stare; se la risposta arriva, dopo tre settimane si sta insieme.
- **Tolleranza** (da 0 a 100): scende un po’ a ogni partita in casa e di più a ogni trasferta, sale quando si resta a casa, torna piano verso 65. Arresti, DASPO, condanne e lavoro perso pesano. Sopra 60 aiuta un po’ il morale, sotto 35 lo abbassa.
- **Crisi** sotto 32: saltare la prossima partita, parlarne, mettere la curva davanti, chiudere. Se si insiste, può andarsene. **Nozze** dopo 18 mesi, dai 24 anni, con tolleranza da 60 in su: festa grande 2500 €, in comune 400 €, o aspettare; ci si sposa 70 giorni dopo. **Separazione** da sposati: 1000 €.
- **Testi:** condizione `partner` con `married` e `minDays`, effetti `partner` e `skipMatch`, parametri `{partner}`, `{partner_g}`, `{woman}`, `{man}`. `{partner}` si può usare solo in eventi che chiedono una coppia (lo controlla `tests/eventContext.test.ts`). `partner-sunday` e `partner-meets-curva` usano il nome e concordano col genere.
- **Scelta e presenza allo stadio combaciano** (David: «Correggile» e poi «Tutti», 2026-12-25). Effetti `skipMatch` e `attendMatch` (`which`: `today` o `next`; `home` per la prossima in casa o fuori; `price` = quanto si paga subito). Tutti i casi stanno nella tabella `PRESENCE` di `tests/matchPresence.test.ts`, che cade se un evento nuovo usa gli effetti senza esserci.
  - **Non ci va:** pioggia, sciopero, caro biglietti, coda per la trasferta, gelo, turno extra, studio per l’esame, domenica in coppia; più gli esiti auto in panne, treno soppresso, biglietti finiti, biglietto falso.
  - **Ci va, anche se non era in programma:** pioggia, gelo, esame, domenica in coppia, auto, bus o treno dello sciopero, padre portato allo stadio, biglietto della coda (preso da solo o dall’amico), posto in macchina, bagarino.
  - **Si paga una volta:** `career.paidAhead` (salvataggio **v11**, migrazione `v10-to-v11.ts`, test `tests/paidAheadSave.test.ts`) ricorda quanto già versato e `matchCost` lo scala. Se i biglietti finiscono, i 25 € non si spendono più.
  - **Ritocchi collegati:** `away-trip-offer` esce solo se la prossima partita è fuori ed entro 2 giorni, e il seguito («Siete rientrati a notte fonda») arriva 3 giorni dopo, quindi sempre dopo la partita; il testo v1 di `exam-week` non dice più «tra due giorni».
  - Il giocatore può ripensarci da «Prossime partite» (Home).
  - **Misura, seconda correzione** (coppie con lo stesso seme, una stagione): chi non ha abbonamento né programmi e accetta ogni invito passa da 0 a 5,3 presenze (±0,3) e da 10 a 24 punti di rispetto (±1,5): prima comprava circa 5 biglietti a stagione e non vedeva una partita. Per chi va sempre nessuna differenza sicura (6 coppie: presenze −3 ±3, rispetto −11 ±10).
  - **Misura, prima correzione** (20 coppie di carriere con lo stesso seme, una stagione, protagonista che va dappertutto e rinuncia *sempre*, circa 5 volte a stagione, quasi tutte per la coda della trasferta): prima risultava presente 4,2 volte su 5, ora mai. A fine stagione 4 presenze in meno (±2) e circa 12 punti di rispetto in meno (±4; mediana 9). Morale uguale; nessuna differenza misurabile sull’ingresso nel gruppo (5 carriere su 20 prima, 7 su 20 dopo). Chi non rinuncia mai non vede cambiamenti.
  - Quante volte a stagione escono gli eventi: coda 3,6, caro biglietti 0,9, pioggia 0,3, sciopero 0,25; turno 0,15, gelo 0,03, esame 0 (la misura usa un operaio, l’esame è solo per studenti).
  - Salvataggio `blocco8-biglietto` (5 novembre 2026): coda per la trasferta aperta, prima una partita in casa (8 novembre) e poi Milano Rossonera fuori (22 novembre). Guardato a schermo: col biglietto dell’amico la trasferta passa a «Ci vado» e il costo da 29 a 4 €.
  - Salvataggio `blocco8-rinuncia` (29 ottobre 2026, Ubaldo Delmonte): caro biglietti aperto, prima una trasferta (1 novembre) e poi la partita in casa (8 novembre). Guardato a schermo: la trasferta resta «Ci vado», quella in casa passa a «Non ci vado».
- **Misura** (medie a stagione, 16 stagioni per colonna, protagonista che va anche in trasferta; differenze piccole = caso):

| | Prima la curva | Un po’ e un po’ | Prima la coppia | Single che rifiuta |
|---|---|---|---|---|
| Tolleranza media | 50 | 52 | 61 | – |
| Rotture | 0,5 | 0,06 | 0 | – |
| Matrimoni | 0 | 0,13 | 0,25 | – |
| Decisioni di coppia | 4,2 | 4,0 | 3,9 | 1,8 |
| Morale | 83 | 81 | 83 | 83 |
| Rendimento al lavoro | 94 | 95 | 95 | 95 |

  Prima del blocco la coppia (scritta a mano nello stato) non aveva conseguenze: nessuna rottura nemmeno a tolleranza 38. Le decisioni del single sono misurate dopo l’ultimo ritocco dell’incontro (8 stagioni; prima erano 3,2), le altre colonne prima: quel ritocco tocca solo chi è single. Con gli stessi numeri nuovi, 4 single che scrivono a qualcuno sono in coppia tra ottobre e maggio della prima stagione.
- **Tempi:** giorno più lento 72 ms, metà dei giorni sotto 4 ms (1.400 giorni misurati da soli).
- **Salvataggi di prova** in `prove.local/`, Genuense, protagonista Ubaldo Delmonte, 27 anni: `blocco8-incontro` (21 ottobre 2026), `blocco8-crisi` (25 novembre 2026, 4 giorni prima di una partita in casa), `blocco8-nozze` (27 gennaio 2027), `blocco8-processo` (21 ottobre 2026, arrestato il giorno prima). Le situazioni sono state messe a mano. Tutti i 19 salvataggi di prova (formati da v7 a v10) si aprono, avanzano 200 giorni e si risalvano identici.
- **Schermate** guardate a 1280×720: modulo in italiano; decisioni, risposte e Profilo in italiano, più un campione in inglese.
- **Non provato:** controller vero, touch, testo ingrandito, protagonista donna visto a schermo (i testi sono coperti dai test).
- **Da sapere:** durante un DASPO senza obbligo di firma la tolleranza sale, perché si è a casa. Dopo un rifiuto si aspettano sei mesi prima di un altro incontro. L’e2e nuovo è in `e2e/partner.spec.ts`.

### 0.11 Eventi allo stadio solo se ci vai — fatto (2026-12-25), committato (`b0ce301`)

**Decisione di David (2026-12-25), parole sue:** «Solo se ci vai. Escono solo i giorni in cui vai alla partita; i compiti restano come sono».

**Come funziona**
- **Una regola sola:** `absenceReason` in `src/sim/career/attendance.ts` dice cosa tiene lontano il protagonista (settore chiuso, nessun programma, DASPO, infortunio, trasferta vietata, soldi) o `null` se ci va. La usano `processFollowedMatch` la sera e gli eventi del mattino, tramite `goesToday`.
- **Mattino:** condizione nuova `{ "type": "goesToMatch", "value": true }` (34 eventi: tutto l’elenco di partenza, `unofficial-scarves` intero, perché le due varianti hanno le stesse scelte).
- **Sera:** `{ "type": "activityToday", "activity": "match" }`. Ai 10 dell’elenco se ne sono aggiunti 4 trovati rileggendo i testi: `matchday-outflow`, `matchday-id-check`, `matchday-banner-damaged`, `curva-drums` (quest’ultimo esce anche in sede, come prima).
- **Scontri:** `activityToday` ha anche `"clash"` (era nello scontro di oggi). Serve a `cl-found-material` e `cl-footage-id`, che uscivano anche a chi non c’era: il secondo poteva dare un DASPO a chi era rimasto a casa. Non si usa `match`, perché uno scontro dopo la partita si risolve il giorno dopo.
- **Trasferte:** basta «ci va». Chi parte senza il pullman del gruppo (il gruppo non organizza) è raro: 1–2 volte su circa 470 presenze misurate.
- **Non toccati:** gli eventi che decidono se ci va, quelli per chi resta fuori, quelli al telefono, al lavoro, in sede o in ospedale, i messaggi senza scelte, i compiti. L’elenco con il motivo è la tabella `ELSEWHERE` di `tests/stadiumEvents.test.ts`.
- **Salvataggio:** formato invariato (v11). Una decisione già aperta resta rispondibile, anche se nel frattempo si cambia idea.

**Per un evento nuovo:** se chiede il giorno della partita (o di uno scontro) e ha scelte, deve avere una delle condizioni oppure stare in `ELSEWHERE`; altrimenti il test cade.

**Misura** (una stagione, 16 coppie di carriere con lo stesso seme, ± errore; `stadio.sh`, `stadio.measure.ts`, `riassunto-stadio.cjs`; «prima» = `prove.local/prima-stadio/src`):

| | Non va mai, passa in sede | Non va mai, nemmeno in sede | Va solo se invitato | Solo abbonamento | Va sempre |
|---|---|---|---|---|---|
| Decisioni | 35,2 → 26,7 (±1,3) | 27,8 → 16,3 (±1,1) | 37,1 → 30,9 (±1,1) | 40,9 → 34,5 (±1,6) | 46,8 → 45,8 (±1,0) |
| di cui nei primi 90 giorni | 8,2 → 7,3 | 7,8 → 6,3 | 7,7 → 7,4 | 8,2 → 7,6 | 8,4 → 8,5 |
| Pausa più lunga senza decisioni (giorni) | 34 → 41 | 42 → 72 | 34 → 40 | 33 → 37 | 30 → 31 |
| Messaggi senza scelte | 81 → 91 | 84 → 96 | 82 → 88 | 78 → 84 | 70 → 72 |
| Eventi dello stadio vissuti da casa | 10,9 → 0 | 12,0 → 0 | 10,3 → 0,1 | 6,5 → 0 | 1,8 → 0,1 |
| Presenze | 0 | 0 | 5,5 → 6,9 (±0,5) | 18,7 → 18,3 | 29,1 → 30,1 (±1,2) |
| Rispetto a fine stagione | 12,1 → 8,9 (±0,9) | 9,9 → 6,3 (±0,4) | 23,2 → 23,5 | 35,6 → 34,6 | 65,4 → 67,2 |

- **Cosa prende il posto:** in gran parte messaggi e notizie senza scelte. Tra le decisioni salgono, per chi non va mai, `heavy-rain` (0,1 → 0,7) e `transport-strike` (0,3 → 0,8), poi `rival-at-the-bar` (1,6 → 2,0) e `partner-weekend` (0,8 → 1,1): poco più di mezza volta in più a stagione al massimo.
- **Il rispetto in meno** è quello che prima si guadagnava da casa rispondendo a scene di stadio.
- **Lo 0,1 rimasto:** la mattina ci andava, poi qualcosa successo lo stesso giorno lo ha tenuto fuori. Con «prima» e «dopo» il livello raggiunto è uguale.
- **Tempi:** metà dei giorni sotto 7 ms, 95% sotto 50 ms, il più lento 202 ms (4.800 giorni, con tre misure insieme sul computer; da soli non rimisurati).

**Salvataggi di prova** in `prove.local/`, Genuense, membro attivo con abbonamento, «Ci vado» già scelto (`salvataggi-presenza.measure.ts`, che li cerca apposta: situazioni nate da sole, solo il ruolo è dato a mano):
| Salvataggio | Da dove | Con «Ci vado» | Con «Non ci vado» |
|---|---|---|---|
| `stadio-mattina` | 24 ottobre 2026, vigilia di Genuense–Sassolo | Continua → controlli ai varchi | nessuna decisione |
| `stadio-trasferta` | 28 novembre 2026, vigilia della trasferta con l’Atalanda | Continua → coda in autostrada | nessuna decisione |
| `stadio-sera` | 1 novembre 2026, giorno della partita con la Cremonenze | Simula → deflusso | nessun evento dello stadio (arriva un compito, «Volantini») |

**Schermate** guardate a 1280×720 in italiano: i tre salvataggi, con «Ci vado» e con «Non ci vado», si comportano come in tabella (`schermate-stadio.cjs`).

**Da sapere:** gli eventi che decidono se ci va (`transport-strike`, `heavy-rain`, …) escono anche a chi ha già scelto «Non ci vado», e la risposta può riportarlo alla partita: era così anche prima, lasciato com’era.

**Test esistenti adattati** (cambia solo la preparazione, non cosa controllano): in `curvaTable.test.ts` il protagonista ora va alla partita, o è passato in sede; in `matchPresence.test.ts` la carriera di prova gira senza gli altri eventi che chiedono se andare, perché la risposta automatica a uno di quelli (`transport-strike`) lo rimandava alla partita appena saltata.

**Da sapere:** i messaggi del viaggio del gruppo (`trips.msg.*`: partenza, guasto, controllo, «Incontrate i tifosi…») arrivano ancora anche a chi resta a casa, come tutti i messaggi senza scelte.

**Non provato:** controller vero, touch.

### 0.12 M8 — da dove partiva (letto prima del piano)

Letto nel codice il 2026-12-26, a M7 chiusa. Serve a scrivere il piano, non lo sostituisce.

| Area (CLAUDE.md) | Cosa c’è già | Cosa manca |
|---|---|---|
| Economia (21) | `src/sim/economy/`: `moveCash` è l’unico modo di toccare la cassa, `Group.ledger` tiene 12 mesi, `groupFinance.ts` calcola quote, tessere, bar, affitto e materiale, `monthlyReport.ts` manda il resoconto | Merchandising, bilancio con storico, raccolte e feste; il tesoriere che sottrae fondi (nessun sistema in `src/sim` legge `honesty`) |
| Altri gruppi della curva | Pagano solo affitto e materiale | **Deciso da David:** spendono anche per trasferte e coreografie. Poi rimisurare le fusioni |
| Soldi personali (9.3, 21) | Stipendio per lavoro in `career.json`, `canPay`, `career.paidAhead` | Da decidere nel piano cosa aggiungere |
| Sede e inventario (12) | `Headquarters.level` (`garage`, `small`, `full`) dalla nascita del gruppo; affitto e bar per livello; `relocateWithoutHq` in `group/inventory.ts` è pronta | Prendere, cambiare o perdere la sede; capienza, laboratorio, sala riunioni |
| Materiale (20) | Bandiere, tamburi, megafoni e striscioni di sezione sono in inventario, ma nessuna regola li usa (`itemsBalance.ts`, uso `support`) | L’effetto sul tifo |
| Meteo (22.1) | Agganci già pronti e a zero: `weatherSeverity()` in `support/planBase.ts` (coreografie) e il termine `weather` dell’indice di tifo. Le città hanno `area` in `clubs.json` | Il sistema, `balance/weather.json`, gli effetti |
| Pioggia finta | `isRainyMatch` in `football/chronicle.ts` decide da sola se piove; gli eventi `heavy-rain`, `freezing-midweek`, `matchday-cold-queue` e le notizie `news-weather-*` escono senza sapere che tempo fa | Devono leggere il meteo vero, altrimenti cronaca, eventi e notizie si contraddicono |
| Politica (22.2) | Solo i divieti della questura per singola trasferta (`trips.json`, `residentsBan`) e il settore chiuso (`club/sector.ts`). Il nome `politics` è libero; `ideology` è un’altra cosa | Misure nazionali e regionali con durata ed effetti |

- **Salvataggio:** oggi formato v11; uno stato nuovo vuole v12 con la sua migrazione e il test sull’importazione vera.
- **Tetti da non rompere:** `tests/economy.test.ts` controlla che i conti tornino per tre stagioni e che la cassa non finisca. Prima e dopo ogni blocco: `chiusura.sh` con `passive` e `normal`.
- **Un evento nuovo del giorno di partita** con scelte segue la regola di 0.11; uno rivolto al capo vuole `leaderOnly`.

### 0.13 M8 — blocchi chiusi

#### Blocco 1 — gli altri gruppi spendono (2026-12-26, committato in `a09de9e`)
- **Regola comune** in `src/sim/economy/spending.ts`, numeri in `balance/economy.json` → `spending`: tre mesi d’affitto non si toccano mai; per una coreografia resta anche una riserva di 1.000 € + 8 € a persona; al massimo una coreografia al mese; mai quelle illegali né `anniversary-tarp` e `tribute-banner`, legate a un giorno preciso.
- **Altri gruppi** (`src/sim/curva/spending.ts`): pagano la loro parte di ogni trasferta non vietata e le proprie coreografie, la sera della partita in casa. Le loro coreografie sono **solo cassa e notizie**: non spostano tifo, rispetto o reputazione.
- **Coreografia comune:** chi aderisce paga la parte che non paghiamo noi, divisa per numero di persone; un messaggio dice il conto.
- **Il nostro capo**, se non è il protagonista (`src/sim/support/leaderPlan.ts`, sul modello di `npcDay`): la scrive nel piano partita e manda un messaggio. Mai sopra una scelta del protagonista (`plan.choreographyBy`, campo facoltativo: il formato resta v11), mai se il protagonista è responsabile coreografie.
- **Trovato misurando e corretto:** un gruppo di circa 50 persone con una sede da 150 € al mese finiva a zero per le trasferte. Da qui i tre mesi d’affitto messi da parte.
- **Limiti noti:** nella prima stagione gli altri fanno poche coreografie (0,18 a gruppo), perché partono con 200–650 €; la riserva del nostro gruppo si controlla quando il capo sceglie, non quando si paga; una contestazione che parte dopo può finire sulla stessa partita di una coreografia già scelta dal capo.
- **Strumenti** (in `prove.local/strumenti/`, fuori da git): `chiusura.sh` + `riassunto-m8.cjs "TAG1 TAG2" "semi" "modi"` per il confronto, `stagioni.measure.ts` per le coreografie a stagione, `salvataggi-m8b1.measure.ts`. Il codice «prima» è in `prove.local/prima-m8/src` (variabile `SRC`).

**Misura** (16 carriere da 10 stagioni, 4 squadre, semi 900 e 901; file `fine-m8prima-*` e `fine-m8b1fine-*`):

| | Passivo, prima | Passivo, dopo | Capo normale, prima | Capo normale, dopo |
|---|---|---|---|---|
| Altri gruppi, cassa mediana 2026 → 2034 | 1.258 → 10.685 | 846 → 1.209 | 1.204 → 11.700 | 839 → 1.126 |
| Altri gruppi, cassa massima | 29.685 | 2.963 | 32.364 | 3.428 |
| Fusioni con noi, la più ricca | 15.458 | 1.160 | 18.702 | 1.371 |
| Nostra cassa, media / massimo | 13.113 / 36.080 | 4.378 / 17.539 | 4.749 / 36.901 | 4.011 / 29.432 |
| Nostra reputazione, media | 67,1 | 75,0 | 82,0 | 82,1 |
| Rispetto / immagine / attenzione | 80,5 / 25,4 / 45,5 | 79,8 / 27,1 / 44,6 | 71,6 / 27,6 / 46,0 | 71,8 / 27,4 / 46,6 |

- Nessun altro gruppo resta a zero. La reputazione sale solo da passivi: ora il gruppo fa coreografie anche senza il protagonista.
- **La nostra cassa cresce ancora** quando tutto va bene (massimo 29.432 € da capo): sede, materiale e merchandising (blocchi 5–7) dovranno tenerne conto.
- **Da ricontrollare in chiusura:** condanne dal 18,5% al 22,4% dei processi. Potrebbe pesare che gli altri gruppi hanno meno soldi per gli avvocati, ma le due misure intermedie davano 17,9% e 20,0% e tra una carriera e l’altra si va da 0 a 34%: non è dimostrato.
- Un giorno simulato: mediana da circa 3,5 a 6 ms, misurato a computer libero (limite 200 ms).

**Verifiche del blocco 1:** typecheck e lint puliti; Vitest 1102/1102 (95 file, 25 test nuovi in `tests/groupSpending.test.ts`); Playwright 57/57; 27 salvataggi di prova su 27 si aprono, giocano 200 giorni e si risalvano identici. Visti nell’interfaccia: messaggio del capo (IT e EN), piano partita, notizie sugli altri gruppi (IT), conto diviso (IT). **Non visti nell’interfaccia:** notizia e conto in inglese; `body` senza «puoi cambiarla», che arriva a chi non può toccare il piano.

#### Blocco 2 — meteo vero, senza effetti (2026-12-26, committato in `393b826`)
- **Dove:** `src/sim/weather/` (`weather.ts` il motore, `views.ts` per le schermate, `condition.ts` per gli eventi), numeri in `balance/weather.json`. Non si salva niente: tempo, temperatura e vento si ricavano da seme, città e data (il formato resta v11). L’orario sposta solo la temperatura.
- **Luogo:** la città del club di casa, anche in campo neutro. **Previsioni:** `matchWeather` (niente oltre 5 giorni, incerte da 5 a 3, esatte negli ultimi 2). Nessun rinvio.
- **Si vede in:** Home (oggi nella nostra città, e sotto ogni partita), Piano partita, Trasferte, Partita (prima, durante e nel resoconto).
- **Condizione nuova per eventi e compiti:** `{ "type": "weather", "at": "match|next|last|home", "is": [...], "not": [...] }`; `matchday` ha anche `evening`. **Ogni testo che dice che tempo fa deve averla:** lo controlla `tests/weather.test.ts` (elenco `SAYS`, più una ricerca nei testi italiani).
- **Cronaca:** una riga d’apertura sul tempo e due famiglie nuove (caldo, vento); non usa più il mese né una pioggia estratta a parte.
- **Bug corretti, con test:** `news-stadium-floodlights` usciva anche per le partite delle 12:30; `news-weather-winter-evening` usciva dopo la partita e consigliava di arrivare in anticipo (ora al mattino); `fa-friends-circle` parlava di sole e scottature anche d’inverno; le notizie del dopopartita non parlano più di una curva presente quando il settore è chiuso.
- **Test cambiato:** `tests/morale.test.ts`. Chiedeva che il morale medio non scendesse mai sotto 40 con i semi 1–3; il seme 1 ora capita su una fuga a fine settembre e tocca 33. Non dipende dal meteo: sul codice di prima succede con altri semi (1 su 27 scende a 29,9, un altro a 40,5). Ora il test chiede che almeno 2 stagioni su 3 restino sopra 40 e che **tutte** finiscano sopra 50, cioè che non ci sia la spirale.

**Frequenza degli eventi legati al tempo** (16 carriere da 10 stagioni, volte a stagione; `riassunto-meteo.cjs prima dopo2b`):

| Evento | Prima | Dopo | Peso, prima → dopo |
|---|---|---|---|
| `heavy-rain` | 0,34 | 0,28 | 7 → 24 |
| `heat-faint` | 0,04 | 0,06 | 5 → 25 |
| `freezing-midweek` | 0,05 | 0,06 | 7 → 10 |
| `matchday-cold-queue` | 0,11 | 0,09 | 6 → 10 |
| `msg-weather-alert` | 2,01 | 1,21 | 5 → 18 |
| `msg-cold-weather-tip` | 1,19 | 0,76 | 5 → 10 |
| `news-weather-rain` | 0,97 | 0,68 | 2 → 7 |
| `news-weather-heat` | 0,60 | 0,21 | 2 → 14 |
| `news-weather-cold` | 0,44 | 0,33 | 2 → 5 |
| `news-stadium-floodlights` | 0,06 | 0,06 | 3 → 10 |
| `news-weather-winter-evening` | 0,01 | 0,01 | — |
| `news-weather-material` | 0,01 | 0,01 | — |
| `wind-banner` | nuovo | 0,08 | — |
| `sunny-terrace` | nuovo | 0,09 | — |
| `away-open-sector` | nuovo | 0,01 | — |
| `forecast-material` | nuovo | 0,08 | — |
| `news-weather-sun` | nuovo | 0,22 | — |
| `news-weather-wind` | nuovo | 0,17 | — |
| `news-weather-storm` | nuovo | 0,16 | — |
| `news-weather-played-rain` | nuovo | 0,13 | — |
| `news-weather-played-heat` | nuovo | 0,03 | — |
| `news-weather-away-cold` | nuovo | 0,00 | 2 → 8 dopo la misura |

- Eventi in tutto: 119,9 → 120,4 a stagione. Risultati fermi, come deve essere: in Italia 1,44 gol in casa e 1,10 fuori, 44,54% di vittorie in casa, prima e dopo.
- **I pesi sono saliti perché le condizioni sono più strette** (piove nel 22% delle partite, non sempre da ottobre ad aprile): senza ritocco `heavy-rain` sarebbe sceso al 28% e `heat-faint` a zero.
- `news-weather-heat` resta al 35%: prima usciva anche a luglio, senza partite. Il caldo ha anche `news-weather-played-heat`.

**Verifiche del blocco 2:** typecheck e lint puliti; Vitest 1116/1116 (96 file, 13 test nuovi in `tests/weather.test.ts`); Playwright 57/57; 29 salvataggi di prova su 29 si aprono, giocano 200 giorni e si risalvano identici (fatto prima di alzare il peso di `news-weather-away-cold`). Visti nell’interfaccia, in italiano e inglese: Home, Piano partita e Partita con `m8-blocco2-previsioni` (quattro giorni prima la previsione dice pioggia, il giorno della partita è pioggia forte), Trasferte senza previsione. **Non visti nell’interfaccia:** i quattro eventi nuovi, una trasferta con previsione.

#### Blocco 3 — effetti del meteo (2026-12-26, committato in `1b67bd8`)
- **Dove:** `src/sim/weather/effects.ts`, numeri in `balance/weather.json` → `effects`. Valgono per le due curve e per tutte le partite d’Italia. Prima della partita usano la previsione, al fischio d’inizio il tempo vero.

| | Presenze | Indice di tifo | Energia iniziale | Sbandierate |
|---|---|---|---|---|
| Pioggia | −8% | −1,5 | −5 | −10% |
| Pioggia forte (al posto di pioggia) | −18% | −3 | −12 | −25% |
| Freddo (fino a 7°) | −7% | −1,5 | −6 | −15% |
| Caldo (da 27°) | −5% | −2 | −14 | — |
| Vento (da 30 km/h) | −3% | −1 | — | −30% |
| Sera, da novembre a febbraio | −5% | — | — | — |
| Dal lunedì al venerdì | −5% | — | — | — |

- Gli effetti si combinano, con un limite: presenze mai sotto il 65%, tifo −5, energia −30, sbandierate 40%. Chi va in trasferta sente metà della perdita di presenze. L’indice di tifo resta tra 0 e 100 e il vantaggio campo ha il tetto di prima.
- **Coreografie:** pioggia e vento contano secondo la sensibilità che ogni coreografia aveva già nei dati; il peso (`weatherWeight` 0,6) non è cambiato.
- **Piano partita:** riga con gli effetti previsti e avviso sulle coreografie a rischio («Il tempo può rovinarla», «Con questo tempo rischia grosso»).
- **6 messaggi:** `msg-weather-paper`, `-cloths`, `-hot-curva`, `-flags-cold`, `-half-empty`, `-winter-night` (in tutto circa 1,3 a stagione).
- **Nessun numero vecchio cambiato** in questo blocco.

**Misura** (16 carriere da 10 stagioni; `riassunto-meteo.cjs dopo2b dopo3`):

| | Senza effetti | Con effetti |
|---|---|---|
| Italia: gol in casa / fuori | 1,44 / 1,10 | 1,44 / 1,10 |
| Italia: vittorie in casa / pareggi | 44,5% / 26,8% | 44,4% / 26,9% |
| Noi in casa: gol fatti / subiti, punti | 1,75 / 0,92, 1,93 | 1,77 / 0,91, 1,94 |
| Presenti in casa / fuori | 199 / 34 | 186 / 33 |
| Indice di tifo in casa / fuori | 49,1 / 32,0 | 46,9 / 30,7 |
| Coreografie riuscite / parziali / fallite | 61,8 / 13,8 / 24,4% | 55,1 / 16,4 / 28,4% |
| Nostra cassa, media / massimo | 3.710 / 15.813 | 4.022 / 18.500 |
| Rispetto / reputazione / immagine / attenzione | 77,2 / 78,8 / 26,0 / 46,5 | 74,9 / 76,9 / 28,1 / 44,3 |

- I risultati non si spostano perché il tempo pesa su entrambe le curve: i numeri non sono stati ritoccati. Su 244 coreografie fallite, 30 lo sono per il tempo.
- Rispetto, reputazione e cassa variano di quantità simili anche tra due misure senza effetti (`prima` e `dopo2b`): non è dimostrato che dipenda dal meteo.
- Un giorno simulato a computer libero: mediana 3,8 ms, massimo 73 (limite 200).

**Verifiche del blocco 3:** typecheck e lint puliti; Vitest 1143/1143 (97 file; un test per effetto in `tests/weatherEffects.test.ts`); Playwright 57/57; 30 salvataggi di prova su 30 si aprono, giocano 200 giorni e si risalvano identici. Visti nell’interfaccia con `m8-blocco3-rischio`, in italiano e inglese: Home, Piano partita, Partita (energia 88 al via). **Non visti nell’interfaccia:** i 6 messaggi, una coreografia fallita per il tempo.

**Limiti noti di meteo ed effetti:**
- Il numero di chi parte per una trasferta (`sim/trips`) non guarda il meteo: cambia solo la presenza nel settore.
- Le sbandierate risentono del tempo solo se nel piano ci sono sbandieratori assegnati.
- Il capo NPC sceglie la coreografia senza un ragionamento apposta sul tempo.
- Diversi eventi sul tempo restano rari (meno di uno ogni 10 stagioni), come prima di questo blocco: `away-open-sector`, `news-weather-material`, `news-weather-winter-evening`.
- Le temperature e le piogge della tabella `climate` sono valori plausibili scritti a mano, non presi da una fonte.

**Strumenti nuovi** (`prove.local/strumenti/`): `meteo.sh` + `riassunto-meteo.cjs TAG1 TAG2`, `morale.measure.ts`, `tratti.measure.ts` (quanto spesso capita ogni tempo), `salvataggi-m8meteo.measure.ts`, `schermate-meteo.cjs`. Il codice «prima» è in `prove.local/dopo-m8b1` e `dopo-m8b2`. L’anteprima su un’altra porta va chiusa prima di Playwright, altrimenti non parte.

#### Decisioni prese di notte (2026-12-26, David non c’era)

| Scelta | Perché | Scartata | Come tornare indietro |
|---|---|---|---|
| Codice e testi scritti nella sessione principale, senza subagent | I pezzi erano legati tra loro (testi e condizioni) | Delega a `ultras-dev-opus` e `ultras-content` | Non serve |
| Campo neutro: tempo della città del club di casa | Lo stadio neutro non ha una città nei dati | Città inventata per la finale | `realWeather` in `weather.ts` |
| Niente neve: quando piove ci sono almeno 2° | Nessun testo la racconta e non esistono rinvii | Neve e rinvii | `minTempWithRain` |
| Un solo tempo per tutta la partita; l’orario sposta solo la temperatura | Cronaca e testi non possono contraddirsi | Tempo che cambia tra primo e secondo tempo | — |
| I resoconti vecchi raccontano il tempo nuovo | La cronaca si ricostruisce ogni volta e non è salvata | Salvare il tempo (formato nuovo) | — |
| `heavy-rain` («Pioggia») esce con qualunque pioggia | Con la sola pioggia forte sarebbe quasi sparito | Solo pioggia forte | Condizione nell’evento |
| Caldo da 27° (non 28°) | A 28° gli eventi sul caldo erano quasi a zero | Lasciare 28° | `traits.heatMin` |
| Pesi degli eventi legati al tempo alzati | Misura: `heavy-rain` al 28%, `heat-faint` a zero | Lasciarli rari | Tabella qui sopra |
| Effetti del tempo su entrambe le curve | Realistico, e i risultati restano fermi | Solo sulla nostra | `effects.ts` |
| Chi viaggia sente metà della perdita | Ha già deciso e pagato | Uguale per tutti | `awayShare` |
| Sera d’inverno e giorni feriali tolgono solo presenze | Freddo e pioggia contano già a parte | Anche energia e tifo | `winterEvening`, `midweek` |
| Effetti mostrati con i numeri nel Piano partita; rischio delle coreografie a parole | Le presenze si leggono già in numeri, il rischio era già a parole | Tutto a parole | `impactText` in `shared.ts` |
| `news-weather-away-cold` 2 → 8 | Non usciva mai | Lasciarla a 2 | Peso nell’evento |
| Test del morale riscritto | Vedi «Test cambiato» | Cambiare seme | `tests/morale.test.ts` |

#### Blocco 4 — bilancio (2026-12-26, committato in `7ea5b93`)
- **Schermata «Economia»** (menu dopo «Trasferte»; in inglese «Finances»): in alto cassa, cassa legale, saldo del mese e della stagione, cassa prevista. Quattro sezioni: **Mesi** (stagione in corso, con il totale), **Stagioni** (fino a 10, una colonna ciascuna), **Previsione** (6 mesi), **Cassa legale** (mesi della stagione). Ci si arriva anche da «Gruppo» → «Apri i conti»; dalla cassa legale un pulsante porta in Questura, dove si versa, solo se spetta al protagonista. La vede chiunque abbia un gruppo, come la cassa in alto.
- **Dove:** `src/sim/economy/ledger.ts` (registro), `views.ts` (tabelle), `forecast.ts` (previsione); `src/ui/screens/EconomyScreen.tsx`, `economy/BookTable.tsx`. 34 testi in `economyUi`, italiano e inglese.
- **Registro:** `moveCash` e `moveLegalFund` sono gli unici modi di toccare `Group.treasury` e `Group.legalFund` (lo controlla un test che legge i sorgenti). Ogni movimento è scritto nel suo mese (`ledger`) **e** nella sua stagione (`ledgerSeasons`), con le voci della cassa (`lines`) e della cassa legale (`legal`). I saldi iniziali non si salvano: si ricavano all’indietro dalla cassa di oggi.
- **Voci nuove:** «Eventi e compiti» è divisa in entrate e uscite; «Versati in cassa legale» è separata da «Spese legali». Il resoconto mensile ha lo stesso testo, ma se in un mese ci sono eventi dei due segni entrate e uscite sono più alte di prima (saldo uguale).
- **Tabelle in euro interi che tornano sempre** (righe, colonne, saldo da un mese all’altro): ogni cifra dista meno di 1 € da quella vera (`wholeShares`).
- **Previsione:** quote, tesseramenti, bar, affitto e materiale con i membri e la sede di oggi; trasferte in calendario; coreografie già nel piano. Da febbraio la finestra entra nella stagione nuova, che non ha ancora calendario: la schermata lo dice e la cifra in alto si ferma a giugno.
- **Formato 12, senza migrazioni:** tolti `src/save/migrations/` e il codice che serviva solo a loro. Una partita vecchia è rifiutata con «…non si può più aprire. Iniziane una nuova»: importando un file, nella lista (scritta al posto di «Carica») e nel menu iniziale (se ci sono solo partite vecchie; «Riprendi» le salta). **Prima dell’uscita per tutti la compatibilità va rimessa:** le vecchie migrazioni sono in `1b67bd8`, e servirà quella da 11 a 12.
- `Group.foundedOn`: giorno di nascita dei gruppi nati durante la carriera (`null` per gli altri). I conti di un gruppo nuovo partono da lì.
- **Numeri nuovi** in `balance/economy.json`: `ledgerSeasons` 10, `forecastMonths` 6. **Nessun numero vecchio cambiato** (`ledgerMonths` resta 12, e lo schema ora chiede almeno 12).
- **Nessuna regola di gioco cambiata:** stessa carriera prima e dopo (semi 31 e 32, venti mesi, confronto mese per mese di tutto il mondo tranne il registro: identico).

**Revisione (`ultras-reviewer`):** nessun bloccante. Corretti: previsione oltre giugno, conti di un gruppo nato a metà stagione, test perso su `catchUpUntil`, commenti sui salvataggi vecchi, tabella più larga dello schermo con il testo grande (ora destra e sinistra la fanno scorrere anche da controller). Lasciato com’era: uno slot di una versione **più nuova** si può scegliere e dà il messaggio «versione più recente».

**Limiti noti:**
- Mese per mese si vede solo la stagione in corso; delle passate restano i totali. Per tenerne due basta portare `ledgerMonths` a 24 e aggiungere la scelta della stagione (numero vecchio: chiedere a David).
- Nei salvataggi convertiti la stagione è la somma dei mesi che avevano, e la cassa legale parte da quella che c’è.
- La previsione non conta spese legali, eventi, turni di coppa da sorteggiare e coreografie non scelte (scritto nella schermata).

**Salvataggi di prova:** 28 sono stati convertiti al formato 12 con lo stesso nome (24 ora sono in `prove.local/archivio/`); gli originali sono in `prove.local/formato-vecchio/` (29, con `pubblicata-f4916fb`) e servono a vedere il rifiuto. Nuovo: `m8-blocco4-conti` (Genuense, Brigata Lanterna, protagonista capo; 20 marzo 2028: una stagione chiusa, nove mesi in corso, cassa legale con versamenti e spese). `prove.local/undefined.ultras.json.gz` non viene da questo lavoro: non toccato.

**Verifiche del blocco 4:** typecheck e lint puliti; Vitest 1137/1137 (96 file: tolti i test di migrazione, aggiunti `tests/economyBooks.test.ts` e `tests/saveReload.test.ts`); Playwright 59/59 (2 nuovi in `e2e/economy.spec.ts`: schermata da tastiera, anche in inglese e con il testo più grande; partita vecchia rifiutata da file, lista e menu); 29 salvataggi di prova su 29 si aprono, giocano 200 giorni con i conti giusti ogni giorno e si risalvano identici; 29 vecchi su 29 rifiutati. Visti nell’interfaccia con `m8-blocco4-conti`, in italiano e inglese: le quattro sezioni, il pulsante in «Gruppo», il messaggio su un file vecchio vero. **Non visti nell’interfaccia:** i conti di un gruppo nato a metà stagione (solo test).

**Strumenti nuovi** (`prove.local/strumenti/`): `verifica-v12.measure.ts` (apre, gioca 200 giorni con i conti controllati ogni giorno, risalva; `PART=1/3`; controlla anche che i vecchi siano rifiutati; sostituisce `verifica8`), `converti-v12.measure.ts` (una volta sola, con `SRC=…/prove.local/dopo-m8b3/src`), `salvataggio-m8b4.measure.ts`, `comportamento.measure.ts` (stessa carriera prima e dopo), `schermate-economia.cjs`. Il codice «prima» è in `prove.local/dopo-m8b3`.

#### Blocco 5 — sede (2026-12-26, committato in `28cb94e`)
- **Schermata «Sede e inventario»** (voce di menu «Sede», prima «Inventario»; in inglese «Clubhouse»; anche da «Gruppo»): posto di oggi, affitto, magazzino, arretrati; sotto, i quattro posti (sede completa, locale piccolo, garage, nessuna) con quello che danno, quanto costano e il saldo medio che lascerebbero.
- **Chi decide:** il capo prende, cambia o lascia; il responsabile sede propone e il capo risponde subito (la schermata dice se il sì è probabile, incerto o difficile). Dopo un no, 45 giorni senza insistere. Per gli altri gruppi, e per il nostro se il capo è un altro, il capo ci pensa una volta al mese con le stesse regole; se il responsabile sede è il protagonista, il capo non sale da solo (aspetta la proposta), ma può scendere.
- **Affitto:** a fine mese si chiedono affitto e arretrati; quello che manca resta in `Group.hq.owed`. Quando il debito arriva a 2 affitti il posto è perso, il debito si cancella, il materiale va nelle case, e calano rispetto, coesione e morale. Chi prende un posto paga 3 mesi in anticipo, che non tornano indietro (voce «Affitto»).
- **Cosa dà:** capienza (quello che non ci sta va a casa, prima il materiale lecito); laboratorio (meno giorni per le coreografie, anche per gli altri gruppi: la coreografia deve essere pronta dalla partita in casa precedente); sala riunioni (coesione).
- **Dove:** `src/sim/group/hq.ts` (regole, sola lettura), `hqMoves.ts` (l’unico che cambia posto), `hqSystem.ts`, `hqCommands.ts` (`setHq`), `hqEvents.ts`, `hqMessages.ts`, `hqViews.ts`; `src/ui/screens/group/HqPanel.tsx`; numeri in `balance/hq.json`, spiegati in `schemas/hqBalance.ts`.
- **Eventi:** 8 in `src/data/events/hq-life.json`. Nel motore ci sono la condizione `hq` (ha una sede, livello, arretrati, cambiata da poco, offerta), l’effetto `hqMove` e `storage` per condizioni ed effetti sul materiale. Un’offerta aperta si ritira se la sede cambia in un altro modo.
- **Testi che parlano della sede:** ora che si può perdere, un evento o un compito ambientato lì vuole la condizione `{ "type": "hq", "value": true }` (o `requires` sulla scelta). Aggiunta a una sessantina di testi esistenti; circa 45 altri riscritti senza nominarla.
- **Materiale scelto per la partita** (`plan.carried`): segue i pezzi quando passano da sede a casa o viceversa (`followStock` in `support/carried.ts`). Prima, anche spostandoli a mano, la scelta andava persa e non si poteva più cambiare.
- **Formato 13**, senza migrazione: `Group.hq.owed`, `hqChangedOn`, `hqRefusedOn`, `cohesionTerms.meetingRoom`.

**Numeri nuovi** (`balance/hq.json`; nessun numero vecchio cambiato):

| Cosa | Valori |
|---|---|
| Capienza garage / locale piccolo / sede completa | 20 / 50 / 150 pezzi |
| Giorni in meno per le coreografie | 10% / 20% / 35% |
| Coesione dalla sala riunioni | 0 / +2 / +5 |
| Anticipo; debito che fa perdere il posto | 3 mesi; 2 affitti |
| Se si perde | rispetto −3, coesione −5, morale −4, rispetto del capo −4 |
| Capo non giocante che sale | 10% al mese, se avanza almeno un affitto al mese, restano 6 affitti in cassa dopo l’anticipo e sono passati 120 giorni dall’ultimo cambio |
| Capo non giocante che scende | saldo negativo e meno di 3 affitti in cassa, o arretrati |

**Cassa prima e dopo** (12 club, semi 901–912, 4 stagioni; 10% / mediana / 90%):

| | Prima | Dopo |
|---|---|---|
| Il nostro gruppo | 1.282 / 2.982 / 5.342 € | 1.204 / 2.707 / 5.322 € |
| Gli altri | 470 / 1.225 / 1.933 € | 496 / 1.171 / 1.879 € |
| Affitti non pagati per intero | 0 | 0 |

Alla fine i gruppi senza sede passano da 12 a 1 su 41 circa, per lo più in garage; coesione da 68 a 72 (nostro), ferma a 69 (altri). In queste partite il protagonista non ha un ruolo: gli 8 eventi, che riguardano il suo gruppo, qui non pesano. Due tentativi scartati perché tutti salivano troppo in fretta (30% al mese, e 10% con mezzo affitto di avanzo).

**Revisione (`ultras-reviewer`):** nessun bloccante, 6 importanti e 10 minori, tutti corretti tranne le parole inglesi (sotto).

**Limiti noti:**
- **Con questi soldi nessuno perde la sede da solo:** in 48 stagioni simulate zero sfratti. Lo sfratto e gli eventi sugli arretrati escono solo se il capo svuota la cassa; provati con i test, **mai visti nell’interfaccia**. Peseranno di più con il blocco 8 (tesoriere).
- Un capo senza sede non riceve proposte: la prende dalla schermata.
- In inglese la sede è «clubhouse» nei testi nuovi e nella schermata, ma un centinaio di testi vecchi dice «hub».
- `news.*` generiche («In sede i gruppi guardano già…») restano: non parlano di un gruppo preciso.

**Salvataggi di prova:** i 5 `m8-blocco1…4` convertiti al formato 13 con lo stesso nome; gli originali v12 in `prove.local/formato-vecchio/v12/`. Quelli in `archivio/` non si aprono più. Nuovo: `m8-blocco5-sede` (Genuense, Brigata Lanterna, protagonista capo; 11 agosto 2028: il responsabile sede ha appena proposto la sede completa, 4.508 € in cassa).

**Verifiche del blocco 5:** typecheck e lint puliti; `test:fast` 967 test (85 file), 2 rossi per due testi con il giorno della settimana, corretti e rifatti solo i test dei testi; lenti `economy`, `economyBooks`, `m3Curva`, `standing`, `stadiumEvents`, `choiceDates`, `trips` 152/152; Playwright `smoke`, `economy`, `headquarters` 11/11; 6 salvataggi su 6 giocano 120 giorni con capienza e debito controllati ogni giorno e si risalvano identici, i 5 vecchi sono rifiutati. Visti nell’interfaccia in italiano e inglese: offerta, schermata, conferma, cambio, messaggio, notizia, «Gruppo», voce in Economia.

**Strumenti nuovi** (`prove.local/strumenti/`): `sede.sh <TAG> [STAGIONI]` e `riassunto-sede.cjs` (cassa, posti, cambi), `converti-v13.measure.ts` (una volta sola), `verifica-v13.measure.ts` (`PART=1/3`, sostituisce `verifica-v12`), `salvataggio-m8b5.measure.ts`, `guarda-sede.measure.ts` (posto e cassa di ogni salvataggio), `schermate-sede.cjs`. Il codice prima del blocco 5 è in `prove.local/dopo-m8b4`, quello dopo in `prove.local/dopo-m8b5`.

#### Blocco 6 — materiale (2026-12-27, committato in `ee25753`)
- **Cosa danno:** senza megafono il lanciacori rende il 70%; un tamburo per tamburino, chi non ce l’ha non suona; una bandiera per sbandieratore, chi non ce l’ha non sventola. Le bandiere sono un termine nuovo dell’indice di tifo (`flags`, vale 2 punti al massimo). Tamburi e megafoni **limitano** le persone e non aggiungono niente da soli: il bonus dei tamburini non conta due volte. Un tamburo non serve mai due persone: chi suona solo per il piano usa quelli che avanzano ai tamburini del gruppo.
- **Cosa va alla partita:** da solo, quanto serve (al massimo 10 per tipo). In «Piano partita» → «Cosa portare» si può cambiare a mano o tornare a «Porta quello che serve». Se la trasferta è vietata non parte niente; se è annullata non parte il nostro.
- **Usura:** a ogni partita, per ogni pezzo portato; pioggia e vento la aumentano. A 100% un pezzo si rompe. Si può perdere anche negli scontri, se era con il gruppo.
- **Acquisti:** «Sede e inventario», riquadro «Bandiere, tamburi e megafoni». Il capo usa tutta la cassa; l’addetto materiale compra finché l’affitto resta da parte; gli altri guardano. Serve posto in sede (o al massimo 15 pezzi nelle case). I capi NPC, il nostro compreso, ricomprano una volta al mese con le stesse regole.
- **Cassa:** «Materiale di consumo» scende da 0,9 a **0,6 € a persona al mese** (deciso da David); gli acquisti hanno la loro voce, «Bandiere, tamburi e megafoni». La previsione dice che non li conta.
- **Dove:** `src/sim/group/equipment.ts` (regole, sola lettura), `equipmentMoves.ts` (l’unico che compra e consuma), `equipmentSystem.ts`, `equipmentCommands.ts` (`buyEquipment`), `equipmentEvents.ts`, `equipmentMessages.ts`, `equipmentViews.ts`; `src/sim/support/brought.ts` (cosa va alla partita); `src/ui/screens/group/EquipmentPanel.tsx`; numeri in `balance/equipment.json`, spiegati in `schemas/equipmentBalance.ts`.
- **Testi:** eventi `equip-shopping-list` (al capo, quando manca qualcosa che può pagare) e `equip-drum-split` (sera della partita, solo se un tamburo c’era); messaggi `equipMsg.bought`, `broken`, `noMoney`, `noRoom`. Condizione `equipment` ed effetto `buyEquipment` per gli eventi.
- **Un testo che nomina un tamburo o le bandiere del gruppo** vuole la condizione `item` sul pezzo. Aggiunta a 9 testi esistenti.
- **Formato 14**, senza migrazione: `Group.wear`, `Group.equipmentToldOn`, `MatchdayPlan.equipmentChosen`, `PanelSetup.flags`.

**Numeri nuovi:**

| Cosa | Valori |
|---|---|
| Prezzo megafono / tamburo / bandiera | 50 / 120 / 20 € |
| Usura a partita, per pezzo | 1,2% / 1% / 3% |
| Usura con pioggia / pioggia forte / vento | ×1,5 / ×2 / ×1,5 |
| Pezzi che stanno nelle case senza una sede | 15 |
| Capi NPC: giorno; quota mancante che fa comprare; giorni tra due avvisi | 8 del mese; 25%; 60 |
| Tifo: peso delle bandiere; sbandieratori per il massimo; lanciacori senza megafono | 2; 12; 0,7 |

**Prima e dopo** (24 club, semi 901–912 e 951–962, 4 stagioni; cassa 10% / mediana / 90%):

| | Prima | Dopo |
|---|---|---|
| Tifo in casa | 51,8 e 51,6 | 52,9 e 52,0 (**+0,8** in media) |
| Tifo in trasferta | 36,0 e 36,9 | 36,2 e 36,2 (−0,3) |
| Punti in casa a partita | 1,73 e 1,74 | 1,85 e 1,78 (+0,08, in buona parte caso) |
| Cassa del nostro gruppo | 1.204 / 2.707 / 5.322 € | 1.399 / 3.022 / 5.876 € |
| Cassa degli altri | 496 / 1.171 / 1.879 € | 469 / 1.154 / 1.915 € |
| Cassa dei gruppi sotto le 40 persone | 286 / 910 / 1.433 € | 268 / 753 / 1.347 € |
| Spesa all’anno, consumo + acquisti: nostro / altri / piccoli | 1.810 / 571 / 340 € | 1.616 / 552 / 361 € |

Le casse sono del primo gruppo di semi; nel secondo i piccoli passano da 654 a 716 €. Nessun affitto non pagato. Mesi senza megafono: 5% (nostro), 3% (altri). La differenza tra due storie dello stesso club arriva a ±8 punti di tifo: 12 club soli non bastano per misurare un effetto di 1 punto.

**Revisione (`ultras-reviewer`):** nessun bloccante, 4 importanti e 5 minori, tutti corretti (usura nelle trasferte vietate, colletta che dava soldi in più, testi su oggetti che il gruppo può non avere, tamburo rotto senza averlo portato, un tamburo per due persone).

**Limiti noti:**
- La cronaca può nominare i tamburi anche quando non ce ne sono (circa 10 righe).
- I club avversari non hanno materiale: il loro tifo si stima come prima.
- Gli striscioni di sezione (`section-banner`) non danno ancora niente.
- L’indice di tifo di una trasferta vietata conta ancora le presenze (era già così); ora senza materiale.

**Salvataggi di prova:** i 6 `m8-blocco1…5` convertiti al formato 14 con lo stesso nome; gli originali v13 in `prove.local/formato-vecchio/v13/`. Nuovo: `m8-blocco6-materiale` (Genuense, Brigata Lanterna, protagonista capo; 18 dicembre 2028: l’addetto materiale ha appena portato la lista, bandiere e tamburi per 180 €, 6.453 € in cassa). Restano tutti e 7 in `prove.local/` finché David non li ha provati.

**Verifiche del blocco 6 (giro completo, copre anche il blocco 5):** typecheck e lint puliti; Vitest 1196/1196 (98 file; nuovo `tests/equipment.test.ts`, 29 test); Playwright 63/63 (nuovo `e2e/equipment.spec.ts`: acquisto con le sole frecce, piano, voce in Economia, soldi insufficienti, membro semplice, inglese); 7 salvataggi su 7 giocano 120 giorni con capienza, debito, cassa e usura controllati ogni giorno e si risalvano identici, i 6 vecchi sono rifiutati. Nessun problema uscito dal blocco 5. Dopo il giro, una riga in `equipmentViews.ts` (usura 0 quando non resta nessun pezzo): rifatti typecheck, lint, `equipment.test.ts` e `equipment.spec.ts`. Visti nell’interfaccia in italiano e inglese: lista, schermata, risposta, piano, Economia, previsione. **Mai visti nell’interfaccia:** `equip-drum-split` e i messaggi `broken`, `noMoney`, `noRoom`, `bought` (provati con i test e nelle simulazioni).

**Strumenti nuovi** (`prove.local/strumenti/`): `materiale.sh <TAG> [STAGIONI]` (`S0=951` per altri semi, `SRC=` con percorso assoluto per il codice di prima) e `riassunto-materiale.cjs`; `converti-v14.measure.ts` (una volta sola), `verifica-v14.measure.ts` (`PART=1/3`, sostituisce `verifica-v13`), `salvataggio-m8b6.measure.ts`, `schermate-materiale.cjs`. Il codice prima del blocco 6 è in `prove.local/dopo-m8b5`, quello dopo in `prove.local/dopo-m8b6`.

#### Blocco 7 — merchandising, raccolte, feste (2026-12-27, committato in `5c62937`)
- **Merce:** sciarpe, felpe, magliette e adesivi si ordinano a scatole, si pagano subito, arrivano dopo 10 giorni e si vendono a ogni partita in casa con la curva aperta. La domanda è limitata: chi ha già la sciarpa non ne compra un’altra (`appetite`, torna del 5% al mese). Contano quanta gente ha il gruppo, il suo rispetto, il mese e chi sta al banchetto.
- **Invenduto:** a fine stagione quello che resta diventa vecchio (40% del prezzo, metà domanda); un anno dopo si butta.
- **Posto:** una scatola iniziata occupa un posto. Prima viene il materiale, anche quello che manca: gli scatoloni non bloccano mai un acquisto di bandiere o tamburi, al massimo finiscono a casa dei membri.
- **Chi decide:** il capo ordina con tutta la cassa; l’addetto merchandising finché l’affitto resta da parte. Raccolte: capo o tesoriere. Feste: capo o responsabile sede. Gli altri guardano.
- **Raccolta:** al massimo una ogni 180 giorni; costa un po’ di morale. **Festa:** una ogni 150 giorni, si paga subito (la schermata chiede conferma), si fa il primo venerdì o sabato libero dopo 14 giorni; può andare in perdita.
- **Altri gruppi:** stesse regole, una volta al mese (giorno 12). Una festa la fanno solo se di solito si ripaga.
- **Dove:** `src/sim/economy/merch.ts` e `fundraising.ts` (regole), `merchMoves.ts` e `fundraisingMoves.ts` (gli unici che scrivono), `merchSystem.ts`, `merchCommands.ts` (`orderMerch`, `holdCollection`, `planParty`), `merchEvents.ts`, `merchMessages.ts`, `merchViews.ts`; `src/ui/screens/economy/MerchPanel.tsx` (scheda «Merchandising» di «Economia»); numeri in `balance/merch.json`, spiegati in `schemas/merchBalance.ts`.
- **Testi:** 10 eventi in `data/events/merch.json`; 6 messaggi (`merchMsg.*`: ordine, esaurito, avanzi, raccolta, festa decisa, festa), 4 notizie (`news.merch.*`). Due messaggi più del piano: uno per dire che cosa ha deciso il capo NPC, l’altro per la festa che paga con i nostri soldi. Condizioni `merch` e `fundraiser`; effetti `orderMerch`, `sellMerch`, `loseMerch`, `merchAppetite`, `partyTurnout`.
- **Formato 15**, senza migrazione: `Group.merch`, `Group.fundraising`.

**Numeri nuovi** (`balance/merch.json`):

| Cosa | Valori |
|---|---|
| Sciarpe / felpe / magliette / adesivi: pezzi per scatola | 25 / 10 / 20 / 50 |
| Costo di un pezzo → prezzo | 6→12 / 18→32 / 7→14 / 1→2 € |
| Pezzi che la curva vorrebbe, per membro | 0,6 / 0,3 / 0,45 / 1,2 |
| Vendita a partita; caso; ritorno della voglia al mese | 5% di chi la vuole; ±50%; 5% |
| Chi vende: nessuno / peggiore / migliore | ×0,7 / ×0,8 / ×1,2 |
| Capi NPC: giorno; quota della cassa oltre l’affitto; partite guardate | 12; 25%; 10 |
| Raccolta: a testa; morale; pausa | 2 € per chi dà (dal 10% al 100%); −1,5; 180 giorni |
| Festa: costo; incasso; pausa | 60 € + 2 € a persona + 80 € di sala; 7 € per chi viene; 150 giorni |

**Prima e dopo** (24 club, semi 901–912 e 951–962, 4 stagioni; prima il gruppo di semi 901, poi il 951):

| | Prima | Dopo |
|---|---|---|
| Cassa degli altri, 10% / mediana / 90% (protagonista passivo) | 456 / 1.153 / 1.959 e 438 / 1.185 / 2.110 € | 504 / 1.226 / 2.254 e 450 / 1.242 / 2.241 € |
| Altri tra 1.000 e 3.000 € | 58% e 58% | 60% e 59% |
| Cassa dei gruppi sotto le 40 persone, mediana | 749 e 676 € | 812 e 628 € |
| Cassa nostra, mediana (passivo) | 3.207 e 3.002 € | 3.723 e 4.232 € |
| Cassa nostra, mediana (da capo) | 3.370 e 4.567 € | 4.407 e 4.855 € |
| Guadagno della merce, a persona all’anno | — | 2,2 e 2,5 € (da capo 1,1) |
| Tifo in casa | 52,7 e 51,9 | 54,0 e 53,0 |
| Affitti non pagati, sfratti | 0 | 0 |

Un capo che ordina di tutto a ogni occasione (12 club, `GREEDY`) ci perde: −8,6 € a persona all’anno, 348 pezzi in magazzino a maggio, cassa mediana 701 € contro 3.370 €. Le misure «dopo» sono del codice prima delle correzioni della revisione, che non toccano prezzi né domanda.

**Revisione (`ultras-reviewer`):** nessun bloccante, 7 importanti e 15 minori, tutti corretti (festa del capo NPC senza avviso, testi che contraddicevano il magazzino, mercato che toglieva domanda in curva, rumore dopo una festa vuota, festa persa in una fusione, numeri nel codice…).

**Limiti noti:** il prezzo non si può scegliere; nessuno sconto per ordini grandi; se un gruppo perde la sede dopo aver pagato una festa, la festa si fa lo stesso; i club avversari non vendono niente.

**Salvataggi di prova:** i 7 `m8-*` convertiti al formato 15 (originali v14 in `prove.local/formato-vecchio/v14/`). Nuovo: `m8-blocco7-merce` (Genuense, Brigata Lanterna, protagonista capo ultras; 5 luglio 2028: banchetto vuoto, il primo ordine da decidere nell’inbox, 3.230 € in cassa).

**Verifiche del blocco 7:** typecheck e lint puliti; `test:fast` 1026/1026 (87 file); lenti `economy`, `economyBooks`, `m3Curva`, `standing`, `stadiumEvents`, `blocking`, `choiceDates` 137/137; Playwright `smoke`, `merch` (nuovo), `economy`, `headquarters`, `equipment`, `inboxRead`, `shellHeight`, `screenScale` 20/20; 8 salvataggi su 8 giocano 120 giorni con cassa, magazzino e capienza controllati ogni giorno e si risalvano identici, i 7 v14 sono rifiutati. Nel primo giro erano rossi 4 test di testi e schermate (parole come «domenica» o «temporale» dette senza condizione, un campo nuovo) e 3 di Playwright (salvataggi finti senza i campi nuovi): corretti e rifatti. Visti nell’interfaccia in italiano e inglese: domanda sul banchetto vuoto, ordine, scheda «Merchandising», raccolta, conferma della festa, registro in «Economia», scatoloni in «Sede». **Mai visti nell’interfaccia** (provati con test e simulazioni): gli altri 9 eventi, i messaggi `soldOut`, `leftover`, `partyPlanned`, `partyHeld`, le 4 notizie.

**Strumenti nuovi** (`prove.local/strumenti/`): `soldi.sh <TAG> [STAGIONI]`, `soldi-base.sh <NOME> [SRC]` (quattro misure: passivo e capo, due gruppi di semi, circa 12 minuti), `riassunto-soldi.cjs TAG [TAG…]` (una colonna per misura), `verifica-v15.measure.ts`, `salvataggio-m8b7.measure.ts`, `schermate-merce.cjs`, `testi.py` (unisce testi nuovi a `it.json` e `en.json`). Il codice dopo il blocco 7 è in `prove.local/dopo-m8b7`.

#### Blocco 8 — il tesoriere che ruba (2026-12-27, committato in `9ab9400`)
- **Chi ruba:** un tesoriere con l’Onestà nascosta sotto 11, il giorno 20 del mese, a caso ma più spesso se è meno onesto. **Un onesto non ruba mai.** Prende dal 4 al 12% di quello che c’è oltre 400 € e due mesi di affitto, al massimo 150 €; mai con l’affitto in arretrato.
- **Nei conti:** i soldi escono come «Spese senza ricevuta», senza avvisi. La stessa voce c’è anche con un tesoriere onesto ma disordinato (Organizzazione sotto 12): una parte del materiale di consumo passa lì, il totale non cambia. Il registro torna sempre.
- **Indizi prima di accusare** (scheda «Conti» di «Economia»): spese senza ricevuta degli ultimi 3 mesi, voci tra i membri (nessuna / qualcuna / parecchie), ultimo controllo. Le voci nascono anche dal disordine: da sole non provano niente.
- **Controllo dei conti:** lo ordinano capo e vice (mai su sé stessi); 7 giorni, uno ogni 60, −1 di coesione. «Niente di strano» è la stessa risposta per un disordinato e per un ladro fortunato. Se non tocca al protagonista, parte da solo quando le voci sono tante.
- **Scoperto:** il capo sceglie. **Espulsione** (i soldi se ne vanno con lui), **restituzione** (40% subito, il resto in 3 rate, non tocca più la cassa di quel gruppo), **silenzio** (resta tesoriere; ogni mese, per 18 mesi, può venire fuori e paga anche chi ha taciuto).
- **Protagonista tesoriere:** prende 20, 50 o 100 € ogni 20 giorni, perde Onestà, fa nascere voci come chiunque e può rimettere tutto finché nessuno guarda. Scoperto: restituisce, si rimette al capo, o nega e decide il voto del direttivo (più ha preso, meno gli credono).
- **Altri gruppi:** stesse regole.
- **Dove:** `src/sim/economy/accounts.ts` (regole), `accountsMoves.ts` (l’unico che scrive), `accountsSystem.ts`, `accountsCommands.ts` (`checkAccounts`, `takeCash`, `returnCash`), `accountsEvents.ts`, `accountsMessages.ts`, `accountsViews.ts`; `src/ui/screens/economy/AccountsPanel.tsx`; numeri in `balance/accounts.json`, spiegati in `schemas/accountsBalance.ts`.
- **Testi:** 5 eventi in `data/events/accounts.json` (`acc-rumour`, `acc-receipts`, `acc-found`, `acc-caught`, `acc-temptation`); 5 messaggi (`accMsg.*`), 2 notizie (`news.accounts.*`). Condizione ed effetto `accounts`. Voci di cassa nuove `noReceipt` e `repaid`.
- **Formato 16**, senza migrazione: `Group.accounts`.

**Numeri nuovi** (`balance/accounts.json`):

| Cosa | Valori |
|---|---|
| Spese senza ricevuta: tesoriere disordinato / nessun tesoriere | fino al 60% / 40% del materiale di consumo |
| Furto: giorno; probabilità; quota; minimo e massimo | 20; 10% per ogni punto di Onestà sotto 11 (al massimo 70%); 4–12% di quello che c’è oltre 400 € e 2 affitti; 20–150 € |
| Voci (0–100): per furto; calo; disordine; livelli | +10 e +1 ogni 1% preso; −1,5 al mese; fino a 25; «qualcuna» da 15, «parecchie» da 40 |
| Controllo: durata; pausa; coesione; probabilità di trovare; parte da solo | 7 giorni; 60; −1; 35% di base, da 10% a 95%; da 40 di voci |
| Restituzione: subito; rate; chi se ne va prima | 40%; 3; 12% a rata |
| Silenzio: viene fuori; per quanto | 6% al mese; 18 mesi |
| Protagonista: passi; pausa; Onestà | 20 / 50 / 100 €; 20 giorni; −1 |

**Prima e dopo** (24 club, semi 901–912 e 951–962, 4 stagioni; prima il protagonista passivo con i semi 901, poi da capo con i 951):

| | Prima | Dopo |
|---|---|---|
| Cassa degli altri, 10% / mediana / 90% | 484 / 1.178 / 2.151 e 416 / 1.190 / 2.242 € | 529 / 1.258 / 2.028 e 370 / 1.017 / 2.279 € |
| Altri tra 1.000 e 3.000 € | 60% e 57% | 66% e 47% |
| Cassa dei gruppi sotto le 40 persone, mediana | 747 e 694 € | 907 e 604 € |
| Cassa nostra, mediana | 3.353 e 4.891 € | 3.518 e 4.712 € |
| Affitti non pagati, sfratti | 0 | **0** |
| Mesi con un tesoriere disonesto / senza tesoriere | — | 2,1% e 3,9% / 8,6% e 21,9% |
| Mesi con un furto, ogni 100 anni di gruppo; € rubati in un anno di gruppo | — | 14,5 e 19,9; 14 e 18 € |
| Voci in media, onesto / disonesto | — | 3 e 6 / 25 e 20 |
| Tifo in casa | 54,0 e 50,3 | 53,8 e 50,8 |

Un protagonista tesoriere che prende 50 € appena può (12 club, codice prima delle correzioni): scoperto 12 volte in 48 stagioni, in media dopo 3,4 mesi. Con la vecchia soglia (Onestà sotto 9) i furti erano circa la metà.


**Revisione (`ultras-reviewer`):** nessun bloccante, 8 importanti e 10 minori, corretti (il silenzio di un capo NPC si distingueva da «niente di strano», un ex tesoriere restava senza ruoli, i mesi degli indizi erano 4 e non 3, si poteva restituire a controllo aperto…).

**Limiti noti:** un debito con la cassa si perde se chi deve i soldi esce dal gruppo (vale anche per il protagonista); se il capo non controlla mai, un tesoriere molto disonesto può portare via fino a 150 € al mese (visti 2.400 € in due anni); il posto di tesoriere vacante di solito si riempie solo all’assemblea di giugno. Mai visti nell’interfaccia: `acc-caught`, `acc-temptation`, il silenzio che viene fuori.

**Salvataggi di prova:** gli 8 `m8-*` convertiti al formato 16 (originali v15 in `prove.local/formato-vecchio/v15/`). Nuovo: `m8-blocco8-ammanco` (Genuense, Brigata Lanterna, protagonista capo ultras; 4 gennaio 2029, 7.088 € in cassa: nell’inbox «Qualcosa non torna»; facendo controllare i conti, l’11 gennaio mancano 600 €).

**Verifiche del blocco 8:** typecheck e lint puliti; `test:fast` 1062 test su 1062 (88 file; nuovo `tests/accounts.test.ts`, 35 test); lenti `economy`, `economyBooks`, `m3Curva`, `standing`, `stadiumEvents`, `blocking`, `choiceDates` verdi. Tre test aggiustati, nessuno indebolito: la vista senza gruppo ha un campo in più (`accounts: null`); la stagione di `stadiumEvents` con il seme 5 finiva con un DASPO fino al 2030 per una rissa nuova, e ora il DASPO si toglie ogni giorno; `accounts.spec.ts` aspettava il fuoco sul pulsante sbagliato. Playwright 22 test su 22 (`smoke`, `accounts`, `economy`, `merch`, `inboxRead`, `shellHeight`, `screenScale`, `headquarters`, `equipment`). Salvataggi: i 9 `m8-*` giocati 120 giorni con i conti che tornano ogni giorno, gli 8 vecchi rifiutati. Interfaccia vista in italiano e inglese: indizi, controllo, scoperta, restituzione e silenzio.

**Strumenti nuovi** (`prove.local/strumenti/`): `soldi-base.sh <NOME> [SRC]` (le quattro misure solite), `riassunto-conti.cjs`, variabili `TAKE` e `THIEF` in `soldi.measure.ts`, `converti-v16.measure.ts` (una volta sola), `verifica-v16.measure.ts` (`PART=1/3`), `schermate-conti.cjs`. Codice di questo blocco in `prove.local/dopo-m8b8/src`.

#### Blocco 9 — soldi personali (2026-12-27, committato in `73565ec`)
- **Registro:** Profilo → «Soldi». Mesi e stagioni come in «Economia», 15 voci (stipendio, spese fisse, biglietti, trasferte, quote, versamenti, lavoretti…). La somma torna sempre con quello che ha in tasca.
- **Un solo punto** scrive `personalMoney`: `movePurse` in `src/sim/economy/purse.ts`, come `moveCash`. Va sotto zero solo dove ci andava già (spese fisse e quote).
- **Versamenti:** 10, 25 o 50 € alla cassa o alla cassa legale del suo gruppo, al massimo 100 € al mese. Poco rispetto (+0,5 ogni 100 €) e un po’ di relazione col capo (+2): dare soldi si nota, ma non fa carriera. In «Economia» la voce è «Versati da te».
- **Lavoretti:** solo con meno di 500 € in tasca; due offerte a settimana su quattro lavori, da 20 a 85 €. Costano morale, tempo in coppia o rendimento sul lavoro. Un tetto al mese secondo l’occupazione, 5 giorni di riposo, mai il giorno di una partita della squadra.
- **`away-trip-offer`** (decisione 7): il testo dice il prezzo vero e si paga subito, tutto. Il giorno della partita non chiede altro, anche se la trasferta costa di più; se viene vietata i soldi tornano indietro.
- **Testi:** 5 eventi in `data/events/purse.json` (`purse-cellar`, `purse-boiler`, `purse-empty-pockets`, `purse-debt-day`, `purse-group-short`). Effetto `give`, condizione `fare`, parametro `{fare}`, prezzo `'fare'` in `attendMatch`.
- **Dove:** `purse.ts`, `giving.ts`, `oddJobs.ts`, `purseCommands.ts` (`giveToGroup`, `takeOddJob`), `purseViews.ts`, tutti in `src/sim/economy/`; `src/ui/screens/profile/MoneyTab.tsx`; numeri in `balance/purse.json`, spiegati in `schemas/purseBalance.ts`.
- **Formato 17**, senza migrazione: `Protagonist.purse`.

**Numeri nuovi** (`balance/purse.json`):

| Cosa | Valori |
|---|---|
| Versamenti: passi; tetto; valore di 100 € | 10 / 25 / 50 €; 100 € al mese; +0,5 rispetto, +2 relazione col capo |
| Lavoretti: soglia; offerte; riposo | meno di 500 € in tasca; 2 a settimana; 5 giorni |
| Lavoretti al mese | studente 3, dipendente e turnista 1, autonomo 2, disoccupato 4 |
| Paga | volantini 20–30 €, cameriere 35–50, traslochi 45–70 (Fisicità almeno 9), magazzino 60–85 |

**Prima e dopo** (soldi del protagonista; 24 club, semi 901–912 e 951–962, 4 stagioni; «prima» è `dopo-m8b8`):

| Soldi in tasca, 10% / mediana / 90% | Prima | Dopo |
|---|---|---|
| Studente passivo | 1.672 / 3.764 / 6.979 e 1.288 / 2.948 / 5.722 € | 1.772 / 3.850 / 6.658 e 1.482 / 3.057 / 5.886 € |
| Capo, studente | 1.610 / 3.673 / 6.765 e 1.428 / 3.043 / 5.758 € | 1.640 / 3.596 / 6.690 e 1.320 / 2.890 / 5.795 € |
| Tesserato con un lavoro | 4.370 / 9.860 / 19.826 e 3.102 / 7.303 / 16.789 € | 4.010 / 9.705 / 18.942 e 2.693 / 6.794 / 16.046 € |
| Studente che versa tutto il possibile e fa ogni lavoretto (solo semi 901) | — | 655 / 1.142 / 2.621 € |

- La cassa degli altri gruppi (mediana 1.017–1.258 € prima, 1.137–1.256 € dopo), il tifo in casa (50,8–53,8 e 50,7–53,9) e gli sfratti (0) non cambiano.
- Chi versa sempre dà 1.200 € l’anno, ma la cassa del suo gruppo resta quasi uguale (mediana 4.397 € contro 4.366 € di un gruppo che non riceve niente): il capo NPC spende di più quando ne ha di più.
- I lavoretti rendono poco (141 € l’anno a chi li fa tutti): sopra i 500 € non ce ne sono.
- **I soldi personali si accumulano già da prima:** uno studente mette via circa 1.500 € l’anno, un lavoratore tra 3.600 e 4.700. È la proposta sui numeri vecchi qui sotto.

**Proposta, non fatta (numeri vecchi):** alzare le spese fisse dello studente da 40 a circa 120 € al mese e quelle dei lavoratori di circa il 20% (`occupations` in `balance/career.json`), così i soldi personali contano per tutta la partita.

**Revisione (`ultras-reviewer`):** nessun bloccante, 4 importanti e 14 minori, corretti (tanti versamenti piccoli valevano più di uno grande; le rate della caldaia potevano restare non pagate senza dirlo; un testo prometteva una cosa che il gioco non fa; la sede nominata a un gruppo senza sede). Lasciato: il primo limite qui sotto.

**Limiti noti:** il debito dell’evento «Venti euro» si perde se chi deve i soldi lascia il gruppo; i versamenti fatti rispondendo a un evento contano nel tetto del mese ma non vengono mai rifiutati. Mai visti nell’interfaccia: i cinque eventi nuovi e il rimborso di una trasferta vietata.

**Salvataggi di prova:** i 9 `m8-*` convertiti al formato 17 (originali v16 in `prove.local/formato-vecchio/v16/`). Nuovi: `m8-blocco9-soldi` (Bolognia, Brigata Due Torri, studente; 27 gennaio 2027, 371 €: Profilo → «Soldi», versare, fare un lavoretto) e `m8-blocco9-trasferta` (Bolognia; 22 agosto 2027, 330 €: nell’inbox «Un posto in macchina», 39 €).

**Verifiche del blocco 9:** typecheck e lint puliti (`src`, `tests`, `e2e`); `test:fast` 1087 test su 1088 (89 file; nuovo `tests/purse.test.ts`): il rosso era il test di velocità di `liveMatch` (104 ms, limite 100) con la macchina carica, verde le tre volte che è stato rilanciato da solo e nel giro precedente. Lenti `economy`, `economyBooks`, `trips`, `stadiumEvents`, `blocking`, `choiceDates`, `m3Curva` verdi. Playwright 28 test su 28 (`smoke`, `purse`, `accounts`, `economy`, `partner`, `neighbourhood`, `taskAssignerLink`, `inboxRead`, `inboxOldest`, `shellHeight`, `screenScale`, `formerMembers`, `merch`). Salvataggi: gli 11 `m8-*` giocati 120 giorni, registro uguale ai soldi e conti uguali alle casse ogni giorno; i 9 vecchi rifiutati. Interfaccia vista in italiano e inglese: registro, versamenti, lavoretti, «Un posto in macchina» prima e dopo la partita. Le misure sono di poco prima dell’ultima correzione (l’evento della caldaia non tocca più la vita di coppia).

**Strumenti nuovi** (`prove.local/strumenti/`): `soldi-b9.sh`; variabili `OCC` (mestiere), `GIVE` e `JOBS` in `soldi.measure.ts`; `converti-v17.measure.ts` (una volta sola), `verifica-v17.measure.ts` (`PART=1/2`), `salvataggio-m8b9.measure.ts`, `schermate-soldi.cjs`. Codice di questo blocco in `prove.local/dopo-m8b9/src`. **Errore trovato:** la variabile `JOB=worker` di `soldi.measure.ts` non ha mai avuto effetto; le misure «capo lavoratore» dei blocchi 7 e 8 sono di un capo **studente**. I confronti prima/dopo restano validi, l’etichetta no.

#### Blocco 10 — misure governative (2026-12-27, committato in `ec037a6`)
- **Per chi gioca:** «Questura» → «Misure del governo»: cosa vieta, dove, fino a quando, perché, quali nostre partite tocca, e il rischio di nuove misure in una parola (basso, medio, alto). Le stesse righe stanno in «Trasferte» e «Piano partita». Messaggio quando nasce e quando finisce, più le notizie.
- **8 misure:** trasferte fra rivali vietate; settori ospiti chiusi in una regione; meno posti nel settore ospiti; tessera obbligatoria; biglietti nominali; DASPO più lunghi; tolleranza zero sulla pirotecnica; varchi più severi.
- **Come nascono:** ogni settimana si pesano i fatti gravi degli ultimi 21 giorni (scontri, spalti, pirotecnica, anche quelli della nostra curva) e il clima politico della stagione, estratto a inizio stagione e uguale per tutti gli orientamenti.
- **Per tutti:** stesse regole per il nostro gruppo, gli altri gruppi della curva e le tifoserie ospiti. Se gli ospiti non possono venire, cronaca, partita, eventi e notizie lo sanno.
- **Trasferta vietata** (anche dalla questura): la nostra curva quel giorno non c’è. Niente tifo, niente eventi dal settore, niente compiti né decisioni comuni; morale e attenzione si aggiornano come in un giorno tranquillo.
- **Testi:** 6 eventi (`gov-card`, `gov-away-ban`, `gov-pyro`, `gov-daspo`, `gov-named-tickets`, `gov-statement`), 3 fatti e 8 inizi di misura più la fine fra le notizie, 5 messaggi.
- **Dove:** `src/sim/politics/`: `decide.ts` (quando e quale), `measures.ts` (cosa cambia: `rulesFor`, `tripForbidden`, `guestsOut`, `daspoFactor`), `system.ts`, `events.ts` (condizioni `measure` e `guests`), `texts.ts`, `views.ts`. Interfaccia: `src/ui/screens/justice/Measures.tsx`. Numeri in `balance/politics.json`, spiegati in `schemas/politicsBalance.ts`.
- **Per chi scrive eventi:** un testo che parla di tifosi ospiti vuole `{ "type": "guests", "value": true }` (`match: "next"` per la prossima partita); uno che parla di una misura vuole `measure`, con `match: "today"` o `"next"` se deve toccare quella partita. Date «dal 3 marzo»: `{from, dal_day}`.
- **Formato 18**, senza migrazione: `World.politics`, `TripPrescriptions.bannedBy/measures/share`, `TripRecord.bannedBy`.

**Numeri nuovi** (`balance/politics.json`, spiegati in `schemas/politicsBalance.ts`):

| Cosa | Valore |
|---|---|
| Quando si decide | una volta a settimana, da settembre a marzo; annunciata 8 giorni prima |
| Limiti | 2 a stagione, 2 insieme, 1 sola che vieta trasferte, 35 giorni fra una decisione e l’altra |
| Durata | 4–6 settimane la chiusura dei settori ospiti di una regione, 5–12 le altre |
| Cosa la fa nascere | tensione (scontri +34, fatti allo stadio +28, pirotecnica +22, i nostri +12; −6 a settimana) e clima della stagione (calmo, normale, duro) |
| Effetti | meno posti: in trasferta metà della gente; tessera: −25% in trasferta e −4% in casa; biglietti nominali: −10% in casa; DASPO ×1,5; pirotecnica ×1,5 su attenzione e sanzioni; varchi ×1,6 sui sequestri |

**Prima e dopo** (24 club, semi 901–912 e 951–962, 4 stagioni; «prima» è `dopo-m8b9`; ogni casella è prima → dopo):

| | Tesserato, 901 | Tesserato, 951 | Capo, 901 | Capo, 951 |
|---|---|---|---|---|
| Trasferte giocate a stagione | 17,4 → 16,9 | 17,4 → 17,5 | 17,1 → 16,7 | 17,6 → 17,4 |
| Vietate a stagione | 1,63 → 1,98 | 1,58 → 1,60 | 1,90 → 1,98 | 1,60 → 1,73 |
| di cui da una misura | 0,10 | 0,04 | 0,04 | 0,13 |
| Stagioni con 4 o più vietate | 12,5 → 8,3% | 8,3 → 10,4% | 20,8 → 8,3% | 6,3 → 14,6% |
| Misure a stagione | 1,17 | 1,02 | 1,13 | 1,02 |
| Cassa nostra, mediana | 3.721 → 3.810 | 3.818 → 4.101 | 3.835 → 4.905 | 4.781 → 4.572 |
| Cassa degli altri gruppi, mediana | 1.153 → 1.218 | 1.289 → 1.196 | 1.137 → 1.193 | 1.183 → 1.218 |
| Rispetto nostro | 77,3 → 74,9 | 76,6 → 80,4 | 70,1 → 73,3 | 69,2 → 74,2 |
| Indice di tifo in casa | 53,2 → 52,8 | 52,8 → 52,6 | 52,3 → 52,5 | 50,7 → 52,0 |
| Indice di tifo in trasferta | 36,5 → 33,0 | 37,3 → 32,6 | 36,2 → 32,2 | 35,0 → 33,3 |

- Una stagione su quattro non ha misure, le altre una o due, di 8 settimane in media.
- Il rischio del piano (troppe trasferte vietate insieme) non si vede: una misura vieta una nostra trasferta circa ogni 13 stagioni, al massimo 2 nella stessa. Il massimo di vietate in una stagione resta fra 4 e 6.
- Cassa e rispetto si muovono nei due versi: sembra rumore fra carriere diverse, non un effetto delle misure. Sfratti e affitti non pagati: zero.
- L’indice in trasferta scende di 2–5 punti perché una trasferta vietata, anche dalla questura, ora vale 0: prima contava una curva che non c’era. I gol non cambiano in modo leggibile.
- Le misure sono state prese dopo le correzioni della revisione, ma prima di aggiungere la condizione «gli ospiti possono venire» a 10 eventi già esistenti (cambia solo quando un testo può uscire).

**Revisione (`ultras-reviewer`):** nessun bloccante, 6 importanti e 8 minori, corretti (una trasferta già decisa non veniva più controllata se le due tifoserie diventavano rivali; compiti e decisioni comuni per una trasferta vietata; un piano scelto da te ridotto senza dirlo; testi che parlavano di ospiti che non c’erano).

**Limiti noti:** un compito già assegnato resta anche se poi la trasferta viene vietata; la linea scelta sulla tessera cambia rapporti e coesione, non quanti la fanno; i DASPO più lunghi valgono per quelli decisi dalla questura, non per quelli di una sentenza.

**Salvataggi di prova:** gli 11 `m8-*` convertiti al formato 18 (originali v17 in `prove.local/formato-vecchio/v17/`). Nuovi:
- `m8-blocco10-divieto` (Romula, The Bozyz, capo; 8 marzo 2027): una misura vieta il derby con la Lazium del 14 marzo. Guardare «Questura», «Trasferte», «Piano partita», poi andare avanti fino al giorno della partita.
- `m8-blocco10-tessera` (Bolognia, Brigata Due Torri, capo; 22 dicembre 2026): tessera obbligatoria in vigore, nell’inbox «La tessera».
- `m8-blocco10-giorno` (Spetia, tesserato; 22 novembre 2026): giorno di una trasferta vietata dalla questura, nell’inbox «Vietato partire»; poi «Gioca» per vedere la partita senza la nostra curva.

**Trovato, corretto dopo il blocco:** lo storico di «Trasferte» mostrava per una trasferta vietata la gente e il mezzo del piano (qui sotto).

**Verifiche del blocco 10:** typecheck e lint puliti (`src`, `tests`, `e2e`); `test:fast` 1121 test su 1121 (90 file; nuovo `tests/politics.test.ts`, 31 test); lenti `trips`, `stadiumEvents`, `blocking`, `choiceDates`, `economy`, `economyBooks`, `m3Curva`, `standing`, `rivals`, `footballSeasons`, `clashBalance` 198 su 198 (prima di due ritocchi all’interfaccia e a un testo). Playwright 44 su 44 (`smoke`, `politics`, `justice`, `matchday`, `matchLayout`, `matchdayShortcut`, `curva`, `society`, `purse`, `partner`, `media`, `economy`, `fanbases`, `inboxRead`, `resume`). Salvataggi: i 14 `m8-*` giocati 120 giorni, mai più di due misure insieme, nessuno partito per una trasferta vietata; gli 11 vecchi rifiutati. Interfaccia vista in italiano e inglese: «Misure del governo», «Trasferte», «Piano partita», messaggio della misura, «La tessera», «Vietato partire», partita con la trasferta vietata. **Mai visti nell’interfaccia:** gli eventi `gov-pyro`, `gov-daspo`, `gov-named-tickets` e `gov-statement`, il messaggio del piano ridotto, una partita in casa senza ospiti, le notizie delle misure.

**Strumenti nuovi** (`prove.local/strumenti/`): `politica.sh` e `riassunto-politica.cjs` (carriere intere); `misure-nate.measure.ts` (quante misure nascono, 20 secondi); `converti-v18.measure.ts` (una volta sola), `verifica-v18.measure.ts` (`PART=1/2`), `salvataggio-m8b10.measure.ts`, `schermate-politica.cjs`. Codice di questo blocco in `prove.local/dopo-m8b10/src`.

#### Dopo il blocco 10 — spese fisse e storico (2026-12-27, chiesti da David, committati in `bb768ce`)
- **Spese fisse al mese** (`occupations` in `balance/career.json`): studente da 40 a 120 €; dipendente e turnista da 950 a 1.140; autonomo da 1.050 a 1.260. Il disoccupato resta a 60. Valgono subito anche nei salvataggi già aperti, il formato non cambia.
- **Storico di «Trasferte»:** una trasferta vietata mostra 0 persone e nessun mezzo, come una annullata. Vale anche per quelle vecchie (`trips/views.ts`); il salvataggio conserva il piano.

**Prima e dopo** (soldi del protagonista; 12 club per gruppo, 4 stagioni; «prima» è il codice del blocco 10):

| | 10% / mediana / 90%, prima | Dopo | Messi via in un anno |
|---|---|---|---|
| Studente, fuori dai gruppi (semi 901 e 951) | 1.660 / 3.804 / 6.798 e 1.420 / 3.050 / 6.099 € | 550 / 1.554 / 3.552 e 174 / 1.163 / 2.915 € | 1.549 → 617 e 1.313 → 395 € |
| Studente, capo (901 e 951) | 1.580 / 3.678 / 6.680 e 1.340 / 2.860 / 5.765 € | 440 / 1.350 / 3.520 e 70 / 906 / 2.960 € | 1.495 → 591 e 1.231 → 357 € |
| Dipendente, tesserato (901 e 951) | 4.195 / 9.641 / 18.609 e 2.991 / 6.753 / 15.975 € | 1.160 / 4.501 / 11.735 e 140 / 3.050 / 9.252 € | 4.316 → 2.127 e 3.359 → 1.469 € |
| Autonomo, tesserato (solo 901) | 2.904 / 11.590 / 34.628 € | 851 / 6.730 / 26.836 € | 6.297 → 3.915 € |

- Gli studenti e i 24 dipendenti misurati non vanno mai sotto zero a fine mese. Cassa dei gruppi e tifo in casa si muovono poco e nei due versi; sfratti zero.
- **Autonomo: stipendio minimo da 800 a 1.300 €** (chiesto da David, in `89b5824`). Lo stipendio si estrae una volta sola, all’inizio: con le spese nuove circa un autonomo su tre perdeva soldi ogni mese, per sempre (uno su 12 arrivava a −13.690 € in 4 stagioni). Ora il più basso avanza 40 € al mese. Misura (12 club, semi 901, 4 stagioni): 10% / mediana / 90% da 851 / 6.730 / 26.836 a 3.545 / 12.600 / 28.008 €, nessuno sotto zero. L’altra faccia: la media degli stipendi sale, e l’autonomo mette via 5.957 € l’anno (3.915 prima del minimo nuovo, 6.297 prima di tutto): per lui l’aumento delle spese è quasi annullato. Vale per le partite nuove: in un salvataggio lo stipendio resta quello estratto. Test in `tests/career.test.ts`. Controlli: typecheck e lint puliti, `test:fast` 1122 su 1122, Playwright `smoke` e `purse` verdi; nessun test lento usa un autonomo.
- **Dipendente con lo stipendio più basso, non toccato:** da 1.100 a 1.130 € (circa il 7% dei dipendenti) prende da 10 a 40 € meno delle spese, quindi scende piano sotto zero. Non è capitato nei 24 misurati. **Proposta, non fatta:** `salary.min` del dipendente da 1.100 a 1.150 €.

**Verifiche:** typecheck e lint puliti; `test:fast` 1121 su 1121; lenti `trips`, `stadiumEvents`, `blocking`, `choiceDates`, `economy`, `economyBooks` 141 su 141; Playwright 12 su 12 (`smoke`, `purse`, `politics`, `neighbourhood`); i 14 salvataggi `m8-*` giocati 120 giorni. Visti in italiano e inglese lo storico di «Trasferte» e «Profilo» → «Soldi».

**Strumenti nuovi** (`prove.local/strumenti/`): `studente.sh`, `lavoratori.sh`, `riassunto-spese.cjs`, `schermate-storico.cjs`.

---

### 0.14 M9a — blocchi chiusi

#### Blocco A — vista 2D
- **File:** nuovi in `src/render/` (`director`, `motion`, `camera`, `effects`, `stands`, `quality`); modificati `pitch.ts`, `pitchCanvas.ts`, `PitchView.tsx`, `MatchScreen.tsx`, `match/logic.ts`, `match.module.css`, `simService.ts`, `prefs.ts`, `SettingsScreen.tsx`, `chronicle.json` e schema, `it.json`, `en.json`.
- **Ordine:** misura di partenza → testi e campi delle righe → orologio e movimento → telecamera ed effetti → curva → qualità adattiva → impostazioni → revisione, controlli di 0.1, misura finale.
- **Test:** ogni frase di tiro e gol corrisponde alla scena; quote dei legni; posizioni uguali a 30, 60 e 144 Hz, a 1× e 4× e con una pausa in mezzo; nessun teletrasporto; stessi risultati di prima; in Edge nessuno scorrimento a 1280×720, animazioni ridotte, tastiera.
- **Qualità adattiva:** scende di un gradino con più del 10% di fotogrammi persi per 3 secondi di fila («perso» = oltre 1,5 volte il tempo normale dello schermo, così uno schermo a 30 Hz non la fa scattare); ordine: particelle, luci e scie, tifosi; almeno 4 secondi tra due gradini. Risale di un gradino dopo 20 secondi puliti; se ricade entro 10 secondi quel gradino resta chiuso fino a fine partita. Si prova con tempi finti e in Edge con la CPU rallentata (discesa e risalita).
- **Impostazioni** (in `prefs.ts`, mai nel salvataggio): qualità (automatica, alta, media, bassa), effetti e scosse (pieni, ridotti, nessuno), animazioni (come il sistema, ridotte, complete), campo e cronaca oppure solo cronaca, velocità iniziale.
- **Rischi:** la barra in alto è già piena, «Occasioni» ci sta solo accorciando «Simula fino alla fine» (la cercano anche i test Playwright); l’aspetto lo giudica David.

#### Blocco A — com’è andata (2026-12-27, committato in `5d83a80`)
**Fatto:** tutto il blocco, con le 13 scelte. `liveEngine.ts`, risultati e formato 18 non sono cambiati.
- **Struttura:** `director.ts` mette in scena una riga alla volta (scene in `scenes.ts`, posizioni in `shape.ts`, corpi e palla in `motion.ts`), `show.ts` tiene insieme campo, telecamera, effetti e curve, `pitchCanvas.ts` e `standsCanvas.ts` disegnano. `match/useMatchPlayback.ts` (nuovo) è l’unico orologio di campo, testo e tabellone.
- **Per il blocco B:** ogni scena manda segnali (`Cue` in `director.ts`: fischio con motivo, tiro, gol, legno con punto, parata, respinta, fuori, cartellino…); i suoni si agganciano lì, nello stesso istante dell’effetto. Tipo e durata dei cori arrivano già da `getMatchStage`; il battito delle curve è in `stands.ts`.
- **Attenzione nel blocco B:** con «Solo cronaca» il campo non gira (`TextPlayer` in `match/logic.ts`) e di quei segnali arriva solo la rivelazione della riga: lì i suoni vanno ricavati dalla riga di cronaca, o la vista va fatta girare senza disegnarla.
- **Testi:** le frasi sui legni passano da 17 a 52 per lingua (35 in più, come previsto), più le nove corrette. «Simula fino alla fine» è diventato «Simula il resto».

**Scelte prese in corso d’opera (da confermare giocando):**
- Se chi deve tirare è troppo lontano, scambia posto con un compagno vicino: così nessuno attraversa il campo di corsa impossibile.
- I minuti nuovi si chiedono al motore 0,1 secondi prima che finisca l’ultima riga, per non fermare l’immagine.
- Ogni curva occupa almeno il 10% della larghezza: a 1280×720 e 1920×1080 il campo è grande come prima, nei riquadri più stretti (1280×800, 1024×768) si riduce un po’.
- Portiere espulso: in porta va un compagno di movimento.
- Un numero sotto chi porta palla, perché sulle maglie a 1280×720 non si leggerebbe.
- Con testo «Grande» e «Molto grande» la riga in alto usa i nomi corti e nasconde il meteo.
- `tarp` e `giantBanner` hanno lo stesso disegno (un telo).

**Controlli:** typecheck e lint puliti; `test:fast` 1152 su 1152 (93 file); nessun test lento usa cronaca o campo, quindi non rifatti; Playwright 15 su 15 (`smoke`, `matchLayout` con un test nuovo sulle impostazioni, `matchday`, `matchdayShortcut`, `screenScale`, `resume`); 18 salvataggi giocati 120 giorni e 11 vecchi rifiutati, campo richiesto su tutti i 18; `ultras-reviewer`: 19 voci, corrette tutte salvo una in parte: tempi, velocità, posizioni di tiro e corner e particelle stanno in `src/data/presentation/`, i numeri dei singoli movimenti sono rimasti in `scenes.ts`. Il giro completo tocca a fine blocco B o a fine fase.

**Misura finale**, stessi strumenti e stessa partita, tre giri senza finestra (persi: i tre giri; disegno: tempo mediano di calcolo per fotogramma, in ms):

| Schermo | CPU | Velocità | Persi prima | Persi dopo | Disegno prima → dopo |
|---|---|---|---|---|---|
| 1280×720 | normale | 1× | 0 / 0 / 0% | 0,2 / 0 / 0,4% | 0,3 → 1,3 |
| 1280×720 | normale | 4× | 0 / 0 / 0% | 0 / 0 / 0% | 0,4 → 1,7 |
| 1280×720 | 4 volte più lenta | 1× | 0,2 / 0,4 / 0,6% | 0,2 / 0,2 / 0,2% | 0,9 → 4,1 |
| 1280×720 | 4 volte più lenta | 4× | 0,4 / 0,4 / 0,4% | 0,2 / 0,4 / 0,6% | 0,9 → 4,7 |
| 1920×1080 | normale | 1× e 4× | 0% | 0% | 0,3 → 1,8 |
| 1920×1080 | 4 volte più lenta | 1× | 1,1 / 1,3 / 0,8% | 0,6 / 0,4 / 0,6% | 1,4 → 4,8 |
| 1920×1080 | 4 volte più lenta | 4× | 4,8 / 3,9 / 3,5% | 2,8 / 2,1 / 2,6% | 1,3 → 5,2 |

Fotogramma mediano 16,7 e peggiore 5% 16,8 ms in tutti questi casi: obiettivi raggiunti. Con la finestra visibile (un giro): CPU normale 0–0,2% persi; CPU lenta a 1280×720 0,6% e 3,2% (prima 0,8% e 2,8%); a 1920×1080 1,5% e 7,0% (prima 0,8% e 5,5%), dove a 4× il peggiore 5% resta 33,3 ms come prima. Qualità adattiva provata in Edge con CPU 9 volte più lenta: in circa 7 secondi toglie particelle, luci e scie; tornato libero il computer, luci e scie ricompaiono dopo circa 40 secondi. L’ultimo gradino (particelle) è provato solo nei test, con tempi finti.

**Non verificato:** controller vero, telefoni e altri browser (M9b); scheda nascosta e cambio di schermo provati solo con tempi finti; l’aspetto lo giudica David.

**Da provare:** una partita intera a 1× e una con «Occasioni»; un gol nostro e uno subito; un palo o una traversa (circa 0,7 a partita); una coreografia e i cori dal pannello, se il ruolo lo permette; Impostazioni, «Giorno di partita»: solo cronaca, effetti, qualità; «Animazioni: Ridotte».

**Strumenti nuovi** in `prove.local/strumenti/`: `schermate-m9a.cjs`, `gol-m9a.cjs`, `prova-m9a.cjs`, `prova-qualita.cjs` (porta e cartella immagini, con `fotogrammi-server.cjs` acceso), `scena.cjs` (una scena scelta), `campo-m9a.measure.ts`. Immagini e misure in `out/m9a/`.

#### Blocco B — audio
- **File:** nuovi in `src/render/audio/` (scelta dei suoni, sintesi, mixer) e `src/data/presentation/audio.json`; modificati `MatchScreen.tsx`, `prefs.ts`, `SettingsScreen.tsx`, testi. I suoni partono dalle stesse scene del campo, nello stesso istante dell’effetto visivo.
- **Test:** 1, 2 e 3 fischi al momento giusto; niente dagli ospiti se il loro settore è vuoto; nessuna distorsione e ambiente più basso durante i fischi (audio calcolato fuori linea in Edge); ogni suono ha un segnale visivo; il gioco funziona senza audio.
- **Misura:** la stessa del blocco A, con audio acceso e spento. La qualità adattiva non lo tocca: tetto fisso di suoni insieme.
- **Impostazioni:** acceso o spento, volumi generale, effetti e ambiente, pulsante «Prova».
- **Rischio:** Claude non può ascoltare: verifica numeri e tempi, il timbro lo giudica David.

#### Blocco B — com’è andata (2026-12-28, `5f69909`)
**Fatto:** tutto il blocco, con le scelte 6, 7, 8 e 12. Nessuna differenza in `src/sim`, `src/core`, `src/save`, `src/worker` e `src/data/balance`: motore, risultati e formato 18 sono quelli di prima.
- **Struttura** (`src/render/audio/`): `score.ts` sceglie i suoni (puro: ascolta i `Cue` e tiene una sua copia di `Stands`), `synth.ts` li calcola (puro, da un seme fisso), `mixer.ts` li suona su qualunque contesto audio, `speaker.ts` è l’unico che parla col browser (primo gesto, pausa, sonno, fine), `check.ts` è la «Prova». `match/useMatchSound.ts` decide quando si sente e ascolta il tasto M.
- **Perché non si accavallano:** la folla sono sei suoni continui (pubblico, boato e fischi, per due curve) che cambiano solo livello; colpi singoli sono arbitro, «oooh» e tamburi, al massimo 8 insieme, due posti riservati all’arbitro.
- **«Solo cronaca»:** la scena gira senza essere disegnata (`StillPlayer`) e i suoni partono con la riga. `TextPlayer` resta solo se il campo non si può avere, e lì non c’è audio.
- **Triplice fischio:** il motore chiude con `periodEnd` e poi `fullTime`; col blocco A sarebbero stati due fischi più tre. Ora `scenes.ts` ne fa tre sulla prima riga se la partita finisce lì, e nessuno sulla seconda; dopo i rigori li fa sulla riga del risultato.
- **Numeri:** tutti in `src/data/presentation/audio.json` (volumi iniziali, `gains` = quanto è forte ogni suono, `crowd` = come reagisce il pubblico, `timbre` = di cosa è fatto). `stands.json` ha in più `whistled`: le 7 frasi in cui la nostra curva fischia o protesta oltre alla famiglia `curva.whistles`; un test controlla che non ne manchi nessuna.

**Scelte prese in corso d’opera (da confermare ascoltando):**
- Il pulsante dell’audio sta nella riga delle schede sotto il campo (Cronaca, Tabellino, Statistiche): non toglie altezza al campo e c’è anche con «Solo cronaca». Muto e «Acceso o spento» delle Impostazioni sono la stessa preferenza.
- «Effetti» = arbitro, boati, «oooh»; «Ambiente» = pubblico, tamburi, fischi della curva. Durante i fischi dell’arbitro si abbassa solo l’ambiente.
- Battimani e coreografie hanno il tamburo (104 e 96 battiti), non un suono di mani.
- Curva di casa chiusa: resta un brusio basso delle tribune, senza cori, boati né fischi, anche quando la cronaca parla di fischi dalla tribuna.
- A 2× e 4× i tamburi restano ai battiti veri; la curva disegnata salta 2 e 4 volte più in fretta (blocco A).
- A 4× e con «Occasioni» il fischio d’inizio della ripresa aspetta la fine del doppio fischio (circa mezzo secondo a 4×, quasi uno con «Occasioni»): attaccato, sembrerebbero tre. Con «Occasioni» qualche fischio di fallo o fuorigioco si perde se l’arbitro sta già fischiando; il segno sul campo resta.
- «Simula il resto» non suona niente, nemmeno alla fine.

**Controlli:** typecheck e lint puliti; `test:fast` 1181 su 1181 (95 file; nuovi `matchSound` e `speaker`); Playwright intero 78 su 78 (nuovo `audio.spec.ts`; dopo, un solo test portato da «Occasioni» a 4× e rifatto); 18 salvataggi giocati 120 giorni e 11 vecchi rifiutati; `ultras-reviewer`: 11 voci, 9 corrette e 2 corrette in parte: i fischi delle tribune a curva chiusa e la curva disegnata a 2× e 4× restano come scelte qui sopra. **Non rifatti i 12 test lenti:** simulano stagioni e nessuno usa campo o audio; toccano al giro completo di fine fase.

**Audio calcolato fuori linea in Edge:** tutto insieme a volume 100, picco 0,92 (sopra 1 distorcerebbe); un gol ai volumi iniziali, picco 0,44; pubblico durante il fischio al 34%, poi risale (88% tra 1,2 e 2,2 secondi dopo). Calcolare i suoni costa circa 0,2 secondi, una volta sola e a fette, quando compare «Gioca».

**Misura del framerate** (`fotogrammi-audio.cjs`, stessa partita del blocco A, senza finestra, tre giri; persi con audio spento → acceso, disegno mediano in ms):

| Schermo | CPU | Velocità | Persi spento | Persi acceso | Disegno spento → acceso |
|---|---|---|---|---|---|
| 1280×720 | normale | 1× | 0 / 0 / 0% | 0 / 0 / 0% | 1,4 → 1,4 |
| 1280×720 | normale | 4× | 0 / 0,2 / 0% | 0 / 0 / 0% | 1,4 → 1,4 |
| 1280×720 | 4 volte più lenta | 1× | 0 / 0,2 / 0% | 0,8 / 0 / 0,2% | 3,9 → 4,1 |
| 1280×720 | 4 volte più lenta | 4× | 0,8 / 0,4 / 0,6% | 1,3 / 0,2 / 1,1% | 4,2 → 3,9 |
| 1920×1080 | normale | 1× | 0,2 / 0 / 0% | 0 / 0 / 0% | 1,7 → 1,7 |
| 1920×1080 | normale | 4× | 0 / 0 / 0,2% | 0 / 0 / 0% | 1,8 → 1,7 |
| 1920×1080 | 4 volte più lenta | 1× | 0,6 / 0 / 0,4% | 0,8 / 0,2 / 0% | 4,5 → 4,3 |
| 1920×1080 | 4 volte più lenta | 4× | 0,6 / 1,3 / 0,8% | 2,3 / 1,5 / 0,8% | 4,2 → 4,1 |

Fotogramma mediano 16,7 e peggiore 5% entro 16,9 ms in tutti i casi: obiettivi raggiunti. I primi 4 secondi di partita con CPU lenta: 1,3–1,4% persi con audio, 0,9–1,3% senza.

**Non verificato:** il suono all’ascolto (Claude non sente: timbro e volumi li giudica David); controller vero, in particolare se basta un suo tasto per far partire l’audio; Firefox, Safari e telefoni (M9b); la scheda nascosta è provata solo simulandola.

**Da ascoltare, e cosa cambiare in `audio.json` se non va** (dopo la modifica basta ricaricare; «Prova» in Impostazioni li fa sentire uno per uno, con il nome):

| Suono | Se non piace |
|---|---|
| Fischio dell’arbitro | troppo acuto o grave: `timbre.referee.pitch`; troppo tremolante: `depth` e `rattle`; troppo forte: `gains.referee`; durata: `referee.blows` |
| Pubblico di base | sembra vento o mare: `timbre.crowd.bands` e `flutter`; troppo forte o piano: `gains.crowd` |
| Boato | `gains.roar`; più pieno: `timbre.roar.drive`; quanto cresce nelle occasioni: `crowd.danger`; quanto cala dopo il gol: `crowd.joy` |
| «Oooh» su palo e traversa | sembra finto: `timbre.gasp.bands` e `voices`; troppo cupo o acuto: `pitch`; `gains.gasp` |
| Fischi della curva | troppo fitti: `timbre.whistles.count`; troppo acuti: `pitch`; `gains.whistles` |
| Tamburi | poco corpo o troppo secchi: `timbre.drum.pitch`, `decay`, `push`; `gains.drum` |

**Strumento nuovo** in `prove.local/strumenti/`: `fotogrammi-audio.cjs` (porta, 1280 o 1920, on o off per primo).

### 0.15 M10 — blocchi chiusi

#### Blocco A: fatto (2026-12-28)
**Nel gioco** (formato 18 invariato)
- **Anni nel gruppo** (`sim/members/system.ts`, `earnRespect`; numeri in `balance/members.json`, `seniority`): il rispetto degli NPC tende a un livello che cresce di 2 punti l’anno per al massimo 6 anni, e ci si avvicina del 3% al mese. Il protagonista è escluso.
- **Sorteggio** (`sim/events/engine.ts`, `effectiveWeight`; `balance/events.json`, `novelty`): peso diviso per 1 + le volte che l’evento è già uscito, contate fino a 4.
- **Pause più lunghe:** `equip-shopping-list`, `gr-assembly-agenda`, `away-ticket-queue` 150 giorni, `gr-banner-night` 120.
- **Cache PWA:** limite a 4 MiB (`vite.config.ts`). Il file principale è a 2.049 KB.
- Test: `tests/careerPace.test.ts`.

**Misure** (6 carriere da 10 stagioni; incarichi su 8 partite di 10 anni)
| Cosa | Prima | Dopo il blocco A |
|---|---|---|
| Decisioni diverse in 10 stagioni | 117 | 130 |
| Ripetute nella stessa stagione | 32% | 25% |
| Già viste, dalla sesta stagione | 92% | 91% |
| Decisioni a stagione | 63 | 62 |
| Stagioni per arrivare ai livelli 1 / 2 / 3 / 4 | 1,3 / 2,2 / 3,9 / 6,7 | 1,8 / 2,6 / 4,6 / 5,6 |
| Tipi di incarico vuoti al decimo anno, nel nostro gruppo | 9,3 | 2,6 (media degli ultimi quattro anni: 1,8) |
| Partite senza tesoriere al decimo anno | 75% | 37,5% |
| Tipi di incarico vuoti, altri gruppi | 10,1 | 7,0 |
| Cassa al decimo anno | 17.546 € | 16.890 € |
| Indice di tifo in casa / in trasferta | 50,8 / 32,2 | 50,9 / 32,0 |
| Gol fatti / subiti | 1,44 / 1,14 | 1,37 / 1,21 |

Il direttivo arriva prima, non dopo. Il tifo non cambia: la differenza dei gol non viene quindi dalla regola (sono altre partite, con forze dei club diverse).

**Scelte (confermate da David il 2026-12-29)**
- La scelta 9 diceva +3,5 punti l’anno fino a 4 anni. Con quei numeri, applicati ogni mese, la carriera del protagonista rallentava. Ora sono 2 punti l’anno fino a 6 anni, con avvicinamento graduale: gli incarichi si riempiono quasi allo stesso modo.
- Le pause sono scelte da me: 120–150 giorni, cioè al massimo tre volte a stagione.

**Non raggiunto, e perché:** incarichi vuoti 2,6 contro 2 (al decimo anno; la metà dei casi è «nessuno adatto»); senza contenuti nuovi le decisioni già viste non scendono: è il lavoro dei blocchi C e D.
**Non verificato:** quante figure storiche ha un gruppo dopo 10 anni con la regola nuova (la soglia del rispetto è 55); la partita giocata a mano.
**Nota:** `liveMatch.test.ts` ha un test di velocità (100 ms) che può fallire se la suite gira in due metà insieme; da solo passa.

**Strumenti nuovi** (`prove.local/strumenti/`): `carriera.measure.ts` (`CLUB`, `SEED`, `SEASONS`, `LEAD=<ruolo>`, `TAG`, `SRC`; si ferma da sola dopo 50 secondi) e `riassunto-carriera.cjs`. Per le sei carriere: `carriere.sh <TAG>` (due alla volta, 3–4 minuti) e `riassunto-carriere.cjs <TAG…>`; per gli incarichi `cariche.sh <TAG>` e `riassunto-cariche.cjs <TAG…>`; per il ritmo `passo.sh` e `riassunto-passo.cjs`. La copia del gioco di partenza è `prove.local/prima-m10/src`.

#### Blocco B: fatto (2026-12-28)
**Nel gioco** (formato **19**, l’unico cambio della fase; contiene già i campi di mozione e storie)
- **Sistema** (`src/sim/goals/`): gira dopo `career` e prima di `events`. `measures.ts` legge i numeri del mondo, `system.ts` segue e chiude, `personal.ts` propone, `groupGoals.ts` e `approval.ts` tengono quelli del gruppo, `views.ts` serve l’interfaccia. Numeri in `balance/goals.json`, catalogo in `data/goals/*.json` (schema `schemas/goals.ts`).
- **Personali:** 26 più i 4 primi passi. Tre proposti (a luglio, a gennaio e quando uno si chiude), due seguiti. La scadenza non si sposta: chi resta fuori (DASPO, infortunio) per 30 giorni o più prima della scadenza chiude l’obiettivo senza conseguenze. Se cambia la situazione di partenza (partner, lavoro, incarico) l’obiettivo si annulla.
- **Primi passi:** tre partite in curva, quattro serate in sede, un rapporto a 15, la tessera. Seguono le regole vere, senza schermate di spiegazione.
- **Del gruppo:** 14, due a stagione. Dal livello 5 li sceglie il giocatore, al 4 li vota, sotto li riceve. A giugno pesano sul consenso del capo, NPC compreso (+5 se riuscito, −3 se mancato).
- **Interfaccia:** pannello in Home, dettaglio in Carriera e in Gruppo. Rinunciare chiede conferma. Dopo ogni azione il fuoco resta nel pannello.
- **Salvataggi:** una partita del formato 18 dà il messaggio di sempre. I 18 file `m8-*` sono convertiti; gli originali sono in `prove.local/formato-vecchio/v18`.
- Test: `tests/goals.test.ts` (84: ogni obiettivo proposto, raggiunto e fallito), `e2e/goals.spec.ts`.

**Misure** (6 carriere da 10 stagioni): obiettivi personali raggiunti **52%**, del gruppo **61%** (traguardo 50–75%). La prima versione dava 43% e 25%: ho abbassato i traguardi dei singoli obiettivi in due giri.

**Scelte (confermate da David il 2026-12-29)**
- Un obiettivo mancato del gruppo toglie 3 punti al consenso del capo, uno riuscito ne dà 5.
- `three-shows` (tre coreografie riuscite) si propone solo al responsabile delle coreografie, perché l’addetto non le decide.
- Il giocatore simulato non cura i rapporti a mano: «più amici» gli riesce l’8% delle volte. Con una persona dovrebbe andare meglio; da guardare in M9c.
- «Società» (`club-door`, `group-club`) non è mai riuscito nelle prove: il rapporto con il club scende da solo in quasi tutte le carriere. Resta, perché dipende dalle scelte.

**Controlli:** 1.296 test veloci, 202 lenti, 94 del browser, 36 salvataggi (18 aperti e giocati, 18 vecchi rifiutati). File principale 2.133 KB su 4.096.
**Non verificato:** controller vero (provate le frecce e Invio).

#### Blocco C: fatto (2026-12-28)
**Nel gioco** (formato 19, invariato)
- **Mozione di sfiducia** (`sim/career/motion.ts`, vista in `motionView.ts`, pannello `ui/screens/group/MotionPanel.tsx`; numeri in `balance/career.json`, `motion`): dal livello 4, con i requisiti da capo, una volta a stagione. Prima si vede quanto è probabile e chi sta con chi, senza numeri. Si vota dopo 7 giorni; in mezzo c’è una decisione che può spostare voti. Chi perde ci rimette rispetto e rapporti ma resta nel direttivo; chi vince guida il gruppo, e il vecchio capo resta come tesserato. Se cambia il capo, o il protagonista esce dal direttivo, il voto cade subito e non costa niente.
- **Contenuti:** 10 compiti del livello 4 (`tasks/career-level4.json`), 6 storie (`events/stories-lead.json`), 25 eventi singoli (`events/lead-life.json`), la decisione prima del voto (`events/motion.json`). Ogni storia ha un messaggio di chiusura se una persona lascia il gruppo o se il protagonista cambia ruolo (`chain.otherwise`).
- **Motore eventi, solo aggiunte:** condizioni `inGroup` e `motion`, `legalFund` fra i valori leggibili, `minYears` nella scelta delle persone, effetto `motionPush`.
- **Sorteggio:** un evento uscito negli ultimi 300 giorni pesa un quinto (`balance/events.json`, `recentDays` e `recentFactor`).
- **Corretto lungo la strada:** un capo NPC battuto restava senza nessun incarico, anche all’assemblea di giugno: ora torna tesserato. Chi diventa capo non ha più compiti aperti: si annullano senza costi.
- Test: `tests/motion.test.ts`, `tests/stories.test.ts`, `e2e/motion.spec.ts`.

**Misure** (6 carriere da 10 stagioni)
| Cosa | Dopo il blocco B | Dopo il blocco C | Traguardo |
|---|---|---|---|
| Decisioni diverse | 133 | 170 | almeno 160 |
| Ripetute nella stessa stagione | 23% | 14% | al massimo 15% |
| Già viste, dalla sesta stagione | 92% | 88% | al massimo 85% |
| Capo, puntandoci | mai in 10 | una carriera su tre, dopo 6 stagioni (mozione vinta 73 a 27); una ha perso la mozione alla decima (43 a 57) | fra 7 e 12 |

**Capi degli altri gruppi** (`capi.measure.ts`, 58 anni-gruppo): nessuno è caduto all’assemblea di giugno, come prima di M10. Si cambia capo solo per ritiro o abbandono.

**Scelte (confermate da David il 2026-12-29)**
- Chi perde la mozione: −10 rispetto, −12 morale, −20 col capo, −4 con chi ha votato per lui.
- A parità di stima vince chi guida già il gruppo (`incumbent` 0,12).
- Con una mozione già chiesta, l’assemblea di giugno non mette ai voti quel capo.

**Controlli:** 1.391 test veloci, 202 lenti, 15 del browser (mozione, obiettivi, prova di base), 36 salvataggi. File principale 2.306 KB su 4.096.
**Non verificato:** controller vero; quanto spesso si vince la mozione con una persona ai comandi.

## 1. Commit fino a M7

Commit recenti:

| Commit | Contenuto |
|---|---|
| `7d304cc` | M7, blocco 9: correzioni della revisione, cassa e materiale dei gruppi che si uniscono, M7 completata |
| `b0ce301` | Eventi allo stadio solo nei giorni in cui il protagonista ci va (sez. 0.11) |
| `ce933fe` | M7, blocco 8: partner, scelte e presenze allo stadio (salvataggi v10 e v11) |
| `9c5882f` | M7, blocchi 6–7: media e social, processi, avvocati, informatori, perquisizioni a casa (salvataggio v9) |
| `0b69b83` | M7, blocchi 1–5: valori che tornano alla normalità, tifoserie, gemellaggi, curva, società |
| `29f0ec9` | Fasi M7–M9c preparate, solo Opus |
| `1f0bcac` | Pubblicazione su GitHub Pages (`.github/workflows/deploy.yml`) |
| `3b8d478` | Testi che davano per scontato il giorno della partita |
| `3099ba3` | Gioca e Simula raggiungibili da ogni schermata nel giorno della partita |
| `54dadb3` | «Riprendi» nel menu iniziale |
| `05dd84e` | Articolo giusto davanti ai nomi dei club |
| `efdd2b0` | Compiti coerenti con il periodo della stagione, con compiti estivi (C2) |
| `1bba473` | Quartiere scelto da una tendina nella creazione partita (C3) |
| `086d50c` | Rosa da 11–14 calciatori e nomi in cronaca e tabellino (C4) |
| `852eb43` | Scelte datate al giorno della risposta (D1) |
| `67d4465` | Eventi di coppia solo con un partner (A2) |
| `757f749` | Testi non risolti: varianti degli scontri e `$t()` nei parametri (B2/E4, E3, B3) |
| `2706653` | Continua bloccato finché c’è una scelta in sospeso (A1) |
| `e2d9291` | Sistema dei soldi: bilanciamento, tetti di spesa, registro di cassa (E1, E2, B1, C1) |
| `72d0d7d` | Autosave settimanale di default (`balance/time.json`) + test aggiornato |
| `d1809a5` | Fase M6: glossario, notizie a 80, traduzione EN (~800 stringhe), test i18n / long-run / e2e |
| `3c41d7e` | Fase M5: trasferte, scontri, legge, rivalità |

Verifiche all'ultima chiusura di M6 (prima del solo cambio di autosave): `npm run build` ok, `eslint .` pulito, Vitest 358/358 (43 file), Playwright 12/12.
Dopo il sistema dei soldi (2026-12-22): typecheck ok, `eslint .` pulito, `npm run build` ok, Vitest 367/367 (44 file), Playwright 12/12. Dopo il blocco di Continua: Vitest 371/371 (45 file), Playwright 12/12.

## 5. Cosa è stato fatto in M6 (per contesto)

- Glossario creato; modelli di notizia 47 → 80 (i 12 che asserivano fatti non garantiti dalla simulazione, p.es. meteo/gemellaggi, sono stati riscritti in forma **generica** perché lo schema eventi non ha condizioni per meteo, rapporti tra tifoserie, esito coreografia, misure politiche, mezzo/distanza trasferta; id rinominati: `choreo-talk`, `away-day-talk`, `curve-relations`, `weather-cold`, …).
- Traduzione inglese di ~800 stringhe lunghe; restano 43 identiche legittime (DASPO, ULTRAS, Curva, Questura, tasti gamepad, nomi di testata…).
- Test nuovi: `tests/i18nM6.test.ts` (parità chiavi/segnaposto, niente stringhe lunghe non tradotte con lista `IDENTICAL_ALLOWED`, volumi minimi sez. 26.1), `tests/longRun.test.ts` (20 stagioni: niente NaN, soglie realistiche, crescita stato < 2×, determinismo), `e2e/m6.spec.ts` (mese/stagione, trasferta, cambio lingua, salvataggio→ricarica→carica).
- Nel codice non c'erano TODO/FIXME/test saltati. Unica correzione: asserzione `member-list` in `e2e/smoke.spec.ts` (la schermata Gruppo ora mostra `board-list`).
- Volumi 26.1 tutti rispettati (verificati dal test). Non è stata ancora fatta una partita di prova guidata completa (l'utente ha giocato ~10 min, vedi sez. 7).

## 7. Feedback della prima prova dell'utente (2026-12-21) — storico (aperto solo il punto 4)

Test manuale di ~10 minuti. Riproduzione verificata con Playwright in un browser di prova.

| # | Problema | Stato |
|---|---|---|
| 1 | **Autosave troppo raro** (mensile, un solo slot): chiudendo il browser si perdeva fino a un mese senza avviso. | **Fatto** (`72d0d7d`): default ora `weekly`. Le partite già iniziate conservano la loro frequenza (è dentro il salvataggio; si cambia in Impostazioni). |
| 2 | **Gioca/Simula non scopribili.** I pulsanti esistono solo nella **Home**, riquadro "Prossime partite", e **solo nel giorno della partita** (`src/ui/screens/MatchPlanList.tsx`, condizione `m.date === snapshot?.date`); anche in Carriera. Il **Calendario** è solo un elenco; "Piano partita" è in sola lettura a livello 0 (si modifica solo il piano d'arrivo: voluto). L'utente, dopo Continua, era su un'altra schermata e non li ha trovati. | **Fatto** (`3099ba3`). Nel giorno della partita una barra in alto, su ogni schermata tranne «Partita», offre Gioca e Simula (o «Torna alla partita» se è in corso) e avvisa che Continua la simula (`src/ui/shell/MatchDayBar.tsx`). Stessi pulsanti sulla riga di oggi nel Calendario. Test: `e2e/matchdayShortcut.spec.ts`. |
| 3 | **Nessun "Riprendi"** nel menu iniziale (solo Nuova partita / Carica partita / Impostazioni): dopo la ricarica bisogna entrare in "Carica partita" e scegliere lo slot "Automatico". | **Fatto** (`54dadb3`). Con almeno un salvataggio, «Riprendi» è la prima voce del menu, già selezionata: carica quello scritto per ultimo (automatico o manuale) e mostra data di gioco e stagione. Test: `e2e/resume.spec.ts`. |
| 4 | **Discrepanza non riprodotta:** l'utente dice che, ricaricando, ha trovato **1 luglio, più soldi e la partita già fatta di nuovo da fare**. In test il caricamento ripristina correttamente lo stato dell'autosave (es. 1 agosto, cassa 555 €). Ipotesi: ha avviato una nuova partita (parte dal 1 luglio, soldi diversi per personaggio; in alto "Cassa" è del gruppo, "Soldi personali" è un altro valore) oppure ha caricato uno slot più vecchio. Nota: la prima partita nella prova cadeva il 23 agosto, quindi con autosave mensile c'era solo lo slot del 1 agosto. | **Aperta.** Chiedere all'utente cosa mostrava l'elenco di "Carica partita" (data e nome degli slot) e se ha premuto "Nuova partita". Se non si riesce a riprodurre, non inventare un bug. |

Altre note dalla prova (cassa all'avvio 500 €: coerente, sale a 555 € al 1 agosto per il report mensile).

## 8. Miglioramenti richiesti dall'utente (seconda e terza prova) — storico, concluso

> Seconda prova dell'utente (2026-12-22): ~20–30 turni di gioco. Le voci sono sue; le colonne "Puntatori" sono **ipotesi/indizi** raccolti con una ricerca veloce nel codice, **non verificati**: riproduci sempre prima (Playwright o test) e non assumere che l'ipotesi sia la causa.
> Procedi **una voce alla volta**, nell'ordine che l'utente sceglie (se non lo dice, parti da B1 e B2, che sono bug). Per le voci che toccano codice esistente: piano breve → conferma → implementazione → test → (commit solo se richiesto). Aggiorna la colonna "Stato" con l'hash del commit.

### A. Cose da controllare / verificare

| # | Richiesta dell'utente | Puntatori | Stato |
|---|---|---|---|
| A1 | **Continua deve essere bloccato se c'è una scelta (decisione) in sospeso**: se l'utente prova a premere Continua senza aver risposto, il gioco deve fermarlo e ricordargli che prima deve decidere. "Controllare che ora sia presente questa logica." | Non verificato se esiste. Cercare dove la UI/engine gestisce `Continue` (`src/core/engine.ts` `continue()`, `src/ui/store/gameStore.ts` `continueGame`, barra superiore in `src/ui/shell/`) e come sono rappresentate le decisioni in sospeso (Home: "Decisioni da prendere"; inbox con scelte). Se manca: bloccare in modo chiaro (messaggio i18n + scorciatoia alla decisione), valutare se il blocco va nell'engine (deterministico, testabile) oltre che nella UI (pulsante/scorciatoia da tastiera/gamepad). Valutare quali decisioni sono davvero bloccanti (alcune possono avere scadenza). | **Fatto** (`2706653`): Continua non avanza con decisioni, proposte, scissione o compiti in scadenza senza risposta (`src/core/pending.ts`); il pulsante diventa "Devi decidere". Nei test usa `answerPending` (`tests/helpers.ts`, `e2e/helpers.ts`): un ciclo su `continue()` che non risponde non termina. |
| A2 | **Single ma scenari/valori da coppia**: è comparso uno scenario "cena con i genitori della mia ragazza" anche con stato sentimentale **single**; forse compare anche il valore "tolleranza partner" in Profilo. Verificare e correggere. | Il modello ha `personalLife.partner: 'none' \| 'partner' \| 'married'` e `partnerSatisfaction` (`src/sim/members/types.ts:113-115`, `setup.ts:155-156`); la UI mostra `profile.partnerSatisfaction` **sempre** (`src/ui/screens/ProfileScreen.tsx:94-95`) → nascondere con `partner === 'none'`. Gli eventi sul partner devono avere una **condizione** su `partner !== 'none'` (cercare in `src/data/events/life-pressure.json`, `src/sim/events/context.ts:37`: non sembra esistere una condizione dedicata → probabilmente va aggiunto un tipo di condizione allo schema `src/data/schemas/events.ts`). Controllare anche gli effetti su `partnerSatisfaction` (`src/sim/events/effects.ts:80`) per i single, e i testi di tutti gli eventi `life-pressure`/`group-life`. | **Fatto** (`67d4465`): condizione evento `partner`, messa su `partner-sunday` e `partner-meets-curva`; «Tolleranza del partner» nascosta da single. Oggi nessuno può avere un partner, quindi i due eventi non compaiono: vedi sez. 6, «Da M7 in poi». Test: `tests/partner.test.ts`, `e2e/partner.spec.ts` |

### B. Bug

| # | Problema | Puntatori | Stato |
|---|---|---|---|
| B1 | (vedi anche **E1** ed **E2** più sotto: stessa area, da lavorare insieme) **Cassa della squadra bloccata a 0 o 21 €** dopo 20–30 turni (all'inizio 500 €, sale a 555 € al 1 agosto per il report mensile). La cassa mostrata in alto è la **cassa del gruppo del protagonista**. Capire se è un bug di economia (uscite > entrate, nessun clamp, nessuna cassa legale/entrate periodiche) o di sola visualizzazione. | `src/sim/economy/groupFinance.ts` (entrate/uscite mensili), `src/sim/group/queries.ts:~115-120` (tesoro mostrato in alto: `treasury` del gruppo), `src/sim/economy/monthlyReport.ts`, bilanciamento `src/data/balance/economy.json` e `group.json`. Riprodurre con una simulazione di più mesi (stesso approccio di `tests/longRun.test.ts`) e stampare tesoro/entrate/uscite per mese. Decidere con l'utente se la cassa può restare a 0 (e cosa succede: debiti, divieto di spesa, crisi) o se il bilanciamento va corretto. Attenzione al determinismo e a non rompere i test di bilancio. | **Fatto** (`e2d9291`): vedi nota "Sistema dei soldi" sotto E |
| B2 | **Notizie/messaggi con chiave non risolta**: nell'inbox compare `inbox.clash.result.avoided.title` / `…body` invece del testo (tipico di un evento di scontro). | Le chiavi **esistono** in `it.json`/`en.json` ma come **varianti**: `inbox.clash.result.avoided.title.v1/.v2` (idem `body`). `src/sim/clashes/consequences.ts:245-246` passa `titleKey: \`${INBOX}.result.${resolution}.title\`` **senza scegliere la variante** → la UI non trova la chiave. Verificare come gli altri sistemi risolvono le varianti (testi a template con memoria delle ultime usate, sez. 26.1; cercare l'helper di selezione variante usato da news/inbox) e applicare lo stesso a **tutti** i messaggi creati con `pushMessage` in clashes (e controllare trips/law/matchday). Aggiungere un test che, per ogni `titleKey/bodyKey` emesso, verifichi che esista in it **e** en (oggi `i18n*.test.ts` controlla solo le chiavi referenziate dai JSON di contenuto, non quelle generate dal codice). | **Fatto** (`757f749`): la variante è scelta con `resolveText` (riguardava tutti i 9 esiti). I messaggi già salvati restano rotti: David riparte da zero, nessuna migrazione. Test: `tests/textScan.test.ts` |
| B3 | **Nomi dei giocatori sbagliati** durante la partita: appaiono con caratteri strani (`$…`) nella cronaca e come "un giocatore" nel tabellino. | Probabile effetto della sostituzione anonima: `src/sim/football/chronicle.ts:131` ritorna `$t(ANONYMOUS_KEY)` quando il calciatore non è tra i "key footballers"; il `$t(...)` annidato di i18next non viene risolto in alcuni punti (cronaca, tabellino) → mostra `$t(...)` o simboli. Verificare anche l'escape/interpolazione (`escapeValue`) e dove il tabellino calcola il nome. Collegato a C4. | **Fatto** (`757f749`) per i `$…` in cronaca e notizie (vedi E3). «un giocatore» nel tabellino è il ripiego per chi non è calciatore chiave: risolto con C4 |

### C. Miglioramenti / nuove funzioni

| # | Richiesta dell'utente | Puntatori | Stato |
|---|---|---|---|
| C1 | **Mostrare in alto, accanto alla cassa, anche i soldi personali** del protagonista (oggi c'è solo la cassa; i soldi personali compaiono solo in Home come "Soldi personali"). | Barra superiore in `src/ui/shell/` (data, cassa, Continua); il valore è `personalMoney` nel protagonista (snapshot). Aggiungere chiave i18n IT/EN (es. `topbar.personalMoney`) e verificare il layout a 1280×720, con touch e controller (nessun overflow). Aggiornare gli e2e che leggono la barra. | **Fatto** (`e2d9291`): "Cassa gruppo" e "Soldi tuoi" nella barra in alto |
| C2 | **Compiti coerenti con il periodo**: a volte arrivano compiti come "porta il tamburo allo stadio" in **estate** (nessuna partita). In estate servono compiti **estivi** (preparazione materiale, tesseramenti, ritiro, volantinaggio…). | I compiti sono data-driven: `src/data/tasks/career-*.json` (44 compiti), schema `src/data/schemas/tasks.ts`. Verificare se lo schema ha condizioni di **data/mese/stagione/partita imminente** (come gli eventi: `month`, `hasNextMatch`, `matchday`…). Se no, aggiungere la condizione (modifica di schema = piano + conferma) e poi: (1) vincolare i compiti da giorno-partita (tamburo, striscioni allo stadio, trasferta) a una partita imminente/mese di campionato; (2) scrivere nuovi compiti **estivi** (luglio–agosto, e fine giugno) con testi IT+EN (agente `ultras-content`, rispetta glossario e sez. 26.1); (3) test che nessun compito "da stadio" venga assegnato fuori stagione. | **Fatto** (`efdd2b0`): i compiti da stadio e da trasferta richiedono una partita vicina (nuovo `home` su `hasNextMatch`), quelli sul dopopartita una partita recente; le consegne scadono in base al giorno della partita (`dueBeforeMatch`). 9 compiti estivi IT+EN in `career-summer.json`. I testi che davano per scontato un giorno («domenica», «sabato», «mercoledì») sono **Fatto** (`3b8d478`): riscritti in IT+EN senza nominarlo. `tests/dayNames.test.ts` elenca le sole chiavi che possono nominare un giorno, con il motivo. Test: `tests/taskSeason.test.ts` |
| C3 | **Quartiere: menu a tendina** nella creazione partita, con i quartieri della città (oggi campo di testo libero, max 40 caratteri). | `src/ui/screens/career/NewGameForm.tsx:174-175` (`hood-input`), `src/ui/screens/career/logic.ts` (form, `neighbourhood` a righe 52/66/91-106), `src/sim/career/setup.ts:49,127`. Serve un **dataset dei quartieri per città** (data-driven, p.es. `src/data/world/neighbourhoods.json` + schema zod; le città sono quelle dei club in `clubs.json`; solo nomi reali di quartieri/zone, nessuna persona; il campo è anche usato per il reclutamento, sez. 14.1) e un `<select>` accessibile con controller/spatial navigation (verificare il componente `FocusInput`/equivalente per select). Valutare: opzione "altro/non specificato", comportamento se si cambia club (cambia città → reset), validazione lato sim (valore deve appartenere alla città). Contenuto da generare con `ultras-content`. | **Fatto** (`1bba473`): quartiere scelto da una tendina. Nomi veri per 24 città grandi (`world/neighbourhoods.json`), zone generiche per le altre; per una città fuori elenco la tendina non compare. Il motore rifiuta un quartiere di un’altra città. Nomi da rivedere (CLAUDE.md sez. 30). Test: `tests/neighbourhoods.test.ts`, `e2e/neighbourhood.spec.ts` |
| C4 | **Rosa chiave da 5–6 a almeno 11 calciatori per squadra** (probabilmente mancano nomi di giocatori nella cronaca/tabellino). | `src/data/balance/football.json:52` `"keyFootballers": { "min": 5, "max": 6 }` (schema `footballBalance.ts:155`); i calciatori sono generati in M1 (`src/sim/football/…`, dataset nomi in `src/data/names/`). Portare min/max a 11–14 (undici + riserve), verificare impatto su: cronaca (assist/marcatori/cartellini), tabellino, performance di generazione (60+ club × calciatori), **migrazione dei salvataggi** esistenti (`src/save/migrations`; le partite già iniziate avranno club con 5–6 calciatori: decidere se rigenerare o accettare), test deterministici e di bilanciamento (`footballBalance`, share di marcatori/cartellini tra chiave e anonimi: `football.json`). Ha una schermata "Calciatori chiave" (`it.json` `footballers`). **Modifica ai dati di bilanciamento e potenzialmente a codice esistente → piano prima.** | **Fatto** (`086d50c`): 11–14 calciatori; marcatori, assist, cartellini, corner e rigori sempre con un nome (resta «un giocatore» solo per gli autogol). Nuovo `bookedFoulFactor` (0,12) per tenere le doppie ammonizioni come prima. Nessuna migrazione: le partite già iniziate conservano 5–6 nomi. Test: `tests/squad.test.ts` |

### D. Correzioni di tempistica / logica eventi

| # | Problema | Puntatori | Stato |
|---|---|---|---|
| D1 | **Notizia successiva a una scelta con data del giorno dopo**: quando si risponde a uno scenario, la notizia che ne segue risulta datata **il giorno seguente**; dovrebbe avere **la stessa data** della risposta. | Controllare dove vengono create le notizie degli effetti (`src/sim/events/effects.ts`, effetto `news`, e `pushNews`) e quale data usano (`world.date` al momento della decisione vs. giorno successivo se l'effetto viene accodato/ritardato e processato al giorno dopo, o se la notizia nasce da un evento "silent" in `news-templates.json` con `cooldownDays`/fase che parte il giorno seguente). Verificare l'ordine nello scheduler (`src/core/scheduler.ts`, `systemOrder.ts`). Aggiungere un test: rispondi a un evento con effetto `news` → `news[0].date === data della risposta`. | **Fatto** (`852eb43`): la notizia aveva già la data giusta, era lo scenario serale a essere datato il giorno prima. Al cambio di giorno le scelte aperte prendono la data nuova (`dateOpenChoices` in `src/core/pending.ts`). Test: `tests/choiceDates.test.ts` |

### E. Terza prova dell'utente (2026-12-23, partita avanzata a ~agosto 2027)

| # | Problema | Puntatori | Stato |
|---|---|---|---|
| E1 | **Soldi guadagnati da eventi/compiti che non arrivano nella cassa del gruppo**: p.es. i "biglietti della lotteria" danno a volte +20 €, ma la cassa non sale. | Il compito è `raffle-tickets` (`src/data/tasks/career-level0-1.json`, livello 0, effetti `treasury` +20 / +8 / +5). L'effetto `treasury` (`src/sim/events/effects.ts:92-96`) scrive su `affiliatedGroup(world)` **solo se esiste**, mentre la cassa mostrata in alto è `protagonistTreasury` → `protagonistGroupId` (`src/sim/group/queries.ts:~115-120`: "il gruppo che frequenta a livello 0"). **Ipotesi:** a livello 0 `affiliatedGroup` è `null` (non è tesserato) → l'effetto viene scartato in silenzio, mentre la barra legge un altro gruppo. Verificare le due funzioni, allineare **un solo** criterio (effetto e visualizzazione sullo stesso gruppo), e fare un audit di **tutti** gli effetti `money` (soldi personali, `effects.ts:89-91`) e `treasury` nei file `src/data/events/*.json` e `src/data/tasks/*.json`: ogni evento che parla di soldi del gruppo deve usare `treasury`, quelli personali `money`, e il testo deve dire chiaramente quale cassa cambia. Test: eseguire il compito/evento e controllare la variazione della cassa in snapshot. | **Fatto** (`e2d9291`): l’ipotesi era sbagliata, i soldi arrivavano alla scadenza del compito e venivano assorbiti dalla trasferta; ora l’esito dice quale cassa cambia |
| E2 | **Bilancio mensile sbilanciato**: a **settembre** entrano molti più soldi che negli altri mesi; poi entrate e uscite quasi si annullano (esempio inbox: "Chiusura del mese: entrate 620 €, uscite 589 €") e, con le altre spese, **la cassa non accumula mai e va sempre in perdita dopo settembre**. | Economia base di M3: `src/sim/economy/groupFinance.ts` (quote `duesPerMember` × `collection` × membri, `cardFee` × membri nel mese `cardMonth`, affitto sede, bar, `materialPerMember`, quota legale `legalFundShare`), numeri in `src/data/balance/economy.json` (`cardMonth: 8`, `cardFee: 15`, quote 2,5 €; verificare se `cardMonth` è 0-based o 1-based: il picco osservato a **settembre** suggerisce un off-by-one o che il report del mese successivo incassi la tessera di agosto). Controllare anche le **spese variabili** fuori da groupFinance (trasferte, materiale, eventi con `treasury` negativo). Riprodurre con una simulazione di 12–24 mesi (come `tests/longRun.test.ts`), stampare entrate/uscite per mese, e proporre all'utente un riequilibrio in `balance/economy.json`: tessere distribuite o spalmate, margine mensile positivo (es. +10–20% sulle quote), e **target concordato** (cassa che cresce lentamente, ma con spese di trasferta/coreografie come sink). Unisce **B1** (cassa a 0/21 €): lavorarle insieme. Mostrare anche, nella schermata Gruppo, il dettaglio entrate/uscite del mese (c'è già `finance.monthly` in `GroupScreen.tsx`). | **Fatto** (`e2d9291`): vedi nota "Sistema dei soldi" sotto |
| E3 | **Testi con `$t(...)` non risolti** (esempio dell'utente): *"Trasferta a AC Intra Milano: `$t(trips.prescriptions.residentsBan)`, `$t(trips.prescriptions.mandatoryRoute)`. Partecipanti previsti: 40."* (inbox "Prescrizioni per la trasferta"). | `src/sim/trips/plan.ts:~238-252` costruisce `measures` concatenando stringhe **`'$t(trips.prescriptions.residentsBan)'`** e le passa come parametro (`params.measures`). i18next **non** risolve il nesting `$t()` dentro il **valore** di un parametro interpolato (solo dentro la stringa di traduzione). **Causa comune probabile con B2 e B3** (`$t(ANONYMOUS_KEY)` in `chronicle.ts:131`). Soluzioni possibili (scegli UNA, coerente in tutto il codice e proponi il piano): (a) la UI risolve i parametri che sono chiavi/`$t()` prima di interpolare (helper unico nel livello `src/ui` / `src/i18n/index.ts`, ricorsivo e sicuro); (b) la sim emette parametri strutturati `{ key: '…' }` invece di stringhe `$t()`; (c) in alternativa usa le liste in un'unica chiave i18n con `{{measures}}` composte da chiavi. In ogni caso: altro caso noto: `src/sim/law/search.ts` (`place: $t(item.storage…)`) e `transport` in `trips/system.ts`; **test che scansiona tutti i messaggi/notizie/cronaca generati in una simulazione lunga e fallisce se il testo finale contiene `$t(`, `{`…`}` non sostituiti, o una chiave i18n grezza (pattern `^[a-z]+(\.[A-Za-z0-9_-]+)+$`)**, in IT e EN. | **Fatto** (`757f749`): `skipOnVariables: false` in `src/i18n/index.ts`, così i `$t()` nei parametri si risolvono. Attenzione: vale anche per i testi liberi del giocatore. Test: `tests/textScan.test.ts` |
| E4 | **`inbox.clash.result.avoided.title/body` mostrati grezzi** (di nuovo, "domenica 22 agosto 2027"). È lo stesso problema di **B2**, confermato anche con la partita avanzata di un anno. | Vedi B2: chiavi con varianti `.v1/.v2` emesse senza scegliere la variante in `src/sim/clashes/consequences.ts:245-246`. Il test sopra (E3) deve coprire anche questo. | **Fatto** (`757f749`), con B2 |

**Sistema dei soldi (2026-12-22, valori approvati dall’utente).**
- Cause trovate: margine ordinario quasi nullo, trasferte automatiche che prendevano tutta la cassa, spese legali senza tetto.
- Bilanciamento: quota 4 €, tessera 20 € spalmata (lug/ago/set/gen), affitti 150/380, quota gruppo sul mezzo 25%, fermo/arresto 150/800, tetto 25% della cassa per trasferta e spesa legale.
- Ogni movimento di cassa passa da `moveCash` (`src/sim/economy/ledger.ts`): niente sotto zero, registro in `Group.ledger`. Da M8, blocco 4: anche la cassa legale (`moveLegalFund`) e i totali di stagione (`Group.ledgerSeasons`), vedi 0.13. Effetti su soldi: `InboxMessage.money`.
- Test: `tests/economy.test.ts`. Da riprovare in gioco: club di Serie B/C, coreografie come spesa, andamento della cassa nei club ricchi.

**Articolo davanti ai nomi dei club** (visto: "il ritiro del AC Genuense"): **Fatto** (`05dd84e`). Ogni club ha il suo `article` in `clubs.json`; nei testi italiani si scrive `{club, del}`, `{club, il_cap}`… (`src/i18n/articles.ts`), valido anche per i messaggi già salvati. Uniti all’articolo anche «a», «di», «da», «su»; dove «a» indicava un luogo il testo dice «trasferta contro…» o «sul campo…». «{club}-{opponent}» (nome della partita) resta senza articolo, come «con», «contro», «per», «tra». Test: `tests/clubArticle.test.ts`

### Ordine di lavoro di allora (concluso)
**PRIORITÀ 1 — sistema dei soldi** (l'utente: "dinamica fondamentale che rompe il gioco"): **E1 + E2 + B1** insieme, e collegata **C1** (soldi personali in alto). Prima riproduci con una simulazione lunga (entrate/uscite per mese, quali effetti `treasury`/`money` arrivano davvero), presenta all'utente diagnosi e **numeri proposti** in `balance/economy.json`/`group.json` e attendi conferma, poi implementa con test. Obiettivo di gioco da concordare: cassa che cresce lentamente, spese (trasferte, coreografie, sede) come sink, nessun effetto di soldi scartato in silenzio, testo che dica quale cassa cambia (gruppo o personale).
**Poi il resto, in quest'ordine consigliato:**
2. **B2/E4 + E3 + B3** come "**testi non risolti**": scrivi **prima il test-scanner** (E3) che li fa fallire tutti, poi correggi la causa (varianti non scelte e `$t()` annidati in parametri; vedi B2, B3, E3), un caso alla volta.
3. **A1** (blocco di Continua). 4. **A2** (single/partner). 5. **D1** (data delle notizie). 6. **C4** (rosa a 11, dopo B3). 7. **C3**, **C2**.
Dopo ogni gruppo: `npx tsc --noEmit`, test pertinenti; a fine blocco suite completa + Playwright. Poi nuova prova dell'utente.
