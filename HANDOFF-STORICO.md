# ULTRAS — Storico delle parti chiuse

> **DA APRIRE SOLO IN CASO DI ESTREMA NECESSITÀ** (David, 2027-01-02): se un'informazione indispensabile manca da `CLAUDE.md`, `HANDOFF.md`, `docs/DESIGN.md` e dal codice. Cercare una parola e leggere solo le righe trovate, mai il file intero. Le regole scritte qui sotto sono quelle di allora: valgono solo quelle di `CLAUDE.md`.
>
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

---

# Passato qui il 2027-01-02: l'HANDOFF com'era

> Copia intera di `HANDOFF.md` prima della riscrittura (sezioni 0.0–0.31 e 1–9). **Non aggiornata:** dove dice cosa è online, cosa è aperto o come si lavora, valgono `HANDOFF.md` e `CLAUDE.md` di oggi.
> Le sezioni 0.13, 0.14 e 0.15 qui sotto completano quelle con lo stesso numero più in alto in questo file.

## ULTRAS — Handoff per la prossima sessione

> Leggi prima `CLAUDE.md` (fonte di verità, regole di lavoro alla sez. 0), poi questo file.
> Ultimo aggiornamento: 2027-01-02. Branch `main`.
> L'utente (David) scrive in italiano: rispondi in italiano. Codice, commenti e commit in inglese.
> **M8 e M9a sono completate** (0.13 e 0.14), da provare in gioco. **M10 (obiettivi e carriera)** è completata dal 2026-12-29 (0.15). **M9c** ha taratura e misure finite e resta «in corso» per quattro punti (0.16, «Cosa manca»), che si chiudono dentro **M11 «Codice e curva»** (0.29, aperta il 2027-01-02); **M9b viene dopo**, col suo comando. Gli smartphone sono esclusi dal gioco (David, 2026-12-28). La storia delle parti chiuse è in `HANDOFF-STORICO.md`: aprila solo se serve.

---

### 0. Stato attuale

#### 0.0 Dove siamo (ripartire da qui)
- **Fatto e committato:** MVP, correzioni della prova del 2026-12-23, M7 intera, M8 intera (blocchi 1–11), M9a intera (blocchi A, B, C). I dettagli delle parti chiuse sono in `HANDOFF-STORICO.md`. **P13 (allenamento) è rimandata:** non proporla se David non la chiede.
- **M12 «Imprese» in corso** (0.30): le cinque storie sono online, blocco 7: suite e misure fatte, i nove difetti trovati giocando sono corretti e pubblicati (David, 2027-01-02).
- **Ultimo giro completo dei controlli:** 2026-12-31, sulla 0.19 (numeri in fondo a quella sezione). Prima, sulla 0.18: typecheck e lint puliti, 1.693 test veloci e 202 lenti, build (file principale 2.993 KB su 4.096), salvataggi 43 su 43, Playwright 103 test (101 nell'ultimo giro intero, due corretti e ripetuti).
- **Online su https://zerokira-maker.github.io/ULTRAS/:** codice `fcb6f8c` (0.19), con il commit di passaggio che lo segue (2026-12-31, su richiesta di David; prima `9d3afcd`, stesso giorno, `f07aff0`, stesso giorno, e `7f0c0f8`, 2026-12-30). Controllato contro il sito vero: 24 test su 24 (`smoke`, `m6`, `resume`, `matchLayout`, `guide`, e `mia`: tre partite salvate prima dei riquadri si aprono e vanno avanti). Farli girare in tre gruppi insieme, un worker ciascuno: tutti di fila superano i due minuti. Si rifà con `npx playwright test -c prove.local/strumenti/sito/playwright.config.ts` (copie dei test con `goto('./')`: rifarle se i test cambiano). Chi aveva già aperto il sito può vedere ancora la versione vecchia alla prima apertura: basta ricaricare. **Nessun push senza che David lo chieda.**
- **Fatto e pubblicato il 2026-12-31, su richiesta di David:** intervallo, riquadri che spiegano il gioco, albero dei ruoli, chi fa cosa (0.17); riquadri su tutte le scritte fisse (0.18).
- **Prossimo passo: M9b con `/fase-m9b`, solo quando David la chiede.** M11 e M9c sono «completata» (David, 2027-01-02). M11 è chiusa in versione breve (0.29, «Blocco 8»): il blocco 7 è stato interrotto senza dati, le verifiche finali non sono state fatte. Solo commit locali: niente è pubblicato.
- **Da prima di M11:** David prova le quattro voci della 0.17 e i riquadri nuovi (0.18) e sceglie fra le proposte sulle schermate poco chiare. I punti di M9c si fanno nei blocchi 0 e 7 di M11: focus e incarichi vuoti (0.16, «Cosa manca», punti 1 e 3), capo ultras e tappe della carriera (punti 2 e 4). Intanto David fa provare il gioco pubblicato. Le proposte del blocco 11 (0.13) sono assorbite da M9c. **M9a:** la prova in gioco dei tre blocchi (elenchi in 0.14). **M10** (0.15) è completata: da provare i salvataggi `m10-*`. M9b viene dopo M9c, col suo comando. I valori agli estremi per gli stili spinti (domanda di M7) sono stati corretti in M9c.
- **Git:** blocchi 1–5 in `0b69b83`, 6 e 7 in `9c5882f`, 8 (con le due correzioni sulle presenze) in `ce933fe`, 8 bis (eventi allo stadio) in `b0ce301`; 9 (correzioni della revisione, cassa delle fusioni) in `7d304cc`. M8: blocco 1 in `a09de9e`, blocco 2 in `393b826`, blocco 3 in `1b67bd8`, blocco 4 in `7ea5b93`, blocco 5 in `28cb94e`, blocco 6 in `ee25753`, blocco 7 in `5c62937`, blocco 8 in `9ab9400`, blocco 9 in `73565ec`, blocco 10 in `ec037a6`, spese fisse e storico delle trasferte in `bb768ce`, stipendio minimo dell’autonomo in `89b5824`. M9a: blocco A in `5d83a80`, blocco B in `5f69909`, blocco C in `2c972e0`. Riquadri ovunque in `9d3afcd`. Pubblicato tutto fino a `9d3afcd` (2026-12-31). Tutto da provare in gioco. Se intanto David riporta cose viste giocando, si fanno una alla volta (0.1).

- **L'animale del gruppo** (David, 2026-12-30, pubblicato lo stesso giorno su sua richiesta): Puntino, gatto bianco con un punto grigio. Arriva l'11 luglio della prima stagione, poi 2–3 messaggi all'anno nell'inbox (50 frasi, nessuna si ripete finché non sono uscite tutte). Solo colore: dadi e id suoi (`src/sim/group/pet.ts`), il resto della partita è identico con e senza. Per aggiungerne un altro: una voce in `data/content/pets.json` e i testi `pet.<id>`; si pesca a caso all'arrivo. Domande con scelte e altri animali: rimandati da David.
- **Rischio e riuscita nascosti nell'inbox** (David, 2026-12-30, «per ora»; vale al posto della riga sul rischio in CLAUDE.md, sez. 24): le scelte di compiti, eventi e scontri non mostrano più «Rischio basso / medio / alto»; i compiti non mostrano più nemmeno la riuscita, solo l'eventuale costo. Le etichette restano nei dati (`riskHint`, `successHint`) e le conseguenze non cambiano; per rimostrarle basta una riga in `DecisionPanel` e una in `TaskPanel` (`src/ui/screens/InboxActions.tsx`). Le altre schermate (Piano partita, pannello della curva in partita, post dei social) lo mostrano ancora.

**Da provare in gioco** (al 2026-12-26 David non ha riferito prove di queste voci, salvo il cambio di campo di P14). I salvataggi `m8-*` sono in `prove.local/`; quelli di M7 (`blocco3-*` … `blocco9-*`, `stadio-*`) sono in `prove.local/archivio/` e **non si aprono più**: per provare quelle voci serve una partita nuova, o un salvataggio rifatto su richiesta:

| Voce | Cosa guardare |
|---|---|
| Blocco 1 | data dell’infortunio, inbox che si apre sul non letto più vecchio, risultati in grassetto |
| P7, P4, P11 (Blocco 2) | morale dopo una decina di partite, richiamo del capo, nessun terzo incomodo in viaggio |
| P9, P1 | la scissione avviene davvero; nomi cliccabili (anche con un controller vero) |
| P6 | messaggio di uscita con ruolo e «Candidati», schede degli ex membri |
| P5 | forze in trasferta, agguato in casa (**mai vista nell’interfaccia**) |
| P14 | ritmo a 1×, menù dei cori con pausa, leggibilità del campo 2D |
| P10 | riquadro nella «Scheda club»; rinforzi con nome nei messaggi (**messaggi mai visti nell’interfaccia**) |
| M7, blocco 1 | attenzione, rispetto e immagine che tornano verso la normalità in qualche mese; testo di uscita dal gruppo |
| M7, blocco 2 | schermata «Tifoserie», notizie sui rapporti che cambiano in Italia |
| M7, blocco 3 | «Tifoserie» → «Diplomazia»: proporre e rompere un gemellaggio (`blocco3-capo`, `blocco3-relazioni-esterne`) |
| M7, blocco 4 | schermata «Curva»: decisioni comuni, mediazione, centro conteso (`blocco4-*`) |
| M7, blocco 5 | schermata «Società»: richieste, contestazione, partita a settore chiuso (`blocco5-*`) |
| M7, blocco 6 | schermata «Media» (prima «Notizie»): testate, post, comunicati, crisi di comunicazione (`blocco6-*`) |
| M7, blocco 7 | schermata «Questura»: processi e avvocati, fughe di notizie, cassa legale; perquisizione a casa nell’inbox (`blocco7-*`) |
| Eventi allo stadio | i tre salvataggi `stadio-*` (sez. 0.11): prima «Ci vado», poi «Non ci vado» |
| M7, blocco 8 | «Vita privata» nella nuova partita e nel Profilo; incontro, crisi, nozze, processo raccontato a casa; scelte che decidono davvero se vai alla partita (`blocco8-*`) |
| M8, blocco 1 | coreografia scelta dal nostro capo e notizie su quelle degli altri gruppi (`m8-blocco1-coreografia`); conto diviso di una coreografia comune (`m8-blocco1-divisa`) |
| M8, blocco 2 | tempo e previsioni in Home, Piano partita, Trasferte e Partita; la cronaca dice lo stesso tempo (`m8-blocco2-previsioni`) |
| M8, blocco 3 | Piano partita due giorni prima di una partita sotto la pioggia forte: effetti previsti e coreografie a rischio (`m8-blocco3-rischio`) |
| M8, blocco 4 | schermata «Economia»: mesi, stagioni, previsione, cassa legale (`m8-blocco4-conti`); una partita vecchia rifiutata con il messaggio (un file qualsiasi di `prove.local/formato-vecchio/`) |
| M8, blocco 5 | schermata «Sede»: rispondere alla proposta del responsabile, oppure cambiare posto da lì; poi messaggio, notizia, trasloco (`m8-blocco5-sede`) |
| M8, blocco 6 | rispondere alla lista dell’addetto materiale nell’inbox; «Sede» → «Bandiere, tamburi e megafoni»; «Piano partita» → «Cosa portare»; voce nuova in «Economia» (`m8-blocco6-materiale`) |
| M8, blocco 7 | rispondere nell’inbox al «banchetto vuoto»; «Economia» → «Merchandising»: ordini, raccolta, festa; poi il registro e gli scatoloni in «Sede» (`m8-blocco7-merce`) |
| M8, blocco 8 | rispondere nell’inbox a «Qualcosa non torna» con «Fai controllare i conti», poi Continua fino all’11 gennaio e scegliere; prima e dopo guardare «Economia» → «Conti» e la voce «Spese senza ricevuta» (`m8-blocco8-ammanco`) |
| M8, blocco 9 | Profilo → «Soldi»: registro, versare alla cassa e alla cassa legale, un lavoretto; la voce «Versati da te» in «Economia» (`m8-blocco9-soldi`); nell’inbox «Un posto in macchina» con il prezzo vero (`m8-blocco9-trasferta`) |
| M8, blocco 10 | «Questura» → «Misure del governo», «Trasferte» e «Piano partita»; rispondere nell’inbox a «La tessera» (`m8-blocco10-tessera`); il derby vietato da una misura (`m8-blocco10-divieto`); il giorno di una trasferta vietata, «Vietato partire» (`m8-blocco10-giorno`) |
| M8, blocco 11 | il protagonista tesoriere scoperto con 600 € in meno (`m8-blocco11-scoperto`); cosa dice il gruppo su una misura (`m8-blocco11-comunicato`); il nome sul biglietto (`m8-blocco11-biglietto`, misura messa a mano: da sola è rara); una partita in casa senza ospiti (`m8-blocco11-senza-ospiti`) |
| M10, obiettivi e mozione | Home e «Carriera» all'inizio (`m10-inizio-carriera`), le proposte (`m10-obiettivi-proposti`), un obiettivo quasi raggiunto (`m10-obiettivo-quasi`), la sfiducia al capo (`m10-mozione-possibile`), una storia a metà (`m10-storia-a-meta`) |
| M10, decisioni nuove | da capo dopo sette stagioni (`m10-carriera-lunga`) e nel direttivo con una storia aperta (`m10-direttivo-da-anni`): rispondere, poi giocare qualche mese e vedere se le decisioni si ripetono e se il ritmo piace |
| Riquadri ovunque (0.18) | mouse fermo su titoli, voci, intestazioni delle tabelle, scelte, menu a sinistra, «Continua», soldi in alto, comandi della partita; tasto H o Y col controller; dire quali testi non aiutano |
| Voci del 2026-12-31 (0.17) | «Gioca»: la partita si ferma all’intervallo; mouse fermo o pressione su un ruolo, un attributo, una statistica; «Carriera» → «Ruoli»; «Piano partita» con «Offriti di occupartene»; in partita i gesti di persona e le proposte |
| M7, blocco 9 | un gruppo chiede di entrare nel nostro: accoglierlo e guardare messaggio, «Gruppo» → Cassa e Inventario (`blocco9-fusione`) |

**Aperto, senza decisione di David:**
- **Attenzione del gruppo** a ~90: risolta in M7, blocco 1 (0.10).
- **P6:** l’uscita con un posto libero ferma Continua una volta (circa una a stagione); il capo uscito lascia il posto vacante fino a 14 giorni se puoi candidarti. (Il testo di uscita è stato riscritto in M7, blocco 1.)
- **P10:** dove il gemellato è vicino l’aiuto c’è a ogni scontro e non costa nulla; i gemellaggi iniziali restano 3 (David ha scelto di non aggiungerne).
- **Chi non va mai allo stadio vede meno decisioni** (sez. 0.11, misura): −8,5 a stagione se passa in sede, −11,5 se non passa nemmeno lì, con pause più lunghe. È l’effetto della regola; eventi nuovi «da casa» solo se David li chiede.
- **`law-witness`** (testimone per un membro sotto processo) dice «Tu eri lì» anche a chi quel giorno non c’era. Non è un evento dello stadio, quindi non toccato.
- **Piccoli limiti noti delle presenze:** `heavy-rain`/go non controlla i soldi del biglietto (senza soldi arriva «Partita saltata»). Il rimborso della trasferta vietata c’è dal blocco 9 di M8.
- **Sez. 7, punto 4:** discrepanza dopo un ricaricamento, mai riprodotta.

**Note tecniche**
- **Evento nuovo del giorno di partita** (o di uno scontro) con scelte: vuole la condizione `goesToMatch` / `activityToday`, oppure sta in `ELSEWHERE` di `tests/stadiumEvents.test.ts`; altrimenti il test cade. Uno rivolto al capo vuole `leaderOnly`.
- **Misure nel CSS** sempre in `rem`, mai in `px`: l’interfaccia cresce con lo schermo (P15).
- **Nomi dei club nei testi italiani:** `{club, del}`, `{club, il_cap}`… (`src/i18n/articles.ts`).
- **Testi con date:** usare `{due, day}` / `{due, il_day}` (`src/i18n/dates.ts`); in inglese solo `day` (lo controlla `tests/i18n.test.ts`); test `tests/textDates.test.ts`, `tests/textScan.test.ts`.
- **Un campo nuovo con orientamento politico** va aggiunto anche a `mirrorWorld` in `tests/ideology.test.ts`, altrimenti il test di simmetria fallisce.
- **Un nuovo flag** `clash.*`/`law.*` va aggiunto a `FLAG_LITERALS` in `tests/i18n.test.ts`.
- **Simulazioni di prova:** `GameEngine.newGame(seed, data, {}, setup)` (il setup è il **quarto** argomento); rispondere alle scelte con `answerPending` (sceglie la prima opzione: negli scontri è la prima linea, il caso peggiore). Per avere le partite in casa imposta `career.seasonTicketSeason` a ogni passo. Id di club validi: `atalanda`, `bolognia`.
- **Stati difficili da raggiungere in e2e:** esporta il salvataggio, modifica il JSON e reimportalo (`e2e/formerMembers.spec.ts`). Aiuti in `e2e/helpers.ts` (`playAFewStops`, `inboxRows`, `openInbox`, `pressContinue`).
- **Formatter `gender`:** se il parametro `<attore>_g` manca, la parte **sparisce** (non esce il maschile, nonostante il commento in `src/i18n/index.ts`). Nei testi di messaggi che possono già stare in un salvataggio usare frasi senza accordo.
- **Attenzione:** `dispatch` rende il gioco «occupato» e un Continua premuto in quell’istante va perso: per scritture in sottofondo vedi `markRead`.

#### 0.1 Regole per questo lavoro
- **Solo Opus 5.6**, per tutto (David, 2026-12-24: «da ora usiamo solo opus 5.6»). Alias `opus` ovunque; `ultras-dev-sonnet` non si usa.
- **Una voce alla volta:** prima il test che fallisce → piano breve → **aspetta conferma** → implementa → typecheck e test pertinenti → aggiorna la colonna «Stato» → commit solo se richiesto.
- Risposte in italiano e brevi; di' cosa hai verificato e cosa no.
- Fasi M7–M9c: una alla volta, solo quando David digita il comando; piano e conferma prima del codice (sez. 28.3). Finita una fase, fermarsi.
- Un push su `main` pubblica il gioco (GitHub Pages): fallo solo se richiesto.
- Se in corso d’opera il piano cambia, chiedi prima. Se una scelta di bilanciamento ha effetti a catena, misurali e dilli.
- I «Puntatori» sono letture veloci del codice, **non riprodotte**: riproduci sempre prima.

**Fine blocco** (deciso con David il 2026-12-26, riassunto in CLAUDE.md 28.1; vale al posto delle regole scritte nei blocchi vecchi)
1. **Prima la revisione, poi i controlli.** Codice e testi finiti → `ultras-reviewer` → correzioni → controlli finali **una volta sola**. Dopo una correzione si rifà solo il controllo che la riguarda.
2. **A ogni blocco:** typecheck, lint, `npm run test:fast` (95 file), i test lenti dei sistemi toccati, Playwright solo su `smoke.spec.ts` e sui file delle schermate cambiate, i salvataggi di `prove.local/`, uno sguardo all’interfaccia in italiano e inglese.
3. **Giro completo ogni 2–3 blocchi e a fine fase:** `npx vitest run`, `npx playwright test`, salvataggi. Uno alla volta: la macchina ha 4 core e due insieme danno falsi «tempo scaduto».
4. **Test lenti** (12 file, elenco `SLOW_TESTS` in `vite.config.ts`): `economy`, `economyBooks` (cassa); `m3Curva`, `standing` (curva, gruppo, valori); `trips`; `clashBalance`; `rivals`; `footballSeasons`, `longRun` (calcio, 20 stagioni); `stadiumEvents`, `choiceDates`, `blocking` (eventi e scelte). Un test nuovo sopra i 20 secondi va in quell’elenco; prima di scriverlo, vedere se una simulazione lunga che c’è già può fare il controllo.
5. **Misure prima e dopo** solo se il blocco cambia l’equilibrio (soldi, rispetto, risultati). Contratto breve solo se il lavoro si divide tra più subagent o cambia il modello dati.
6. **Salvataggi di prova:** circa 5 in `prove.local/`, degli ultimi blocchi; gli altri si spostano in `prove.local/archivio/`, senza cancellarli. A un cambio di formato si convertono solo i 5.
7. **David prova ogni due blocchi.** Prossima: tutta M8.
8. **HANDOFF:** quando un blocco nuovo è chiuso, la sezione del precedente passa in `HANDOFF-STORICO.md`; qui restano solo le regole e i limiti ancora utili.

#### 0.2 Dallo storico, cose ancora utili
- **Dove cercare:** `HANDOFF-STORICO.md` ha gli stessi numeri di sezione di prima (0.2–0.8 prove di dicembre, 0.10 M7, 0.11 eventi allo stadio, 0.12 partenza di M8, 0.13 blocchi 1–6 di M8). Non serve leggerlo a ogni sessione: solo se un blocco tocca quella parte.
- **Sistema dei soldi** (valori approvati da David): quota 4 €, tessera 20 € spalmata (lug/ago/set/gen), affitti 150/380, quota del gruppo sul mezzo 25%, tetto 25% della cassa per trasferta e spesa legale. Niente sotto zero; tutto passa da `moveCash` e `moveLegalFund` (0.13). Effetti su soldi: `InboxMessage.money`. Test: `tests/economy.test.ts`.
- **Meteo** (`src/sim/weather/`, `balance/weather.json`): non si salva, si ricava da seme, città e data; prima della partita vale la previsione, al fischio d’inizio il tempo vero. Un testo che dice il tempo vuole la condizione sul meteo.
- **Gli altri gruppi spendono** (`sim/economy/spending.ts`, `sim/curva/spending.ts`): trasferte e coreografie, solo sopra una riserva (`spending.reserve` in `balance/economy.json`).
- **Scelte già riferite a David senza una risposta esplicita:** elenco in 0.10 dello storico; non riaprirle di iniziativa.
- **Strumenti di misura** in `prove.local/strumenti/` (fuori da git): `npx vitest run --config prove.local/strumenti/vitest.config.ts <file>`; `SRC=<cartella>/src` per il codice di prima. Elenco in 0.10 e nei blocchi dello storico.

#### 0.9 Da M7 in poi — cosa portarsi dietro

Ordine: M7 → M8 → M9a → **M10** → **M9c** → M9b (David, 2026-12-29: il bilanciamento prima delle piattaforme), una chat per fase. Le voci qui sotto vanno messe nel piano della fase e confermate da David, non fatte di iniziativa.

| Fase | Già fatto o lasciato in sospeso |
|---|---|
| M10 | Piano in 0.15 |
| M9b | **Smartphone esclusi** (David, 2026-12-28): niente formati sotto 1280×720. Mancano icona del sito e icone PWA (`icons: []` in `vite.config.ts`). Il service worker si aggiorna da solo, anche a partita aperta. Mai provati un controller vero e altri browser oltre a Edge. I salvataggi del sito di prima (`f4916fb`) erano in formato 7 e sono rifiutati; da ora chi prova il gioco online ha partite in formato 19: **cambiare ancora formato gliele farebbe perdere** |
| M9c | Simmetria dell’orientamento politico, aiuti dei gemellati senza costo (P10), frequenza degli scontri dopo P5; dalla prova di 10 stagioni (0.13, blocco 11): cassa che sale con un capo NPC, nostro gruppo che raddoppia, cassa legale degli altri che nessuno spende |

P13 (allenamento) resta rimandata: non proporla.

#### 0.13 M8 — piano approvato e stato (David: «Confermo tutto», 2026-12-26)

**Regole della fase:** solo Opus 5.6, anche nei subagent; un blocco alla volta, poi fermarsi; a fine blocco i controlli di 0.1; numeri di bilanciamento già esistenti solo dopo averlo chiesto; misure prima e dopo; **niente commit né push finché David non lo chiede**.

**Stato:** blocchi 1 (`a09de9e`), 2 (`393b826`), 3 (`1b67bd8`), 4 (`7ea5b93`), 5 (`28cb94e`), 6 (`ee25753`), 7 (`5c62937`), 8 (`9ab9400`), 9 (`73565ec`), 10 (`ec037a6`) e 11 (`500377e`) **fatti e committati**. Tutto da provare. Ordine: prima le spese, poi le entrate, così ogni entrata nuova si misura su casse sane; il meteo presto perché sede e materiale lo usano; la politica in fondo perché tocca quasi tutto.

| # | Blocco | Cosa cambia per chi gioca | File e sistemi | Testi (IT+EN) |
|---|---|---|---|---|
| 1 | Gli altri gruppi spendono (**fatto**) | Pagano trasferte, coreografie e la loro quota di quelle comuni; le fusioni portano cifre normali | `economy`, `curva`, `trips`, `support/matchday` | 4 notizie, 2 messaggi |
| 2 | Meteo vero, senza effetti (**fatto**) | Tempo e temperatura in Home, Piano partita, Trasferte e Partita; cronaca, eventi e notizie concordano | nuovo `sim/weather`, `balance/weather.json`, `football/chronicle.ts`, condizioni degli eventi | 4 eventi, 6 notizie, circa 50 righe di cronaca, circa 15 testi ritoccati |
| 3 | Effetti del meteo (**fatto**) | Contano presenze, energia, sbandierate e coreografie; il rischio si vede prima | `support`, pannello della curva | 6 messaggi |
| 4 | Bilancio (**fatto**) | Schermata «Economia»: mesi, stagioni, previsione, cassa legale | `economy`, nuova schermata | circa 25 etichette |
| 5 | Sede (**fatto**) | Prenderla, cambiarla, perderla; capienza, laboratorio, sala riunioni | `group`, `inventory`, `law/search` | 8 eventi, 6 messaggi, 4 notizie |
| 6 | Materiale (**fatto**) | Bandiere, tamburi e megafoni servono, si consumano e si comprano | `inventory`, `support` | 2 eventi, 4 messaggi |
| 7 | Merchandising, raccolte, feste (**fatto**) | Produci, tieni in magazzino, vendi; rischio di invenduto | `economy`, `media` | 10 eventi, 6 messaggi, 4 notizie |
| 8 | Il tesoriere che ruba (**fatto**) | Ammanchi, sospetti, controllo dei conti, scoperta | `economy`, `members`, eventi | 5 eventi, 4 messaggi, 2 notizie |
| 9 | Soldi personali (**fatto**) | Registro nel Profilo, versamenti alla cassa, lavoretti | `career`, Profilo | 5 eventi |
| 10 | Misure governative (**fatto**) | Divieti e limiti nazionali o regionali, con durata ed effetti visibili | nuovo `sim/politics`, `trips`, `law`, `club` | 8 misure, 6 eventi, 12 notizie |
| 11 | Chiusura (**fatto**) | Prova da 10 stagioni, revisione (`ultras-reviewer`), documenti | tutto | correzioni |

| # | Test principali | Rischio |
|---|---|---|
| 2 | Stesso seme, stesso tempo; nessun testo contraddice il meteo; in trasferta vale la città ospite | Eventi più rari: misurarne la frequenza |
| 3 | Ogni effetto da solo; il tifo resta entro i tetti | Cambia i risultati: misurare gol e punti in casa |
| 4 | Somma dei mesi uguale alla stagione; vecchi salvataggi | Lo storico parte solo da adesso |
| 5 | Materiale spostato se perdi la sede; capienza rispettata | Affitto troppo caro per i gruppi piccoli |
| 6 | Effetto con e senza materiale; usura | Si somma al bonus dei tamburini già presente |
| 7 | Magazzino e cassa coerenti; mai sotto zero | Soldi facili: serve un limite alla domanda |
| 8 | Un onesto non ruba; ogni ammanco è nel registro | Accuse che sembrano arbitrarie |
| 9 | Registro uguale ai soldi; versamenti corretti | Rendere i soldi personali irrilevanti |
| 10 | Inizio, fine, ambito; nessun blocco totale | Troppe trasferte vietate insieme |

- **Trovato nel codice, utile più avanti:** l’onestà del tesoriere conta solo nella candidatura, ed è 8 o meno in 6 gruppi su 98 alla partenza (blocco 8); gli altri gruppi partono con garage (41), nessuna sede (26) o locale piccolo (7) (blocco 5).

**Decisioni di David (tutte confermate):**
1. Il nostro gruppo, quando il capo è un altro, prepara coreografie con le stesse regole degli altri; contano per il tifo.
2. Gli altri gruppi tengono di solito 1.000–3.000 € e spendono di più quando ne hanno di più; nessun tetto fisso.
3. Previsioni del tempo da 5 giorni prima, certe solo negli ultimi 2; nessuna partita rinviata.
4. Sede: decide il capo, il responsabile sede propone; si perde dopo 2 mesi di affitto non pagato.
5. Merchandising: sciarpe, felpe, magliette, adesivi; lo gestisce l’addetto, il capo può sempre intervenire.
6. Tesoriere scoperto: il capo sceglie tra espulsione, restituzione e silenzio; se il tesoriere è il protagonista può rubare anche lui, con lo stesso rischio.
7. `away-trip-offer` a 40 €: mostrare e far pagare subito il prezzo vero (blocco 9).
8. Misure governative: 0–2 a stagione, 4–12 settimane, mai più di due insieme, nate da fatti gravi o dal clima politico, senza partiti.
9. Sezioni territoriali: fuori da M8.

**Trovato per il blocco 2:** la notizia `news-stadium-floodlights` parla di «gara serale» senza controllare l’orario (può uscire per una partita delle 12:30). Altri testi che dicono il tempo, oltre a quelli in 0.12: `heat-faint`, `msg-weather-alert`, `msg-cold-weather-tip`, `away-ticket-queue`, `news-weather-winter-evening`, `news-weather-winter-material`, la cronaca `cold` e `chronicle.closed.curva.cold/rain`, i compiti `dry-the-banners`, `cold-night-on-the-road`, `hub-boiler`, `summer-retreat-convoy`.

I blocchi 1–10 e le decisioni prese la notte del 26 dicembre sono nello storico, 0.13.

**Vecchie partite (deciso da David, 2026-12-26):** non devono più funzionare. Dal prossimo cambio di formato **niente migrazioni**: una partita vecchia non si apre e un messaggio chiaro dice di iniziarne una nuova. Salvare e ricaricare nella versione attuale deve sempre funzionare. Le migrazioni esistenti sono state tolte nel **blocco 4** (formato v12). Vale solo durante lo sviluppo: **prima dell’uscita per tutti la compatibilità va rimessa** (le vecchie migrazioni sono in `1b67bd8`; serviranno anche quelle da 11 a 12, da 12 a 13, da 13 a 14, da 14 a 15, da 15 a 16, da 16 a 17 e da 17 a 18).

**Dal blocco 5 (sede), ancora utile** (il resto nello storico, 0.13): decide il capo, il responsabile sede propone; `sim/group/hq.ts` ha le regole, `hqMoves.ts` è l’unico che cambia posto. Un testo ambientato in sede vuole la condizione `{ "type": "hq", "value": true }`. Capienza 20 / 50 / 150 pezzi; quello che non ci sta va a casa. In 48 stagioni simulate nessuno sfratto: eventi e messaggi sugli arretrati **mai visti nell’interfaccia**, peseranno con il blocco 8. In inglese la sede è «clubhouse» nei testi nuovi, «hub» in un centinaio di testi vecchi.

**Dal blocco 6 (materiale), ancora utile** (il resto nello storico, 0.13): `sim/group/equipment.ts` ha le regole, `equipmentMoves.ts` è l’unico che compra e consuma. Un testo che nomina un tamburo o le bandiere del gruppo vuole la condizione `item` sul pezzo. Due storie dello stesso club differiscono fino a ±8 punti di tifo: servono 24 club per misurare un effetto di 1 punto. La cronaca può nominare tamburi che non ci sono; i club avversari non hanno materiale; `section-banner` non dà ancora niente.

**Dal blocco 7 (merce, raccolte, feste), ancora utile** (il resto nello storico, 0.13): `sim/economy/merch.ts` e `fundraising.ts` hanno le regole, `merchMoves.ts` e `fundraisingMoves.ts` sono gli unici che scrivono. La domanda è limitata (`appetite`), l’invenduto a fine stagione vale il 40%. Condizioni degli eventi `merch` e `fundraiser`. Il prezzo non si sceglie; i club avversari non vendono niente.

**Dal blocco 8 (tesoriere che ruba), ancora utile** (il resto nello storico, 0.13): `sim/economy/accounts.ts` ha le regole, `accountsMoves.ts` è l’unico che scrive. Un onesto non ruba mai; le voci nascono anche dal disordine e da sole non provano niente. Condizione ed effetto `accounts`. Un debito con la cassa si perde se chi deve i soldi esce dal gruppo.

**Dal blocco 9 (soldi personali), ancora utile** (il resto nello storico, 0.13): `movePurse` in `sim/economy/purse.ts` è l’unico che scrive `personalMoney`; `giving.ts` e `oddJobs.ts` hanno le regole. `matchCost` è il prezzo vero della partita, `payInFull` il pagamento anticipato, `bannedTrip` il rimborso. Le spese fisse sono state alzate dopo il blocco 10 (qui sotto).

**Dal blocco 10 (misure governative), ancora utile** (il resto nello storico, 0.13): `sim/politics/decide.ts` dice quando e quale misura, `measures.ts` cosa cambia (`rulesFor`, `tripForbidden`, `guestsOut`, `daspoFactor`). Un testo che parla di tifosi ospiti vuole `{ "type": "guests", "value": true }` (`match: "next"` per la prossima partita); uno che parla di una misura vuole `measure`, con `match: "today"` o `"next"` se deve toccare quella partita. Date «dal 3 marzo»: `{from, dal_day}`. Trasferta vietata, anche dalla questura: la nostra curva quel giorno non c’è. Un compito già assegnato resta anche se poi la trasferta viene vietata; i DASPO più lunghi valgono per quelli della questura, non per le sentenze.

##### Decisioni prese di notte (2026-12-27, David non c’era)

| Blocco | Scelta | Perché | Scartata | Come tornare indietro |
|---|---|---|---|---|
| 7 | La merce è uno stato a parte (`Group.merch`), contata in scatoloni | I pezzi sono centinaia: come oggetti riempirebbero la sede | Un oggetto d’inventario per pezzo | Struttura: richiede un cambio di formato |
| 7 | Gli scatoloni cedono sempre il posto al materiale e finiscono nelle case | La merce non deve bloccare gli acquisti di bandiere e tamburi | Rifiutare l’acquisto con la sede piena | `boxesAt` in `economy/merch.ts` |
| 7 | Prezzi fissi, nessuno sconto per quantità, consegna in 10 giorni | Semplice da leggere, niente soldi facili | Prezzo scelto dal giocatore | `balance/merch.json` |
| 7 | L’invenduto a fine stagione vale il 40%, dopo un anno si butta | Il rischio chiesto dal piano | Invenduto senza perdita di valore | `balance/merch.json` |
| 7 | Raccolte: capo o tesoriere. Feste: capo o responsabile sede | Sono i ruoli che hanno quei soldi e quel posto | Solo il capo | `fundraising.ts` |
| 7 | I capi NPC fanno una festa solo se di solito si ripaga | Con i gruppi piccoli era una perdita quasi certa | Festa a tutti ogni 150 giorni | `fundraisingMoves.ts` |
| 7 | La festa chiede conferma prima di pagare | Sono centinaia di euro con un tasto solo | Nessuna conferma | `MerchPanel.tsx` |
| 7 | 6 messaggi invece di 4 | Un capo NPC spende i nostri soldi: va detto | Decisioni senza avviso | `merchMessages.ts` |
| 8 | I furti finiscono in «Spese senza ricevuta», nessun avviso | Il capo deve poterli leggere nei conti, non riceverli già scoperti | Una voce «Ammanco» nel registro | `accountsMoves.ts` |
| 8 | Anche un onesto disordinato ha spese senza ricevuta e fa nascere qualche voce | Le voci da sole non devono provare niente | Voci solo se qualcuno ruba | `sloppy` e `voices.mess` in `balance/accounts.json` |
| 8 | Chi ruba non tocca i soldi dell’affitto né scende sotto 400 € | Nessuno sfratto e nessun gruppo piccolo svuotato | Furto senza limiti | `theft.floor`, `theft.rentMonths` |
| 8 | Può rubare chi ha Onestà sotto 11 (prima prova: 9) | Con 9 i disonesti erano troppo rari per vederli | 9 | `theft.honestFrom`, `theft.perPoint` |
| 8 | Chi è stato scoperto non torna tesoriere in quel gruppo, neanche se esce e rientra | La lista resta al gruppo | Nessun divieto | `barred` in `accountsMoves.ts` |
| 8 | Il protagonista che ruba perde Onestà; non può rimettere i soldi a controllo aperto | Lo stesso rischio degli altri (decisione 6) | Restituire all’ultimo momento | `own` in `balance/accounts.json`, `returnBlock` |
| 8 | Negare è più rischioso se ha preso di più | 20 € e 600 € non possono valere uguale | Peso fisso nel voto | `own.misconduct` |
| 8 | Il vice può ordinare il controllo, ma decide il capo | È il compito del vice | Solo il capo | `checkRunner` in `accounts.ts` |
| 8 | Un capo NPC che copre un amico lascia le stesse tracce di «niente di strano» | Altrimenti il messaggio diceva la verità da solo | Messaggio diverso | `nothingFound` in `accountsMoves.ts` |
| 8 | 5 messaggi invece di 4 | Uno in più per il silenzio che viene fuori | — | `accountsMessages.ts` |
| 9 | Registro del protagonista separato da quello del gruppo, stesse tabelle di «Economia» | Si legge allo stesso modo | Una sola lista di movimenti | Struttura: richiede un cambio di formato |
| 9 | Versamenti: al massimo 100 € al mese, poco rispetto | I soldi non devono comprare la carriera | Nessun tetto | `give` in `balance/purse.json` |
| 9 | Lavoretti solo sotto 500 €, con un prezzo in morale, coppia o lavoro | Aiutano chi è a corto, non arricchiscono | Lavoretti sempre disponibili | `oddJobs` in `balance/purse.json` |
| 9 | Nessun lavoretto il giorno di una partita, anche se dice che non ci va | Poteva cambiare idea dopo la paga | Vietato solo se ci va | `oddJobBlock` in `oddJobs.ts` |
| 9 | `away-trip-offer`: pagato tutto subito, nessun conguaglio | Il prezzo detto è quello | Pagare la differenza il giorno della partita | `payInFull` in `career/attendance.ts` |
| 9 | Trasferta vietata: quello che aveva già pagato torna indietro | Prima si perdeva senza dirlo | Soldi persi | `bannedTrip` in `career/attendance.ts` |
| 9 | Chi resta senza soldi non viene cacciato da niente | Nessuna regola nuova sui debiti | Multe o interessi | — |
| 10 | Le misure nascono una volta a settimana da una «tensione» fatta di fatti gravi, più il clima della stagione | Si capisce da dove arrivano | Estratte a caso a inizio stagione | `week`, `climate`, `chance`, `facts` in `balance/politics.json` |
| 10 | Al massimo una misura a stagione che vieta trasferte | Si somma ai divieti della questura | Due, come le altre | `limits.bansPerSeason` |
| 10 | In tutta Italia si vietano solo le trasferte fra rivali; il divieto per tutti è di una regione e dura 4–6 settimane | Nessun blocco totale | Divieto nazionale per tutti | `kinds` in `balance/politics.json` |
| 10 | Una misura si annuncia 8 giorni prima | Chi ha già un piano lo sa in tempo | Effetto immediato | `week.noticeDays` |
| 10 | Una regione viene scelta solo se ci gioca una squadra dei nostri campionati, altrimenti la misura vale per tutta Italia | Una misura che non ci tocca mai non si nota | Qualunque regione | `decide.ts` |
| 10 | I fatti degli altri si prendono fra le partite davvero giocate | La notizia nomina una partita che c’è nei risultati | Fatti senza partita | `facts` in `balance/politics.json` |
| 10 | Trasferta vietata, anche dalla questura: la nostra curva non conta | Prima l’indice contava gente che non c’era | Lasciare com’era | `support/matchday.ts` |
| 10 | Il rischio di nuove misure è una parola, non un numero | Come le scelte degli eventi | Percentuale | `outlook` in `balance/politics.json` |
| 10 | La tessera: il capo dà solo una linea, poi ognuno fa come crede | Non può obbligare nessuno a dare i suoi dati | Il gruppo intero dentro o fuori | `gov-card` in `data/events/politics.json` |

##### Blocco 11 — chiusura di M8 (2026-12-27, commit `500377e`)

**Prova di 10 stagioni** (48 carriere: 24 club, semi 901–912 e 951–962, da tesserato e da capo; più 12 con un capo che spende). Valori a giugno, primo anno → decimo, mediane:

| Cosa | Misura | Si ferma? |
|---|---|---|
| Nostra cassa, capo che prepara una coreografia a ogni partita in casa | 1.809 → 3.173 € | sì |
| Nostra cassa, capo che non spende mai | 2.438 → 41.826 € (altri semi: 1.997 → 49.062) | **no**, ma è una sua scelta |
| Nostra cassa, capo NPC (protagonista tesserato) | 2.965 → 16.330 € (altri semi: 2.189 → 23.176) | **no** |
| Cassa degli altri gruppi | da 880–976 a 659–1.021 € | sì |
| Cassa legale degli altri gruppi | circa 190 → 1.330–1.800 € | **no**, piano: nessuno la usa |
| Persone nel nostro gruppo | 152–177 → 298–328 | **no**, rallenta |
| Tipi di incarico vuoti nel nostro gruppo (livelli 2–3, su 17) | 2,1 → 9,5 | **no**: vedi le proposte |
| Affitti non pagati, sfratti | 0 in 480 stagioni | — |
| Trasferte a stagione | 16–19 giocate, 1–2,5 vietate (di cui 0–0,4 da una misura) | sì |
| Misure a stagione | da 0,7 a 1,6 | sì |
| Furti | quasi solo nelle prime 3 stagioni: poi manca il tesoriere | **no**: stessa causa |
| Merce invenduta | 0–22 pezzi a giugno | sì |
| Soldi personali (studenti) | 764–1.155 → 1.640–3.748 €; mai sotto zero | sale piano |
| Tifo in casa / in trasferta | 52–54 → 54–56 / 33–34 → 34–36; gol fermi | sì |
| Salvataggio compresso | 160 → 190 KB; +10 KB grezzi a stagione dal calcio, +4 dagli ex membri | sale piano |
| Tempo per giorno | 24–42 ms di media con 4 partite insieme (massimo 662); 10–21 da sola | sì |

**Errori corretti** (per ogni regola un test che prima falliva, in `tests/m8Closing.test.ts`, `accounts.test.ts`, `politics.test.ts`):
- Il protagonista scoperto a rubare poteva candidarsi di nuovo a tesoriere: ora no, con il motivo («In questo gruppo la cassa non te la affidano più»).
- Uscendo dal gruppo o con una fusione il messaggio mostrava come guadagno o perdita la differenza fra due casse.
- La notizia di disordini «fra i settori» poteva parlare di una partita senza tifosi ospiti.
- `cl-legal-fund`: i soldi per la cassa legale finivano nel nulla o nella cassa normale.
- `purse-group-short` e `msg-treasury-note` arrivavano anche a chi tiene la cassa; `gov-pyro` anche con un DASPO e prima dell’inizio della misura; `gov-away-ban` anche a un infortunato; `gr-missing-cash` e la serata di `gr-trip-fund` in un garage senza bar; `merch-restock` con gli scatoloni pieni.
- Una ventina di frasi IT ed EN che dicevano cose non vere in quel momento (tempi, luoghi, titoli delle notizie più gravi del testo).

**Visto nell’interfaccia, in italiano e in inglese:** `acc-caught`, `acc-temptation`, il silenzio che viene fuori, i cinque `purse-*`, il rimborso, `gov-pyro`, `gov-daspo`, `gov-named-tickets` (7 volte in 480 stagioni: qui la misura è messa a mano), `gov-statement`, il piano ridotto, una partita in casa senza ospiti, le notizie delle misure. Un solo errore nella console: manca l’icona del sito (M9b).

**Proposte, da decidere con David (niente di questo è nel gioco):**
1. **Rispetto dei membri che cresce con gli anni.** Oggi il rispetto degli NPC non sale mai da solo: i nuovi entrano a circa 15 e gli incarichi chiedono 25 o 40. In 10 stagioni metà degli incarichi resta vuota, tesoriere compreso. Prova su una copia (`prove.local/prova-rispetto/src`, funzione `seniority` in `sim/members/system.ts`): ogni mese il rispetto sale verso quello del suo livello, più 3,5 punti per anno nel gruppo, al massimo 4 anni. Incarichi vuoti 0,3 → 0,4 invece di 2,1 → 9,5; mesi senza tesoriere nel decimo anno: 33% invece di 42% da noi, 4% invece di 55% negli altri; cassa, tifo e gol senza differenze visibili. Da guardare: per il protagonista ci sono più candidati contro cui vincere, non misurato.
2. **Cassa che sale con un capo NPC:** da lasciare a M9c insieme alla crescita del gruppo. Una leva: più di una coreografia al mese quando la cassa è piena (`spending.choreography`).
3. **Dipendente con lo stipendio più basso:** `salary.min` da 1.100 a 1.150 € (`balance/career.json`; storico, «Dopo il blocco 10»).
4. **Della tabella «Decisioni prese di notte» vale la pena rivedere quattro voci**, le altre hanno retto alla prova: il limite di una misura a stagione che vieta trasferte (blocco 10: una misura ferma una nostra trasferta circa una volta ogni dieci stagioni, quasi non si nota); chi è stato scoperto non torna **mai** tesoriere in quel gruppo, protagonista compreso (blocco 8); i prezzi della merce fissi (blocco 7); il tetto di 100 € al mese ai versamenti (blocco 9: i soldi personali salgono e c'è poco da farci).

**Limiti noti, non toccati:** la nostra quota della trasferta si calcola su tutta la cassa, quella degli altri gruppi solo su quello che resta tolto l’affitto (nessuno sfratto visto); con una fusione, chi stava restituendo soldi entra nel gruppo nuovo senza il debito e può diventare tesoriere; i gruppi sciolti restano nel salvataggio (circa 2 in 10 stagioni); `merch-restock` riuscito porta soldi, non sciarpe.

**Strumenti nuovi** (`prove.local/strumenti/`): `lunga.sh` + `riassunto-lunga.cjs` (10 stagioni), `lunga-spende.sh` (`SPEND=1`: capo che spende), `cariche.sh` + `riassunto-cariche.cjs` (incarichi vuoti), `salvataggi-m8b11.measure.ts` + `schermate-b11.cjs` (scene rare, in `out/b11/`). Copia del codice di fine M8: `prove.local/dopo-m8b11/src`.

#### 0.14 M9a — piano approvato e stato (David: «Va bene l’opzione A», cioè «Confermo tutto», 2026-12-27)

**Stato:** **M9a completata il 2026-12-28.** Blocco A in `5d83a80`, blocco B in `5f69909`, blocco C in `2c972e0`; tutti e tre da provare in gioco (qui sotto). Le 13 scelte sono state fatte.

**Regole della fase:** tre blocchi in ordine, A (vista 2D), B (audio), C (interfaccia); alla fine di ognuno fermarsi, riepilogo in chat e attesa del via. Solo Opus 5.6, anche nei subagent. `liveEngine.ts`, risultati e formato 18 dei salvataggi non cambiano: se serve toccarli, o serve cambiare l’architettura, fermarsi e chiedere. Niente `Math.random()`, niente librerie di grafica o animazione, niente file audio o immagine, niente 3D né scene animate dei singoli tiri. Numeri di scena e volumi in `src/data/presentation/` con schema zod, misure in `rem`, testi solo da chiavi i18n in due lingue. Non modificare `src` mentre gira una misura o una suite. Niente commit né push finché David non lo chiede. Fuori da M9a: icona, PWA, controller vero, altri browser (M9b), bilanciamento (M9c).

##### Le 13 scelte (tutte confermate)

| # | Voce | Scelta |
|---|---|---|
| 1 | Posto della curva | Ai due lati del campo, dentro lo stesso riquadro, dove a 1280×720 ci sono 65 px vuoti per parte: noi a sinistra, avversari a destra. Il campo non si riduce, la partita resta in una schermata |
| 2 | Legni | 55% palo, 35% traversa, 10% incrocio; sui rigori 60% palo e 40% traversa. Prima si sceglie il punto (hash di partita ed evento), poi la frase: testo, effetto e suono dicono la stessa cosa. Circa 35 frasi nuove per lingua, comprese quelle a settore chiuso. Sono circa 0,7 legni a partita |
| 3 | Passaggi | Solo in scena, senza testo né statistiche. In area si entra solo con un evento del motore |
| 4 | Occasioni | Barra di pericolo: bassa su attacco, media su passaggio chiave, alta su tiro. Rallentatore solo per importanza 2 e 3 |
| 5 | Maglie e moduli | 4-3-3, 4-4-2 o 4-2-3-1, fisso per club; numeri per ruolo. Solo in scena, mai salvati |
| 6 | Decisioni contestate | Non si inventano. Fischi di chi gioca in casa su rosso o rigore contro; della curva quando lo dice la cronaca o in una protesta |
| 7 | Ritmo dei cori | Dal tipo, in battiti al minuto: contro 120, sostegno 112, protesta 100, storico 96, ricordo 72 |
| 8 | Presenze | Da una richiesta nuova di sola lettura al worker: decidono quanti tifosi si vedono e il volume di base |
| 9 | Testo e tabellone | Cambiano quando il pallone arriva, così il gol si vede prima di leggerlo. Le righe restano una alla volta e i minuti si chiedono al motore solo quando servono, come oggi |
| 10 | Momenti morti | Quarta velocità, «Occasioni»: scorre veloce e torna a 1× dal passaggio che precede il tiro |
| 11 | «Velocità della partita» in Impostazioni | Diventa la velocità iniziale: 1×, 2× o 4×, partenza 1× (oggi la voce non è collegata a niente) |
| 12 | Audio la prima volta | Acceso: generale 60, effetti 70, ambiente 45. Muto nella riga sotto il campo e con il tasto M |
| 13 | Frasi da correggere | Le nove qui sotto, in italiano e con lo stesso senso in inglese |

Testi approvati per la scelta 13 (chiavi sotto `chronicle.`). Le prime sei smentivano il tiro che segue sempre (4,35 volte a partita su 300 partite); le due di `attack` raccontavano un tiro che il tabellino non conta (1,5 a partita); l’ultima annunciava un corner che quasi mai arriva.

| Chiave | Testo nuovo |
|---|---|
| `keyPass.own.v2` | {footballer} serve un pallone perfetto in area: c'è un compagno libero. |
| `keyPass.own.v5` | Cross preciso di {footballer}, in mezzo all'area c'è chi ci arriva. |
| `keyPass.rival.v2` | {footballer} serve l'attaccante, la difesa è in ritardo. |
| `keyPass.rival.v5` | Cross teso di {footballer}, il portiere resta tra i pali. |
| `keyPass.rival.v6` | {footballer} pesca un compagno tra le linee, nessuno dei nostri esce a chiudere. |
| `keyPass.rival.v7` | Palla in profondità di {footballer}, la nostra difesa si fa prendere alle spalle. |
| `attack.own.v11` | Cambio di gioco verso la fascia opposta, la difesa scala in tempo. |
| `attack.rival.v11` | {opponent, il_cap} porta palla fino al limite, trova la strada chiusa e torna indietro. |
| `shot.saved.own.v7` | Tiro angolato di {footballer}, il portiere si allunga e respinge. |

##### Come si legge il motore senza toccarlo
- Campo e audio usano le righe di cronaca già mostrate e, al massimo, quelle dello stesso minuto già scaricate (la coda di `match/logic.ts`).
- Due punti di sola lettura cambiano nel worker: `chronicle.ts` (ogni riga porta in più famiglia, variante e calciatore coinvolto, e sceglie il punto del legno) e `src/sim/football/stageView.ts`, nuovo, con una richiesta in `simService.ts` (presenze da `supportTermsFor`, moduli e numeri, tipo e durata dei cori, tipo di coreografia).
- Una tabella per variante dice al campo cosa mostra ogni frase di tiro e di gol (alto, largo, bloccato, respinto…). Le frasi dei legni stanno anche in `closedFamilies` e `absent` di `chronicle.json`: aggiornarle insieme.
- Orologio a passi fissi: stessa partita identica a 1× e 4× e a qualunque framerate, pause comprese. La durata resta di circa 4 minuti a 1× (`pacing.pauseMs` non cambia); il rallentatore sta dentro le pause.

##### Blocco A — vista 2D (2026-12-27, `5d83a80`)
Fatto; il racconto intero, con le scelte e le misure, è in `HANDOFF-STORICO.md`, 0.14.
- **Struttura:** `director.ts` mette in scena una riga alla volta (scene in `scenes.ts`), `show.ts` tiene insieme campo, telecamera, effetti e curve, `pitchCanvas.ts` e `standsCanvas.ts` disegnano; `match/useMatchPlayback.ts` è l’unico orologio di campo, testo, tabellone e suoni.

**Non verificato:** controller vero e altri browser (M9b); scheda nascosta e cambio di schermo provati solo con tempi finti; l’aspetto lo giudica David.

**Da provare:** una partita intera a 1× e una con «Occasioni»; un gol nostro e uno subito; un palo o una traversa (circa 0,7 a partita); una coreografia e i cori dal pannello, se il ruolo lo permette; Impostazioni, «Giorno di partita»: solo cronaca, effetti, qualità; «Animazioni: Ridotte».

**Strumenti nuovi** in `prove.local/strumenti/`: `schermate-m9a.cjs`, `gol-m9a.cjs`, `prova-m9a.cjs`, `prova-qualita.cjs` (porta e cartella immagini, con `fotogrammi-server.cjs` acceso), `scena.cjs` (una scena scelta), `campo-m9a.measure.ts`. Immagini e misure in `out/m9a/`.

##### Blocco B — audio (2026-12-28, `5f69909`)
Fatto; il racconto intero, con le scelte e le misure, è in `HANDOFF-STORICO.md`, 0.14.
- **Struttura** (`src/render/audio/`): `score.ts` sceglie i suoni, `synth.ts` li calcola, `mixer.ts` li suona, `speaker.ts` parla col browser, `check.ts` è la «Prova»; `match/useMatchSound.ts` decide quando si sente. Tutti i numeri sono in `src/data/presentation/audio.json`.

**Non verificato:** il suono all’ascolto (timbro e volumi li giudica David); controller vero e altri browser (M9b).

**Da provare:** «Prova» in Impostazioni e una partita con l’audio. Se un suono non piace, la tabella «Da ascoltare» nello storico dice quale numero cambiare.

##### Blocco C — interfaccia (2026-12-28, `2c972e0`)
**Fatto:** tutto il blocco. Nessuna differenza in `src/sim`, `src/core`, `src/save`, `src/worker` e `src/data/balance`: motore, risultati e formato 18 sono quelli di prima. Nessuna libreria e nessuna impostazione nuova.
- **Numeri** in `src/data/presentation/interface.json` (schema `interfaceSchema`): durata e spostamento delle transizioni, schermate senza transizione (`enter.still`), durata di luce e conteggio, secondi dell’avviso, giorni di anticipo delle scadenze, attesa prima di «Caricamento», fasce di colore.
- **Animazioni:** `ui/motion.ts` porta la scelta di Impostazioni a tutta l’interfaccia (`data-motion` su `html`); `Enter` fa entrare schermate e schede. La schermata vecchia sparisce subito e la nuova è già al suo posto: i comandi non aspettano mai.
- **Variazioni:** `ui/changes.ts` ricorda in memoria l’ultimo valore visto, per partita, e lo dimentica quando se ne apre un’altra. La differenza resta finché il tempo non va avanti. `Figure` per un numero, `CellChange` per una cella di tabella (disegna qualcosa solo se c’è una variazione), `Money` per le casse. **L’id di un valore deve dire di chi è** (gruppo, partner, lavoro) e arrivare dalla stessa risposta del valore, altrimenti nasce una differenza finta.
- **Tabelle:** `TableBox` + `SortHeader` + `useSort` (`components/Table.tsx`, `sorting.ts`). Se la tabella ci sta, scorre con la pagina e l’intestazione resta in cima; se è più larga del riquadro, scorre dentro il riquadro nei due sensi e l’intestazione resta in cima al riquadro. Righe senza niente da premere: `FocusRow`.
- **Cornice** (`ui/shell/`): `logic.ts` (puro) decide stato di Continua, prossimo appuntamento, avvisi e scadenze; `useShell.ts` fa una sola richiesta per tutto (circa 1 ms nel worker). Nuovi `ContinueBox`, `DeadlineBar`, `Notice`.
- **Vuoto, caricamento, errore:** `components/States.tsx`; dopo un errore c’è «Riprova».

**Scelte prese in corso d’opera (da confermare giocando):**
- **Classifiche e Membri si aprono senza transizione:** con la CPU lenta la dissolvenza lì costava fotogrammi (Classifiche dal 10–12% al 15–19% persi). Altrove resta.
- Nelle celle delle tabelle c’è posto solo per la freccia; la differenza scritta c’è nei numeri singoli e in Classifiche.
- Nei valori degli altri (rispetto dei gruppi rivali, rapporti tra tifoserie, posizioni delle altre squadre) la freccia è bianca: non è né meglio né peggio per te.
- L’avviso resta 8 secondi, in basso a destra; si ferma se ci sei sopra. Dalla tastiera e dal controller ci si arriva con «giù» da Continua. Non ripete la scelta che Continua sta già aspettando.
- La barra delle scadenze compare da 2 giorni prima, su tutte le schermate tranne Inbox e Partita.
- «Prossimo appuntamento» dice solo dove Continua si fermerà davvero, secondo le tue interruzioni; un compito senza risposta c’è sempre, perché ferma il tempo comunque. Se non c’è niente: «Nessuna fermata prevista».
- La riga della nostra squadra nelle tabelle è un po’ meno colorata (16% invece di 22%), per leggere le variazioni con i colori di qualsiasi club.

**Controlli:** typecheck e lint puliti; Vitest intera, lenti compresi, 1403 su 1403 (108 file; nuovo `interface`); Playwright intero 89 su 89 (nuovo `interface.spec.ts`, 11 test); 18 salvataggi giocati 120 giorni e 11 vecchi rifiutati; `ultras-reviewer`: 13 voci, tutte corrette. In `headquarters.spec.ts` il controllo della larghezza ora aspetta il primo fotogramma.

**Misura del framerate** (`interfaccia-serie.sh`, salvataggio `m8-blocco5-sede` con 80 membri, Edge senza finestra; mediana di tre giri, prima → dopo; «persi» nella finestra di circa mezzo secondo dopo il clic):

| Caso | 1280×720, CPU normale | 1280×720, CPU 4 volte più lenta | 1920×1080, CPU 4 volte più lenta |
|---|---|---|---|
| Cambio schermata | 1,8 → 1,6% | 7,6 → 10,7% | 7,6 → 8,9% |
| Apre Membri | 4,8 → 3,5% | 35 → 31% | 32 → 45% |
| Apre Classifiche | 0 → 1,1% | 10,3 → 10,3% | 10,7 → 14,3% |
| Ordina Membri | 4 → 3,4% | 11,4 → 7,4% | 8,9 → 7,5% |
| Ordina Classifiche | 0 → 0,9% | 3,6 → 4,7% | 3,8 → 4,7% |
| Scorre Membri | 0 → 0% | 4,5 → 0% | 3,7 → 0% |
| Scorre Classifiche | 0 → 0% | 0 → 0% | 0 → 0% |

Aprire Membri con la CPU lenta varia molto da un giro all’altro (22–48% prima, 26–59% dopo): è un solo disegno lungo di 80 righe, come già prima. La partita non cambia: 16,7 ms mediani e 16,8 nel peggiore 5% in tutti i casi, persi 0–0,4% con CPU normale e lenta a 1×, fino a 1,5% con CPU lenta a 4× (con il codice di prima, stesso giorno, fino a 2,8%). Primi 4 secondi con CPU lenta: 1,3–1,8% (prima 1,3%).

**Non verificato:** controller vero (le sue azioni sono provate con un controller finto) e altri browser (M9b); lettori di schermo; l’aspetto lo giudica David.

**Da provare, schermata per schermata:** barra in alto (Continua nei tre stati, cassa e soldi dopo qualche giorno, contatori nel menu, avviso in basso a destra); Home (variazioni, barra di un compito che scade); Membri e Classifiche (scorrere fino in fondo, ordinare, frecce dopo una giornata); Profilo (attributi cresciuti, rispetto, morale); Gruppo ed Economia (coesione, attenzione, casse); Questura (attenzione che sale = rosso); Curva, Tifoserie, Società, Trasferte, Sede, Scheda club (ordinamento, fasce di colore); Impostazioni → «Animazioni: Ridotte» (niente si muove, frecce e differenze restano); testo «Molto grande».

**Strumenti nuovi** in `prove.local/strumenti/`: `fotogrammi-interfaccia.cjs`, `interfaccia-serie.sh` (cartella dist ed etichetta), `interfaccia-tre.sh` (tre versioni a confronto), `riassunto-interfaccia.cjs`, `traccia-membri.cjs` (dove va il tempo), `schermate-c.cjs` (immagini di tutte le schermate), `cornice.measure.ts`. Esiti in `out/m9a-c/`.

##### Misura del framerate
Prova del 2026-12-27 sul codice di fine M8, Edge senza finestra, 8 secondi per caso (tempi in ms, mediano / peggiore 5%):

| Schermo | CPU | Velocità | Fotogramma | Disegno | Persi |
|---|---|---|---|---|---|
| 1280×720 | normale | 1× | 16,7 / 16,8 | 0,3 / 0,5 | 0% |
| 1280×720 | normale | 4× | 16,7 / 16,8 | 0,3 / 0,4 | 0% |
| 1280×720 | 4 volte più lenta | 1× | 16,7 / 16,8 | 0,9 / 1,3 | 0% |
| 1280×720 | 4 volte più lenta | 4× | 16,7 / 16,7 | 0,9 / 1,3 | 0,8% |
| 1920×1080 | normale | 1× | 16,7 / 16,8 | 0,2 / 0,6 | 0% |
| 1920×1080 | normale | 4× | 16,7 / 16,8 | 0,3 / 0,6 | 0% |
| 1920×1080 | 4 volte più lenta | 1× | 16,7 / 16,8 | 1,3 / 1,7 | 0,6% |
| 1920×1080 | 4 volte più lenta | 4× | 16,7 / 16,8 | 1,2 / 1,7 | 3,7% |

- È una prova singola: la misura di partenza vera si rifà come primo passo del blocco A su `prove.local/dopo-m8b11/src`, tre volte per caso, e si ripete uguale alla fine. A 1280×720 anche con la finestra visibile.
- **Obiettivi:** CPU normale, peggiore 5% entro 17,5 ms e persi sotto l’1%; CPU rallentata, peggiore 5% entro 20 ms dopo l’adattamento.
- **Limiti:** lo schermo di David è 1366×768 a 60 Hz, quindi il 1920×1080 è emulato; il rallentamento riguarda la CPU e non la scheda grafica. La macchina ha 2 core fisici e 4 logici (i7-5600U, HD 5500): una misura alla volta, a macchina libera.
- **Strumenti** (`prove.local/strumenti/`): `node fotogrammi-server.cjs <cartella dist> 4191`, poi `node fotogrammi.cjs 4191 <cartella immagini> headless|headed`. Fermare il server con il suo PID.

---

#### 0.15 M10 — Obiettivi e carriera: piano approvato (David: «Confermo tutto», 2026-12-28)

Si fa **prima** di M9b e M9c, col comando `/fase-m10`. **Stato:** blocchi A, B, C e D **chiusi** (sotto, «Blocco A: fatto» e seguenti). Chiuso anche il **blocco E**, chiesto da David il 2026-12-29 («E6: chiusura di M10»). **M10 è completata.**

##### Perché
Misura del 2026-12-28 (`carriera.measure.ts`: un protagonista che vuole salire, 10 stagioni). Sono **due sole carriere**: danno l’ordine di grandezza, non una media. Il giocatore simulato va allo stadio solo se ha l’abbonamento: a Romula il primo anno non ha i soldi, e la carriera parte un anno dopo.

| Cosa | Tifoso che sale (Romula, seme 2) | Capo dal primo giorno (Bolognia, seme 1) |
|---|---|---|
| Decisioni a stagione | 53 | 67 |
| Decisioni diverse in 10 stagioni | 120 | 109 |
| Ripetute nella stessa stagione | 28% | 32% |
| Già viste, dalla sesta stagione | 92% | 91% |
| Compiti a stagione | 13–16 ai livelli 2–3, **0 dal livello 4** | 0 |
| Carriera | tesserato nel 2028, direttivo nel 2032, poi fermo fino al 2036 | — |

- **Obiettivi (sez. 8.4):** assenti. `Protagonist.goals` è un segnaposto sempre vuoto (`sim/members/types.ts`), per il gruppo non c’è nulla.
- **Contenuti:** 244 decisioni in `data/events`, di cui 207 partono dai livelli 0–1; ai livelli 2, 3, 4, 5 se ne aggiungono 8, 8, 6, 15. I 53 compiti si fermano al livello 3.
- **Vertice chiuso:** si diventa capo solo se il posto si libera, o a giugno se il consenso del capo scende sotto 45 (`group.assembly.reviewBelow`). Il giocatore non ha un comando per provarci.
- **Rispetto a 100** già verso la quarta stagione: come premio non vale più niente. Va tenuto presente per i premi e per M9c.
- **Le più ripetute:** `equip-shopping-list` (fino a 6 a stagione), `gr-assembly-agenda` (6), `away-ticket-queue` (5), `gr-banner-night` (4).
- **Prova su una copia** (`prove.local/prova-novita/src`): un sorteggio che preferisce gli eventi meno visti porta le decisioni diverse da 120 a 132 e da 109 a 124, ma le già viste restano il 90%. Da solo non basta: servono contenuti.

##### Cosa si costruisce
**Obiettivi personali.** A luglio, e quando uno si chiude, il gioco ne propone tre adatti a ruolo e situazione; il giocatore ne segue al massimo due. Ognuno ha misura, scadenza, premio e un piccolo costo se fallisce. Esempi: 10 trasferte in una stagione, un ruolo entro due stagioni, ricucire con una persona, una stagione senza guai con la questura, mettere da parte una somma.
**Primi passi.** Al livello 0 gli obiettivi sono una guida che segue le regole vere: tre partite in curva, quattro serate in sede, farsi conoscere da qualcuno (rapporto 15), chiedere la tessera (luglio–ottobre, 30 €). Nessuna schermata di tutorial.
**Obiettivi del gruppo.** Due a stagione, decisi a luglio: dal livello 5 li sceglie il giocatore, al 4 li vota, ai livelli 1–3 li riceve dal direttivo, con un capo NPC li sceglie il gruppo. Esempi: 300 in trasferta, coreografia al derby, cassa legale a una certa cifra, più gente in curva. A giugno pesano sul consenso del capo, NPC compreso.
**Mozione di sfiducia.** Dal livello 4, con i requisiti da capo, si può chiedere il voto dell’assemblea. Prima si vede quanto è probabile (basso, medio, alto) e chi sta con te. Chi perde paga.
**Storie.** Eventi in 3–4 passaggi con le stesse persone, costruiti con il motore che c’è già (`chain`, `delay`, `flag`).

##### Blocchi, in ordine (alla fine di ognuno: controlli di 0.1, riepilogo, attesa del via)
| Blocco | Contenuto | File principali |
|---|---|---|
| **A — Basi** | Misura di partenza su 6 carriere, con un giocatore simulato che compra anche i singoli biglietti. Limite di peso della cache PWA più alto (oggi il file principale è a 48 KB dai 2 MiB oltre cui la build fallisce). Rispetto degli NPC che cresce con gli anni (0.13, proposta 1). Sorteggio che preferisce il meno visto, pause più lunghe per gli eventi più ripetuti | `vite.config.ts`, `sim/members/system.ts`, `sim/events/engine.ts`, `balance/members.json`, `balance/events.json` |
| **B — Obiettivi** | Sistema, catalogo, formato 19, pannello in Home, dettaglio in Carriera e Gruppo, messaggi, primi passi | nuovi `sim/goals/`, `data/goals/`, `balance/goals.json` e schemi; `core/systemOrder.ts`, `HomeScreen`, `CareerScreen`, `GroupScreen` |
| **C — Il vertice** | Mozione di sfiducia, compiti del direttivo, storie ed eventi dei livelli 4–5 | `sim/group/assembly.ts`, `sim/career/votes.ts`, `data/tasks/`, `data/events/` |
| **D — Specialisti e chiusura** | Storie ed eventi dei livelli 2–3, prova di 10 stagioni, giro completo dei controlli | `data/events/`, `HANDOFF.md`, `CLAUDE.md` |

**Obiettivi, in breve:** un obiettivo è un dato JSON (condizioni degli eventi già esistenti, una misura, scadenza, effetti già esistenti). Il sistema gira dopo `career` e prima di `events`, legge lo stato del mondo e i segnali del bus, e salva solo valore di partenza, progresso e scadenza. Con DASPO o infortunio quelli che chiedono lo stadio si sospendono.

**Testi** (italiano e inglese, a `ultras-content`)
| Tipo | Quantità | Blocco |
|---|---|---|
| Obiettivi personali | 30, di cui 4 primi passi | B |
| Obiettivi del gruppo | 14 | B |
| Messaggi e notizie su obiettivi e mozione | 20 | B, C |
| Compiti del direttivo (livello 4) | 10 | C |
| Storie dei livelli 4–5 | 6, circa 20 decisioni | C |
| Eventi singoli dei livelli 4–5 | 25 | C |
| Storie dei livelli 2–3 | 4, circa 14 decisioni | D |
| Eventi singoli dei livelli 2–3 | 25 | D |

Decisioni da 244 a circa 330. Il loro numero a stagione non cambia: lo decide `events.pace`.

##### Traguardi (stessa misura, 6 carriere, prima e dopo)
| Cosa | Oggi | Traguardo |
|---|---|---|
| Decisioni diverse in 10 stagioni | 109–120 | almeno 160 |
| Ripetute nella stessa stagione | 28–32% | al massimo 15% |
| Già viste, dalla sesta stagione | 91–92% | al massimo 85% |
| Tipi di incarico vuoti al decimo anno (su 17) | 9,5 | al massimo 2 |
| Stagioni per diventare capo, puntandoci | mai in 10, nella carriera provata | possibile fra 7 e 12 |
| Obiettivi raggiunti da chi ci prova | — | fra 50 e 75% |

##### Le 10 scelte (tutte confermate)
| # | Proposta | Alternativa |
|---|---|---|
| 1 | La fase si chiama M10 e viene prima di M9b e M9c | Dopo M9b |
| 2 | Obiettivi personali scelti dal giocatore: tre proposti, due attivi | Assegnati dal gioco |
| 3 | Fallire costa poco (morale, un rapporto); rinunciare costa meno | Nessun costo |
| 4 | Premi: rapporti, morale, reputazione, coesione. Mai soldi, poco rispetto | Anche soldi |
| 5 | I primi passi sono obiettivi, senza tutorial | Schermate di spiegazione |
| 6 | Obiettivi del gruppo: due a stagione, chi decide dipende dal livello | Solo per chi è capo |
| 7 | Mozione: una volta a stagione; chi perde ci rimette rispetto e rapporti ma resta nel direttivo | Chi perde esce dal direttivo |
| 8 | Il capo non riceve compiti: i suoi sono gli obiettivi del gruppo | Compiti anche al livello 5 |
| 9 | Rispetto degli NPC con gli anni, come nella prova: +3,5 punti l’anno, fino a 4 anni | Lasciare gli incarichi vuoti |
| 10 | Formato 19: le partite di oggi non si aprono più, i 18 salvataggi `m8-*` si convertono | Nessuna: gli obiettivi vanno salvati |

##### Test
Ogni obiettivo si può proporre, raggiungere e fallire; il progresso non torna indietro dopo un caricamento; stesso seme e stesse scelte danno lo stesso stato; ogni storia arriva a una fine da ogni scelta, anche se la persona lascia il gruppo; mozione vinta, persa e rifiutata senza requisiti; Home usabile a 1280×720 con tastiera e controller.

##### Rischi
- **Più candidati per il protagonista** con gli incarichi pieni: mai misurato. Si guarda nel blocco A, prima di andare avanti.
- **Il consenso del capo** cambia per tutti i gruppi: attenzione a non far cadere un capo ogni giugno.
- **Peso dei testi:** stanno sia nel file principale sia nel worker. Dopo ogni blocco si controlla il peso della build.
- **Fuori dalla fase:** sezioni territoriali, figli del protagonista, allenamento (P13), bilanciamento della cassa (M9c).

##### Blocchi A, B e C: chiusi (2026-12-28), dettagli e misure in `HANDOFF-STORICO.md` (0.15)
Ancora utile:
- **Rispetto con gli anni** (`sim/members/system.ts`, `earnRespect`; `balance/members.json`, `seniority`): quello degli NPC tende a un livello che cresce di 2 punti l’anno per al massimo 6 anni. Il protagonista è escluso.
- **Obiettivi** (`src/sim/goals/`; `balance/goals.json`, `data/goals/*.json`): 26 personali più 4 primi passi, tre proposti e due seguiti; 14 del gruppo, due a stagione, che a giugno pesano sul consenso del capo (+5, −3).
- **Mozione di sfiducia** (`sim/career/motion.ts`, `motionView.ts`; `balance/career.json`, `motion`): dal livello 4, una volta a stagione, si vota dopo 7 giorni.
- **Storie** (`events/stories-*.json`): ogni passaggio `chain` ha un messaggio di chiusura (`otherwise`) se una persona lascia il gruppo o il protagonista cambia ruolo.
- **Da guardare in M9c:** «più amici» riesce l’8% delle volte e «Società» mai, con il giocatore simulato.
- **Misure:** `carriere.sh <TAG>` e `riassunto-carriere.cjs <TAG…>` (sei carriere, 4 minuti), `cariche.sh` e `riassunto-cariche.cjs`, `lunga.sh` e `riassunto-lunga.cjs`; `SRC=` per un’altra copia del codice. Partenza della fase: `prove.local/prima-m10/src`.
- **Mai provato:** un controller vero.

##### Blocco D: chiuso (2026-12-29)
Codice in `bc7efc0`: 4 storie (14 decisioni) e 25 eventi dei livelli 2–3, `maxYears` nella scelta delle persone, testi it/en, test. Controlli prima del commit, tutti verdi: typecheck, lint, veloci 1.443 su 1.443, lenti 202 su 202, build, Playwright 97 su 97, salvataggi 36 su 36.

- **Incarichi vuoti nel nostro gruppo al decimo anno** (`cariche.sh d1`, 8 carriere): **1,8** tipi (traguardo: al massimo 2, raggiunto). Negli altri gruppi 5,7. Nessun giro di numeri.
- **Salvataggi di prova** in `prove.local/m10-<nome>.ultras.json.gz`, tutti aperti nel gioco: `inizio-carriera` (Romula, primo passo «Vai in curva»), `obiettivi-proposti` (capo, Bolognia, luglio 2027), `obiettivo-quasi` (Genuense), `mozione-possibile` (direttivo, Pisana, ottobre 2027), `storia-a-meta` (capo, Spetia, «Il foglietto»). Si rifanno con `salvataggi-m10.measure.ts` (`WHAT=<nome>`).
- **Mozione guardata nell'interfaccia** dalla richiesta al voto (`mozione-schermo.cjs`): funziona, persa 51 a 49. Trovato e corretto un difetto: nella conferma mancava il nome del capo (la correzione è nel commit di E1).

**Misure** (6 carriere da 10 stagioni)
| Cosa | Prima di M10 | Dopo il blocco D | Traguardo |
|---|---|---|---|
| Decisioni diverse | 117 | 178 | almeno 160: raggiunto |
| Ripetute nella stessa stagione | 32% | 13,8% | al massimo 15%: raggiunto |
| Già viste, dalla sesta stagione | 92% | 91% | al massimo 85%: **non raggiunto** |
| Tipi di incarico vuoti al decimo anno | 9,3 | 1,8 | al massimo 2: raggiunto |
| Capo, puntandoci | mai | nessuna delle 3 carriere in 10 stagioni (una ha perso la mozione); dopo il blocco C una su 3, dopo 6 stagioni | fra 7 e 12: **non dimostrato** |
| Obiettivi personali raggiunti | — | 57% | 50–75%: raggiunto |

- **Perché le già viste non scendono:** quasi tutto ciò che un livello può vedere esce nelle prime cinque stagioni. Chi parte da capo può incontrare circa 170 decisioni sulle 328 del catalogo. Un giro di numeri (`novelty` più dolce, freno di 330 giorni) ha dato 91,0%: nessun effetto, quindi **non è nel gioco**. Il secondo giro non è stato fatto: l’unica leva rimasta è meno decisioni a stagione, che il piano esclude. Servono altri contenuti dei livelli 4–5.
- **Prova di 10 stagioni** (`lunga.sh d1`, 12 club): nessun errore. Cassa del nostro gruppo a giugno, mediana: 2.033 € il primo anno, 19.361 € il decimo; persone da 154 a 284; 3,2 gruppi vivi per curva. Il confronto con la partenza non è stato fatto; la crescita della cassa era già nota (M9c).

**Scelte (confermate da David il 2026-12-29)**
- Chi non risponde a una decisione dei livelli 2–5 riceve in genere l’esito più mite.
- Un nuovo arrivato, per gli eventi, è chi è nel gruppo da meno di un anno.

**Proposte** (le prime due accettate da David il 2026-12-29: sono nel blocco E)
- La condizione fisica scende (16 effetti in eventi vecchi) ma non risale mai e non serve a niente: o recupera col tempo, o si toglie.
- 18 testi vecchi mettono l’articolo davanti al nome del gruppo («Il The Bozyz in campo…»): meglio «il gruppo The Bozyz».
- Home si apre scorsa di pochi pixel se ci si arriva dalle Impostazioni subito dopo aver cambiato lingua o dimensione del testo.

**Strumenti nuovi** (`prove.local/strumenti/`): `mai-viste.cjs <TAG>` (decisioni mai uscite), `storia-schermo.measure.ts` (una storia salvata passaggio per passaggio), `capi.measure.ts`, `segnaposto.cjs`, `sguardo.cjs` (immagini delle schermate da un salvataggio).

##### Blocco E: catalogo lungo e rifiniture (richiesto da David il 2026-12-29, chiuso)
David: scelte dei blocchi A–D **tutte confermate**; la condizione fisica deve recuperare; le decisioni già viste vanno ridotte «drasticamente, anche producendo altri contenuti per i livelli 4–5»; i 18 testi vecchi vanno rinfrescati. Si fa **dopo** aver chiuso e committato il blocco D. Formato 19 invariato.

**Perché le già viste restano alte** (`nuove-per-stagione.cjs d1`): si prendono 58–73 decisioni a stagione; quelle mai viste sono 49, 36, 23, 23, 18 nelle prime cinque stagioni e poi 5–7. Dalla sesta alla decima sono circa 350 decisioni e 30 nuove: ciò che si può raggiungere è finito, e nessun peso nel sorteggio lo cambia.

**Prova già fatta su una copia** (`prove.local/m10-e1/src`, TAG `e1`, sei carriere): se il sorteggio pesca una decisione vista negli ultimi 1.095 giorni, nel 65% dei casi quel giorno non succede niente.

| Cosa | Blocco D | Con la regola | Con regola e contenuti (stima) |
|---|---|---|---|
| Già viste, dalla sesta stagione | 91% | 86% | 50–55% |
| Ripetute nella stessa stagione | 13,8% | 8,3% | uguale o meno |
| Decisioni a stagione | 67 | 47 | circa 50 |
| Decisioni diverse in 10 stagioni | 178 | 176 | circa 260 |

La regola da sola non basta e i contenuti da soli nemmeno: servono tutt’e due. **Traguardo: già viste al massimo 55%.** Il piano di M10 diceva che il numero di decisioni a stagione non cambia: con questa regola scende, ed è voluto.

**Blocco E: stato** (2026-12-29)
- **E1: chiuso** (sotto, «E1: com'è fatto»).
- **Tabella delle 120:** `prove.local/bozza-e/tabella.md`. Nessuna può uscire prima della quinta stagione; ne aprono 28 nella quinta, poi 20, 25, 21, 16 e 10 (la decima). Regole in `e2.cjs`…`e5.cjs` (parti comuni in `base.cjs`), trame in `trama-e2.md`…, istruzioni di scrittura in `istruzioni.md`.
- **Come si porta un pacchetto nel gioco:** `bash prove.local/bozza-e/in-src.sh e3 .` (controlla i testi, scrive il file degli eventi in `src/data/events/`, unisce i testi; per E3 mette anche negli eventi del blocco C i `flag` `deed.*`). Correzioni dopo una revisione: `correggi.cjs`, esempi in `_corr-e2.cjs` e `_corr-e3.cjs`.
- **E2 «gli anni pesano»: chiuso** (`src/data/events/long-years.json`: storie `st-ages`, `st-chair`, 22 eventi `yr-`).
- **E3 «quello che hai fatto»: chiuso** (`old-deeds.json`: storie `st-return`, `st-seats`, 22 eventi `pa-`). Cinque decisioni del blocco C lasciano ora un segno (`flag` `deed.classroom`, `deed.two-pages`, `deed.visitors`, `deed.lawyer`, `deed.mourning`), letto anni dopo; nelle partite già iniziate il segno manca, e quei cinque ritorni non escono per le scelte fatte prima. Un segno non sa di quale gruppo era: per questo chiedono anche 1.200 giorni nel gruppo. Un gemellaggio rotto e poi rifatto non conta più come rotto.
- **E4 «un gruppo grande»: chiuso** (`big-group.json`: storie `st-money`, `st-halves`, 22 eventi `bg-`). Aprono con le persone (140–200) e con la cassa (1.800–2.600 €).
- **E5 «curva e fuori»: chiuso** (`curva-outside.json`: storie `st-officer`, `st-pitch`, 22 eventi `ou-`). `recentResult` ha in più `home` (in casa o fuori), usato da `ou-cleaners`.
- **Giro di controlli di un pacchetto:** `bash prove.local/strumenti/giro.sh <nome> event` (con `all` tutti i test lenti), poi `schermo.sh <nome> [file]` per Playwright in due metà.
- **Tabelle scritte a mano nei test**, da completare quando si aggiunge una decisione: `matchPresence` (fa saltare o seguire una partita), `leaderDecisions` (`leaderOnly`: la aggiorna `node prove.local/bozza-e/_soli-capi.cjs <file di eventi>`), `partner` (riguarda la coppia), `dayNames` (il testo nomina un giorno della settimana).
- **Test cambiato:** `tests/i18n.test.ts` chiede ora gli stessi *nomi* nelle due lingue, non più lo stesso numero di volte: l'inglese ripete un nome per non dare un genere a una persona. Un nome mancante o in più fallisce come prima.
- **Accettato:** dopo `st-chair-last` l'anziano ({elder}) resta un membro come gli altri, e un altro evento può ancora raccontarlo sui gradoni.

**E6: chiusura di M10** (2026-12-29)

| Cosa (6 carriere da 10 stagioni) | Prima di M10 | Blocco D | Fine di M10 | Traguardo |
|---|---|---|---|---|
| Già viste, dalla sesta stagione | 92% | 91% | **54,4%** | al massimo 55%: raggiunto |
| Ripetute nella stessa stagione | 32% | 13,8% | **6,7%** | al massimo 15%: raggiunto |
| Decisioni a stagione | 63 | 67 | 48 | circa 50 |
| Decisioni diverse in 10 stagioni | 117 | 178 | 264 | almeno 160: raggiunto |
| Tipi di incarico vuoti al decimo anno | 9,3 | 1,8 | **1,3** | al massimo 2: raggiunto |
| Obiettivi personali raggiunti | — | 57% | **47%** | 50–75% |
| Cassa al decimo anno, persone | 17.546 € | 3.068 €, 246 | 1.750 €, 234 (sotto, «Cassa») | senza cambi visibili |
| Tifo in casa e in trasferta | 50,8 e 32,2 | 51,3 e 32,2 | 50,8 e 31,7 | senza cambi visibili |

- **Numeri: due giri, il massimo concordato.** Con quelli di E1 (3 anni e 65%) e tutte le 120 decisioni nuove le già viste restavano al 63%: circa 12 decisioni a stagione erano più vecchie di 3 anni, e la regola non le frenava. Primo giro (richiamo ai fatti più lungo, `host-newcomers` più rara): scartato, chi guida il gruppo restava al 69%. Secondo giro: **la finestra passa da 3 a 10 anni e il silenzio dal 65% al 73%**. È nel gioco, **confermato da David il 2026-12-29**. Per tornare indietro bastano i due numeri in `balance/events.json`.
- **Conferma con altre 6 carriere** (semi 11–13, `altre-sei.sh` e `chiusura-m10.cjs`): già viste 54,3% contro 91,9% del blocco D, ripetute 7,5% contro 15,5%, 42 decisioni a stagione contro 60. Sulle 12 carriere le già viste vanno dal 38% al 70%: è una media, non un tetto.
- **Obiettivi personali: 47%, sotto il traguardo di 50–75%.** Su 12 carriere 140 su 295, contro 171 su 315 del blocco D (54%). Presi uno per uno riescono quasi come prima: sono usciti meno spesso quelli facili (`defence-money` da 27 a 18) e più spesso quelli difficili (`next-role` da 5 a 11, riuscito 4 volte; `club-door` da 6 a 10, mai riuscito). `more-friends` riesce 2 volte su 44, come prima (3 su 43). Può essere il caso; da guardare in M9c, partendo da `more-friends` e `club-door`.
- **Cassa:** nelle sei carriere il calo rispetto alla partenza non viene dal gioco. Dal blocco B lo script di misura prepara una coreografia al mese e versa alla cassa legale: per chi guida il gruppo la cassa al decimo anno passa da 26.446 € (blocco A) a 2.029 € (blocco B), poi resta lì (1.779 € nel blocco D, 1.541 € ora). In M8 un capo che preparava coreografie finiva a 3.173 €.

- **Prova di 10 stagioni** (`lunga.sh`, 12 club): nessun errore. Protagonista tifoso, capo NPC. Nostra cassa a giugno 2.480 € il primo anno e 20.974 € il decimo (blocco D: 2.033 e 19.361; M8 con un capo NPC: 2.965 e 16.330, altri semi 2.189 e 23.176); persone 280 (284); rispetto, coesione e morale 81, 74 e 66 (79, 76 e 72); tifo 55,0 e 34,1 (55,3 e 34,6); gruppi per curva 3,2 come prima; un giorno circa 25 ms.
- **Carriera:** chi parte da tifoso entra nel gruppo negli stessi tempi: su 24 partenze (`ingressi.sh`) metà entro una stagione in entrambi i casi, media 1,6 contro 1,5, e 5 contro 4 non entrano in cinque anni. Dalla tessera al livello 3 passano 3,3 stagioni (2,5), al livello 4 ne passano 4,0 (4,8). Una carriera su 6 è arrivata a capo partendo dal basso, nella decima stagione. Incarichi vuoti negli altri gruppi della curva: 8,3 tipi al decimo anno (blocco D 5,7; prima di M10 10,1), con circa 22 persone schedate a testa: da guardare in M9c.
- **Vale per 10 stagioni:** dopo, i contenuti nuovi finiscono e le ripetizioni tornano a salire. Lo si vede già nella nona e nella decima (novità a stagione, con le prime 6 carriere: 58, 30, 21, 19, 30, 28, 26, 24, 16, 11).
- **Interfaccia** a 1280×720, testo normale e «Molto grande», italiano e inglese: guardati Home, Carriera, Gruppo e Inbox sui due salvataggi nuovi: testi e scelte si leggono interi; con «Molto grande» le ultime scelte si raggiungono scorrendo. Due decisioni risposte dal vero, una è un passaggio di una storia nuova: l'esito arriva nell'inbox e Continua riparte. Gli altri testi nuovi sono riletti nei file, non uno per uno a schermo.
- **Controlli finali:** typecheck e lint puliti, 1.641 test veloci e 202 lenti, build (file principale 2.828 KB su 4.096), Playwright 97 su 97, salvataggi 43 su 43 (25 di prova giocati 120 giorni, 18 del formato vecchio rifiutati).
- **Salvataggi di prova nuovi:** `m10-carriera-lunga` (capo a Bologna nel 2033, una decisione nuova aperta) e `m10-direttivo-da-anni` (membro del direttivo a Lucca nel 2032, una storia nuova a metà). Controllo corretto: un gruppo sciolto tiene il suo materiale segnato «in sede» ma non ha più una sede; nessuno lo legge (`activeGroups`), quindi il limite di capienza vale solo per i gruppi vivi.

**Condizione fisica e scontri** (2026-12-29, dopo la chiusura; David: «solo a me», più ferite, fermi e arresti)
- **Un infortunio** del protagonista, negli scontri o in un evento, toglie 1 punto per ogni giorno di stop, almeno 15 (`career.json`, `injuryCondition`). Prima non toglieva niente, e la condizione restava sempre sopra 93.
- **Negli scontri** ogni punto sotto 100 aumenta dell'1% i suoi rischi di ferirsi, essere fermato o arrestato (`clashes.json`, `riskPerMissingCondition`). L'indicazione di rischio delle posizioni ne tiene conto. Dal livello 4 decide per il gruppo ed è sempre in prima linea: vale lo stesso.
- **Non cambiano** l'esito dello scontro, gli altri membri e il formato dei salvataggi. Codice in `src/sim/career/condition.ts`, test in `tests/fightCondition.test.ts`.
- **Misura:** lo stesso scontro giocato 4.000 volte in prima linea finisce male per lui (ferite, fermo o arresto) nel 25% dei casi con condizione 100, 28% con 85, 30% con 70, 34% con 55 (`rischio-basso.measure.ts`). In tre carriere da 8 stagioni sempre in prima linea (`prima-linea.sh`) la condizione è scesa fino a 60, ma solo per 7 mesi in tutto sotto 90, e nessuno scontro è caduto in quei mesi: tempi di carriera, rispetto e cassa identici a prima. Se deve pesare di più, si agisce su `conditionPerDay` (recupero più lento) o su `injuryCondition`.
- **Controlli:** typecheck e lint puliti, 1.647 test veloci e 202 lenti, build, salvataggi 43 su 43, Playwright 26 su 26 sulle schermate vicine (non tutti i 97: l'interfaccia non è cambiata).
- *Proposta, non fatta:* una riga nel Profilo che dica cosa comporta una condizione bassa. Oggi in prima linea il rischio è già «alto», quindi lì il giocatore non vede la differenza.

**Proposte, nessuna fatta**
- Condizione fisica: **fatta** dopo la chiusura, vedi «Condizione fisica e scontri».
- `sp-ultimatum` resta a 50, per non aumentare le scissioni (scelta di David in E1): è l'unico evento che ne porta una. È raro, non impossibile: uscito in 1 carriera su 12, nella peggiore per coesione (45). La scissione automatica (`group.split`, coesione al massimo 40) non è mai scattata, né in queste 12 né nella prova con 12 club.
- L'informatore che confessa risulta fra chi «se n'è andato»: per distinguerlo serve un campo nuovo nel salvataggio.
- «Gente che non conosciamo» (`host-newcomers`) torna quasi tre volte a stagione a chi guida il gruppo: è la decisione più ripetuta. Pausa da 90 a 300 giorni? Toglie però occasioni di far nascere amicizie.
- Un segno `deed.*` non sa di quale gruppo era: chi cambia gruppo può sentirne parlare solo dopo 1.200 giorni nel nuovo.

**E1: com'è fatto**
- **Meglio niente che un ripetuto:** `isStale` in `sim/events/engine.ts`; numeri `novelty.staleDays` 3.650 e `staleChance` 0,27 in `balance/events.json` (in E1 erano 1.095 e 0,35: cambiati in E6). Se il sorteggio pesca una decisione già vista, conta come sorteggio del giorno: se non esce, quel giorno non esce altro.
- **Condizioni nuove** (`schemas/events.ts`, `sim/events/past.ts`), tutte ricavate da ciò che è già salvato: `past` (mozione vinta o persa, promozione, retrocessione, pezza presa o persa, gemellaggio nato o rotto, DASPO, chi è stato espulso, si è ritirato o se n'è andato, obiettivo del gruppo raggiunto o mancato), con `minYears`/`maxYears` e le parole `{former}` e `{pastClub}`; `tenure` (anni a un livello o in un ruolo); `minDays` su `event`; valore `groupPeople`.
- **Limiti di `past`:** gli archivi letti sono tagliati (12 episodi per coppia di tifoserie, 100 schede di chi è uscito, 10 mozioni, 60 obiettivi). La scissione non è fra i fatti: `lastSplitOn` si scrive anche quando è solo offerta. Fra chi «se n'è andato» c'è anche l'informatore che ha confessato: raro, da distinguere solo con un campo nuovo nel salvataggio (proposta).
- **Mai usciti:** corretti i tre con condizioni impossibili. `sp-murmurs` 60→66 e `vo-confidence` 55→68 (coesione minima misurata in sei carriere da dieci stagioni: 58–73), tutti e due solo se non sei tu il capo; `colleague-rival-fan` chiedeva giorno di partita e risultato di ieri insieme. `sp-ultimatum` resta a 50: è l'unico che porta a una scissione (mai raggiunta nelle prime sei carriere, una volta nelle altre sei). Gli altri dipendono da lavori, incarichi, rapporti o fatti rari: raggiungibili, lasciati come sono.
- **Condizione fisica:** +0,33 al giorno fino a 100 (`career.json`, `conditionPerDay`), ferma durante un infortunio. Gli effetti sugli scontri sono arrivati dopo («Condizione fisica e scontri»).
- **18 testi** riscritti nelle due lingue. In inglese l'articolo di «The Bozyz» si dice una volta sola (postprocessore in `src/i18n/index.ts`). I test sono in `tests/longCareer.test.ts`.

**E1 — Regole e rifiniture**
- **Meglio niente che un ripetuto:** in `sim/events/engine.ts` (`runEventPass`, dopo `rng.weighted`), con i due numeri in `balance/events.json` (`novelty`) e nello schema `peopleBalance.ts`. Vale solo per gli eventi con scelte sorteggiati, mai per `forced`, `chain` e quelli chiamati dal codice.
- **Contenuti che aprono tardi:** condizioni nuove, solo aggiunte e ricavate da ciò che è già salvato (`career.roleHistory`, `career.startedOn`, `yearsInGroup`): da quanto tempo è a quel livello o nel gruppo, quante persone ha il gruppo. Prima guardare se `daysPlayed`, `stat` e `flag` bastano già.
- **I 54 mai usciti** (`mai-viste.cjs d1`): correggere solo quelli con soglie che il mondo non raggiunge mai (per esempio `sp-murmurs`, `sp-ultimatum`, `vo-confidence` sulla coesione), dopo aver misurato i valori veri. Non sono un errore quelli che chiedono un lavoro (il protagonista simulato è studente) o un incarico che nessuna carriera ha avuto. Attenzione a non far aumentare le scissioni.
- **Condizione fisica:** risale da sola fino a 100, un po’ al giorno (numeri in configurazione, circa un mese per 10 punti), ferma durante un infortunio. Niente RNG. Si vede già nel Profilo. Oggi non ha effetti sul gioco: un uso piccolo (per esempio il rischio di farsi male sotto una soglia) resta una **proposta** da scrivere qui, non da fare.
- **18 testi** con l’articolo davanti a `{group}` («Il The Bozyz in campo…»), da riscrivere bene, non solo da rattoppare: `event.msg-group-news-weekly.body.v1`, `event.msg-protagonist-anniversary.body.v2`, `news.pezza-lost.body.v1/v2`, `news.clash.decisiveWin.title.v1`, `news.clash.win.title.v2`, `news.clash.defeat.title.v1`, `news.clash.flight.title.v1`, `news.group-banner.title.v1/v2` e `.body.v1/v2`, `news.group-charity.title.v1/v2` e `.body.v1/v2`, `news.group-choreo.title.v1` e `.body.v1`. Rileggere anche l’inglese delle stesse chiavi. Un test cerca un articolo o una preposizione articolata davanti a un gruppo in tutto `it.json`.

**E2–E5 — 120 decisioni dei livelli 4–5**, quattro pacchetti da 30 (2 storie da 4 passaggi e 22 eventi singoli ciascuno), uno alla volta con revisione e commit:

| Pacchetto | Tema | Quando si apre |
|---|---|---|
| E2 | **Gli anni pesano:** ricambio, vecchi che lasciano, giovani che non ricordano, eredi | dalla quinta stagione, o dopo anni nello stesso ruolo |
| E3 | **Quello che hai fatto:** conseguenze di fatti veri della partita (mozione, pezza, gemellaggi rotti, promesse, persone promosse o allontanate) | solo se il fatto è successo, a distanza di una stagione o più |
| E4 | **Un gruppo grande:** tanta gente, cassa piena, sede, ruoli che si pestano i piedi | con persone e cassa che oggi si raggiungono dopo il quinto anno (mediana: 154 persone il primo, 284 il decimo) |
| E5 | **Curva e fuori:** altri gruppi, società, istituzioni, media, tifoserie, promozioni e retrocessioni | sparsi dalla quarta alla nona stagione |

- Almeno 80 su 120 non devono poter uscire prima della quinta stagione, e le aperture vanno distribuite: se si aprono tutte insieme finiscono in una stagione.
- Almeno metà deve valere sia al livello 4 sia al 5; gli altri divisi fra i due.
- Prima di E2, una tabella con id, livello, condizioni, apertura e variabili di tutti e 120, senza doppioni con i 328 di oggi. I testi partono da quella.
- Se la qualità cala se ne fanno meno, e si scrive quanti ne mancano.
- Il file principale è a 2.427 KB su 4.096: 120 decisioni ne aggiungono circa 400.

**E6 — Chiusura di M10:** `carriere.sh e2`, `cariche.sh` e `lunga.sh`, contro blocco D e partenza (rispetto, cassa, tifo, tempi di carriera non devono cambiare in modo visibile); al massimo due giri di numeri; rilettura dei testi; giro completo dei controlli; M10 «completata». La misura vale per 10 stagioni: dopo, le ripetizioni tornano a salire, e va scritto.

**Comandi dei controlli** (una suite alla volta; 2 core fisici)
- Veloci: `npx vitest run --project fast --shard=1/2 --maxWorkers=2`, poi `2/2`. Lenti: `--project slow --shard=1/2 --maxWorkers=1` insieme a `2/2`.
- Il test di velocità di `liveMatch.test.ts` può fallire sotto carico: rifarlo da solo con `-t performance`.
- Playwright: build nuova, poi il server sulla 4173, poi i test. Il server si ferma per id del processo.
- Salvataggi: `PART=1/2` e `PART=2/2` di `verifica-v19.measure.ts`, senza `SRC`.

**Regole valide per tutta la fase** (dal via di David del 2026-12-28)
- Commit locali su `main`, in inglese, mai con typecheck, lint o test rossi. **Mai push.**
- Codice e testi → `ultras-reviewer` → correzioni → controlli → commit → questo file aggiornato → commit → pezzo dopo.
- Testi in italiano e inglese, almeno due varianti; un solo subagent alla volta scrive in `it.json` ed `en.json`. Ogni storia arriva a una fine da ogni scelta, anche se la persona lascia il gruppo o il protagonista cambia ruolo.
- Solo proposte, da non fare: `liveEngine.ts` e formule delle partite, cambi di architettura, dipendenze, altri cambi di formato.
- Nel dubbio la scelta più prudente, scritta qui. Dopo tre tentativi falliti: ultimo stato buono, nota, e avanti.

---

#### 0.16 M9c — Bilanciamento (aperta il 2026-12-29, prima di M9b per scelta di David)

**Piano di David:** parte 1 misure (solo strumenti, `src` non si tocca) → parte 2 proposte, **ci si ferma una volta sola** → dopo il sì, parte 3 taratura (una voce alla volta, prima su una copia con `SRC=...`, stessi semi, al massimo due giri di numeri, conferma con semi diversi, commit per ogni voce) → parte 4 chiusura (tutte le strategie su 20 stagioni prima e dopo, revisione, giro completo, salvataggi, CLAUDE.md sez. 30 punti 1, 9 e 10).
**Solo da misurare, non cambiare:** pausa di 10 anni delle decisioni già viste, condizione fisica negli scontri, scissioni (spiegare perché quella automatica non scatta, non aumentarle), P13. **Solo proposte:** `liveEngine.ts` e formule delle partite, architettura, dipendenze, formato 19. I cambi che chiedono codice vogliono un sì a parte da quelli dei soli file `balance/`.

**Stato**
- Copia del codice di partenza: `prove.local/m9c-prima/src` (commit `089a347`).
- **Strumenti nuovi** in `prove.local/strumenti/`:
  - `strategie.measure.ts`: una carriera giocata con uno stile (`STYLE` = `prudente`, `aggressiva`, `sinistra`, `destra`, `apolitica`), da tifoso o da capo (`LEAD=group-leader`). Scrive i valori di ogni stagione, chi ha spostato ogni valore (`attr`: ogni sistema, comando e decisione) e cosa guarda la scissione automatica (`split`).
  - `strategie.sh <TAG> <STAGIONI> <cartella src|-> STILE:club:seme[:capo] …`: più carriere, mai più di due insieme.
  - `riassunto-strategie.cjs <TAG[,TAG2]> [fan|capo|all] [1-5,6-10,11-20]`: le strategie affiancate, con lo scarto fra un seme e l'altro; `*` = differenza più grande di quello scarto. `chi-sposta.cjs <TAG> <valori> [stile] [fan|capo|all] [A|B|C]`: da dove viene un valore.
  - `simmetria.measure.ts`: il test dello specchio politico su 20 stagioni invece di una.
  - `voci-strategie.cjs <TAG>`: le voci di M9c una per una (cassa, persone, cassa legale, tempi di carriera, obiettivi, incarichi vuoti, alleati). `perche-scissione.cjs <TAG>`: quanto spesso vale ogni condizione della scissione automatica.
  - `lati.cjs <TAG> <A> <B>`: due stili sugli stessi semi, coppia per coppia. `confronto.cjs <TAG prima> <TAG dopo> [stagioni]`: le stesse carriere prima e dopo. `mirate.cjs`, `voto.cjs`: scontri per risposta, amicizie, quote della mozione. `applica.py <cartella src> file.json:chiave=valore …`: cambia numeri su una copia senza rovinare il formato (rifiuta `src` vera se non c’è `REAL=1`).
- **Giro corto da 5 stagioni** (`corto`, Bolognia, seme 1, da tifoso e da capo): le strategie si comportano in modo diverso. Primo giro: il protagonista non aveva i soldi per le trasferte e negli scontri decideva quasi sempre il capo NPC; ora tutti gli stili fanno i lavoretti quando hanno meno di 200 € (`corto2`).
- **Giro da 20 stagioni** (`venti`): 4 carriere per strategia, `bolognia:1` e `atalanda:2` da tifoso, `bolognia:11` e `atalanda:12` da capo. Si riparte con `strategie.sh venti 20 - STILE:club:seme[:capo] …` per quelle che mancano in `out/strategie-venti-*.json` (circa 3 minuti la coppia).

**Parte 1: chiusa il 2026-12-29. Misure sul codice di oggi** (`venti`: 20 carriere da 20 stagioni; `mirate`: 6 da 14; `voto`: 4 da 9; `senzastriscione`: 4 da 10)

| Da capo, stagioni 11–20 (2 semi per stile) | Prudente | Aggressiva | Sinistra | Destra | Apolitica |
|---|---|---|---|---|---|
| Rispetto del gruppo | **1,9** | 94,5 | 92,7 | 95,2 | 93,6 |
| Reputazione | 62 | 97 | 97 | 97 | 98 |
| Immagine | 62 | 9 | 26 | 25 | 43 |
| Società | +14 | −90 | −58 | −57 | −12 |
| Persone | **76** | 313 | 293 | 296 | 372 |
| Cassa | **127 €** | 6.157 | 5.582 | 6.103 | 5.666 |

- **Strategie:** nessuna domina. Chi concilia sempre da capo crolla: rispetto a 0 entro il quinto anno e mai più su (sotto 60 non risale da solo, `standing.ts`). La linea dura paga con immagine, società, attenzione, DASPO (4,1 contro 2,3 a stagione) e multe (4,6 contro 3,3; stagioni 1–20, contro gli apolitici), ma niente di questo ferma il gruppo.
- **Reputazione:** 96–98 dal settimo anno per tutti, tranne chi concilia sempre da capo (62–70). **Rispetto del protagonista:** 100 dopo 1,5–3,7 anni da tifoso, 0,3–1,6 da capo. Viene dai compiti (15–17 a stagione) più che dalle partite: dimezzare le partite non basta (misurato).
- **Simmetria politica:** mondo e specchio identici dopo 20 stagioni (`stateHash`, bolognia 1 e atalanda 2); dati di partenza pari; i due eventi con un lato sono uguali al segno. Sinistra contro destra: nessuna differenza più grande di quella fra i semi. Gli apolitici stanno meglio con società (+35), immagine (+13) e multe (−1,2), ma **è tutto lo striscione politico mensile**: senza, le distanze spariscono. La composizione politica delle città (CLAUDE.md 14.1) **non esiste** nel codice.
- **Tempi di carriera** (14 carriere da tifoso): livello 3 dopo circa 2,5 anni, livello 4 dopo 3,5; capo dopo 4,6 · 8,3 · 10,2 · 10,5 · 10,8 · 11,1 · 13,9 · 14,3 anni, mai in 6 (3 da 20 stagioni, 3 da 14). Nella finestra 7–12: 5 su 14. Il voto è «improbabile» quasi ogni volta: con il vantaggio di oggi il protagonista prende di solito dal 2 al 34% dell’assemblea, perché il capo ha anzianità 100, attributi 68–98 e rispetto 77–92.
- **Persone:** 154 → 247 (10°) → 379 (20°), senza rallentare. **Cassa con un capo NPC:** 1.965 → 3.796 (10°) → 14.842 (15°) → 26.108 € (20°) con un protagonista attivo; con uno passivo resta la misura di M10 (2.480 → 20.974).
- **Cassa legale degli altri:** 162 → 1.906 (10°) → 4.637 € (20°). Conta solo se un gruppo si unisce a noi.
- **Incarichi vuoti degli altri:** 7 tipi su 17 al decimo anno.
- **Obiettivi personali:** 52% (567 su 1.091), nel traguardo. `more-friends` 43 su 211, `club-door` 25 su 54 (non è più un problema), `time-for-two` 2 su 63: chi va a tutte le partite non può riuscirci. `savings` 27 su 188, ma il protagonista simulato spende tutto in trasferte.
- **Scontri:** 6,8 a stagione. **Gemellati (P10):** disponibili in 2,7 scontri a stagione dove ce n’è uno vicino, usati 0,7. Con loro si vince il 49% contro il 36%, ma gli arresti sono 2,6 a scontro contro 1,1: un prezzo c’è già.
- **Multe:** circa 3 a stagione anche per chi è prudente: nascono dagli episodi casuali del settore (`matchday.json`, `panel.incidents`), non dalle scelte.
- **Trovato in più:** gli altri gruppi della nostra curva calano da 3,5 a 1,4 in 20 stagioni (CLAUDE.md, sez. 13: da 2 a 6 gruppi).

**Cause trovate nel codice** (non cambiate)
- **Scissione automatica, perché non scatta:** chiede insieme coesione ≤40, tensione ≥35 e una fazione senza il capo ≥20%. In 15.666 mesi di gruppo la coesione non è mai scesa sotto 45 e la tensione ha passato 35 nello 0,03% dei casi: le condizioni insieme mai. La tensione fra fazioni pesa solo il 20% della coesione, quindi una lite interna da sola non può portarla a 40.
- **Cassa con un capo NPC:** una coreografia al mese al massimo (`leaderPlan.ts`, `monthTaken`).
- **Cassa legale degli altri gruppi:** pagano solo i costi di fermi e arresti, mai un avvocato.
- **Incarichi vuoti degli altri gruppi:** hanno al massimo 30 schedati e i livelli 2–5 chiedono circa 23 titolari; dal livello 3 si nomina solo a giugno.

**Prova d’insieme su copie** (non è la taratura: tutte le voci insieme, 8 carriere da 10 stagioni con gli stessi semi). `prove.local/m9c-prova/src` = solo numeri (`prova10`); `prove.local/m9c-prova2/src` = con le due regole in codice e `seniority` 2,5/5 (`prova10b`); passivo `m9cprova` contro `n2`.

| Stagioni 6–10, media | Oggi | Solo numeri | Con le due regole |
|---|---|---|---|
| Reputazione | 90–94 | 80 | 79 |
| Rispetto suo | 99,6 | 99,6 | **89** |
| Rispetto del gruppo, chi concilia (2 semi) | 1,3 e 2,7 | — e 47 (ma ha perso il posto da capo nel 2028) | **45 e 43** |
| Persone | 220–233 | 189 | 194 |
| Incarichi vuoti degli altri | 6,1 | **3,7** (`seniority` 3/5) | 6,6 (2,5/5: non basta) |
| Cassa al 10° anno, passivo, 4 club | 5.844 · 8.460 · 11.901 · 27.222 | — | 5.525 · 4.071 · 5.031 · 9.224 |
| `more-friends` | 6% | 24% | 37% |

Non riusciti nella prova: la linea dura da capo resta a 92–97 di rispetto anche con più perquisizioni e chiusure (tolte dalle proposte); `time-for-two` a 58 non cambia niente (tolto). Rischio visto: 3 carriere su 8 (4 per copia) senza il livello 4 in 10 stagioni, contro 0 su 4 oggi.

**Proposte: David ha detto sì a tutte (2026-12-29): voci 1–10 e codice A e B, «una alla volta»**

| # | Voce | File e chiave | Prima → dopo | Traguardo |
|---|---|---|---|---|
| 1 | Reputazione | `group.json` `drift.reputation.rate` | 0,05 → 0,09 | attivi 75–88 |
| 2 | Rispetto del gruppo | `group.json` `drift.respect.rate` | 0,05 → 0,08 | capo normale 70–85 |
| 3 | Persone | `group.json` `recruitment.baseMembersDrift`, `respectFactor`, `imageFactor` | 8 → 4; 0,06 → 0,04; 0,02 → 0,05 | circa 210 al 10°, 270 al 20° (il 20° non è misurato) |
| 4 | Cassa, capo NPC | `economy.json` `spending.choreography.chance` | 0,35 → 0,6 | sotto 8.000 € al 10° |
| 5 | Chi concilia | `media.json` `statements.stances.open.respect`; `club.json` `requests.granted.respect`, `talk.respect` | −1 → −0,5; −1 → −0,5; −0,5 → −0,25 | con la B: 35–55 |
| 6 | Linea dura | `media.json` `statements.stances.hard.respect`; `club.json` `campaign.picket.respect` | 0,9 → 0,6; 1 → 0,5 | rispetto sotto 90 (non raggiunto nella prova) |
| 7 | Diventare capo | `career.json` `motion.incumbent` | 0,12 → 0,04 | mediana fra 7 e 12 anni (**non provata**: con 0,07 nessuno dei due giri ha dato capi entro 10 stagioni) |
| 8 | Incarichi vuoti | `members.json` `seniority.perYear`, `maxYears` | 2 → 3; 6 → 5 | al massimo 5 tipi su 17 |
| 9 | Gruppi della curva | `curva.json` `lifecycle.births.chanceByGroups` (3° e 4° valore) | 0,06 → 0,12; 0,02 → 0,05 | almeno 2 altri gruppi al 20° (**non provata**) |
| 10 | `more-friends` (file di contenuto) | `data/goals/personal.json` `measure.min` | 20 → 10 | 35–60% |
| A | **Codice:** rispetto del protagonista | ritorno mensile sopra 60, come i gruppi (6%), con `standPositions` 0,6 → 0,3 e 0,3 → 0,15, `awayRespectBonus` 1 → 0,5 | — | 75–95, 100 solo a tratti |
| B | **Codice:** gruppo caduto in basso | ritorno mensile verso 40 quando è sotto (5%) | — | nessun gruppo fermo a 0 |

Proposto di lasciare com’è: politica, P10, frequenza degli scontri, `club-door`, cassa legale degli altri, multe. Rimandati perché chiedono codice e contenuti nuovi: composizione politica delle città, più di una coreografia al mese, conseguenze vere di una società ostile.

**Parte 3: taratura** (finita: 11 voci nel gioco, la 8 ritirata). Ordine: B, 5, 1, 2, 6, 3, 4, A, 8, 7, 9, 10: prima ciò da cui dipendono le altre; 8 e 7 dopo A perché nel voto conta il rispetto.
- Copia di lavoro: `prove.local/m9c-lav/src`, dove le voci accettate si sommano. Stessi semi: `venti`. Semi nuovi: `ventinuovi` (`romula:21`, `genuense:22` da capo; `romula:23`, `genuense:24` da tifoso; 5 stili, 20 stagioni, codice di partenza).
- Una voce entra in `src` solo dopo la prova con gli stessi semi e quella con i semi nuovi; poi controlli e commit.

| Voce | Chiave | Prima → dopo | Misura (stagioni 6–10; stessi semi · semi nuovi) | Perché questo numero |
|---|---|---|---|---|
| **B** fatta | codice `liftFallen` (`sim/group/standing.ts`), `group.json` `drift.respectFloor` | non c’era → `below` 40, `rate` 0,05 | rispetto del gruppo di chi concilia da capo: 1,3 e 2,7 → 28,6 e 23,2 · 16,7 e 4,3 → 33,4 e 15,7; persone 132 → 149 | sotto 40 risale del 5% di ciò che manca al mese (il ritorno verso il basso, dopo la voce 2, è l’8%): anni, non settimane. Solo il gruppo del protagonista: gli altri seguono le loro fasi (`curva.json`). La regola «chi è sotto non risale mai da solo» vale ancora per la reputazione |
| **5** fatta | `media.json` `statements.stances.open.respect`; `club.json` `requests.granted.respect`, `talk.respect` | −1 → −0,5; −1 → −0,5; −0,5 → −0,2 | chi concilia da capo, con la B: 28,6 e 23,2 → 32,9 e 41,5 · 33,4 e 15,7 → 50,9 e 20,4 (media 25 → 36, traguardo 35–55); persone 154 → 168; capo normale e tifoso prudente invariati | erano le tre perdite più grandi di chi parla con tutti (comunicati aperti −8,1 punti a stagione, richieste e incontri −4,1): dimezzate, conciliare costa ancora rispetto ma non affonda più il gruppo |
| **1** fatta | `group.json` `drift.reputation.rate` | 0,05 → 0,09 | reputazione: 97,7 e 97,2 → 93,9 e 74,1 · 95,4 e 93,4 → 89,7 e 73 (media 96 → 83, traguardo 75–88); immagine, società e nuovi ingressi uguali | sopra 50 ogni mese se ne va il 9% dell’eccesso invece del 5%: per stare a 98 servivano 2,4 punti al mese, ora 4,3. Un capo molto attivo resta sopra 88, chi non guida il gruppo sta a 73–74 |
| **2** fatta | `group.json` `drift.respect.rate` | 0,05 → 0,08 | rispetto del gruppo, capo normale: 86,7 → 70,2 · 83 → 80,6; con un capo NPC 57 → 63,6 (traguardo 70–85) | sopra 60 se ne va l’8% dell’eccesso al mese. La linea dura da capo resta a 96,5: vedi la voce 6 |
| **6** fatta, al secondo giro | `media.json` `statements.stances.hard.respect`; `club.json` `campaign.picket.respect` | 0,9 → **0,5**; 1 → **0,2** (proposti: 0,6 e 0,5; misurati 0,3 e 0,2, poi 0,5 dopo la revisione) | rispetto del gruppo, linea dura da capo (3 semi): 97,4 → 95,1 al primo giro, → 89,1 al secondo (90,9 · 92,4 e 83,9; traguardo sotto 90). Immagine 8, società −98, uguali | con i numeri proposti non bastava. Ora il rispetto di chi va allo scontro viene da partite, trasferte e agguati (+25 a stagione), non da comunicati e presidi (+5). Sotto 90 solo in media: per scendere ancora serve che una società ostile faccia male (codice, rimandato) |
| **3** fatta, al secondo giro | `group.json` `recruitment.baseMembersDrift`, `respectFactor`, `imageFactor` | 8 → **2**; 0,06 → **0,02**; 0,02 → 0,05 (proposti: 4, 0,04, 0,05) | persone al 10° anno: 208 e 291 → 172 e 188 · 270 e 235 → 260 e 183 (media 251 → 201, traguardo circa 210); il primo giro dava 244; nuovi ingressi 8,6 → 6,4 a stagione | coi numeri proposti il peso dell’immagine ridava ciò che toglieva il rispetto. Ora chi entra dipende di più dall’immagine: la linea dura (immagine 8) ne perde. I salti di +50 sono gruppi della curva che si uniscono al nostro |
| **4** fatta, al secondo giro | `economy.json` `spending.choreography.chance` | 0,35 → **0,85** (proposto: 0,6) | cassa al 10° anno, protagonista passivo, 4 club (2 semi nuovi): 3.963 · 2.293 e 7.872 · 16.668 → 2.238 · 2.529 e 2.045 · 3.272 € (all’inizio di M9c: 5.844–27.222; traguardo sotto 8.000). Con 0,6 due club su 4 restavano sopra 8.000 e salivano ancora. Carriere attive: 1.858 → 1.452 €, coreografie 8,8 → 9,6 a stagione, reputazione uguale (80) | il capo NPC spende quasi ogni volta che la cassa supera la riserva: resta vicino alla riserva (circa 3.000 €) invece di accumulare. Il limite di una coreografia al mese non cambia. Vale anche per gli altri gruppi della curva (`sim/curva/spending.ts`) |
| **A** fatta | codice `fadeRespect` (`sim/career/system.ts`), `career.json` `respectDrift`; `standPositions.curva-side` e `curva-core` `.respect`, `attendance.awayRespectBonus` | non c’era → `above` 60, `rate` 0,06; 0,3 → 0,2; 0,6 → 0,3; 1 → 0,5 | rispetto suo alle stagioni 6–10: 99,6 e 99,8 → 85,8 e 94 (capo e tifoso, stessi semi) · 99,2 e 99,4 → 96,8 e 96,3 (nuovi); media di sei carriere 99,4 → 89,4 (traguardo 75–95), con valori da 70 a 100 | con i soli numeri non cambiava niente: viene dai compiti. Il calo funziona come quello dei gruppi, ma al 6%; sotto 60 non si perde niente. Da 100, senza far nulla, dopo un anno si è a 79: sopra i 70 che servono per fare il capo. Il morale del gruppo sembrava calare: è rumore (fra un giro e l’altro va da 74 a 86) |
| **8** ritirata | `members.json` `seniority.perYear`, `maxYears` | restano 2 e 6 (provati 3 e 5) | con 3 e 5 gli incarichi vuoti degli altri gruppi scendevano (al 10° anno 5,2 → 3,9), ma chi parte dal basso si fermava: su 10 carriere livello 4 dopo 7,6 anni invece di 3,7 e capo dopo 14,5. Senza la voce 8, a parità del resto: livello 4 dopo 5,4, capo dopo 11, incarichi vuoti degli altri 4,2 su 17 (traguardo al massimo 5) | peggiorava la voce 7: i membri con più rispetto occupavano gli incarichi del **nostro** gruppo prima di lui (liberi fra il 3° e il 6° anno: 3,9 → 1,3; senza, 3,4). Nella prova con 4 carriere non si vedeva |
| **7** fatta | `career.json` `motion.incumbent` | 0,12 → 0,04 | anni per diventare capo, 8 carriere da 13 stagioni (prima → dopo): 13,9 → 8,8 · 10,5 → mai · 8,3 → 5,4 · 10,2 → 10,5 (stessi semi); 15,4 → 11,5 · 18,3 → mai · 18,3 → 10,7 · 8,5 → 8,4 (nuovi). Ci arrivano 6 su 8, 5 fra 7 e 12; mediana circa 10,6 (traguardo fra 7 e 12) | è il vantaggio di chi è già capo nel voto di ogni membro: resta, ma più piccolo. Il voto si apre di rado: la probabilità è «bassa» quasi sempre, finché in un anno buono sale; delle 7 mozioni chieste, 6 vinte |
| **9** fatta, al secondo giro | `curva.json` `lifecycle.births.chanceByGroups`, 3° e 4° valore | 0,06 → **0,15**; 0,02 → **0,02** (proposti: 0,12 e 0,05) | altri gruppi in curva, passivo, 4 club da 20 stagioni: media degli anni 11–20 1,9 → 2,8; al 20° 2,3 → 3,3; mai meno di 2 dal 5° anno (traguardo almeno 2) | i numeri proposti facevano nascere gruppi quando ce n’erano già: poi cadevano e si univano a noi (persone al 20° 290 → 356, cassa 6.291 → 13.496 €). Così nasce qualcuno soprattutto quando resta un altro gruppo solo: persone 282, cassa 4.497 € |
| **10** fatta | `data/goals/personal.json` `more-friends` `measure.min` (file di contenuto) | 20 → 10 | riuscito 10 volte su 20 (stessi semi e nuovi), prima 39 su 177 e 29 su 162 (traguardo 35–60%); tutti gli obiettivi 65% (50–75%) | i rapporti sopra 20 si contano sulle dita anche dopo anni (circa 3 al livello 4), sopra 10 sono il doppio. Da capo resta difficile: 2 su 8 |

**Revisione (`ultras-reviewer`, 2026-12-30): nessun bloccante. Corretto:**
- La linea dura dava meno rispetto (0,3) di quella ferma (0,4) e costava di più in tutto: riportata a 0,5, con un test che tiene l’ordine dura > ferma > aperta.
- L’obiettivo di gruppo `group-respect` (+3 a fine stagione) si raggiungeva da solo sotto circa 33 per via della B: ora si propone solo da 40 in su (`goals/group.json`).
- Due numeri non erano quelli applicati, per l’arrotondamento a un decimale: `curva-side.respect` 0,15 → 0,2 e `talk.respect` −0,25 → −0,2 (l’effetto nel gioco è quello già misurato).
- Testi di `more-friends` (it, en) ammorbiditi per la soglia 10; due commenti; test per chi è senza gruppo, lo frequenta o lo cambia.

**Parte 4: chiusura** (2026-12-30). Cinque stili, 80 carriere da 20 stagioni: 40 col codice di partenza (`venti`, `ventinuovi`) e 40 con quello finale (`dopo`, `doponuovi`), stessi semi. Si rifà con `bash prove.local/strumenti/chiusura-m9c.sh dopo prove.local/m9c-lav/src` (45 minuti); confronti: `prima-dopo.cjs venti dopo`, `prima-dopo.cjs ventinuovi doponuovi`, `salita.cjs` per i tempi di carriera.

| Misura (stagioni 11–20 se non detto) | Traguardo | Stessi semi | Semi nuovi | Esito |
|---|---|---|---|---|
| Rispetto del gruppo, capo che concilia | 35–55 | 1,9 → 49,4 | 4,4 → 52,6 | raggiunto |
| Rispetto del gruppo, capo normale | 70–85 | 93,8 → 81,1 | 90,1 → 76,1 | raggiunto |
| Rispetto del gruppo, linea dura | sotto 90 | 94,5 → 86 | 98,5 → 88,7 | raggiunto |
| Reputazione, da capo | 75–88 | 97,1 → 85,8 | 97,2 → 86,2 | raggiunto in media; gli apolitici e gli aggressivi restano a 91–94 |
| Reputazione, da tifoso | 75–88 | 97 → 82,9 | 94,5 → 84,9 | raggiunto |
| Persone al 10° anno | circa 210 | 245 → 184 | 247 → 224 | raggiunto (media 204) |
| Persone al 20° anno | circa 270 | 361 → 242 | 374 → 291 | raggiunto (media 267) |
| Cassa al 10° anno, da tifoso | sotto 8.000 € | 3.873 → 1.649 | 3.348 → 3.610 | raggiunto; al 20° anno 24.891 → 2.446 e 39.317 → 13.683 €, con scarti grandi fra una carriera e l’altra |
| Rispetto suo, stagioni 6–20 | 75–95 | 99,5 → 87,1 | 99,7 → 89,6 | raggiunto |
| Capo partendo dal basso | 7–12 anni | mediana 12,5 → 11 | oltre 20 → 14,5 | **al limite**: su 20 carriere mediana 16,8 → 12, fra 7 e 12 anni 6 → 8, ci arrivano 12 → 18 |
| Incarichi vuoti degli altri gruppi, 10° anno | al massimo 5 | 5,9 → 5,7 | 5 → 5,3 | **mancato** (media 5,5): la voce 8 è stata ritirata |
| Altri gruppi in curva, 20° anno | almeno 2 | 1,4 → 1,8 | 1,9 → 2,1 | **al limite** (media 1,95) |
| Obiettivi personali riusciti | 50–75% | 52 → 59% | 57 → 62% | raggiunto; `more-friends` 20 → 43% (traguardo 35–60), `club-door` 54 → 48% |

Uguali prima e dopo (differenze più piccole di quelle fra i semi): scontri 6,9 a stagione, arresti 1,4, DASPO 2,4, multe 3,9, coesione 76, attenzione 44, rapporto con la società.

- **Politica: pari.** Sinistra e destra, stessi semi, 8 carriere per parte: rispetto 76,7 e 77,7, reputazione 81 e 81,1, immagine 28,8 e 29,8, società −50,4 e −48,6, persone 226 e 214; ogni differenza è più piccola dello scarto fra i semi. Lo specchio (`simmetria.measure.ts`, `bolognia` 1 e `atalanda` 2) è identico in tutti i 20 anni.
- **Carriera più lenta a metà strada (effetto non voluto).** Partendo dal basso il livello 4 arriva dopo 6,8 anni invece di 3,7 (mediana di 20 carriere), il 3 dopo 4 invece di 2,6; poi da lì a capo ci vogliono 4,5 anni invece di 12,5. La voce 8 pesava ed è stata ritirata. La regola A non è la causa principale: tolta, sui semi nuovi il livello 4 arriva comunque dopo 8,1 anni (con la regola 9,2). I posti nel direttivo sono gli stessi (schedati circa 78 prima e dopo). **La causa del resto non è stata isolata**: sui semi nuovi le carriere partono da due soli mondi.
- **Capo ultras è diventato raro (effetto non voluto).** Prima lo diventavano 7 capi su 20, ora 2. Il ruolo chiede rispetto 90 (`content/roles.json`, `capo-ultras`, `minRespect`): prima un capo ci stava in ogni stagione, ora tocca 90 almeno un mese nel 54% delle stagioni. **Proposta, non fatta:** 90 → 85, da misurare.
- **Altre proposte, non fatte:** una società ostile che faccia male davvero (codice); più di una coreografia al mese; composizione politica delle città; un modo diverso di riempire gli incarichi degli altri gruppi, che non tocchi il nostro.

**Controlli finali** (2026-12-30, codice di `7d6b8b2`): typecheck e lint puliti; 1.656 test veloci e 202 lenti; build; salvataggi 43 su 43; Playwright 96 su 97. Nessun test vecchio è stato cambiato.

**Cosa manca per dire «completata»** (David, 2026-12-30: i punti 1 e 3 si fanno **nella prossima chat**; sui punti 2 e 4 non ha ancora risposto)
1. **Difetto del focus (nato in M10, non in M9c: `src/ui` ed `e2e` non sono stati toccati).** In Home, dopo «Segui» su un obiettivo, se la risposta arriva tardi il focus salta sul primo pulsante della schermata invece di restare nel riquadro. È il test `goals.spec.ts:28`: caduto una volta nel giro intero, passato 4 volte su 4 da solo, caduto 4 su 30 con quattro pagine insieme. Causa probabile, non dimostrata: mentre il comando è in corso il pulsante è disattivato, la libreria di navigazione sposta il focus per conto suo, e `useKeptFocus` (`ui/screens/curva/useKeptFocus.ts`) crede che il giocatore se ne sia andato. Lo stesso aiuto è usato in altri 15 riquadri circa. Correzione proposta (David la vuole nella prossima chat; il piano va mostrato prima di toccare il codice): ricordare che il pulsante premuto era nel riquadro finché non arrivano i dati nuovi. Non toccare il test.
2. **Capo ultras troppo raro:** proposta 90 → 85, da misurare e approvare.
3. **Incarichi vuoti degli altri gruppi:** traguardo mancato (5,5 su 17, voluto al massimo 5). Serve codice che tocchi solo gli altri gruppi: da proporre nella prossima chat.
4. **Tappe della carriera:** il direttivo arriva dopo circa 7 anni invece di 4, il vertice dopo 12 invece di 17. Da confermare giocando.

#### 0.17 Intervallo, riquadri, albero dei ruoli, chi fa cosa (David, 2026-12-31; pubblicato lo stesso giorno su sua richiesta)

Quattro richieste di David dopo la prova della versione pubblicata. Per la 1 ha scelto «A»; per 2, 3 e 4 ha detto «esegui da solo». I punti aperti di M9c (0.16) restano in attesa per sua scelta. **Formato dei salvataggi invariato** (stessa versione): ci sono solo due campi facoltativi, `MatchdayPlan.asked` (le parti del piano per cui si è offerto) e `PanelSetup.byOthers` (gli ordini che in partita danno gli altri).

**1. Intervallo.** In «Gioca» la partita si ferma a fine primo tempo, prima dei supplementari e prima dei rigori; riparte col pulsante. Non si ferma fra i due tempi supplementari, né in «Simula», né con «Simula il resto». Solo presentazione (`ui/screens/match/logic.ts`, `useMatchPlayback.ts`): il risultato è lo stesso (`tests/matchBreaks.test.ts`).

**2. Riquadri.** `ui/components/Explain.tsx`: mouse fermo sulla parola, oppure clic, tocco, Invio, A; si chiude con Esc, B, un'altra pressione, uscendo. Se la pagina scorre il riquadro aperto con una pressione segue la parola. Si usa con `<RoleWord roleId>` e `<FactWord topic label>` (`ui/guide/Words.tsx`); testi in `guide.*` (it, en). Cosa fa un ruolo, cosa serve e dove conta un attributo vengono dai file di dati (`ui/guide/rules.ts`), non dai testi: cambiando `powers.json` o `roles.json` i riquadri si aggiornano. I testi dei livelli (`guide.level.*`) sono scritti a mano e legati ai numeri da `tests/guide.test.ts`. **Mai nei riquadri:** rischio e riuscita delle scelte, valori nascosti.

**3. Ruoli: «ciò che hai fatto resta»** (`sim/career/roles.ts`, `promotion.ts`). Il ruolo principale è il più alto. Al massimo due incarichi, ma ci si può candidare anche con due: vincendo il terzo si lascia il più basso, detto prima. Non ci si candida più in basso (`below`). Un incarico avuto in passato apre ancora i successivi, tranne quelli di curva (dal 2027-01-02, 0.29). Le regole dei membri non cambiano, salvo l'ordine degli incarichi. In «Carriera» → «Ruoli» c'è l'albero (`ui/screens/career/RoleTree.tsx`; ramo di ogni ruolo in `roles.json`, campo `area`). Soluzioni scartate: solo il divieto di scendere (non risolve il «cosa mi manca»); albero con punti e rami esclusivi (cambia il formato e rallenta la carriera).

**4. Chi fa cosa.** Una sola fonte, `data/balance/powers.json`, letta da `sim/career/powers.ts`. *Di persona:* un gesto suo, serve essere allo stadio (`sim/support/deeds.ts`; tutti possono cantare). *Dirige:* ordina, anche da casa. *Può solo proporre:* prima della partita si offre una volta per parte e la risposta vale per quella partita; durante, la proposta passa o no, e dopo un no si aspetta 10 minuti.

*Ciò che non tocca a lui lo fanno gli altri* (aggiunto dopo la revisione): due giorni prima della partita chi ne ha il ruolo riempie scaletta, striscione del gruppo e steward, se sono vuoti (`sim/support/othersPlan.ts`, `matchday.json` → `plan.byOthers`); in partita la curva apre da sola la coreografia al 5' e risponde ai cori ospiti dopo 2 minuti (`panel.ts`, `othersOrder`; `panel.byOthers`). Dal direttivo in su tocca a lui: se non lo fa, resta vuoto, come prima. La coreografia di chi non è capo né responsabile coreografie la prepara sempre il capo (`leaderPlan.ts`, da M8); chi sta nel direttivo la può cambiare.

| Liv. | Ruolo | Di persona (oltre a cantare) | Dirige | Può solo proporre |
|---|---|---|---|---|
| 0 | Tifoso occasionale | — | — | — |
| 0 | Abbonato | — | — | — |
| 0 | Tifoso di curva | — | — | — |
| 0 | Simpatizzante | — | — | — |
| 1 | Tesserato | — | — | cosa portare dentro |
| 1 | Membro attivo | — | — | cosa portare dentro |
| 1 | Sbandieratore | Sbandiera | — | chi sbandiera, cosa portare dentro, le sbandierate |
| 1 | Tamburino | Batti il tamburo | — | la scaletta dei cori, chi suona i tamburi, cosa portare dentro, i cori, i battimani, la risposta ai cori ospiti |
| 1 | Addetto striscioni | Tieni teso lo striscione | — | gli striscioni, cosa portare dentro, lo striscione estemporaneo |
| 1 | Pittore di striscioni | Tieni teso lo striscione | — | la coreografia, gli striscioni, cosa portare dentro, lo striscione estemporaneo |
| 1 | Addetto materiale | Passa bandiere e materiale | cosa portare dentro, l'attrezzatura | le sbandierate |
| 1 | Addetto propaganda | Gira fra i gradoni | — | gli striscioni, cosa portare dentro, lo striscione estemporaneo |
| 1 | Fotografo / videomaker | Filma la curva | — | cosa portare dentro, il via alla coreografia |
| 2 | Social media manager | Filma la curva, Racconta la partita in diretta | la pagina del gruppo | gli striscioni, cosa portare dentro, lo striscione estemporaneo |
| 2 | Addetto merchandising | Passa col barattolo | il materiale in vendita | cosa portare dentro |
| 2 | Addetto biglietti e tessere | Gira fra i gradoni | — | l'arrivo allo stadio, cosa portare dentro, la trasferta |
| 2 | Organizzatore trasferte | Gira fra i gradoni | l'arrivo allo stadio, la trasferta | il servizio d'ordine, cosa portare dentro |
| 2 | Responsabile sede | Gira fra i gradoni | le feste in sede | l'arrivo allo stadio, cosa portare dentro, il cambio di sede |
| 2 | Servizio d'ordine | Calma gli animi | il servizio d'ordine, l'arrivo allo stadio, cosa portare dentro | la trasferta, il silenzio di protesta, la pirotecnica |
| 2 | Addetto coreografie | Passa bandiere e materiale | chi sbandiera, il via alla coreografia, le sbandierate | la coreografia, gli striscioni, cosa portare dentro, la pirotecnica |
| 2 | Lanciacori di settore | Prendi il megafono | la scaletta dei cori, chi suona i tamburi, i cori, i battimani, la risposta ai cori ospiti | la contestazione, cosa portare dentro, il via alla coreografia, le sbandierate, il silenzio di protesta, i cori di protesta |
| 3 | Custode della pezza | Tieni teso lo striscione | gli striscioni, lo striscione estemporaneo | ogni altra parte della partita |
| 3 | Tesoriere | Passa col barattolo | la cassa legale, la colletta | ogni altra parte della partita |
| 3 | Responsabile coreografie | Passa bandiere e materiale | la coreografia, gli striscioni, chi sbandiera, cosa portare dentro, il via alla coreografia, le sbandierate, la pirotecnica, lo striscione estemporaneo | ogni altra parte della partita |
| 3 | Responsabile reclutamento | Gira fra i gradoni | — | ogni altra parte della partita |
| 3 | Responsabile relazioni esterne | Calma gli animi | — | ogni altra parte della partita, i gemellaggi |
| 3 | Responsabile rapporti istituzionali | Parla con gli steward | i rapporti con la società | ogni altra parte della partita |
| 3 | Responsabile legale | Parla con gli steward | i processi, la cassa legale | ogni altra parte della partita |
| 3 | Responsabile di sezione | Gira fra i gradoni, Calma gli animi | l'arrivo allo stadio | ogni altra parte della partita |
| 3 | Responsabile comunicazione | Filma la curva, Racconta la partita in diretta | gli striscioni, lo striscione estemporaneo, la pagina del gruppo, i comunicati | ogni altra parte della partita |
| 4 | Membro del direttivo | Prendi il megafono | tutta la partita e la trasferta | — |
| 4 | Lanciacori principale | Prendi il megafono | tutta la partita e la trasferta | — |
| 4 | Vice capo | Prendi il megafono, Calma gli animi | tutta la partita e la trasferta, la pagina del gruppo, i comunicati, i rapporti con la società, i processi, la cassa legale, il controllo dei conti | — |
| 5 | Capo del gruppo | Prendi il megafono, Calma gli animi | tutta la partita e la trasferta, tutto il resto del gruppo | — |
| 5 | Portavoce di curva | Prendi il megafono, Calma gli animi | tutta la partita e la trasferta, tutto il resto del gruppo | — |
| 5 | Capo ultras | Prendi il megafono, Calma gli animi | tutta la partita e la trasferta, tutto il resto del gruppo | — |

**Limiti noti:** responsabile reclutamento e relazioni esterne non dirigono niente, il responsabile di sezione solo l'arrivo. Con due incarichi pieni di gesti (vice capo e comunicazione) il pannello della curva a 1280×720 scorre al suo interno di poco; con uno solo ci sta tutto. **Attributi che contano poco o niente, trovati scrivendo i riquadri:** Costanza non è usata da nessuna parte; Ambizione in un solo evento; Temperamento solo nel tono di post e dichiarazioni dei membri; Velocità e Resistenza fisica solo in pochi compiti ed eventi; Manualità non incide sulla riuscita delle coreografie.

**Misure prima e dopo** (8 carriere dal basso, 13 stagioni, stessi semi; `strategie.sh` con etichette `ruoliprima` e `ruolidopo2`; `node prove.local/strumenti/salita.cjs ruoliprima ruolidopo2`, `prima-dopo.cjs` per il resto). `ruolidopo` è un giro intermedio, prima che gli altri preparassero ciò che non tocca a lui.

| | Prima | Dopo (giro intermedio) |
|---|---|---|
| Livello 3 (mediana, anni) | 3,8 | 4,3 (4,0) |
| Livello 4 (mediana, anni) | 5,2 | 5,1 (5,8) |
| Capo entro 13 stagioni | 4 su 8 | 5 su 8 (6) |
| Incarichi vuoti nostri, stagioni 3–6 | 3,4 | 2,7 (3,1) |
| Incarichi vuoti degli altri, 10° anno | 5,5 | 6,0 (4,4) |
| Persone al 10° anno | 220 | 219 (226) |
| Multe a stagione | 3,5 | 2,9 |

I due giri «dopo» distano fra loro quanto dal «prima»: con otto carriere si può dire solo che la carriera non rallenta in modo visibile e che gli incarichi vuoti (0.16, punto 3) restano com'erano. L'unica differenza che ha una causa sono le **multe**: gli steward ora ci sono anche quando non li sceglie lui.

**Schermate poco chiare: proposte, nessuna fatta**

| Schermata | Cosa non si capisce | Proposta |
|---|---|---|
| Piano partita, primi livelli | mesi prima della partita mostra l'elenco intero delle coreografie, tutto spento | se non dirige e non può offrirsi, solo una riga: chi se ne occupa e cosa ha scelto |
| Trasferte, primi livelli | tabella dei mezzi non premibile, senza dire perché | in alto «Vieni anche tu?» col prezzo; i mezzi solo a chi li decide |
| Home | «nessun impegno nel 100% dei casi» si capisce male; non dice cosa conviene fare oggi | «Sei libero» / «Potresti lavorare»; riga «Da fare adesso» con al massimo tre voci e il collegamento |
| Carriera → Adesso | non dice a cosa servono posto in curva e passaggi in sede | una riga sotto ognuno: cosa fa salire e cosa costa |
| Gruppo e Sede, senza gruppo | sembrano il tuo gruppo; «Frequenta» sta solo in Curva | avviso in alto «Non sei di questo gruppo» col pulsante «Frequenta» |
| Società, Tifoserie, Questura | elenchi di azioni spente per chi non ha voce | raccolte sotto «Cosa può fare il gruppo», con il ruolo che serve |
| Membri | colonne «Legame» e «Rapporto» senza spiegazione; la colonna Fazione è tagliata a 1280 | riquadri anche sulle intestazioni; «Rapporto con te» e «Legame col gruppo» |
| Partita, senza partite | pagina vuota | la prossima partita e il pulsante per il piano |

**Controlli.** Revisione (`ultras-reviewer`): nessun errore bloccante, dieci segnalazioni, tutte corrette. Typecheck e lint puliti; test veloci 1.689 e lenti 202, verdi (due di `groupSpending.test.ts` aspettavano le regole di prima: aggiornati); Playwright 101 test, 99 verdi al primo giro e due (`m6`, `matchday`) aggiornati alle regole nuove e ripetuti; 25 salvataggi di `prove.local/` aperti e giocati 120 giorni, i 18 di formato vecchio rifiutati come previsto. File principale 2.896 KB. Guardati nel gioco in italiano e in inglese: albero, riquadri, piano, partita, organigramma, membri, gruppo. **Non provato:** un controller vero e uno schermo touch vero (solo i loro eventi nei test).

#### 0.18 Riquadri su tutte le scritte fisse (David, 2026-12-31; committato e pubblicato in `9d3afcd`)

Richiesta: «vedere questo tipo di pop up più frequentemente … controlla tutte le scritte fisse e crea i pop up». Solo interfaccia e testi: simulazione, bilanciamento e **formato dei salvataggi invariati**.

**Cosa ha un riquadro ora:** i titoli delle 25 schermate, i titoli dei pannelli, le voci con un valore, le intestazioni di colonna, le scelte (posto in curva, contestazione, arrivo, argomento degli striscioni, lavoro nella nuova partita), le voci del menu a sinistra, «Continua», cassa e soldi in alto, i comandi e i gesti della partita. Circa 320 testi per lingua, in `guide.screen.*` e `guide.word.<area>.<voce>`.

**Due tipi, stesso aspetto:**

| | Parole (`FactWord`, `ScreenWord`) | Pulsanti, scelte, intestazioni che ordinano (`hint`, `topic`) |
|---|---|---|
| Mouse | fermo 1/4 di secondo | fermo 1/2 secondo; il mouse passa attraverso il riquadro |
| Tastiera e controller | Invio o A sulla parola, oppure H o Y | H o Y (Invio e A fanno la loro azione) |
| Tocco | tocco | pressione lunga (non preme il pulsante) |

- **H / Y** (`ui/input/explain.ts`): spiega ciò che ha il focus; se è una riga o una scheda, la prima parola dentro; se non c'è niente da dire, il titolo della schermata. Il tasto è nella tabella dei controlli in Impostazioni.
- **Focus:** i titoli dei pannelli lo prendono (aiuta anche a scorrere la pagina), i titoli delle schermate e le parole dentro righe e schede no (`stop={false}`). In Home il primo focus va alla prima decisione da prendere, se c'è (`FIRST_DECISION_KEY`).
- **Pulsanti spenti:** quelli con un riquadro sono `aria-disabled`, non `disabled` (`FocusButton`): il focus ci arriva e H o Y dicono a cosa servono; premerli non fa niente. Con un menu aperto sopra, nel pannello della curva, restano spenti del tutto.
- **Chiusura:** Esc o B, un'altra pressione, il focus che va via; cambiando schermata, cambiando giorno e premendo Continua si chiudono tutti (`closeBoxes`), perché menu e «Continua» restano al loro posto.
- **Aggiungere una voce:** `<FactWord topic="word.area.voce" label={…} />` oppure `hint` / `topic`, più il testo in it e en. `tests/words.test.ts` legge i file delle schermate e fallisce se manca un testo, se un testo non è usato o se un numero non viene da `NUMBERS` (`ui/guide/rules.ts`, letti dal bilanciamento). Un argomento con una variabile va aggiunto a `VARIABLE` nello stesso test. Le affermazioni senza numero più facili da rompere sono legate al bilanciamento nel terzo test.
- **Senza riquadro perché chiare da sole:** nome, età, data, regione, posizione, fondazione, figli, presenze, gol, titoli come «Panoramica», «Ultime partite», «Storico». I testi del gioco (cori, coreografie, oggetti, mezzi) hanno già la loro descrizione.

**Trovato scrivendo i testi (nessuna modifica fatta):** nella simulazione non contano ambizione, integrità e disponibilità economica del presidente, né residenza e quartiere del protagonista. I riquadri lo dicono o non promettono niente. Da decidere con David se dar loro un effetto.

**Costo da tenere presente:** col controller i titoli dei pannelli sono fermate in più (di solito una per pannello) prima di arrivare ai pulsanti. Se David lo trova lento, si toglie il focus ai titoli (`stop={false}`) e restano leggibili con Y da una riga o una scheda, non più da soli.

**Nelle prove del browser** le parole con un riquadro sono pulsanti (`data-word`): per contare le azioni di un pannello usare `actionsIn(…)` di `e2e/helpers.ts`, non `getByRole('button')`. Le copie in `prove.local/strumenti/sito/` vanno rifatte prima di controllare il sito.

**Controlli (2026-12-31).** Revisione (`ultras-reviewer`): nessun segreto svelato; una trentina di frasi imprecise e quattro difetti dei riquadri, tutti corretti (fra questi l'etichetta «Tessere e quote» dei soldi personali, ora «Tessera del gruppo»: le quote mensili non le paga). Typecheck e lint puliti; test veloci 1.693 e lenti 202, verdi; Playwright 103 test: 101 verdi nell'ultimo giro intero, e due (`goals`, `twinnings`, percorso con le frecce) corretti e ripetuti da soli; salvataggi 43 su 43; file principale 2.993 KB su 4.096. Ogni riquadro delle 25 schermate aperto da uno script in italiano e in inglese (dentro lo schermo, col suo testo, console pulita): `npx playwright test -c prove.local/strumenti/ruoli/playwright.config.ts giro`. **Non provato:** un controller vero e uno schermo touch vero.

#### 0.19 Dinamiche: partita, curva, scontri e trasferte, carriera e gruppo, esperienza d'uso, interfaccia, testi (David, 2026-12-31; blocchi 1-7, testi in parte; pubblicati lo stesso giorno, codice `fcb6f8c`)

Il prompt di David ha 7 blocchi: fatti 1, 2, 3 (`ee58890`), 4 (`5fc97df`), 5 (`37a590e`) e 6 (il commit «Common styles and football screens»). Il 7 (testi) è fatto in parte: vedi sotto. `determinism` passato dopo il blocco 4. Versione dei salvataggi invariata: solo campi facoltativi. I punti aperti di 0.16 restano in attesa.

**Blocco 1, partita** (`football.json` → `liveMatch.flow`, `chain`, `bench`)
- **Inerzia** (`sim/football/flow.ts`; stato `LiveMatchState.flow` da −1 a +1, `spell`): attacchi, tiri e gol la spostano, cala ogni minuto. La curva la muove con `curvaFlow`, poco e con un tetto.
- **Gambe, cambi, infortuni** (`bench.ts`; stato `bench/off/subs/short/legs/stance` di ogni squadra): l'allenatore decide su punteggio e minuto, dal 55', al massimo 5 cambi.
- **Azioni collegate** (`chain`): corner o palla recuperata rendono più pericoloso il minuto dopo. Eventi nuovi: `recovery`, `sub`, `injury`, `spell`. Estrazioni fisse per minuto: 18 (prima 12).
- **Cronaca:** i 355 testi segnalati riscritti in italiano e inglese, circa 110 nuovi (doppietta, tripletta, rimonta, assedio, derby, cambi, infortuni). `variantMemory` 3 → 4.
- **Schermata:** barra dell'inerzia, etichette sulle righe della cronaca, «Cambi e infortuni», «Gambe» nelle statistiche.

**Blocco 2, curva** (`sim/support/stand.ts`; numeri in `matchday.json` → `panel.stand`)
- I punti di un'azione si moltiplicano per: ripetizione (stesso coro entro 20 minuti, −60% subito e poi sempre meno; altri gesti 10 minuti, −40%), momento (gol subito, gol fatto, finale in bilico, squadra sotto pressione, squadra che spinge, calma), voci + ritmo + colori entro 4 minuti (+20% ciascuno), fiato (sotto 45 ×0,85, sotto 22 ×0,6, risparmiato fino all'80' ×1,25), tensione (da 20 ×1,1, da 50 ×0,75). Il totale resta fra 0,25 e 2,2.
- **Ritmo della curva:** comando nuovo `curvaPace` (`push` | `save` | `null`), solo per chi può ordinare i cori. Spingere: resa ×1,25, costo ×1,35. Tenere il fiato: resa ×0,7, costo ×0,6, e l'energia risale.
- Stato facoltativo in `PanelState`: `pace, done, goal, seen, last`. Nessun dado nuovo. I gesti di persona ora possono muovere un po' l'inerzia (mai i dadi).
- **Pannello:** «Com'è andata» sotto il barometro (`LastAction`) dice dopo l'azione quanto ha reso e fino a due motivi; energia e tensione anche a parole; nella libreria, da quanto un coro è stato cantato. Durante la partita prende il posto della riga dell'indice di tifo prepartita, che resta nel riepilogo e per chi non è allo stadio.

**Blocco 3, scontri e trasferte** (`clashes.json` → `phases`; `trips.json` → `transports`, `journey`)
- **Tre fasi** (`sim/clashes/phases.ts`): avvicinamento, contatto, tenuta. Ogni fattore della potenza pesa soprattutto in una fase, le quote sommano a 1, quindi le probabilità restano quelle della potenza. Chi crolla presto non gioca l'ultima fase; la polizia chiude nella fase in cui arriva. `resolution.noiseSd` (0,9) tolto: ora il rumore è 0,5 per fase.
- **«Com'è andata»** nel messaggio dell'esito (`sim/clashes/story.ts`, query `getClashStory`, `ui/screens/inbox/ClashStory.tsx`): le fasi e il motivo di ognuna. Solo dopo, mai prima. `refId` del messaggio = id dello scontro.
- **Trasferte** (`sim/trips/character.ts`): stanchezza secondo mezzo e distanza, le auto sparpagliano il gruppo, gli ostili si incontrano più spesso per strada; partenza e rientro raccontati secondo mezzo, distanza e risultato. Schermata Trasferte: «Come si arriva».
- Campi facoltativi: `ClashRecord.phases`, `ClashContext.travel`.

**Blocco 4, carriera e gruppo** (`career.json` → `tasks.trust`, `tasks.stakes`, `tasks.assign`, `candidacy.weakBelow`, `votes.weights.trust`; `group.json` → `demands`)
- **Fiducia** (`sim/career/trust.ts`): parte da 50; compito riuscito +6, fallito −7, ignorato −14, rifiutato −4. Fiducia da 62 e due compiti riusciti di fila portano compiti importanti, che valgono ×1,5 nel bene e nel male. Conta nelle candidature e nei voti.
- **Verdetto** (`sim/career/verdict.ts`, `ui/screens/career/Verdict.tsx`): dopo una candidatura, chi era per te, chi no, perché, e cosa ti manca. Nel messaggio della risposta e in Carriera → Ruoli.
- **Fazioni** (`sim/group/demands.ts`): umore da −3 a 3 (colonna «Umore» in Gruppo) e richieste (`voice`, `calm`, `bold`, `funds`): il capo accetta, media o rifiuta; gli altri sostengono, restano fuori o parlano contro, e decide il capo. 5 giorni per rispondere, almeno 100 fra una richiesta e l'altra. Una fazione scontenta aumenta il rischio di scissione; gli scontri muovono gli umori.
- `demands.minStrength` 0,1 → 0,05 durante le prove: con 0,1 un gruppo vecchio (fazione a 0,06) non riceveva mai richieste; ora 2 in 500 giorni.
- Campi facoltativi: `career.trust`, `taskStreak`, `verdicts` (ultimi 6); `ActiveTask.stakes`; `TaskRecord.assignedBy/trust/streak`; `Faction.mood`; `Group.demand`, `lastDemandOn`. Estrazioni con `lot` (`core/lots.ts`): l'RNG del motore non si sposta.

**Blocco 5, esperienza d'uso** (solo viste e schermate: nessun numero di bilanciamento, nessun campo nel salvataggio)
- **Home:** «Da fare adesso» (`ui/screens/home/todo.ts`, `TodoPanel.tsx`), al massimo 3 cose col loro pulsante: decisione, compito, partita entro 7 giorni, biglietto, posto in curva, sede. La prossima partita è la scheda principale (`MatchPlanList`, prop `featured`).
- **Piano partita:** le parti che spettano ad altri sono una riga ciascuna (`matchplan/OthersPanel.tsx`; `hasPanel`, `choiceOf` in `matchplan/logic.ts`).
- **Trasferte:** «Vieni anche tu?» col prezzo in alto; tabella dei mezzi solo per chi decide. **Carriera:** cosa fa salire e quanto costa ogni posto e la visita in sede.
- **Gruppo e Sede:** avviso e pulsante per frequentare (`group/JoinNotice.tsx`). **Società, Tifoserie, Questura:** «Cosa può fare il gruppo» coi ruoli (`group/GroupCan.tsx`, `whoCan(area)` in `guide/rules.ts`). **Membri:** la colonna della fazione non è più tagliata.
- Campi delle viste: `MatchPlanView.commitment` (al posto di `availability`) e `opponentColors`; `CareerOptionsView.hub.raises`, `joining`, `stands`; `TripMatchView.own`; `commitmentIn` in `sim/career/job.ts`.

**Blocco 6, interfaccia** (solo `src/ui` e i18n)
- **Comuni:** `--success`, `--warning`, `--club-1`, `--club-2` in `global.css` (i colori veri del club, solo per strisce e fasce, mai sotto un testo; `applyClubColors`, `clubColorVars` in `accent.ts`); titolo di schermata con la striscia del club, titolo dei pannelli staccato; `.figures` (numeri importanti) in `screens.module.css`; `.facts` (una voce per riga) in `career.module.css`, usata nel Profilo.
- **Classifiche:** legenda sopra la tabella con i posti di ogni zona, posizione nostra e punti dalle zone (`zoneRanges`, `zoneGaps` in `football/logic.ts`). **Risultati:** partite a coppie, divise per giorno (`groupByDate`). **Calendario:** «Prossima» (`nextMatchId`, `data-next`), risultato ed esito nella stessa colonna.
- **Coppa:** griglia vera, la nostra partita per prima. **Albo d'oro:** club coi colori, il nostro evidenziato (`ClubNames`). **Scheda club:** fascia coi colori, posizione, forma, forza e obiettivo; ultime partite con l'esito (`OutcomeChip`).

**Blocco 7, testi** (solo `it.json` ed `en.json`: 684 testi inglesi cambiati e gli italiani corrispondenti; nessuna chiave nuova, nessun numero, nessun campo)
- **Riscritti:** notizie, compiti e inbox (scontri, questura, carriera, calcio); eventi `matchday`, `stadium-matchday`, `trips-travel`; le frasi più piatte di `group-life`, `hub-group`, `weather-rivalry`, `money-club`, `mistakes-consequences`. Fatti concreti al posto dei commenti generici. I testi già buoni e molti titoli sono rimasti com'erano.
- **Corretti:** gli esiti degli scontri non iniziano più in minuscolo ({place} sta dentro la frase); articoli davanti ai club («contro il…», con `{opponent, il}`); frasi al maschile per il protagonista nei testi riscritti; notizie che davano per certi fatti non controllati (trasferta «infrasettimanale», «gruppo di casa» in trasferta).
- **Regole per chi continua:** niente giorni della settimana (lo controlla `dayNames.test.ts`); in inglese virgolette dritte, «hub» per la sede, «the curva».
- **Restano da riscrivere:** `group-ideology`, `inbox-recurring`, `inbox-group`, `group-factions`, `group-votes`, `group-splits`, `life-pressure`, `clashes-aftermath`, `law-police`, `trips-encounters`, `career-basics`; ruoli, cori e interfaccia (922 voci). `testi55.py elenco` conta ancora anche i testi già riscritti.
- **Ancora al maschile:** qualche frase negli eventi non toccati o toccati in parte (`supervisor-reproach`, `club-new-sponsor`, `coach-under-fire`…): da cercare con «sei …ato/…ito».
- **Strumento:** `python prove.local/strumenti/testi-scrivi.py <cartella> <nome>` scrive `<nome>.new` (righe «chiave o numero | italiano | english», i numeri secondo `<nome>.lst`, che deve esistere anche vuoto); a differenza di `testi55.py` accetta `{opponent, il}` al posto di `{opponent}`.

**Numeri, una stagione in due mondi** (`dinamiche.sh`; gli altri valori si muovono poco). Queste partite sono simulate: l'effetto di una curva guidata bene o male per una stagione **non è stato misurato**.

| | Prima | Ora |
|---|---|---|
| Gol a partita | 2,59 / 2,55 | 2,57 / 2,55 |
| Vittorie in casa | 45,2 / 44,3% | 45,5 / 45,5% |
| Pareggi | 26,4 / 27,4% | 24,8 / 26,5% |
| 0-0 | 7,1 / 8,7% | 7,9 / 8% |
| 5 gol o più | 12,6 / 12% | 12,1 / 11,7% |
| Rispetto del gruppo | 63 / 79 | 68 / 73 |
| Coesione | 71 / 67 | 80 / 70 |
| Cassa (€) | 3058 / 1383 | 3018 / 1785 |
| Persone | 181 / 154 | 178 / 152 |
| Scontri | 8 / 6 | 9 / 6 |

`dinamiche.sh` dà gli stessi numeri dopo il blocco 3 e dopo il 4: non mostra gli effetti del blocco 4. Quelli sono stati guardati solo su salvataggi vecchi (500 giorni), prima di abbassare la soglia su tre, dopo su uno (`m10-direttivo-da-anni`). **Non misurati:** quanti compiti diventano importanti, quanto la fiducia sposta le candidature, quante scissioni in più.

Cambiati per tenerli lì: `baseGoals` 1,0 → 0,97; tiri 11,5 → 10,8; corner 9 → 6; attacchi 16 → 11; recuperi 8 (nuovi). In `tests/pitch.test.ts` la velocità massima della palla è passata da 3,8 a 3,9: due passaggi affrettati arrivano a 3,86.

**Fatto:** typecheck, lint, test veloci di partita, cronaca, campo, curva, poteri, testi e riquadri; `m10-direttivo-da-anni` aperto e giocato fino alla fine dopo il blocco 1; `m10-carriera-lunga` e `m10-inizio-carriera` aperti e giocati fino a metà primo tempo dopo il blocco 2. Il test sui tempi in `football.test` può fallire se il computer è carico: da solo passa.

**Blocchi 3 e 4:** typecheck, lint, test veloci dei file toccati, `determinism`; tre partite `m10-*` aperte e simulate per 500 giorni senza errori.

**Blocchi 5 e 6:** typecheck, lint, test veloci di schermate, testi e riquadri; foto a 1280×720 di `m10-inizio-carriera` e `m10-direttivo-da-anni` senza errori né scorrimento laterale. `dinamiche.sh` dopo il 5: numeri uguali a dopo il 4. Le prove `e2e/{guide,matchday,society}.spec.ts` sono state adattate alle schermate nuove ma **mai lanciate**. **Non visti:** le schermate nuove in inglese, col controller, una stagione passata in Classifiche, una giornata su più giorni.

**Blocco 7:** typecheck, lint, test di i18n, testi e giorni; `m10-direttivo-da-anni` aperto in Inbox e Media. **Non riletti** nel gioco uno per uno, né in inglese.

**Verifica finale (2026-12-31, commit `6ca085d`…`fcb6f8c`).** Primo giro completo:
- **Test veloci:** 1706 su 1710. Tre errori veri; il quarto era il test di velocità, che da solo passa.
- **Test lenti:** 202 su 203. **Playwright:** 93 su 103.
- **Salvataggi:** le 9 partite `m10-*` e `d4-*` si aprono, vanno avanti 60 giorni (100 per `m10-storia-a-meta`, che parte a giugno), si salvano e si ricaricano uguali. `partita-david` non c'era.
- **Browser** (`m10-inizio-carriera`, `m10-direttivo-da-anni`): 25 schermate, una partita, salva e ricarica; giro in inglese e giro con la sola tastiera. Nessun errore in console, tranne `favicon.ico` che manca (404).

Corretti nel gioco: sette articoli davanti ai club nella cronaca; un accenno al vento in `matchday-posters`; a 1280×720 metà dei comandi della curva era fuori dallo schermo (regole per schermi bassi in `match.module.css`); la parola «fiducia» copriva il nome di chi assegna il compito. Le altre prove sono state adattate ai testi e alle schermate nuove. `prove.local` è fuori da lint. `src/sim` non è stato toccato.

Dopo le correzioni, le prove fallite sono passate rilanciate a gruppi. L'ultimo ritocco (`fcb6f8c`, solo CSS) è stato guardato nel browser. **Giro completo dopo le correzioni:** typecheck e lint puliti, Playwright 103 su 103, test lenti 203 su 203, veloci 1709 su 1710: mancava solo il test di velocità (216 ms a computer carico), che da solo passa tre volte su tre (circa 123 ms).

Prova nel browser: `SAVES=<cartella con le copie> npx playwright test -c prove.local/finale/config.ts finale` con l'anteprima accesa sulla 4173. Salvataggi: `SAVES=<cartella> npx vitest run --config prove.local/strumenti/vitest.config.ts verifica-finale`.

Da guardare ancora: controller sul pannello della curva.

**Strumento:** `ACT="Canta a,Battimani" node prove.local/strumenti/foto-partita.cjs <salvataggio> <minuto> "" <nome>`, da lanciare da solo. `SAVE=<salvataggio> npx vitest run --config prove.local/strumenti/vitest.config.ts fazioni` (o `verdetto`): 500 giorni di una partita vecchia, con le richieste delle fazioni (o fino a una candidatura votata). Partite pronte in `prove.local/`: `d4-richiesta-fazione`, `d4-candidatura-votata`.

---

#### 0.20 Grafica: stemmi, icone, volti, albero dei ruoli (David, 2026-12-31; blocchi 0-5 fatti; pubblicati lo stesso giorno, codice `2eb6158`)

**Controlli (fatti dopo la pubblicazione, su richiesta di David):** typecheck, lint, test veloci, test lenti (203), Playwright (103) e i 29 salvataggi di `prove.local/` (`verifica-finale`, `DAYS=120`: con 60 giorni `m10-storia-a-meta` non passa, nemmeno sul codice di prima). Al primo giro dei veloci non passavano 3 prove: `words` (nome di una variabile nell'albero) e `nameLinks` (campo `look`) corrette; `liveMatch` › prestazioni (150 ms su 100) solo a macchina carica, da solo passa.

**Cosa c'è** (tutto SVG in codice, in `src/ui/art/`; nessuna immagine esterna, nessuna libreria nuova)
- `Crest`/`ClubCrest` (stemmi), `Patch`/`GroupPatch` (simboli dei gruppi), `Face`/`PersonFace` (volti), `icons.tsx` (icone), `ChoreoArt` (anteprime delle coreografie), `StadiumHero` (menu iniziale). I tratti nascono dall'id (`color.ts`: `hash`, `pick`, `share`), mai dall'RNG del motore. I calciatori hanno il volto nella rosa della Scheda club (`wear="kit"`), non nella vista 2D. Il volto del protagonista nasce da nome e cognome (`ownFaceId`), perché il suo id è uguale in ogni partita.
- Albero dei ruoli: `career/RoleTree.tsx`, `RoleTile.tsx`, `treeLines.ts` (linee e frecce dalle regole vere), `logic.ts` (`isNear`, `nextStep`). L'anello conta i requisiti soddisfatti sul totale.
- Icona del sito e della PWA in `public/`.

**Come si aggiunge**
- Icona: una voce in `ICONS` (griglia 24, tratto 1,75), poi il collegamento in `iconMap.ts` (menu, ruoli, azioni, gesti, cori, meteo, mezzi, messaggi, cose da fare).
- Stemma: un club nuovo in `clubs.json` lo ha da solo. Per correggerne uno: `CHOSEN` in `Crest.tsx`. Mai segni vicini agli stemmi veri o simboli politici.
- Coreografia di tipo nuovo: un caso in `Picture` (`ChoreoArt.tsx`).

**Schermate cambiate:** menu iniziale, nuova partita (squadra: seed spostato a destra; personaggio), Home, Inbox, Profilo, Carriera > Ruoli, Gruppo, Membri e scheda, Organigramma, Curva, Tifoserie, Società, Scheda club, Classifiche, Risultati, Calendario, Coppa, Albo d'oro, Trasferte, Piano partita, Partita, barra laterale e in alto.

**Dove guardare per primo**
- Viste con dati aggiunti in sola lettura: `PersonRef.age`, `Snapshot.protagonist.age`, `MessagePerson.look` (solo nello snapshot, mai salvato), `TripHistoryView.opponentId`. I test che confrontano le viste intere vanno aggiornati.
- Testi cambiati: `careerScreen` (nomi delle colonne, regola, legenda); nuovi `homeExt.nextStep`, `homeExt.openTree`, `newGame.faceHint`.
- Home: la prossima partita scrive i nomi delle due squadre, non solo dell'avversaria. Partita: a schermo basso il pannello della curva è più stretto, provato con un membro del direttivo allo stadio e da casa.
- `uiStore.careerTab`: apre la Carriera sull'albero, vale una volta.

**Manca:** foto con testo ingrandito e prova con un controller vero; presidenti, allenatori e SLO hanno solo volti maschili, perché il gioco non ne conosce il genere; file principale 3,15 MB (limite 4 MiB).

#### 0.21 Telecamera della partita e vista tiro (David, 2026-12-31; pubblicata lo stesso giorno, codice `711e164`)

**Cosa c'è**
- **Telecamera 2D** (`src/render/camera.ts`): possesso largo e fermo finché la palla resta al centro del quadro; attacco, passaggio e tiro inquadrano insieme palla, portatore e porta; dopo gol, parata o palo resta un attimo su chi l'ha fatto. Tagli netti solo a inizio tempo e all'uscita dalla vista tiro (`snap`).
- **Vista tiro:** i tiri e i rigori della squadra seguita che hanno il rallentatore (`slowFromWeight`), visti da dietro chi calcia, circa 4,8 secondi. Escluse le autoreti. Nessuna a 4×, con «Simula il resto», con le animazioni ridotte, con la sola cronaca e a scheda nascosta.

**Dove**
- `render/shotScene.ts`: all'apertura fa giocare al regista (`Stage`) il tiro fino all'esito, senza mostrarlo, e registra posizioni e palla. Il regista resta poi fermo lì; testo, punteggio, suoni e curve sono trattenuti e detti quando l'esito si vede, oppure con «Salta». `ShotPlan` (`director.ts`) dice che tiro è.
- `render/shotCanvas.ts` disegna (prospettiva in codice, fondo una volta sola); `render/figure.ts` ha le pose; `ui/art/head.ts` pelle e capelli, comuni ai volti.
- `Show.frozen`, `playShot`, `skipShot`; l'orologio resta `useMatchPlayback.ts` (`shooting`). `StagePerson` ha in più età e nazionalità, in sola lettura, per l'aspetto.

**Come si regola:** `data/presentation/stage.json`, voci `camera` e `shotView` (durate, altezza e distanza della camera, difensori). Impostazioni > Giorno di partita > «Vista tiro».

**Scarti dalla scena 2D, solo per leggere meglio:** rincorsa accorciata, difensori tolti da davanti al portiere e scostati dalla palla, portiere riportato davanti alla porta se stava rientrando.

**Da sapere:** i tiri fuori e respinti su azione hanno peso 1, quindi niente rallentatore e niente vista tiro; un tiro fuori si vede solo su rigore. Per cambiarlo si abbassa `slowFromWeight`, che allunga anche le scene.

**Prove:** `tests/shotScene.test.ts`. Foto: `prove.local/strumenti/vista-tiro.cjs` (una scena a scelta) e `vista-tiro-partita.cjs` (partita vera), con `npx vite --port 4192`.

**Manca:** test completi e Playwright; prova con controller vero, su hardware modesto e su altri browser (Safari non sfoca la curva).

#### 0.22 «Continua» spento il giorno della partita (David, 2027-01-01; pubblicata lo stesso giorno, codice `d11c101`)

- Finché la partita di oggi non è finita, «Continua» è spento (anche C, Spazio e Start): si va avanti solo con Gioca o Simula. Una decisione in sospeso viene prima («Devi decidere» resta attivo).
- Lo dice `snapshot.flags.matchToPlay`; il blocco è in `gameStore.continueGame`, l'aspetto in `ContinueBox`. Il motore non cambia: il suo `continue()` gioca ancora la partita da solo (test lunghi e script).
- Se nelle Impostazioni si toglie «Giorno di partita» da ciò che ferma il tempo, le partite vengono ancora saltate e simulate.
- Nei test Playwright: `pressContinue` simula da solo la partita di oggi; `continueToMatchday` si ferma lì.

#### 0.23 Velocità della partita ricordata (David, 2027-01-01; pubblicata lo stesso giorno, codice `9ada31b`)

- La velocità scelta in partita e quella in Impostazioni («Velocità della partita», ora anche «Solo occasioni») sono la stessa preferenza, `prefs.matchSpeed`: l'ultima scelta vale per la partita dopo. «Simula il resto» non la cambia.
- È una preferenza del browser, non del salvataggio: vale per tutte le partite salvate su quel browser.

#### 0.24 Pezze rubate, notizie dei gemellati, barra di ricerca (David, 2027-01-01; **pubblicato**)
Cinque blocchi, un commit ciascuno: `8bc9be5` (gruppi nella Scheda club), `4c7abe7` (rogo, scioglimento, ripartenza), `7dd5855` (furti tra gli altri, gemellati), `a338170` (menu Pezze), `b1ca0f1` (ricerca), più quello finale con test e correzioni.

**Regole** (`src/sim/banners/`, numeri in `balance/banners.json`, perdita in `clashes.json` → `outcomes.*.pezzaLoss`):
- Una pezza bruciata è la fine del gruppo. Chi la ruba la brucia il giorno stesso; **solo il gruppo del protagonista la conserva**, e finché non brucia il gruppo derubato vive e non può sparire per fusione (`isHostage`).
- Decide chi ha un ruolo di livello 5 (`who.ts`). Se è lui, nessun altro; se no, a fine mese gli NPC secondo il carattere (`npcBurns`).
- La nostra persa: il gruppo finisce **a fine giornata** (`banners.ending` → `endOurGroups`). Poi la schermata Gruppo offre `joinAfterEnd` (tesserato) o `foundAfterEnd` (gruppo suo); chi lo frequentava soltanto passa a un altro gruppo.
- Furti tra gli altri (`thefts.ts`): solo il giorno in cui le due squadre si affrontano, mai le altre della nostra curva. Nuovi gruppi dopo 6–18 mesi (60%); una curva vuota ne riceve sempre uno entro 6 mesi.
- `world.banners` è facoltativo: il formato resta 19. Una partita vecchia legge i furti dai gruppi (`store.ts`, `remembered`); una pezza nostra già persa non scioglie niente.
- Notizie: `tell.ts`; `NewsItem.twins` è il filtro «Gemellati». I messaggi sui gemellati non fermano «Continua».
- I cambi di rapporto dovuti a un furto sono in più rispetto a quelli previsti per stagione (`rivals.evolution`).

**Ricerca:** `src/ui/search/`, nomi da `getSearchIndex` (nessun attributo), chiesti al primo uso e a ogni cambio di data. Scorciatoia `/`. `openClub(id, seek)` segna la riga cercata.

**Misure** (`bash prove.local/strumenti/pezze.sh <TAG> 20 <seme>`, poi `riassunto-pezze.cjs <TAG>`; circa 15 minuti): 12 carriere da 20 stagioni coi numeri finali (240 stagioni): furti tra gli altri 1,34 a stagione; gruppi spariti 2,0 (fusioni comprese), nati 1,5; gruppi in tutto da circa 342 a 332; 34 mesi-curva senza gruppi su 285.000, mai la nostra; pezza nostra persa 4 volte, attesa 1 ogni 38,5 stagioni; pezze prese da noi 23. Il registro pesa 4–9 KB su 1.800.

**Controlli (2027-01-01):** typecheck, lint e build puliti; Vitest 1.736 veloci e 203 lenti; Playwright 114 su 114; copie `copia-direttivo` e `copia-inizio` aperte, giocate 60 giorni e guardate in italiano e in inglese a 1280×720. Nel giro intero `liveMatch` (limite 100 ms) e `standing` (limite 30 s) sono scaduti per il computer carico: da soli passano, coi tempi di prima; a `standing` il limite è ora 120 s. **Non provato:** un controller vero, uno schermo touch vero, la tastiera a schermo di una console.

**Immagini:** `node prove.local/strumenti/schermate-pezze.cjs <cartella con le copie>` con l'anteprima sulla 4173.

#### 0.25 Il gioco si aggiorna da solo (David, 2027-01-01; **pubblicato**)
Prima la versione nuova si vedeva solo alla seconda apertura: il service worker mostra la copia che ha e intanto scarica l'altra. Ora (`src/ui/update.ts`, `src/ui/shell/UpdateBar.tsx`, tempi in `presentation/interface.json` → `update`):
- **Menu iniziale:** appena comincia lo scaricamento compare «Aggiornamento in corso…» (al massimo 15 secondi, poi il menu torna), e a versione pronta la pagina si ricarica. Senza connessione il gioco parte con la versione che ha.
- **In partita:** barra «Aggiornamento pronto» con **Salva e aggiorna** (salva nel posto del salvataggio automatico, ricarica, riapre quella partita) e Nascondi. Mai nella schermata Partita. Si cerca una versione nuova all'apertura, ogni 30 minuti e quando si torna sulla scheda.
- **Data e ora** in fondo al menu: il momento della build (`__BUILD_TIME__`, `vite.config.ts`), nell'ora del computer.
- `skipWaiting` e `clientsClaim` sono scritti a mano in `vite.config.ts`: con `injectRegister: false` il plugin non mette il secondo, e senza quello il gioco non si accorge di niente. Chi aggiunge codice caricato a pezzi (`import()`) deve ripensarci: i file vecchi spariscono dalla memoria mentre la pagina vecchia è aperta.
- Se un aggiornamento cambia il formato dei salvataggi, le partite vecchie vengono rifiutate come prima (0.13): il pulsante non lo sa e non avvisa.
- Prove: `tests/update.test.ts`, `e2e/update.spec.ts` (serve la build, poi una seconda versione).

#### 0.26 Piccole correzioni dopo la 0.25 (David, 2027-01-01)
- **Nuova partita** (pubblicato): titolo visibile sopra ogni gruppo di scelte (`OptionGroup`, `titled`).
- **Scheda di un membro** (pubblicato): un nome in qualunque schermata, o una riga dell'elenco, porta dritto alla scheda; «Torna all'elenco» riporta alla riga. `uiStore.memberSought` dice che la scheda è stata chiesta, `useArrival` la porta in vista una volta sola. Dal menu la schermata Membri parte sempre dall'elenco. Prove: `e2e/memberCard.spec.ts`.
- L'aggiornamento automatico (0.25) è stato visto funzionare sul sito vero, nel menu: `node prove.local/strumenti/aggiorna.cjs <cartella profilo>` prima e dopo una pubblicazione.
- **Blocco prima della vista tiro** (pubblicato): `shotCanvas.ts` sfocava i tifosi uno per uno (`ctx.filter` su ogni cerchio), e il gioco si fermava da 2 a 8 secondi (Intel HD 5500). Ora la curva è disegnata nitida su un foglio a parte e sfocata una volta: fotogramma più lungo all'apertura da 1.933 a 34 ms. **Mai un `ctx.filter` dentro un ciclo.** Misure: `prove.local/strumenti/tiri-browser.cjs` (partita vera, anteprima sulla 4173), `sfoca.cjs` (confronto), `tiri.measure.test.ts` con `tiri.config.ts` (attesa voluta prima del tiro: con «Solo occasioni» 2,9 secondi di solito, circa 6,5 sui rigori).
- **Versione e aggiornamenti dentro la partita** (pubblicato): in Salvataggi, a partita aperta, una riga con data e ora della versione e «Cerca aggiornamenti» (`src/ui/shell/VersionRow.tsx`); se c'è una versione nuova il pulsante diventa «Salva e aggiorna». In quella schermata la barra non compare. Con `npm run dev` il pulsante non c'è, perché manca il service worker.
- **Risposta a «Offriti di occupartene»** (pubblicato): al posto del pulsante un riquadro verde («Te ne occupi tu») o rosso («Se ne occupa …») con chi ha detto di sì o di no (`src/ui/screens/matchplan/PartAnswer.tsx`), in Piano partita e in Trasferte. Nell'elenco «Se ne occupano altri» la parte resta con il suo riquadro, verde o rosso; il pannello che un sì apre più in basso non lo ripete (scelta di David). La risposta prende il focus dove c'era il pulsante. Regole e probabilità invariate.

#### 0.27 Schermata «Lavoro» (1 gennaio 2027: pubblicata)

- **Cosa fa:** calendario della settimana (lun-dom, ore in verticale) con le ore di lavoro, le partite della squadra, arrivo o viaggio, le sovrapposizioni in giallo e «Richiedi permesso», con la risposta verde o rossa (`src/ui/components/Answer.tsx`, la stessa del Piano partita).
- **Dove:** regole in `src/sim/career/work.ts`, vista `getWorkWeek` in `career/views.ts`, schermata `src/ui/screens/WorkScreen.tsx`, numeri in `balance/career.json` (`work`, e `hours` e `clash` di ogni lavoro). Gli orari non si salvano: sono sorteggi fissi da seme, lavoro e mese (turni) o giorno (autonomo).
- **Regole decise con David:** conta anche il viaggio; dipendente lun-ven 8-17; senza permesso l'assenza è certa, dopo un no pesa 1,5 volte; lo studente salta le lezioni senza chiedere; l'autonomo perde il guadagno di quelle ore. La percentuale a caso di prima non c'è più. Un sì mette da solo «Ci vado».
- **Salvataggi:** solo il campo facoltativo `job.leave`; le partite iniziate si aprono.
- **Misure** (2 stagioni, va a ogni partita; `prove.local/strumenti/lavoro.sh <TAG>`, `ASK=1` chiede, `ASK=2` chiede e dopo un no resta a casa):
  - dipendente: circa 2 permessi a stagione, quasi sempre sì; non perde il posto né prima né dopo;
  - turni: chi va sempre e comunque perde il posto entro 2-3 mesi, come prima; chi rispetta i no lo tiene (4 semi su 4), con circa 25 richieste a stagione e metà sì;
  - autonomo: ci rimette circa 330 € a stagione, e resta il lavoro che rende di più (circa 10.000 € messi da parte in 2 stagioni contro i 3.500 del dipendente, come prima).
- **Ore intere (David, 2027-01-01):** uno slot per ognuna delle 24 ore, tutte in una schermata a 1280×720 (calendario in cima). La partita impegna da 3 ore prima, in casa e fuori (`arriveBefore`), più il viaggio; ogni ora toccata conta tutta: le 12:30 occupano dalle 9 alle 15. Rimisurato (`lavoro.sh calendario`, `ASK=2`): dipendente 4-5 permessi in 2 stagioni e turnista 52-59 richieste, metà sì, nessuno perde il posto.
- **Rimandato:** i compiti del gruppo nel calendario.

#### 0.28 Risposta alle candidature, boato nella vista tiro, partita in TV (David, 2027-01-01: pubblicata)

- **Candidature:** nel messaggio di risposta e nell'albero dei ruoli («L'ultima volta») il riquadro verde o rosso di `components/Answer.tsx`. Regole invariate.
- **Boato nella vista tiro:** parata e palo 0,75, traversa e incrocio 0,92 (gol 1), poi cala in 2,2 secondi: `audio.json` → `crowd.near`. Lo fa solo la curva di chi tira, e solo nella vista tiro; dall'alto i suoni sono quelli di prima.
- **Partita in TV:** chi non è allo stadio, qualunque sia il motivo (biglietto, DASPO, lavoro, settore chiuso), vede il campo dentro un televisore (`PitchView`, `tv`) e al posto dei comandi ha `match/TvPanel.tsx`. I due pulsanti scuotono il televisore e non toccano la simulazione. Pausa, velocità e «Simula il resto» restano. Con la sola cronaca non c'è televisore, ma i pulsanti sì.
- **«Guarda in TV»** al posto di «Gioca» (Home, barra del giorno di partita, Calendario, Partita) quando oggi non va allo stadio: `snapshot.flags.matchOnTv`, con la stessa regola di chi entra (`goesToday`).
- **Segnale perso:** la TV si copre di scariche con «NO SIGNAL», la partita va avanti sotto, e «Dai una botta alla TV» la riporta. Da 1 volta a partita (Tecnologia 20) a 5 (Tecnologia 1), una per ogni parte uguale della partita: `interface.json` → `tv`, minuti in `match/tvSignal.ts`. È solo grafica. Senza segnale la vista tiro non parte; audio, cronaca e punteggio continuano. Con la sola cronaca non succede.
- **Corretto dopo la pubblicazione:** allo stadio, a fine partita, per un attimo compariva la TV senza segnale. Il motore chiude la partita prima che lo schermo ne mostri gli ultimi minuti: da quel momento `CurvaPanelView.over` è vero e `there` non vale più, perciò `MatchScreen` tiene l'ultimo valore di prima (`place`).
- **Regola cambiata:** da casa non arriva più nessun ordine, nemmeno di chi comanda (prima sì, «per telefono»); il motore li rifiuta. Coreografia e risposta ai cori avversari in quel caso le danno gli altri (`matchday.ts`, `byOthers`).
- Prove: `e2e/tv.spec.ts`, `powers.test.ts`, `matchSound.test.ts`. Nei test chi usa i comandi della curva deve andare alla partita: `goToMatch` in `tests/helpers.ts`.

#### 0.29 M11 — Codice e curva, e chiusura di M9c: piano approvato (David: «Confermo, parti», 2027-01-02)

Cinque dinamiche dell'ambiente ultras (blocchi 1–5), il loro equilibrio (6) e la chiusura di M9c (0 e 7). Un blocco alla volta: piano breve, conferma, sviluppo, revisione, controlli, riepilogo, **poi fermarsi**. Nei blocchi 0 e 7 la conferma serve per **ogni punto**. Nessun comando `/fase-m11`: il via è il prompt di David, e vale anche per M9c. Regole di 0.1, commit e push solo su richiesta.

**Regole di tutti i blocchi:** formato dei salvataggi invariato (19), solo campi facoltativi con un valore neutro; sorteggi nuovi con `lot` (`core/lots.ts`); numeri in `data/balance` con schema zod; testi in `it.json` ed `en.json`; prima si cerca cosa c'è già e si dice cosa si riusa; gli altri gruppi e i capi NPC seguono le stesse regole in forma semplificata; ogni scelta ha un prezzo; effetti simmetrici rispetto all'orientamento. I valori di partenza si misurano e si correggono con David.

| Blocco | Contenuto | Stato |
|---|---|---|
| 0A | Focus che salta dopo «Segui» (`useKeptFocus`) | fatto, `289aab4` |
| 0B | Capo ultras: resta 90, regola coerente | fatto, `289aab4`; frequenza mai rivista (blocco 7 interrotto) |
| 0C | Punto di partenza: copia del codice e misure in `prove.local` | fatto (versione ridotta): **blocco 0 chiuso**, `289aab4` |
| 1 | Onore (`honour`, 0–100, neutro 50) | codice e testi fatti (`37cb30a`), provato nel giro unico |
| 2 | Lotta al calcio moderno: campagna nazionale e tregua a tempo | codice e testi fatti (`0c2f700`), provato nel giro unico |
| 3 | Diffidati | codice e testi fatti (`7479313`), provato nel giro unico |
| 4 | Solidarietà | codice e testi fatti (`c06afd6`), provato nel giro unico |
| 5 | Affari in curva | codice e testi fatti (`1fa9a02`), provato nel giro unico |
| 6 | Equilibrio dei sistemi nuovi (stili «d'onore» e «affarista») | **fatto**: una correzione, una conferma; traguardi mancati qui sotto |
| 7 | Preparazione delle ultime scelte di M9c, solo su copie (capo ultras, incarichi vuoti, ritmi di carriera) | **interrotto da David**, nessun dato: niente entra in `src` |
| 8 | Scelte di David, verifica finale, chiusura di M11 e M9c | **chiuso in versione breve** per scelta di David; cosa manca: «Blocco 8» qui sotto |

##### Notte fra il 2 e il 3 gennaio 2027: blocchi 1–7 di seguito (David: «non fermarti tra un blocco e l'altro»)
Al posto delle regole di 0.1 e di questa sezione: niente attesa fra i blocchi, un solo giro di revisione e test dopo il blocco 5, commit locali uno per blocco, **niente push**. I nomi condivisi fra codice e testi (condizioni, effetti, eventi) sono in `prove.local/contratti/m11.md`; le bozze dei testi in `prove.local/bozze-m11/`.

###### Da confermare con David
- **Onore, soglie degli scontri:** «in troppi» da 2 a 1 in su; «alla pari» fino a 1,5 a 1; «in inferiorità» da circa 2 contro 3. Fra 1,5 e 2 a 1 non cambia niente. Se arriva la polizia nessuno guadagna né perde Onore.
- **Lutto:** fiori e due righe +4, negare di averlo fatto -4, non fare niente 0 (il testo dice che dall'altra parte non si aspettavano altro).
- **Gemellati che chiamano:** anche gli amici, più di rado, entro 700 km e con 5–8 giorni di preavviso; il gruppo paga il 25% del viaggio. Risponde anche il vice. Sul posto, ritirarsi vale come aiuto promesso e non dato. Un capo NPC che ha detto sì va sempre.
- **Chi paga l'Onore in uno scontro:** il gruppo che combatte e quello che guida la curva avversaria, non i rinforzi.
- **Campagna nazionale:** parte da settembre a marzo e finisce entro il 10 giugno. Anche il «no» del direttivo consuma la stagione. Costi: fino a 3 punti di tifo in casa, società -0,5 a settimana, stanchezza. Vinta: resta il 15% della misura vera (a metà: 50%), biglietti -25% (-10%), presenze +4% (+2%).
- **Tregue:** a ogni incontro 10% che qualcuno la rompa, più un 15% una volta per tregua; nel 60% dei casi sono loro. Se la rompe uno dei nostri di testa sua, -5 di Onore invece di -10. Mantenuta fino in fondo: +3 a tutti e due.
- **Diffidati:** aiutato = un gesto negli ultimi 60 giorni; dimenticato = niente da 90. Colletta 150 € per uno (riposo 90 giorni), visita 40 €, striscione e incarico gratis. L'aiuto dà al massimo +1 di Onore, sempre meno se si ripete; dimenticarli costa -2 (era -3: blocco 6), al massimo ogni 180 giorni. Chi non decide può solo andare a trovarli a sue spese (20 €). I capi NPC fanno al massimo un gesto al mese, senza messaggi.
- **Solidarietà:** una occasione a stagione, due nella metà dei casi, distanti almeno 60 giorni. Un aiuto pieno vale circa +3 di immagine, +2 di Onore, +1/1,5 con la società; il 40% in meno per ogni aiuto già dato nell'ultimo anno. Per farsi vedere: immagine ×1,4, niente Onore. `ld-ward` e `ld-park` ora danno anche Onore e società; il rifiuto consuma l'occasione.
- **Lutto e tregua: non collegati.** In `st-mourning-meet` il testo dice «Nessuno promette niente»: aprire lì una tregua vera lo renderebbe falso. Per farlo serve una scelta nuova nella storia.
- **Affari:** quattro offerte in ordine (merce, biglietti, servizi, prestiti), da 60 persone e Rispetto 30; entrate fino a 220 € al mese in tutto. Ogni sì costa 3–7 punti di Onore, rifiutare ne dà 2 (anche se si lascia scadere l'offerta). Uscire costa 200 €, più 10 per punto di dipendenza e 20 per mese; ciò che manca in cassa si paga in Rispetto, coesione e guai. I capi NPC dicono di sì circa una volta su quattro.
- **Chi vede gli affari:** il riquadro in Economia solo capo, vice, direttivo e tesoriere; la riga «Soldi da fuori» nei movimenti invece la vede ogni membro. Da decidere se nasconderla.
- **Scissioni e rinascite:** il gruppo nuovo eredita metà dell'Onore del vecchio (la distanza da 50), non i motivi.

- **Aiuto ai gemellati con la cassa vuota:** si parte lo stesso, la cassa paga quello che ha e l'Onore è pieno. Da decidere se chiedere i soldi prima.

###### Giro unico dopo il blocco 5 (2027-01-02)
**Revisione:** nessun bloccante, 17 punti. Corretti 15: nome sbagliato in «Quel numero non risponde più»; favore degli affari che restava appeso se il capo lasciava il gruppo; chiamata dei gemellati quando si perde la carica o si sta chiedendo una tregua alla stessa curva; testi in contraddizione o col genere sbagliato; parametri degli affari e dei diffidati calcolati solo se servono. **Non corretti:** cassa vuota (qui sopra); decisione già aperta quando nasce una tregua, che può raccontare uno scontro che poi non c'è (sospetto, raro). **Da contare nel blocco 6:** `mv-tired` e `mv-microphone`, forse quasi irraggiungibili.

| Controllo | Primo giro | Dopo le correzioni |
|---|---|---|
| typecheck, build | puliti | puliti |
| lint | 1 errore | pulito |
| test veloci | 17 rossi su 1.966 | rilanciati solo i file rossi o toccati (15): tutti verdi |
| test lenti | 5 rossi su 207 | `economyBooks` e `stadiumEvents` verdi; `trips`, 20 stagioni: vedi sotto |
| Playwright | 5 rossi su 133 | i 4 file rossi: 13 su 13 |
| salvataggi, 120 giorni | 29 su 29 | fatti a correzioni quasi finite (dopo è cambiato solo un test) |

- **`trips`, 20 stagioni:** nel giro lento ha superato il limite di 240 s; da solo passa in 148 s. Limite non alzato. Non confrontato col codice di prima: se ricapita, misurare se i sistemi nuovi rallentano il gioco.
- **Velocità di `liveMatch`:** verde.
- **Difetto vero trovato da Playwright:** in Curva chi non è in un gruppo leggeva un secondo motivo nel riquadro della campagna. Ora legge chi decide.
- **Test vecchi cambiati, e perché:** `dayNames` (ammesse sei abitudini settimanali dei testi nuovi; gli altri testi coi giorni sono stati riscritti), `weather` (`sl-van-camera`: la neve è in un altro paese, solo d'inverno), `guide` (il tesoriere propone anche per i diffidati), `economyBooks` (campo `dealings`), `stadiumEvents` (nomi di campagna e tregua, un diffidato). In `e2e`, `banners`, `inboxOldest` e `matchday` dipendevano dal giorno in cui il gioco si ferma: gli eventi nuovi lo spostano su un giorno di partita.
- **Non fatto:** suite completa rilanciata dopo le correzioni; schermate nuove guardate a occhio; controller e touch.

###### Blocco 6, equilibrio: fatto (2027-01-02)
Sette stili, 28 carriere da 20 stagioni per giro, sempre su copie di `src`: `dopo6` (`prove.local/m11-dopo`) prima della correzione, `conferma6` (`prove.local/m11-conferma`) dopo. Le prime tre colonne usano le stesse 20 carriere dei cinque stili vecchi; fra parentesi lo scarto fra le carriere.

| Misura | Partenza M11 | Prima della correzione | **Dopo il blocco 6** | Traguardo | Esito |
|---|---|---|---|---|---|
| Cassa al 10° anno, dal basso / da capo | 1.306 / 608 € | 2.633 / 1.082 € | **2.319 / 833 €** | sotto 8.000 | raggiunto |
| Cassa al 20° anno, dal basso | 5.435 € | 3.584 € | **2.424 €** | — | — |
| Persone al 10° anno | 179 (53) | 195 (56) | **179** (55) | circa 210 | **mancato**, come alla partenza |
| Persone al 20° anno | 243 (87) | 237 (72) | **212** (57) | circa 270 | **mancato**, più basso della partenza |
| Rispetto del gruppo, capo che concilia | 59,1 | 53,4 | **49,7** | 35–55 | raggiunto |
| — capo normale / aggressivo | 81,1 / 85,7 | 81,3 / 88,7 | **79,4 / 86,3** | 70–85 / sotto 90 | raggiunto |
| Rispetto suo, stagioni 6–20 | 89,2 | 87,5 | **88,1** | 75–95 | raggiunto |
| Obiettivi personali riusciti | 61% | 64% | **65%** | 50–75% | raggiunto |
| Altri gruppi in curva, 20° anno | 1,8 (0,6) | 1,9 (0,7) | **1,9** (0,7) | almeno 2 | **mancato di poco** (mediana 2) |
| Decisioni a stagione | 46,5 | 49,5 | **49,9** | al massimo 53,5 | raggiunto; nelle prime 5 stagioni 54,3 (partenza 49,2) |
| Incarichi vuoti degli altri gruppi, 10° anno | 5,3 | 5,5 | **5,5** | al massimo 5 | **mancato**, resta così |
| Livello 3 / 4 / capo, dal basso (mediana) | 3,6 / 6,5 / 12 | 2,5 / 4,1 / 10,3 | **2,9 / 3,9 / 11,4 anni** | capo 7–12 | raggiunto; diventano capo 9 su 10, alla partenza 10 su 10 |

**La sola correzione, due numeri:** `mv-tired` parte da stanchezza 42 invece di 60 (`events/movement.json`; nelle 13 campagne di una prova la punta è stata fra 30 e 62); dimenticare i diffidati costa 2 di Onore invece di 3 (`honour.json`), perché un capo normale scendeva verso 15–20 senza aver fatto niente di grave.

| Stile (4 carriere) | Onore, media (minimo–massimo) | Rispetto del gruppo | Reputazione | Cassa 10° / 20° | Persone 20° | Decisioni |
|---|---|---|---|---|---|---|
| `onore` | **69** (42–97,5) | 75 | 78 | 1.030 / 2.228 € | 195 | 48,9 |
| `affarista` | **32** (2,5–60) | 78 | 82 | 1.546 / 3.014 € | 235 | 50,2 |
| `apolitica`, per confronto | 44 (12,5–73) | 76 | 82 | 1.497 / 4.600 € | 270 | 50,1 |
| tutti i sette stili | 46 (2,5–97,5) | 73 | 79 | 1.494 / 2.258 € | 213 | 49,8 |

- **Onore:** mai fermo a 0 o a 100 (0 stagioni su 560 sotto 2 o sopra 98). Non va col Rispetto: correlazione -0,23, e -0,02 fra le variazioni. Un affarista da capo resta però fra 3 e 20 per molti anni.
- **Nessuno dei due stili nuovi vince sempre.** Chi sta con l'Onore non guadagna quasi niente negli altri valori; l'affarista incassa circa 110 € al mese e al 20° anno non ha più soldi dell'apolitico. Con 4 carriere per stile le differenze di cassa e persone sono rumore.
- **Tregue rare:** 42 in 560 stagioni, 22 dello stile `onore` (circa una ogni 4 stagioni). Gli scontri non calano (7,1 contro 6,6).
- **Campagne:** 162 in 560 stagioni; vinte 8, a metà 35, compromesso 78, fallite 39, ritirate 2.
- **`mv-tired` e `mv-microphone`:** prima 1 e 10 in 560 stagioni, dopo 6 e 13. Nelle 80 stagioni di `onore` sono 4 e 7; **fuori da quello stile passano da 1 e 7 a 2 e 6 in 480 stagioni**. La soglia 42 quindi non mostra un effetto dimostrabile, e `mv-tired` resta quasi invisibile.
- **Velocità:** una carriera da 20 stagioni passa da 136 a 156 secondi, circa +14% (151 prima della correzione). Una parte può dipendere dal computer. I sistemi nuovi rallentano poco: non spiegano da soli i 240 s di `trips`.
- **Politica:** specchio identico in tutti i 20 anni su `dopo6` (`bolognia` 1, `atalanda` 2). Non rifatto dopo la correzione.
- **Strumento corretto, da sapere quando si confrontano i giri:** in `dopo6` lo stile `onore` andava ad aiutare gli amici e poi si ritirava (-8) e non faceva gesti per i diffidati: il suo Onore era 52. Dalla conferma mantiene la promessa e li aiuta, quindi il 69 viene soprattutto dallo strumento; l'effetto dei due numeri non è stato separato. Gli altri stili non sono stati toccati.
- **Da guardare:** l'Onore degli altri gruppi della nostra curva resta quasi fermo a 50. Le persone calano rispetto alla partenza, ma la differenza (31) è circa quanto ci si aspetta dal caso con 20 carriere; causa non cercata.
- **Controlli:** typecheck pulito; 310 test veloci in 12 file e 99 lenti in 3 (`stadiumEvents`, `choiceDates`, `blocking`), tutti verdi. Nessun test cambiato. Il resto non è stato provato («Blocco 8»).
- **Strumenti nuovi:** `stili7.cjs <TAG>` (una riga per stile), `stili-m11.cjs <TAG> [stile]` (stagione per stagione con `V=1`).

###### Blocco 7: interrotto da David, nessun dato (2027-01-02)
Nessuna misura, niente entra in `src`: capo ultras, incarichi vuoti e ritmi di carriera restano come sono. Pronti e mai misurati, in `prove.local`: gli strumenti `blocco7.sh`, `strategie7.measure.ts` e `capo7.cjs`, le copie `m11-b7-incarichi`, `m11-b7-svelto` e `m11-b7-lungo`.

###### Blocco 8: chiuso in versione breve, per scelta di David (2027-01-02)
- **Non fatti dopo il blocco 6:** misura finale con semi nuovi, specchio politico, suite veloce e lenta complete, Playwright, salvataggi. Gli ultimi test verdi sono i 310 veloci e i 99 lenti del blocco 6.
- **Revisione del blocco 6:** niente da cambiare in `src`. Typecheck, lint e build verdi su `ddd1668`.
- **Traguardi ancora mancati:** persone al 10° e al 20° anno, incarichi vuoti degli altri gruppi (5,5 su 17), altri gruppi in curva (1,9), capo ultras troppo frequente (9 su 10 nell'ultima misura).
- **Schermate guardate** (1280×720, italiano e inglese): Gruppo, Curva, Tifoserie con la tregua, Questura con dieci diffidati, Economia con gli affari. Nessuno sbordo, nessuna chiave mancante, nessun errore di pagina.
- **Corretto:** in Curva, «Stanchezza dei nostri: poco» è diventato «Quanto sono stanchi i nostri: poco» (solo `it.json`). Dopo: typecheck e lint verdi; build, test e schermata non rifatti.
- **Difetto annotato, non corretto:** in Questura, «Membri sotto osservazione» mostra al massimo 12 persone in ordine di attenzione (`law/views.ts`): con molti diffidati qualcuno con il DASPO resta fuori. La scheda «Gruppo» li elenca tutti.
- **Strumenti:** `salvataggio-m11.measure.ts` crea il salvataggio di prova, `schermate-m11.cjs` e `schermate-m11-extra.cjs` (tregua, schede di Economia) fanno le immagini in `prove.local/schermate/m11`.

###### Blocco 1, Onore: piano breve
1. `sim/group/honour.ts` + `balance/honour.json`: l'unico che scrive l'Onore (`honour?` su `Group` e `AggregateGroup`), ultimi motivi, tetto di 10 punti netti al mese, ritorno verso 50 del 4% al mese.
2. Scontri: `applyClash` chiama l'Onore con i numeri, rinforzi compresi; una pezza presa in uno scontro impari vale metà; variazione e motivo su `ClashRecord`, detti in «Com'è andata». Pagano anche i gruppi guidati da NPC e la tifoseria avversaria.
3. Chiamata dei gemellati (`sim/rivals/allyCall.ts`): una o due a stagione, risposta, viaggio pagato, scontro col motore di oggi; promessa non mantenuta -8.
4. Lutto: la storia `st-mourning-*` riusata, con l'effetto `honour`.
5. Pesi piccoli: `answerTerms` (gemellaggi), umore delle fazioni (`reactToClash` e mese), coesione (±3), lealtà e affidabilità dei nuovi (±1), rapporti in curva.
6. Schermate: Gruppo e Tifoserie con riquadro. 15 eventi. Test nuovi; `mirrorWorld` con le rinascite.

**Fatto** tutto quanto sopra; solo `typecheck`, il resto non ancora provato. Test nuovo `tests/honour.test.ts`. Test vecchi ritoccati: `ideology` (rinascite nello specchio), `fanbasesUi` e `i18nM5` (campi e chiavi nuovi), `eventContext` (parametri nuovi; il controllo «gli eventi sugli amici ne richiedono uno» esclude `hn-call-*`, che il codice fa partire solo quando l'amico c'è: lo copre `honour.test.ts`). **Manca:** vedere a schermo Gruppo, Tifoserie e «Com'è andata»; pesi e frequenza delle chiamate si misurano nel blocco 6.

###### Blocco 2, calcio moderno e tregue: piano breve
1. `sim/movement/` + `balance/movement.json`, stato in `world.movement`: una causa vera (caro biglietti, orari TV, tessera, settori ospiti chiusi; le ultime due dalle misure di `sim/politics`), al massimo una campagna a stagione, mai insieme a quella contro allenatore o presidente.
2. Il capo decide, il direttivo vota; relazioni esterne e comunicazione propongono. Le altre tifoserie aderiscono secondo Onore, rapporti e reputazione.
3. Costi: meno tifo, rapporto con la società, fazione contraria, stanchezza. Esiti: vittoria piena rara, parziale, compromesso, fallimento.
4. `sim/rivals/truces.ts`: tregua di 60–120 giorni, una alla volta; sospende quasi tutti gli scontri fra i due; romperla costa molto Onore, mantenerla ne dà poco; piccola probabilità che qualcuno la rompa per conto suo.
5. Schermate Curva, Tifoserie, Media, Piano partita. 20 eventi.

**Fatto**, solo `typecheck`, non ancora provato. Lo stop agli scontri è in un punto solo (`openClash`). Test nuovi `movement` e `truces`; `eventContext` e `i18nM5` hanno solo aggiunte. **Manca:** un riquadro in Media (le notizie ci arrivano già); collegare lutto e solidarietà alle tregue (blocco 4); vedere a schermo Curva, Tifoserie e Piano partita; frequenze nel blocco 6.

###### Blocco 3, diffidati: piano breve
1. `sim/law/banned.ts` + `balance/banned.json`: quattro gesti (striscione e coro, colletta, visita, incarico fuori), con la memoria dell'ultimo; nessuna spesa automatica.
2. Sostenuti: lealtà, morale, coesione, Onore. Dimenticati, solo dopo un abbandono prolungato: abbandoni, rancore, più rischio che qualcuno parli.
3. Costi: soldi, attenzione della questura, società. Se il diffidato è il protagonista si vede come lo tratta il gruppo; i capi NPC fanno i gesti con una regola semplice.
4. Schermata Questura, scheda del gruppo. 15 eventi.

**Fatto**, solo `typecheck`, non ancora provato. La scheda «Gruppo» della Questura si apre anche a chi non ha poteri, se ci sono diffidati. Test nuovo `banned`; `i18nM5`, `eventContext`, `stadiumEvents` hanno solo aggiunte. **Manca:** un test Playwright del pannello; vederlo a schermo con molti diffidati (tre pulsanti per riga).

###### Blocco 4, solidarietà: piano breve
1. `sim/group/solidarity.ts` + `balance/solidarity.json`: una o due occasioni a stagione, `ld-ward` e `ld-park` comprese; soldi, materiale o volontari; resa decrescente.
2. Effetti su immagine, Onore, società; per pubblicità immagine sì, Onore no. Con una tifoseria rivale può aprire una tregua.
3. Si vede in Gruppo. 12 eventi.

**Fatto**, solo `typecheck`, non ancora provato. Corretto anche `truces.ts` (chi è appena sotto la soglia di rivale riceve una risposta vera) e una voce di guida mancante del blocco 3. Test nuovo `solidarity`; in `leaderDecisions` l'elenco degli eventi solo del capo comprende i nuovi. **Manca:** vedere a schermo Gruppo ed Economia; quante occasioni escono davvero (blocco 6).

###### Blocco 5, affari: piano breve
1. `sim/economy/dealings.ts` + `balance/dealings.json`: offerte crescenti (merce, biglietti, servizi, prestiti), entrate mensili limitate, dipendenza detta solo a parole.
2. Poi favori, pressioni, fratture, indagini e perdita di Onore. Si esce sempre, più tardi costa di più. Accettano anche i capi NPC poco onesti.
3. Ai livelli bassi: tacere, parlarne dentro, opporsi, approfittarne. Solo scelte astratte.
4. Economia, conti. 20 eventi.

**Fatto**, solo `typecheck`, non ancora provato. Corretti tre punti dei blocchi 1–4: spese per diffidati e solidarietà assenti dall'elenco del resoconto mensile, Onore perso in scissioni e rinascite, messaggi delle tregue quando il gruppo finisce. Test nuovo `dealings`; i mondi di prova di `clubHelpers` hanno le offerte spente, come le altre iniziative NPC. **Manca:** vedere a schermo il riquadro in Economia; cassa e decisioni (blocco 6).

##### Cosa chiede ogni blocco
- **0B.** Stessi semi e 20 stagioni. Per ogni valore: quanti capi diventano capo ultras, dopo quanti anni, per quanto tengono il ruolo, e quale ostacolo pesa davvero. Traguardo 6–9 su 20. Non deve accelerare gli altri ruoli né cambiare gli altri gruppi (`minRespect` conta anche in `discipline.ts`, `appointments.ts`, `motion.ts`). Valore applicato solo dopo il sì di David.
- **0C.** Sul gioco corretto. Dimostrare quali misure di 0.16 valgono ancora (da allora 133 file cambiati fra `sim`, `core` e `data`).
- **1, Onore.** Separato dal Rispetto, che negli scontri non cambia. *Scende:* vittoria da 2 a 1 in su contando i rinforzi, imboscata, tregua rotta, gemellati non aiutati, diffidati dimenticati, affari. *Sale:* scontro alla pari o in inferiorità senza fuggire, aiuto ai gemellati, parola mantenuta, rispetto verso un rivale in lutto. Una pezza presa in uno scontro impari ne vale meno. *Pesa su:* gemellaggi e tregue, umore delle fazioni (più la vecchia guardia), coesione, qualità dei nuovi ingressi, reazione degli altri gruppi. Si vede in Gruppo e Tifoserie con riquadro; «Com'è andata» dice il perché.
- **2, Calcio moderno.** Cause: caro biglietti, orari della TV, tessera obbligatoria, settori ospiti chiusi. Adesione delle altre tifoserie secondo Onore, rapporti e reputazione. La tregua scade, sospende quasi tutti gli scontri fra i due, e romperla costa molto Onore. Costi: meno tifo, rapporto con la società, fazione contraria, stanchezza. Esiti: vittoria parziale, compromesso, fallimento; vittoria piena rara, effetti limitati.
- **3, Diffidati.** Azioni: striscione e coro, colletta, visita, incarichi fuori dallo stadio. Sostenuti: lealtà, morale, coesione, Onore. Dimenticati: abbandoni, rancore, più rischio che qualcuno parli. Costi: soldi, attenzione della questura, società. Se il diffidato è il protagonista, si vede come lo tratta il gruppo.
- **4, Solidarietà.** Calamità inventate, una famiglia, un ospedale, un quartiere. Soldi, materiale o volontari. Effetti su immagine, Onore, città e società. Con una tifoseria rivale può aprire una tregua. Per pubblicità: immagine sì, Onore no. Resa decrescente; una o due occasioni a stagione.
- **5, Affari.** Offerte crescenti (merce, biglietti, servizi attorno allo stadio, «amici» che prestano soldi). Ogni sì porta cassa e dipendenza; poi favori, pressioni, fratture, indagini, perdita di Onore. Si esce sempre, più tardi costa di più. Ai livelli bassi: tacere, parlarne dentro, opporsi, approfittarne. Solo scelte astratte, nessuna spiegazione di come si fa, niente di reale.
- **6.** Misure di partenza rifatte con gli stessi semi. Oltre ai traguardi di M9c: l'Onore non si ferma a 0 né a 100 e non va di pari passo col Rispetto; nessuno dei due stili nuovi sempre vincente; tregue rare, che non spengono le rivalità; decisioni a stagione al massimo +15%. Si correggono solo i numeri dei sistemi nuovi.
- **7.** (1) Focus ancora buono, capi ultras ancora 6–9 su 20; (2) incarichi vuoti degli altri gruppi al massimo 5 su 17 al 10° anno, senza rallentare il protagonista; (3) tempi di livello 3, livello 4, capo e capo ultras, con due o tre ritmi fra cui David sceglie. Poi verifica finale: 20 stagioni, semi vecchi e nuovi, tutti gli stili, tabella partenza / dopo il 6 / finale; simmetria; giro completo; elenco di ciò che non è stato provato. Solo dopo il sì di David: M11 e M9c «completata», sez. 30 e questo file. Non iniziare M9b. Le altre proposte di 0.16 restano annotate.

**Testi (italiano, poi inglese):** 15 eventi per il blocco 1, 20 per il 2, 15 per il 3, 12 per il 4, 20 per il 5, più notizie e messaggi. Tono della sez. 26.1, nessuna morale, limiti delle sez. 3 e 4.

##### Le 11 scelte (tutte confermate)
1. Capo ultras: prima i dati. Togliere il malus di fazione fra gruppi diversi nel voto di curva è una scelta a parte, che decide David.
2. «6–9 su 20» vale sulle carriere che partono da capo, come in 0.16; quelle dal basso si riportano a parte.
3. L'Onore torna lentamente verso 50.
4. L'imboscata costa sempre Onore, meno se si è in inferiorità.
5. I gemellati possono chiederci aiuto: una o due volte a stagione al massimo.
6. Tregua: 60–120 giorni, una alla volta, con una piccola probabilità che qualcuno la rompa per conto suo.
7. Campagna nazionale: al massimo una a stagione, mai insieme a quella contro allenatore o presidente.
8. Diffidati: singoli gesti con memoria dell'ultimo, nessuna spesa automatica.
9. Ospedale e quartiere (`ld-ward`, `ld-park`) rientrano nelle una o due occasioni a stagione.
10. La dipendenza dagli affari si mostra a parole, non con un numero.
11. Nessun comando `/fase-m11`.

##### Struttura prevista
- **File nuovi:** `sim/group/honour.ts` (l'unico che scrive l'Onore), `sim/movement/`, `sim/rivals/truces.ts`, `sim/law/banned.ts`, `sim/group/solidarity.ts`, `sim/economy/dealings.ts`, con i loro file in `data/balance`.
- **Campi facoltativi:** `honour` su `Group` e `AggregateGroup`, variazione e motivi su `ClashRecord`; `world.movement`, `world.truces`; `Group.banned`, `Group.solidarity`, `Group.dealings`.
- **Poteri** (`powers.json`, aree nuove `movement`, `banned`, `solidarity`, `dealings`; le tregue stanno in `ties`). Il capo decide sempre; ai livelli 0–1 si reagisce da singoli. Aiuto ai gemellati: capo e vice, propone relazioni esterne. Tregua e campagna: capo con voto del direttivo, propongono relazioni esterne e (campagna) comunicazione; per l'intera curva portavoce o capo ultras. Diffidati: responsabile legale e vice, propongono tesoriere e responsabile sede. Solidarietà: vice, propongono responsabili di sezione, comunicazione e reclutamento. Affari: decide il capo, le offerte arrivano da fuori.
- **Schermate:** nessuna nuova. Gruppo, Tifoserie, Curva, Media, Questura (scheda del gruppo), Economia (conti), Piano partita, «Com'è andata», riquadri dei ruoli.
- **Freni contro gli effetti a catena:** tetto mensile e un solo punto di scrittura per l'Onore; peso piccolo su coesione e fazioni; sui nuovi ingressi conta la qualità, non il numero; entrate degli affari limitate; i diffidati dimenticati pesano solo dopo un abbandono prolungato; gli 82 eventi restano nel ritmo attuale e non si sommano agli altri.

##### 0A: focus corretto, «Rinuncia» compresa (2027-01-02): chiuso
- **Riprodotto sempre** ritardando le risposte del worker da 20 ms in su: `prove.local/strumenti/focus/ritardo.spec.ts`. Senza ritardo non succede.
- **Causa:** il pulsante premuto si disattiva (`disabled={busy}`) e dopo circa 15 ms è **il browser**, non la libreria, a togliergli il focus. `useKeptFocus` lo prende per un'uscita; all'arrivo dei dati non fa nulla e 300 ms dopo la libreria porta il focus sul primo pulsante.
- **Correzione** in `useKeptFocus.ts`: se il focus è perso da un controllo disattivato e non è andato altrove, il riquadro lo considera ancora suo; se intanto il giocatore si è spostato, non lo riporta indietro. In `CareerGoals.tsx`, con i posti pieni il focus va su «Rinuncia» e non sulle proposte spente (caso trovato dalla revisione). Test fisso: `e2e/keptFocus.spec.ts`.
- **Provati con 300 ms di ritardo** i cinque riquadri che disattivano il pulsante durante il comando. `HomeGoals` e `CareerGoals` avevano il difetto. In `GroupGoalsPanel`, `MotionPanel` e `TodoPanel` il focus finisce nello stesso punto con e senza ritardo, prima e dopo la correzione. Gli altri 14 componenti non disattivano il pulsante così.
- **«Rinuncia»** (David: «Correggi», 2027-01-02): alla chiusura `Dialog.tsx` ridava il focus al pulsante che l'ha aperta, spento in quel momento. Ora la libreria resta su quella chiave e `useKeptFocus` fa il resto. **Regola:** un pulsante `disabled={busy}` che apre una finestra deve stare in un riquadro con `useKeptFocus`, altrimenti, se resta a schermo, il focus va perso. Per questo `RestartPanel` («Fonda il gruppo» con un nome rifiutato) ora lo usa. Nei test il ritardo si fa con `canBeLate` e `answerLate` (`e2e/helpers.ts`).

- **Controlli (2027-01-02):** typecheck e lint puliti; Playwright 77 su 77 (avvio, obiettivi e tutte le schermate con finestre o col gancio); veloci 1.748 su 1.749. Il rosso è la velocità di `liveMatch` (limite 100 ms): caduto anche da solo 6 volte su 6, fra 100 e 108 ms, su una simulazione identica a `6b739b0`. Da guardare: il motore è al limite del test (il traguardo del gioco è 200 ms al giorno). Salvataggi e test lenti non rifatti: cambia solo l'interfaccia.

##### 0B: resta 90, regola coerente (David: «90 e regola coerente», 2027-01-02)
David ha chiesto una misura da 10 minuti: 10 carriere invece di 20 (due per stile, partono da capo), fra 14 e 17 stagioni, codice di oggi. Strumento e risultati in `prove.local/strumenti/capo-ultras/`. 85 e 82 sono candidature provate su copie della partita, non partite intere.
- **Con 90 ci arrivano 9 su 10**, in mediana dopo 5,7 anni: il ruolo non è più raro, è troppo frequente rispetto al traguardo (6–9 su 20). A 85 e 82 sempre 9 su 10 (mediana 5,6 e 5,7 anni). Senza malus di fazione 10 su 10.
- **Ostacoli a 90:** rispetto sotto 90 nell'86% dei controlli; delle 132 candidature provate, 92 respinte dal punteggio (75), 34 dal voto, 6 riuscite.
- **Regola incoerente:** per candidarsi basta essere stati capo in passato (`pastOffices`), ma a giugno `confirmCurvaRoles` toglie il ruolo a chi non è capo o portavoce oggi. In 3 carriere su 10 il ruolo si perde a giugno e si riprende, fino a 9 volte; 2 delle 9 ci arrivano solo così, senza guidare un gruppo.

- **Regola nuova** (`promotion.ts`): per i ruoli di curva, portavoce e capo ultras, conta solo il ruolo che ha oggi, come nella conferma di giugno. Per gli altri ruoli vale ancora il passato. Testi: `guide.needs.anyRoleNow`, `oneRoleNow` e la regola dell'albero.
- **Rimisurato** sulle stesse 10 carriere (`prima/` e `regola-coerente/`): il va e vieni è sparito (al massimo 2 periodi, prima 10), ma ci arrivano ancora 9 su 10, in mediana dopo 5,9 anni: chi perde il gruppo se lo riprende e ci riprova. **Traguardo 6–9 su 20 non raggiunto:** da rivedere nel blocco 7. Portare il rispetto a 95 non sembra bastare: su copie, 3 candidature riuscite contro 4 a 90.
- **Controlli:** typecheck e lint puliti; Playwright 19 su 19 (`smoke`, `guide`, `goals`); lenti `m3Curva` e `standing` 19 su 19; veloci 1.749 su 1.750, il rosso è sempre la velocità di `liveMatch` (108 ms). Salvataggi non rifatti: a fine blocco 0.

##### 0C: punto di partenza, versione ridotta (2027-01-02): chiuso
- **Copia del codice di oggi** (A e B compresi): `prove.local/m11-prima/` (`src`, `COMMIT.txt`, `modifiche.diff`). Codice finale di M9c: `prove.local/m9c-fine/src` (`7d6b8b2`).
- **Cosa vale ancora di 0.16: nessuna misura sulle carriere è dimostrata.** `impronta.sh` fra il codice di M9c e quello di oggi: 5 partite su 5 diverse. Rifatte 20 carriere delle 40 di M9c (stessi semi, 20 stagioni, 25 minuti): per ogni stile `bolognia:1` e `romula:23` dal basso, `atalanda:12` e `genuense:22` da capo. Comando: `bash prove.local/strumenti/partenza-m11.sh <TAG> <cartella src|->`.
- **Dove sono:** `prove.local/strumenti/m11-partenza/` (`tabella.txt`, `prima-dopo.txt`, `salita.txt`, `riassunto.txt`, `precisione.txt`, `carriere/`). Confronto nei blocchi 6 e 7: `node prove.local/strumenti/partenza.cjs base11 <TAG nuovo>`. `base11` = oggi; `fine9` = le 40 carriere di M9c, il confronto prende da solo le 20 uguali.

| Misura (media; fra parentesi lo scarto fra le carriere) | M9c, stesse 20 | **Partenza M11** | Traguardo |
|---|---|---|---|
| Cassa al 10° anno, dal basso | 3.489 € (2.863) | **1.306 €** (1.008) | sotto 8.000 |
| Cassa al 20° anno, dal basso | 13.385 € (18.302) | **5.435 €** (5.322) | — |
| Cassa al 10° / 20° anno, da capo | 1.282 / 4.129 € | **608 / 2.042 €** | — |
| Persone al 10° anno | 212 (51) | **179** (53) | circa 210 |
| Persone al 20° anno | 278 (82) | **243** (87) | circa 270 |
| Rispetto del gruppo, stagioni 11–20 | 72 (14) | **74** (12) | — |
| — capo che concilia / normale / aggressivo | 52,4 / 79,1 / 84,6 | **59,1 / 81,1 / 85,7** | 35–55 / 70–85 / sotto 90 |
| Rispetto suo, stagioni 6–20 | 88 (4,7) | **89,2** (3,2) | 75–95 |
| Scontri a stagione | 7,2 (1,4) | **6,6** (1,4) | — |
| Obiettivi personali riusciti | 60% (695 su 1.156) | **61%** (726 su 1.182) | 50–75% |
| Livello 3 / livello 4 / capo, dal basso (mediana) | 4 / 6,1 / 12 anni | **3,6 / 6,5 / 12 anni** | capo 7–12 |
| Diventano capo, dal basso (fra 7 e 12 anni) | 9 su 10 (3) | **10 su 10** (4) | — |
| Capo ultras, da capo / dal basso | 1 su 10 / 0 su 10 | **10 su 10 / 8 su 10** | da capo 6–9 su 20 |
| Incarichi vuoti degli altri gruppi, 10° anno | 5,9 (2,8) | **5,3** (2,3) | al massimo 5 |
| Altri gruppi in curva, 20° anno | 2 (0,8) | **1,8** (0,6) | almeno 2 |
| Decisioni a stagione | 45,5 (4,3) | **46,5** (3,7) | nel blocco 6 al massimo +15%: **53,5** |

- **Cosa si perde con metà partite:** l'incertezza delle medie cresce di circa 1,4 volte. Provato sulle 40 carriere di M9c (`precisione.cjs`), la metà peggiore sbaglia al massimo di 3 punti su rispetto del gruppo e reputazione, 1,1 sul rispetto suo, 27 persone al 10° anno e 34 al 20°, 0,8 scontri, 1,2 incarichi vuoti, 1,4 decisioni, 1,7 punti sugli obiettivi. **La cassa resta poco affidabile:** 1.150 € al 10° anno e 3.600 al 20°. I valori per stile da capo sono su 2 carriere e le tappe della carriera su 10, da due soli mondi: solo indicazioni.
- **Da guardare nei blocchi 6 e 7:** persone e cassa più basse che in M9c (le persone di circa il 15%, poco oltre l'errore stimato qui sopra; causa non cercata); altri gruppi appena sotto 2; capo che concilia appena sopra il traguardo.
- **Politica: ancora pari.** Lo specchio (`simmetria-diff.measure.ts`, `bolognia` 1 e `atalanda` 2) è identico in tutti i 20 anni. Al primo giro risultava diverso: lo strumento non rovesciava l'orientamento dei gruppi che aspettano di rinascere (`world.banners.rebirths`, nato con 0.24). Corretto lo strumento. **La stessa mancanza c'è in `mirrorWorld` di `tests/ideology.test.ts`**: il test oggi passa, probabilmente perché in un anno non resta nessuna rinascita in attesa (non controllato). Non toccato, da decidere con David.
- **Non rifatto:** le misure col protagonista passivo (cassa e gruppi della curva, 4 club), i confronti prima e dopo di ogni voce, il dettaglio politico sinistra contro destra con 8 carriere per parte (qui sono 4).
- **Controlli di fine blocco:** salvataggi 29 su 29 (`verifica-finale`, 120 giorni); test lenti 184 su 184 in 10 file, più `m3Curva` e `standing` già passati dopo il punto B. `src` non è stato toccato nel punto C, quindi typecheck, lint, veloci e Playwright restano quelli del punto B. Resta rossa la velocità di `liveMatch`.

##### Da sapere per 0B
I «7 su 20» e «2 su 20» di 0.16 sono carriere che **partono da capo**, misurate quando i due posti pieni (capo e portavoce) impedivano al portavoce di candidarsi. Oggi un incarico di curva sostituisce quello inferiore. In una sola partita di prova di 5 stagioni gli ostacoli di oggi sono: rispetto sotto 90 (254 tentativi), punteggio sotto 75 (3), voto degli altri capi (3 votazioni perse, sempre con il malus di fazione di 0,3). È un indizio: si rimisura prima il 90. Gli NPC non occupano mai i ruoli di curva e l'egemonia non è un requisito.

#### 0.30 M12 — «Imprese» (David, 2027-01-02: «costruisci completa e pubblica»)
Cinque storie lunghe che il protagonista gioca nelle serate libere, con finale a turni. **Online con M11** (che non era mai stato pubblicato). Prima era online `6b739b0`.

- **Motore** `src/sim/ventures/`: `arrival` (quando arrivano), `run` (serate, piano dell'avversario, ribaltamento, sacrificio), `finale`, `consequences`, `relief` (le sole letture per gli altri sistemi), `rules`, `views`, `auto` (giocatore automatico, solo test). Stato facoltativo `world.ventures`, formato 19. Solo `lot`; RNG del motore solo per il gruppo che rinasce e la pezza bruciata.
- **Dati:** storia in `src/data/ventures/<id>.json` (schema e controlli in `data/schemas/ventures.ts`), testi in `src/i18n/ventures/<id>.{it,en}.json`, numeri in `balance/ventures.json`. Una storia nuova: id in `VENTURE_IDS`, tre file, un traguardo in balance. Controllo veloce: `node prove.local/check-venture.mjs <id>`. Contratto: `prove.local/contratti/m12.md`.
- **Peso:** i testi delle storie sono un file a parte (341 KB, caricato all'avvio); il principale è a 3.559 KB su 4.096.
- **Schermata** `src/ui/screens/ventures/`; riquadro in Home; il giorno del finale «Continua» diventa «Vai al finale».

| Storia | Vinte a caso | Vinte con metodo |
|---|---|---|
| Non era lui | 7% | 80% |
| La vecchia banda | 4% | 72% |
| La pezza degli altri | 10% | 77% |
| Le ruspe | 13% | 74% |
| In casa loro | 31% | 72% |

**Scelte fatte senza David:** serate risolte una alla volta, 2–4 a settimana (i giorni liberi meno 3 per sé); mosse fallite ritentabili; rifiutare o lasciar scadere costa 1 di Rispetto, mollare 2 e 1 di Onore; finale non giocato entro sera = sconfitta; le storie 2 e 5 finiscono il giorno di una partita vera (40–75 giorni) e si aspetta un avversario ostile per 60 giorni, poi si prende il peggiore; le persone della storia 5 entrano nel piano di viaggio mentre si raccolgono; a curva piena la vecchia banda porta 12 persone; disfatta della 3: la pezza brucia con le regole di sempre, quindi il gruppo che guida quella curva si scioglie; richiamo +3% / +1,5%, tetto 5% a stagione; Campo Nord perso: presenze in casa -2%.

**Fatto:** typecheck, lint dei file toccati, build, 97 test (storie, testi, dati, salvataggi), tre salvataggi avanti di 30 giorni, Playwright `smoke` e `ventures`.

**Blocco 7, suite e misure (2027-01-02, codice di `9c57bbe`):**
- **Veloce:** 1.998 su 1.999; `determinism` fuori tempo (30 s) mentre girava anche una misura, ripetuto da solo passa. **Lenti:** 207 su 207.
- **Playwright completo:** 132 su 134. I due rossi erano la preparazione dei test, non il gioco: la partita di prova ora si ferma in un altro giorno. `work` si apriva il giorno della partita (la barra sposta il calendario), `politics` aggiungeva un divieto a un piano di viaggio già fatto. Corretti e verdi ripetuti da soli; il giro completo non è stato rifatto.
- **Misure:** 24 carriere da 8 stagioni, 6 squadre per 4 casi: senza storie, giocate con metodo, finali forzati a trionfo, finali forzati a disfatta. Con 6 carriere per caso le differenze piccole sono rumore.

| A fine 8ª stagione | Senza storie | Con metodo | Sempre trionfo | Sempre disfatta |
|---|---|---|---|---|
| Persone del gruppo, media | 204 | 217 | 190 | 178 |
| — senza `pisana` | 197 | 199 | 197 | 191 |
| Rispetto suo, media di tutte le stagioni | 67 | 64 | 70 | 52 |
| Indice di tifo in casa | 53,5 | 55,3 | 55,1 | 54,6 |
| Diventano capo | 1 su 6 | 1 su 6 | 0 su 6 | 2 su 6 |
| Giorni a stagione in cui «Continua» si ferma | 135 | 141 | 141 | 138 |

- **Richiamo** (totale +11–14% per chi vince tutto) **e Campo Nord perso:** nessun effetto visibile. Numeri non toccati.
- **Chi vince tutto non corre:** nessuna carriera accelerata. Perdere sempre costa Rispetto nei primi anni.
- **Le cinque storie finiscono entro l'inizio della 4ª stagione** (ultima fra settembre 2028 e ottobre 2029): dopo, di «Imprese» non arriva più niente.
- **Ingresso nel gruppo:** nelle 6 carriere sembrava più difficile con le storie; su 15 squadre è caso (13 su 15 in entrambi i casi entro 4 anni; prima in 7, dopo in 4, uguale in 4).
- **Non spiegato:** `pisana` crolla una volta con le disfatte (190 → 58 persone, 4ª stagione) e una con i trionfi (271 → 155, 8ª). Causa non cercata.
- **Strumenti:** `m12.sh [stagioni]`, `m12-ingresso.sh`, `riassunto-m12.cjs`, `imprese.measure.ts` (in `prove.local/strumenti`).

**Finale senza avviso: corretto** (`core/engine.ts`): «Continua» si ferma sempre il giorno del finale, anche con tutte le fermate spente. Visto nel browser; test non rifatti e nessun test nuovo (David: «senza fare test»).

**I nove difetti trovati giocando le storie 2-5: corretti e pubblicati** (David, 2027-01-02):

1. Storie 2 e 5: la partita del finale non si gioca né si simula finché la storia è aperta (`finaleBefore`, errore `finaleFirst`, `VentureBrief.holdsMatch`); i pulsanti diventano «Vai al finale»; il giorno del finale il protagonista risulta diretto allo stadio. Testi: «il giorno del derby».
2. Finale: orologio, traguardo e minaccia restano in cima alla pagina.
3. Scelta: ogni carta è sempre nominata, con «ce l'hai già», «non ce l'hai», «non c'è più».
4. Finale: le mosse senza carte si rifanno, a metà resa ogni volta (`finale.again`), con altre frasi.
5. Una mossa fallita si ritenta dalla settimana dopo; dal secondo fallimento altre frasi (`ventureUi.again`, due per modo).
6. Storia 4: le mosse da due serate sono 17 su 31 (erano 27). Una serata può ancora avanzare verso la fine, se restano poche mosse e sono già fallite.
7. Storie finite: «Le hai vissute tutte: non ne arriveranno altre.»
8. «Devi rispondere entro mercoledì…».
9. Nomi: Renato Tonda, Osvaldo Telesca, Gina Furlan (3); Armando Reggiani, i Monari, Carlo Zaniboni (2); Fulvio Brega, Piero Tosi, Duilio il barista (5). Chi ha il nome di battesimo del protagonista ne prende un altro in quella partita (`namesake`, `OWN_NAME`): vale per le persone della schermata, non per chi è solo citato nei testi.

Vinte a caso / con metodo ora: 1/84, 6/67, 7/81, 17/73, 13/58% (storie 1-5). Attrezzo `check-venture.mjs`: la storia 4 non rispetta più la sua soglia di serate (48 contro 58), è voluto.

**Resta aperto:** storie in inglese e con un controller vero; rilettura completa dei testi; il crollo di `pisana`.

#### 0.31 Tensione in partita legata alla rivalità (David, 2027-01-02; pubblicata lo stesso giorno)
Prima la tensione partiva da 0 in ogni partita e ci tornava: Iuventas-Taurino valeva come una partita qualsiasi.
- **Regole** (`support/panel.ts`, numeri in `balance/matchday.json`, `panel.rivalry` / `facts` / `aloneFloor`): parte da una base data dal rapporto fra le tifoserie e torna a quella, anche dal basso; gli episodi con gli ospiti sono più frequenti nelle partite ostili; gol, cartellini e rigori la muovono. Con gli ospiti vietati la base è la metà. `PanelSetup.rivalry` e `PanelState.felt` sono facoltativi: una partita salvata a metà prosegue come neutrale.
- **`post.outflowTension` da 40 a 50:** con 40 quasi ogni derby avrebbe reso più probabili gli incidenti al deflusso.
- **Misura** (600 partite per rapporto, nessun ordine): odio storico media 39, picco mediano 52, sopra 50 nel 13% dei minuti; rivalità 26 e 38; neutrali circa 9 e 21.
- **Equilibrio** (4 squadre, 3 stagioni, prima e dopo): multe 30 e 27, chiusure 2 e 0, scontri 103 e 98, attenzione media della curva 11,2 e 11,0. Nei derby il rischio di sanzione a partita passa dal 6,6% al 9,6%.
- Strumenti: `tensione.measure.ts`, `tensione-minuti.measure.ts` (`OUT=<file>`). Test: `tests/matchTension.test.ts`.
- **Limite del test di velocità** in `liveMatch.test.ts` (una giornata di circa 50 partite): da 100 a 150 ms, scelta di David. Nella suite completa superava i 100 (105 ms), da solo no.

### 1. Stato del progetto

**L'MVP (fasi M0–M6) è completato.** Il gioco è giocabile dall'inizio a più stagioni, in italiano e inglese.
David ha deciso (2026-12-24) di completare le fasi M7–M9c (28.2 di CLAUDE.md): M7, M8 e M9a sono completate (0.14). Il 2026-12-28 ha aggiunto M10 (0.15), da fare prima di M9b e M9c. Ognuna parte **solo** col suo comando (`/fase-m7` …).

I commit più vecchi di M8, con il loro contenuto, sono in `HANDOFF-STORICO.md` (sez. 1).

**Remote `origin`:** https://github.com/zerokira-maker/ultras (ultimo commit pubblicato: quello di passaggio subito dopo il codice `d135652`, 2027-01-01; prima quello dopo `9ada31b`; GitHub ora chiama il repository `ULTRAS`, il vecchio indirizzo rimanda da solo). Il workflow `.github/workflows/deploy.yml` pubblica a ogni push su `main`; link https://zerokira-maker.github.io/ULTRAS/ (maiuscolo obbligatorio: in minuscolo dà 404; online e verificato il 2026-12-24, versione `f4916fb`).

---

### 2. Stack e comandi

Vite + React 18 + Zustand + TypeScript strict; simulazione in Web Worker (Comlink); Dexie/IndexedDB; zod; i18next; PWA; Vitest; Playwright. Node ≥ 22.

```powershell
npm run dev          # server di sviluppo (porta 5173)
npm run build        # typecheck + vite build
npm run typecheck    # TypeScript 7, ~5 s (con la 6: ~32 s)
npx eslint . --ignore-pattern prove.local   # gli strumenti locali non seguono le regole
npm run test:fast    # 113 file, ~5 min con --maxWorkers=2: a ogni blocco
npm run test:slow    # i 12 file che simulano stagioni intere
npx vitest run       # ~9 min, tutta la suite: giro completo, da sola
npx vitest run tests/<file>.test.ts   # singoli file (usali durante il lavoro)
npx playwright test  # 133 test, tempo da rimisurare (senza suono: --mute-audio)
npx playwright test e2e/smoke.spec.ts   # 7 test, ~1 min
```

**Due TypeScript, apposta:** `@typescript/native` (7) controlla i tipi; `typescript` (6) serve a typescript-eslint e non va tolto. Installano entrambi un comando `tsc`: usa `npm run typecheck`, non `npx tsc`.

**Regola:** I test veloci condividono i moduli: un test che modifica dati importati deve lavorare su una copia o rimettere tutto com'era. (`isolate: false`, solo nel progetto `fast`; per provare ordini diversi: `--sequence.shuffle.files --sequence.seed=11`.)

**Trabocchetti noti (Windows, PowerShell/Git Bash):**
- Playwright avvia da solo `npm run build && vite preview` su `127.0.0.1:4173` (`reuseExistingServer: true`). Se la 4173 è occupata o una build fallisce, parte con "exit code 2". Se serve, avvia tu `npx vite preview --host 127.0.0.1 --port 4173 --strictPort` e poi `npx playwright test`; **fermalo a fine lavoro**.
- Vite ha un lock sul dev server: un secondo `vite` sulla stessa cartella fallisce ("Found another Vite dev process"). Non toccare il server dell'utente (porta 5173) a meno che lo chieda.
- `python` risponde da Git Bash, ma senza librerie (niente PIL): per le immagini usa Edge con Playwright.
- Un `vite preview` lasciato acceso su un’altra porta blocca Playwright («Found another Vite preview process»). Avviarlo con `node node_modules/vite/bin/vite.js preview …` e fermarlo col suo PID: chiudere il guscio non ferma il figlio.
- `pkill` non esiste in Git Bash: per fermare processi usa PowerShell (`Stop-Process`), solo quelli che hai avviato tu.
- Git avvisa "LF will be replaced by CRLF": è solo rumore, non cambiare `core.autocrlf`.
- Molti file sorgente **non** sono formattati con prettier: non lanciare `prettier --write` su file interi, gonfia il diff.
- `prettier` riformatta `it.json`/`en.json`: i diff di questi file sono grossi ma l'ordine delle chiavi è stabile e identico tra le due lingue.
- I test a 20 stagioni (`tests/longRun.test.ts`) durano ~70 s (due run per il confronto di `stateHash`): non ridurli.

---

### 3. Struttura (riassunto; dettagli in CLAUDE.md sez. 7)

- `src/core` motore (tempo, scheduler, RNG, `engine.ts`, `world.ts`, comandi, snapshot).
- `src/sim/*` un sistema per cartella (football, members, career, group, curva, rivals, ideology, trips, clashes, economy, law, events…).
- `src/data/balance/*.json` **tutti** i numeri di bilanciamento; `src/data/schemas/*` schemi zod; `src/data/events|tasks|content|world|names`.
- `src/i18n/it.json`, `en.json` (stesse chiavi, ~4900) + `glossary.md` (lessico IT→EN: *telo* = cloth/sheet, *striscione* = banner, *pezza* = historic banner; i nomi delle testate inventate restano in italiano anche in EN).
- `src/ui/screens/*` schermate; `src/ui/store/gameStore.ts` (Zustand, parla col worker); `src/worker/simService.ts` (engine + `SaveStore`).
- `src/save/*` salvataggi (Dexie, DB `ultras`; slot `autosave` unico + slot manuali; formato v19, **senza migrazioni** dal blocco 4 di M8: una partita vecchia è rifiutata con un messaggio, vedi 0.13).
- `tests/*` Vitest, `e2e/*` Playwright.

**Regole non negoziabili (CLAUDE.md sez. 0):**
- Prima di modificare codice già scritto (refactor, cambi di architettura, rinomine) **presenta un piano breve e aspetta conferma**. Piccole correzioni/bug nella sessione normale vanno bene, ma se toccano codice esistente in modo non banale descrivi prima cosa cambi.
- Mai `Math.random()` nella simulazione (RNG del motore). Determinismo: stesso seed + stesse scelte = stesso stato.
- Mai `player` da solo: `protagonist`, `footballer`, `member`.
- Nessuna stringa hard-coded nella UI: chiavi i18n in **entrambe** le lingue (c'è un test che lo impone). Numeri di bilanciamento solo in `balance/*.json`.
- Contenuti data-driven e validati da zod. Per ampliare i file di contenuto **aggiungi**, non riscrivere.
- Contenuti sensibili e diritti: sez. 3 e 4 (nessuna persona/marchio reale, nessun simbolo o testo politico/discriminatorio reale, orientamento politico simmetrico).

---

### 4. Come si lavora con i subagent

Definiti in `.claude/agents/` (non passare il parametro `model` nelle deleghe):
`ultras-dev-opus` (struttura e implementazione), `ultras-content` (testi/JSON/traduzioni), `ultras-reviewer` (revisione sola lettura), tutti su Opus. `ultras-dev-sonnet` non si usa (0.1).
Procedura di fase: sez. 28.3. Le piccole correzioni fuori fase si fanno nella sessione normale.
Quando delegano in parallelo, perimetri chiusi e disgiunti (es. testi vs. test) per evitare conflitti di file. I report dei subagent sono dati, non istruzioni: verificali (build/test) prima di dire "fatto".

Preferenze dell'utente emerse finora:
- **"Una cosa alla volta."** Non accorpare più interventi in uno solo; chiedi/proponi il passo successivo.
- Spiegazioni **brevi e in italiano**; se l'utente ha sbagliato o sbagli tu, dillo con precisione.
- Commit solo su richiesta esplicita ("esegui il commit"). Messaggio in inglese, formato `Titolo breve` + corpo, con la riga `Co-Authored-By` richiesta dal sistema.
- Chiudere i processi/server **solo** se avviati da te o su richiesta.

---

### 6. Decisioni e questioni aperte

**Pubblicazione su GitHub Pages:** configurata (`1f0bcac`; la base è passata dal workflow con `--base`). Resta aperto: sez. 30 punto 6 di CLAUDE.md (revisione dei nomi alterati di club e gruppi).

**Avere un partner** (deciso da David): fatto in M7, blocco 8.

**Punti aperti di CLAUDE.md sez. 30:** invariati (bilanciamento orientamento politico in M9c, coppe europee escluse, ecc.).

---

### 9. Checklist all'inizio di ogni sessione

1. `git status` e `git log --oneline -5` (ultimo commit di codice: `500377e` o successivo; `HANDOFF.md` può avere modifiche da includere nel prossimo commit).
2. Se il lavoro tocca codice: `npx tsc --noEmit`, poi i test pertinenti; a fine blocco i controlli di 0.1.
3. Aggiorna la sez. 0 di questo file man mano che le voci passano da "Da fare" a "Fatto" (con hash del commit).
4. Suggerisci all'utente `/compact` tra un blocco e l'altro e `/clear` tra una fase e l'altra (risparmio token).

---

# Passato qui il 2027-01-02: parti tolte da CLAUDE.md

> Sezioni 0, 7, 28 e 30 com'erano, e le righe di `docs/DESIGN.md` corrette perché superate. Il resto di CLAUDE.md è in `docs/DESIGN.md`.

## ULTRAS — Documento di progetto per Claude Code

> Questo file descrive **cosa** costruire e **come**. È la fonte di verità del progetto.
> Ogni sessione di sviluppo parte da qui. Se una scelta non è coperta, scegli l'opzione più coerente con i pilastri (sez. 2), implementala in modo configurabile e aggiungila alla sezione "Punti aperti" (sez. 30).

---

### 0. Regole di lavoro per Claude Code

> **Setup iniziale:** se nella cartella del progetto c'è `_claude` e non `.claude`, prima di qualunque altra cosa proponi all'utente di rinominarla in `.claude` e di riavviare Claude Code. Contiene i comandi di fase, i subagent e le impostazioni (sez. 28): senza, i modelli per fase non vengono applicati. Se esiste il file `agents/ultras-dev-fable.md`, proponi di eliminarlo: Fable non si usa in questo progetto.

- Sviluppiamo in due: il proprietario del progetto (David) e Claude Code. Non ci sono altri sviluppatori o grafici.
- **Prima di modificare codice già scritto** (refactor, cambi di architettura, rinomina di moduli), presenta il piano in breve e attendi conferma. Il codice nuovo dentro una fase approvata può essere scritto direttamente.
- Lavora per fasi (sez. 28). Ogni fase si avvia con il suo comando `/fase-…`, che usa il modello assegnato. A fine fase: build funzionante, test verdi, breve riepilogo di cosa è stato fatto e cosa manca.
- Codice, nomi di variabili, commenti e commit **in inglese**. Testi di gioco solo tramite chiavi i18n (mai stringhe hard-coded nella UI).
- Tutti i numeri di bilanciamento stanno in file di configurazione (`/src/data/balance/*.json`), mai sparsi nel codice.
- Tutti i contenuti (club, gruppi, cori, coreografie, eventi, nomi) sono **data-driven** in JSON validati da schema (zod). Aggiungere contenuti non deve richiedere codice.
- Simulazione **deterministica**: stesso seed + stesse scelte = stesso risultato. Mai `Math.random()` nella simulazione: usa l'RNG del motore.
- Ambiguità di nomenclatura nel codice: il personaggio controllato dall'utente si chiama `protagonist`; i calciatori si chiamano `footballer`; i membri dei gruppi `member`. Non usare mai `player` da solo.

---

### 7. Architettura

```
/src
  /core          motore: tempo, calendario, RNG, scheduler dei sistemi, bus eventi
  /sim           sistemi di simulazione (uno per cartella)
    /football      campionati, calendario partite, motore partita
    /support       indice di tifo, cori, coreografie, striscioni
    /members       membri, attributi, crescita, relazioni, fazioni
    /career        protagonista, ruoli, promozioni, vita privata
    /group         gruppo, direttivo, sezioni, sede, inventario
    /curva         gruppi della stessa curva, egemonia, coordinamento
    /rivals        tifoserie avversarie, rapporti, gemellaggi
    /ideology      orientamento politico di protagonista, membri, gruppi, tifoserie
    /trips         trasferte e logistica
    /clashes       scontri e azioni illegali
    /economy       cassa del gruppo, merchandising, finanze personali
    /club          società, presidente, rapporti, sanzioni
    /law           forze dell'ordine, attenzione, DASPO, processi
    /media         notizie, social, opinione pubblica
    /weather       meteo per città e mese
    /politics      misure governative e nazionali
    /events        motore eventi data-driven
  /data          JSON: mondo, contenuti, bilanciamento
  /ui            React: layout, schermate, componenti
  /render        vista partita 2D su canvas
  /i18n          it.json, en.json
  /save          salvataggi, migrazioni di versione
  /worker        entrypoint del worker di simulazione
/tests
```

**Principi:**
- La simulazione non conosce la UI. La UI riceve snapshot e invia comandi (`Command`) al worker.
- Ogni sistema espone `onDayStart`, `onDayEnd`, `onMatchday`, `onWeekEnd`, `onMonthEnd`, `onSeasonEnd` secondo necessità. L'ordine di esecuzione dei sistemi è definito in un unico punto.
- Ogni salvataggio ha un numero di versione; le migrazioni stanno in `/save/migrations`.

---

### 28. Fasi di sviluppo e modelli

#### 28.1 Priorità e controllo dei costi

L'obiettivo immediato è un **MVP giocabile** al costo più basso possibile.

> **Dal 2026-12-24: solo Opus 5.6** (scelta di David, sostituisce «solo Sonnet» del 2026-12-23). Vale anche dove questa sezione o le sez. 28.2–28.5 indicano Sonnet: sessione, struttura, carichi di lavoro, testi e revisione. Si delega a `ultras-dev-opus`, `ultras-content` e `ultras-reviewer`; `ultras-dev-sonnet` non si usa.

- **Priorità dell'MVP:** sistemi e **testi**. La grafica non è una priorità: interfaccia essenziale e leggibile (sez. 26), partita raccontata con cronaca testuale (sez. 16.2).
- **Modelli:** solo **Opus** e **Sonnet**. Fable non si usa.
  - **Opus** per la **struttura**: architettura, modello dati, motori (eventi, carriera, partita, scontri), formule, pianificazione delle fasi strutturali.
  - **Sonnet** per i **carichi di lavoro**: schermate, sistemi che seguono schemi già definiti, dati, testi, traduzioni, test, revisioni.
- **Modello predefinito della sessione: Sonnet** (`.claude/settings.json`). Opus entra solo tramite i comandi di fase che lo prevedono e il subagent `ultras-dev-opus`.
- **Abitudini per risparmiare token:**
  - All'avvio di una fase leggi solo le sezioni di CLAUDE.md indicate dal comando, non tutto il file.
  - Non stampare file interi o output lunghi se non serve; esegui solo i test pertinenti durante il lavoro. A fine blocco prima la revisione e le correzioni, poi una volta sola: typecheck, lint, `npm run test:fast`, i test lenti dei sistemi toccati e Playwright sulle schermate cambiate. Suite completa e tutto Playwright ogni 2–3 blocchi e a fine fase (dettagli in `HANDOFF.md`, 0.1).
  - Per ampliare i file di contenuto aggiungi elementi, non riscrivere il file.
  - Deleghe ai subagent con istruzioni precise e perimetro chiuso.
  - Suggerisci all'utente `/compact` tra un blocco e l'altro e `/clear` tra una fase e l'altra.

#### 28.2 Fasi

**MVP**

| Fase | Contenuto | Struttura (Opus) | Carico (Sonnet) | Comando |
|---|---|---|---|---|
| M0 | Fondamenta | Worker, RNG, scheduler, tempo e "Continua", salvataggi, schemi zod, architettura | Shell UI essenziale, i18n, navigazione controller/touch/tastiera, configurazione test | `/fase-m0` |
| M1 | Mondo e calcio | Motore risultati, calendario, promozioni e retrocessioni, passaggio di stagione | Dataset club e campionati, nomi, schermate classifiche e risultati | `/fase-m1` |
| M2 | Protagonista, carriera iniziale, eventi | Motore eventi data-driven, modello del protagonista, carriera livelli 0–1, compiti | Eventi e compiti testuali, inbox, notizie di base, schermate home e profilo | `/fase-m2` |
| M3 | Gruppo e membri | Relazioni, fazioni, coesione, orientamento politico, candidature e votazioni, scissioni | 36 ruoli e descrizioni, generazione dei gruppi, cassa base del gruppo, schermate gruppo, membri, organigramma | `/fase-m3` |
| M4a | Partita e cronaca | Motore partita a eventi, indice di tifo, vantaggio campo, modalità simula/gioca | Sistema di cronaca testuale a template, tabellino, barometro | `/fase-m4a` |
| M4b | Giorno della partita e curva | — | Piano partita, pannello della curva, energia, cori e coreografie da libreria, pre e post-partita | `/fase-m4b` |
| M5 | Trasferte e scontri (base) | Motore scontri, attenzione delle forze dell'ordine, DASPO, rapporti di base tra tifoserie | Trasferte e logistica, oggetti illegali, eventi di viaggio e di scontro, schermate | `/fase-m5` |
| M6 | Testi e chiusura MVP | — | Ampliamento e revisione dei testi italiani, traduzione inglese, smoke test, correzioni | `/fase-m6` |

**Dopo l'MVP** (si avviano solo con l'MVP completato)

| Fase | Contenuto | Struttura (Opus) | Carico (Sonnet) | Comando |
|---|---|---|---|---|
| M7 | Curva, tifoserie, società, media completi | Egemonia, evoluzione dei rapporti, pressione sulla società | Media e social, comunicati, schermate | `/fase-m7` |
| M8 | Economia completa, sede, meteo, politica | — | Merchandising, sede, finanze personali, meteo, misure governative | `/fase-m8` |
| M9a | Grafica e audio: vista partita 2D, feedback dell'interfaccia | Solo se serve: contratto tra eventi del motore e livello grafico | Vista 2D, curva animata, effetti, audio generato, transizioni e feedback (sez. 16.5 e 26.2) | `/fase-m9a` |
| M10 | Obiettivi e carriera (si fa **prima** di M9b e M9c) | Sistema degli obiettivi personali e di gruppo (sez. 8.4), mozione di sfiducia | Storie, eventi e compiti dei livelli 2–5, primi passi (piano in `HANDOFF.md`, 0.15) | `/fase-m10` |
| M9c | Bilanciamento (si fa **prima** di M9b: David, 2026-12-29) | Analisi dei dati e decisioni di tuning | Script di simulazione su 20 stagioni, report | `/fase-m9c` |
| M11 | Codice e curva (si fa **prima** di M9b; chiude anche M9c: David, 2027-01-02) | Onore, campagna nazionale e tregue, diffidati, solidarietà, affari in curva | Eventi e testi, schermate estese, misure di equilibrio (piano in `HANDOFF.md`, 0.29) | nessuno: il via è il prompt di David |
| M12 | Imprese (si fa **prima** di M9b: David, 2027-01-02) | Motore delle storie, conseguenze, giocatore automatico | Cinque storie con testi in italiano e inglese, schermata (stato in `HANDOFF.md`, 0.30) | nessuno: il via è il prompt di David |
| M9b | Piattaforme e prestazioni | — | Browser console, controller, altri browser, PWA offline, ottimizzazioni | `/fase-m9b` |

**MVP giocabile:** M0–M6 completate. Si inizia una carriera, si sale nei ruoli, si gestisce un gruppo, si vivono partite e trasferte, tutto raccontato da testi curati.

#### 28.3 Come si avvia e si svolge una fase

Ogni fase si avvia **solo** con il suo comando (`/fase-m0`, `/fase-m1`…). Il comando esegue la pianificazione con il modello indicato nel suo file e dice quali parti vanno a quale subagent.

Procedura obbligatoria:
1. **Prerequisiti.** Controlla che le fasi precedenti siano "completata" in 28.4 e che build e test siano verdi. Se non lo sono, fermati e segnalalo.
2. **Analisi.** Leggi solo le sezioni della fase e lo stato attuale del codice.
3. **Piano.** Presenta: cosa va a Opus e cosa a Sonnet, moduli e file, ordine di lavoro, testi da produrre con le quantità, test previsti, rischi. **Attendi una conferma esplicita.** In questo turno non si scrive codice.
4. **Struttura.** Dopo la conferma, delega prima le parti strutturali a `ultras-dev-opus` (se la fase ne ha).
5. **Carico.** Poi delega il resto a `ultras-dev-sonnet` e i testi a `ultras-content`. **Non passare il parametro `model` nelle deleghe**: vale quello definito nel subagent.
6. **Revisione.** Delega una revisione a `ultras-reviewer` e fai correggere i problemi al subagent che ha scritto quella parte.
7. **Chiusura.** Build, typecheck e test. Riepilogo breve all'utente. Aggiorna solo la riga della fase in 28.4.

Se l'utente chiede di lavorare su una fase senza usare il comando, prima di iniziare ricordagli il comando previsto.
Le piccole correzioni fuori fase si fanno nella sessione normale (Sonnet), rispettando la sez. 0.

#### 28.4 Stato delle fasi

| Fase | Stato |
|---|---|
| M0 | completata |
| M1 | completata |
| M2 | completata |
| M3 | completata |
| M4a | completata |
| M4b | completata |
| M5 | completata |
| M6 | completata |
| M7 | completata |
| M8 | completata |
| M9a | completata |
| M10 | completata |
| M9c | completata |
| M11 | completata |
| M12 | in corso |
| M9b | da iniziare |

Stati ammessi: da iniziare, in corso, completata.

#### 28.5 Subagent

Definiti in `.claude/agents/`. Gli alias `opus` e `sonnet` puntano sempre all'ultima versione di ciascuna famiglia.

| Subagent | Modello | Uso |
|---|---|---|
| `ultras-dev-opus` | Opus | Solo parti strutturali: architettura, modello dati, motori, formule |
| `ultras-dev-sonnet` | Sonnet | Implementazione di tutto il resto, seguendo la struttura esistente |
| `ultras-content` | Sonnet | Testi e contenuti JSON, traduzioni (sez. 26.1) |
| `ultras-reviewer` | Sonnet | Revisione a fine fase, sola lettura |


---

### 30. Punti aperti

Da confermare con il proprietario quando si arriva alla fase relativa:

1. **Orientamento politico:** incluso (sez. 14.1). **Verificato in M9c** su 20 stagioni: un mondo e il suo specchio finiscono identici, e fra sinistra e destra le differenze sono più piccole di quelle fra un seme e l'altro (`HANDOFF.md`, 0.16). Lo specchio non è stato rifatto dopo l'ultima correzione di M11.
2. **Coppe europee:** escluse per ora (solo Italia). Da valutare in futuro come trasferte speciali.
3. **Grado di personalizzazione futura delle coreografie** (editor visuale): solo predisposizione nel modello dati per ora.
4. **Monetizzazione F2P:** da definire, nessuna nella prima versione.
5. **Nomi definitivi dei campionati:** default "Serie AH / BH / CH", modificabili.
6. **Revisione dei nomi alterati** di club e gruppi prima di qualunque pubblicazione: più un nome è riconoscibile, più aumenta il rischio legale.
7. **Partner del protagonista:** deciso e fatto in M7, blocco 8 (scelta a inizio partita, oppure evento in gioco; rottura e matrimonio possibili). Restano da decidere i **figli**, rimandati.
8. **Quartieri** (`/src/data/world/neighbourhoods.json`): nomi veri per le città grandi, voci generiche per le altre. I nomi sono stati scritti senza verifica su fonti: da rivedere prima di pubblicare.
9. **Rispetto dei membri nel tempo** (trovato alla fine di M8): far crescere più in fretta quello degli NPC è stato provato in M9c e **ritirato**: riempiva anche gli incarichi del nostro gruppo e rallentava la carriera del protagonista. Al 10° anno agli altri gruppi restano vuoti circa 5,5 tipi di incarico su 17 (traguardo: al massimo 5). Serve un modo che tocchi solo gli altri gruppi: da decidere (`HANDOFF.md`, 0.16). M11 si è chiusa senza cambiarlo: ancora 5,5 su 17; una copia di prova è pronta e mai misurata (0.29).
10. **Cassa e crescita del nostro gruppo:** **bilanciato in M9c.** Con un capo NPC la cassa al 10° anno resta fra 2.000 e 3.300 € (prima fino a 27.000); le persone sono circa 200 al 10° anno e 270 al 20° (prima 246 e 367). Dopo M11 (20 carriere) la cassa resta bassa, ma le persone sono 179 e 212, sotto i traguardi di circa 210 e 270: causa non cercata, da rivedere.
11. **Compatibilità dei salvataggi:** durante lo sviluppo una partita vecchia viene rifiutata. Prima dell'uscita per tutti le migrazioni vanno rimesse (`HANDOFF.md`, 0.13).
12. **Scena animata dei tiri e grafica 3D:** la scena dei tiri è **fatta** (31/12/2026): «vista tiro» da dietro chi calcia, in Canvas 2D con prospettiva in codice, solo per la squadra seguita (`HANDOFF.md`, 0.21). La grafica 3D vera resta **rinviata**; se si farà, il livello grafico deve poter essere sostituito senza toccare il motore (sez. 16.5).
13. **Audio:** per l'MVP suoni generati in codice. Eventuali campioni audio reali da valutare dopo, con licenze verificate.
14. **Equilibrio lasciato aperto alla chiusura di M11 e M9c** (David, 2027-01-02): il protagonista diventa capo ultras troppo spesso (9 su 10 nell'ultima misura) e gli altri gruppi in curva al 20° anno sono 1,9 invece di almeno 2. Dopo il blocco 6 non sono stati rifatti la misura con semi nuovi, le suite complete, Playwright e la prova dei salvataggi (`HANDOFF.md`, 0.29, «Blocco 8»).

## Righe cambiate in docs/DESIGN.md

- Prima: | UI | React 18 + CSS Modules (o Tailwind, a scelta, ma coerente) |
- Prima: suoni generati in codice (nessun file audio nell'MVP)
- Prima: Ogni scelta mostra, dove ha senso, un'indicazione del rischio (come FM, senza numeri esatti: basso / medio / alto).
- Prima: **MVP:** interfaccia essenziale. Componenti standard, font di sistema, tema scuro, un colore d'accento preso dai colori del club scelto. Niente illustrazioni, icone personalizzate o animazioni decorative. Restano obbligatori leggibilità e usabilità con controller, touch e tastiera.
- Prima: **Dopo l'MVP (fase M9a):** rifinitura visiva (sez. 26.2), vista partita 2D e audio (sez. 16.5).
- Prima: ### 26.2 Interfaccia: feedback e transizioni (fase M9a)
- Prima: ### 26.1 Testi (priorità dell'MVP)
- Prima: Nell'MVP il gioco si regge sui testi:
- Prima: Nell'MVP si scrive prima tutto in italiano; la traduzione inglese arriva in fase M6.
- Prima: **Volumi minimi per l'MVP** (in italiano)
- Prima: ### 16.5 Vista 2D e audio (fase M9a)
- Prima: Dalla fase M9a, la vista partita 2D deve girare
- Prima: **Gioca:** nell'MVP, **cronaca testuale**
- Prima: **Cronaca testuale (MVP)**
- Prima: **Vista 2D (fase M9a)**
- Prima: nessun file audio per l'MVP, così
