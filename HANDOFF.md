# ULTRAS — Handoff per la prossima sessione

> Leggi prima `CLAUDE.md` (fonte di verità, regole di lavoro alla sez. 0), poi questo file.
> Ultimo aggiornamento: 2026-12-26. Branch `main`.
> L'utente (David) scrive in italiano: rispondi in italiano. Codice, commenti e commit in inglese.
> **Stato attuale nella sezione 0.** L’MVP, tutte le correzioni richieste e la **fase M7** sono completati (sez. 0.10); **M8 è in corso**, un blocco alla volta (sez. 0.13). Le sezioni 7 e 8 sono lo storico delle prove precedenti.

---

## 0. Stato attuale — richieste dalla prova del 2026-12-23

### 0.0 Dove siamo (ripartire da qui)
- **Tutte le voci della prova del 2026-12-23 sono fatte e committate:** Blocco 0 e 1 (`67d94f1`), P7 e P4 (`2f3ddb3`), P11 (`9106553`), P9 e P1 (`fab9942`), P6 (`6321097`), P5 (`5872795`), P10 (`0e0addd`). Solo **P13 (allenamento) è rimandata**: non proporla se David non la chiede.
- **P14 (schermata partita) e P15 (ingrandimento con lo schermo), prova del 2026-12-24, sono fatte e committate** («Fit the match on one screen and scale the interface (P14, P15)»): vedi 0.8.
- **Verifiche dell’ultimo blocco (M8, blocco 1):** in fondo a 0.13.
- **Verifiche all’ultima chiusura (M7, blocco 9):** typecheck ok, `eslint src tests e2e` pulito, Vitest 1077/1077 (94 file), Playwright 57/57, i 25 salvataggi di prova (formati da v7 a v11) si aprono, giocano 200 giorni e si risalvano identici. I test nuovi cadono tutti sul codice di prima.
- **Pubblicato il 2026-12-24:** `f4916fb` è online su https://zerokira-maker.github.io/ULTRAS/ (controllato: 11 test su 11 contro il sito vero). Il push lo fa David.
- **Eventi allo stadio solo se ci vai: fatto e committato** (`b0ce301`, sez. 0.11), da provare.
- **Prossimo passo:** M8, **blocco 2** (meteo vero, ancora senza effetti): piano già approvato in 0.13, David lo avvia in una chat nuova. Il blocco 1 è committato (`a09de9e`), da provare. Restano le domande in 0.10, «Blocco 9, domande per David».
- **Git:** blocchi 1–5 in `0b69b83`, 6 e 7 in `9c5882f`, 8 (con le due correzioni sulle presenze) in `ce933fe`, 8 bis (eventi allo stadio) in `b0ce301`; 9 (correzioni della revisione, cassa delle fusioni) in `7d304cc`. M8: blocco 1 in `a09de9e`. **Nessun push** dopo `f4916fb` per il gioco (`origin/main` è a `29f0ec9`, che cambia solo documenti e configurazione). Tutto da provare in gioco. Se intanto David riporta cose viste giocando, si fanno una alla volta (0.1).

**Da provare in gioco** (al 2026-12-24 David non ha riferito prove di queste voci, salvo il cambio di campo di P14):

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
| M7, blocco 9 | un gruppo chiede di entrare nel nostro: accoglierlo e guardare messaggio, «Gruppo» → Cassa e Inventario (`blocco9-fusione`) |

**Aperto, senza decisione di David:**
- **Attenzione del gruppo** a ~90: risolta in M7, blocco 1 (0.10).
- **P6:** l’uscita con un posto libero ferma Continua una volta (circa una a stagione); il capo uscito lascia il posto vacante fino a 14 giorni se puoi candidarti. (Il testo di uscita è stato riscritto in M7, blocco 1.)
- **P10:** dove il gemellato è vicino l’aiuto c’è a ogni scontro e non costa nulla; i gemellaggi iniziali restano 3 (David ha scelto di non aggiungerne).
- **Chi non va mai allo stadio vede meno decisioni** (sez. 0.11, misura): −8,5 a stagione se passa in sede, −11,5 se non passa nemmeno lì, con pause più lunghe. È l’effetto della regola; eventi nuovi «da casa» solo se David li chiede.
- **`law-witness`** (testimone per un membro sotto processo) dice «Tu eri lì» anche a chi quel giorno non c’era. Non è un evento dello stadio, quindi non toccato.
- **Piccoli limiti noti delle presenze:** `heavy-rain`/go non controlla i soldi del biglietto (senza soldi arriva «Partita saltata»); un biglietto pagato e poi una trasferta vietata non viene rimborsato.
- **Sez. 7, punto 4:** discrepanza dopo un ricaricamento, mai riprodotta.

**Note tecniche**
- **Testi con date:** usare `{due, day}` / `{due, il_day}` (`src/i18n/dates.ts`); in inglese solo `day` (lo controlla `tests/i18n.test.ts`); test `tests/textDates.test.ts`, `tests/textScan.test.ts`.
- **Un campo nuovo con orientamento politico** va aggiunto anche a `mirrorWorld` in `tests/ideology.test.ts`, altrimenti il test di simmetria fallisce.
- **Un nuovo flag** `clash.*`/`law.*` va aggiunto a `FLAG_LITERALS` in `tests/i18n.test.ts`.
- **Simulazioni di prova:** `GameEngine.newGame(seed, data, {}, setup)` (il setup è il **quarto** argomento); rispondere alle scelte con `answerPending` (sceglie la prima opzione: negli scontri è la prima linea, il caso peggiore). Per avere le partite in casa imposta `career.seasonTicketSeason` a ogni passo. Id di club validi: `atalanda`, `bolognia`.
- **Stati difficili da raggiungere in e2e:** esporta il salvataggio, modifica il JSON e reimportalo (`e2e/formerMembers.spec.ts`). Aiuti in `e2e/helpers.ts` (`playAFewStops`, `inboxRows`, `openInbox`, `pressContinue`).
- **Formatter `gender`:** se il parametro `<attore>_g` manca, la parte **sparisce** (non esce il maschile, nonostante il commento in `src/i18n/index.ts`). Nei testi di messaggi che possono già stare in un salvataggio usare frasi senza accordo.
- **Attenzione:** `dispatch` rende il gioco «occupato» e un Continua premuto in quell’istante va perso: per scritture in sottofondo vedi `markRead`.

### 0.1 Regole per questo lavoro
- **Solo Opus 5.6**, per tutto (David, 2026-12-24: «da ora usiamo solo opus 5.6»). Alias `opus` ovunque; `ultras-dev-sonnet` non si usa.
- **Una voce alla volta:** prima il test che fallisce → piano breve → **aspetta conferma** → implementa → typecheck e test pertinenti → aggiorna la colonna «Stato» → commit solo se richiesto.
- Risposte in italiano e brevi; di' cosa hai verificato e cosa no.
- Fasi M7–M9c: una alla volta, solo quando David digita il comando; piano e conferma prima del codice (sez. 28.3). Finita una fase, fermarsi.
- Un push su `main` pubblica il gioco (GitHub Pages): fallo solo se richiesto.
- Se in corso d’opera il piano cambia, chiedi prima. Se una scelta di bilanciamento ha effetti a catena, misurali e dilli.
- I «Puntatori» sono letture veloci del codice, **non riprodotte**: riproduci sempre prima.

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

### 0.9 Da M7 in poi — cosa portarsi dietro

Ordine: M7 → M8 → M9a → M9b → M9c, una chat per fase. Le voci qui sotto vanno messe nel piano della fase e confermate da David, non fatte di iniziativa.

| Fase | Già fatto o lasciato in sospeso |
|---|---|
| M7 | Evoluzione dei rapporti tra tifoserie, lasciata qui da P10 (oggi: riquadro nella Scheda club e aiuti negli scontri; gemellaggi iniziali 3). Attenzione del gruppo a ~90 (fatta, blocco 1). Partner del protagonista (sez. 6 e CLAUDE.md sez. 30, punto 7). Testo di uscita dal gruppo (fatto, blocco 1). **Piano e stato: sez. 0.10** |
| M8 | Cassa già rifatta (`moveCash` e `Group.ledger`, nota «Sistema dei soldi» in sez. 8): partire da lì. **Gli altri gruppi della curva pagano solo affitto e materiale, mai trasferte o coreografie**: la loro cassa cresce ogni anno e arriva a chi li accoglie (0.10, blocco 9). **Deciso da David (2026-12-26): in M8 spendono anche loro per trasferte e coreografie**; va messo nel piano della fase, poi si rimisura la cassa delle fusioni (`chiusura.sh`, campi `mergers` e `npcCash`) |
| M9a | La vista 2D esiste già (P14, `src/render/`): restano movimento più ricco e rifinitura visiva |
| M9b | Telefoni: sotto 1100×640 la partita scorre ancora. Mancano icona del sito e icone PWA (`icons: []` in `vite.config.ts`). Mai provati un controller vero, il touch, altri browser oltre a Edge e il caricamento di un salvataggio creato con la versione pubblicata prima (`a6ef918`) |
| M9c | Simmetria dell’orientamento politico, aiuti dei gemellati senza costo (P10), frequenza degli scontri dopo P5 |

P13 (allenamento) resta rimandata: non proporla.

### 0.10 M7 — piano approvato e stato (David: «Confermo tutto», 2026-12-24)

Un blocco alla volta: alla fine di ognuno suite completa e Playwright, HANDOFF aggiornato, poi ci si ferma e si dice a David cosa guardare. Codice a `ultras-dev-opus`, testi a `ultras-content`, revisione finale a `ultras-reviewer`. Nessun commit o push se non lo chiede.

**Stato:** blocco 1 **fatto e committato** (`a09de9e`), da provare; blocchi 2–11 da iniziare. Ordine: prima le spese, poi le entrate, così ogni entrata nuova si misura su casse sane; il meteo presto perché sede e materiale lo usano; la politica in fondo perché tocca quasi tutto.

| # | Blocco | Cosa cambia per chi gioca | File e sistemi | Testi (IT+EN) |
|---|---|---|---|---|
| 1 | Gli altri gruppi spendono (**fatto**) | Pagano trasferte, coreografie e la loro quota di quelle comuni; le fusioni portano cifre normali | `economy`, `curva`, `trips`, `support/matchday` | 4 notizie, 2 messaggi |
| 2 | Meteo vero, senza effetti | Tempo e temperatura in Home, Piano partita, Trasferte e Partita; cronaca, eventi e notizie concordano | nuovo `sim/weather`, `balance/weather.json`, `football/chronicle.ts`, condizioni degli eventi | 4 eventi, 6 notizie, circa 50 righe di cronaca, circa 15 testi ritoccati |
| 3 | Effetti del meteo | Contano presenze, energia, sbandierate e coreografie; il rischio si vede prima | `support`, pannello della curva | 6 messaggi |
| 4 | Bilancio | Schermata «Economia»: mesi, stagioni, previsione, cassa legale | `economy`, nuova schermata | circa 25 etichette |
| 5 | Sede | Prenderla, cambiarla, perderla; capienza, laboratorio, sala riunioni | `group`, `inventory`, `law/search` | 8 eventi, 6 messaggi, 4 notizie |
| 6 | Materiale | Bandiere, tamburi e megafoni servono, si consumano e si comprano | `inventory`, `support` | 2 eventi, 4 messaggi |
| 7 | Merchandising, raccolte, feste | Produci, tieni in magazzino, vendi; rischio di invenduto | `economy`, `media` | 10 eventi, 4 messaggi, 4 notizie |
| 8 | Il tesoriere che ruba | Ammanchi, sospetti, controllo dei conti, scoperta | `economy`, `members`, eventi | 5 eventi, 4 messaggi, 2 notizie |
| 9 | Soldi personali | Registro nel Profilo, versamenti alla cassa, lavoretti | `career`, Profilo | 5 eventi |
| 10 | Misure governative | Divieti e limiti nazionali o regionali, con durata ed effetti visibili | nuovo `sim/politics`, `trips`, `law`, `club` | 8 misure, 6 eventi, 12 notizie |
| 11 | Chiusura | Prova da 10 stagioni, revisione (`ultras-reviewer`), documenti | tutto | correzioni |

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

- **Salvataggi:** i blocchi 2–3 non dovrebbero richiedere un formato nuovo (il meteo si ricava da seme, città e data). Dal blocco 4 si passa a v12, con migrazione e test sull’importazione vera.
- **Come si è lavorato nel blocco 1:** contratto breve in `prove.local/contratti/`, codice a `ultras-dev-opus` e testi a `ultras-content` in parallelo su file diversi, poi misura, verifiche e controllo nell’interfaccia.
- **Trovato nel codice, utile più avanti:** `legalFund` si muove fuori dal registro della cassa (blocco 4); l’onestà del tesoriere conta solo nella candidatura, ed è 8 o meno in 6 gruppi su 98 alla partenza (blocco 8); gli altri gruppi partono con garage (41), nessuna sede (26) o locale piccolo (7) (blocco 5).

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

---

## 1. Stato del progetto

**L'MVP (fasi M0–M6) è completato.** Il gioco è giocabile dall'inizio a più stagioni, in italiano e inglese.
David ha deciso (2026-12-24) di completare le fasi M7–M9c (28.2 di CLAUDE.md): M7 è completata (sez. 0.10), M8–M9c da iniziare. Ognuna parte **solo** col suo comando (`/fase-m7` …).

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

**Remote `origin`:** https://github.com/zerokira-maker/ultras (ultimo commit pubblicato: `29f0ec9`, stesso gioco di `f4916fb`). Il workflow `.github/workflows/deploy.yml` pubblica a ogni push su `main`; link https://zerokira-maker.github.io/ULTRAS/ (maiuscolo obbligatorio: in minuscolo dà 404; online e verificato il 2026-12-24, versione `f4916fb`).

---

## 2. Stack e comandi

Vite + React 18 + Zustand + TypeScript strict; simulazione in Web Worker (Comlink); Dexie/IndexedDB; zod; i18next; PWA; Vitest; Playwright. Node ≥ 22.

```powershell
npm run dev          # server di sviluppo (porta 5173)
npm run build        # tsc --noEmit + vite build
npm run typecheck
npx eslint .
npx vitest run       # ~3,5–6 min, tutta la suite (1028 test)
npx vitest run tests/<file>.test.ts   # singoli file (usali durante il lavoro)
npx playwright test  # 57 test, ~4 min
```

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

## 3. Struttura (riassunto; dettagli in CLAUDE.md sez. 7)

- `src/core` motore (tempo, scheduler, RNG, `engine.ts`, `world.ts`, comandi, snapshot).
- `src/sim/*` un sistema per cartella (football, members, career, group, curva, rivals, ideology, trips, clashes, economy, law, events…).
- `src/data/balance/*.json` **tutti** i numeri di bilanciamento; `src/data/schemas/*` schemi zod; `src/data/events|tasks|content|world|names`.
- `src/i18n/it.json`, `en.json` (stesse chiavi, ~4900) + `glossary.md` (lessico IT→EN: *telo* = cloth/sheet, *striscione* = banner, *pezza* = historic banner; i nomi delle testate inventate restano in italiano anche in EN).
- `src/ui/screens/*` schermate; `src/ui/store/gameStore.ts` (Zustand, parla col worker); `src/worker/simService.ts` (engine + `SaveStore`).
- `src/save/*` salvataggi (Dexie, DB `ultras`; slot `autosave` unico + slot manuali; migrazioni in `save/migrations`).
- `tests/*` Vitest, `e2e/*` Playwright.

**Regole non negoziabili (CLAUDE.md sez. 0):**
- Prima di modificare codice già scritto (refactor, cambi di architettura, rinomine) **presenta un piano breve e aspetta conferma**. Piccole correzioni/bug nella sessione normale vanno bene, ma se toccano codice esistente in modo non banale descrivi prima cosa cambi.
- Mai `Math.random()` nella simulazione (RNG del motore). Determinismo: stesso seed + stesse scelte = stesso stato.
- Mai `player` da solo: `protagonist`, `footballer`, `member`.
- Nessuna stringa hard-coded nella UI: chiavi i18n in **entrambe** le lingue (c'è un test che lo impone). Numeri di bilanciamento solo in `balance/*.json`.
- Contenuti data-driven e validati da zod. Per ampliare i file di contenuto **aggiungi**, non riscrivere.
- Contenuti sensibili e diritti: sez. 3 e 4 (nessuna persona/marchio reale, nessun simbolo o testo politico/discriminatorio reale, orientamento politico simmetrico).

---

## 4. Come si lavora con i subagent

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

## 5. Cosa è stato fatto in M6 (per contesto)

- Glossario creato; modelli di notizia 47 → 80 (i 12 che asserivano fatti non garantiti dalla simulazione, p.es. meteo/gemellaggi, sono stati riscritti in forma **generica** perché lo schema eventi non ha condizioni per meteo, rapporti tra tifoserie, esito coreografia, misure politiche, mezzo/distanza trasferta; id rinominati: `choreo-talk`, `away-day-talk`, `curve-relations`, `weather-cold`, …).
- Traduzione inglese di ~800 stringhe lunghe; restano 43 identiche legittime (DASPO, ULTRAS, Curva, Questura, tasti gamepad, nomi di testata…).
- Test nuovi: `tests/i18nM6.test.ts` (parità chiavi/segnaposto, niente stringhe lunghe non tradotte con lista `IDENTICAL_ALLOWED`, volumi minimi sez. 26.1), `tests/longRun.test.ts` (20 stagioni: niente NaN, soglie realistiche, crescita stato < 2×, determinismo), `e2e/m6.spec.ts` (mese/stagione, trasferta, cambio lingua, salvataggio→ricarica→carica).
- Nel codice non c'erano TODO/FIXME/test saltati. Unica correzione: asserzione `member-list` in `e2e/smoke.spec.ts` (la schermata Gruppo ora mostra `board-list`).
- Volumi 26.1 tutti rispettati (verificati dal test). Non è stata ancora fatta una partita di prova guidata completa (l'utente ha giocato ~10 min, vedi sez. 7).

---

## 6. Decisioni e questioni aperte

**Pubblicazione su GitHub Pages:** configurata (`1f0bcac`; la base è passata dal workflow con `--base`). Resta aperto: sez. 30 punto 6 di CLAUDE.md (revisione dei nomi alterati di club e gruppi).

**Avere un partner** (deciso da David): fatto in M7, blocco 8 (sez. 0.10).

**Punti aperti di CLAUDE.md sez. 30:** invariati (bilanciamento orientamento politico in M9c, coppe europee escluse, ecc.).

---

## 7. Feedback della prima prova dell'utente (2026-12-21) — storico (aperto solo il punto 4)

Test manuale di ~10 minuti. Riproduzione verificata con Playwright in un browser di prova.

| # | Problema | Stato |
|---|---|---|
| 1 | **Autosave troppo raro** (mensile, un solo slot): chiudendo il browser si perdeva fino a un mese senza avviso. | **Fatto** (`72d0d7d`): default ora `weekly`. Le partite già iniziate conservano la loro frequenza (è dentro il salvataggio; si cambia in Impostazioni). |
| 2 | **Gioca/Simula non scopribili.** I pulsanti esistono solo nella **Home**, riquadro "Prossime partite", e **solo nel giorno della partita** (`src/ui/screens/MatchPlanList.tsx`, condizione `m.date === snapshot?.date`); anche in Carriera. Il **Calendario** è solo un elenco; "Piano partita" è in sola lettura a livello 0 (si modifica solo il piano d'arrivo: voluto). L'utente, dopo Continua, era su un'altra schermata e non li ha trovati. | **Fatto** (`3099ba3`). Nel giorno della partita una barra in alto, su ogni schermata tranne «Partita», offre Gioca e Simula (o «Torna alla partita» se è in corso) e avvisa che Continua la simula (`src/ui/shell/MatchDayBar.tsx`). Stessi pulsanti sulla riga di oggi nel Calendario. Test: `e2e/matchdayShortcut.spec.ts`. |
| 3 | **Nessun "Riprendi"** nel menu iniziale (solo Nuova partita / Carica partita / Impostazioni): dopo la ricarica bisogna entrare in "Carica partita" e scegliere lo slot "Automatico". | **Fatto** (`54dadb3`). Con almeno un salvataggio, «Riprendi» è la prima voce del menu, già selezionata: carica quello scritto per ultimo (automatico o manuale) e mostra data di gioco e stagione. Test: `e2e/resume.spec.ts`. |
| 4 | **Discrepanza non riprodotta:** l'utente dice che, ricaricando, ha trovato **1 luglio, più soldi e la partita già fatta di nuovo da fare**. In test il caricamento ripristina correttamente lo stato dell'autosave (es. 1 agosto, cassa 555 €). Ipotesi: ha avviato una nuova partita (parte dal 1 luglio, soldi diversi per personaggio; in alto "Cassa" è del gruppo, "Soldi personali" è un altro valore) oppure ha caricato uno slot più vecchio. Nota: la prima partita nella prova cadeva il 23 agosto, quindi con autosave mensile c'era solo lo slot del 1 agosto. | **Aperta.** Chiedere all'utente cosa mostrava l'elenco di "Carica partita" (data e nome degli slot) e se ha premuto "Nuova partita". Se non si riesce a riprodurre, non inventare un bug. |

Altre note dalla prova (cassa all'avvio 500 €: coerente, sale a 555 € al 1 agosto per il report mensile).

---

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
- Ogni movimento di cassa passa da `moveCash` (`src/sim/economy/ledger.ts`): niente sotto zero, registro in `Group.ledger` (facoltativo, nessuna migrazione). Effetti su soldi: `InboxMessage.money`.
- Test: `tests/economy.test.ts`. Da riprovare in gioco: club di Serie B/C, coreografie come spesa, andamento della cassa nei club ricchi.

**Articolo davanti ai nomi dei club** (visto: "il ritiro del AC Genuense"): **Fatto** (`05dd84e`). Ogni club ha il suo `article` in `clubs.json`; nei testi italiani si scrive `{club, del}`, `{club, il_cap}`… (`src/i18n/articles.ts`), valido anche per i messaggi già salvati. Uniti all’articolo anche «a», «di», «da», «su»; dove «a» indicava un luogo il testo dice «trasferta contro…» o «sul campo…». «{club}-{opponent}» (nome della partita) resta senza articolo, come «con», «contro», «per», «tra». Test: `tests/clubArticle.test.ts`

### Ordine di lavoro di allora (concluso)
**PRIORITÀ 1 — sistema dei soldi** (l'utente: "dinamica fondamentale che rompe il gioco"): **E1 + E2 + B1** insieme, e collegata **C1** (soldi personali in alto). Prima riproduci con una simulazione lunga (entrate/uscite per mese, quali effetti `treasury`/`money` arrivano davvero), presenta all'utente diagnosi e **numeri proposti** in `balance/economy.json`/`group.json` e attendi conferma, poi implementa con test. Obiettivo di gioco da concordare: cassa che cresce lentamente, spese (trasferte, coreografie, sede) come sink, nessun effetto di soldi scartato in silenzio, testo che dica quale cassa cambia (gruppo o personale).
**Poi il resto, in quest'ordine consigliato:**
2. **B2/E4 + E3 + B3** come "**testi non risolti**": scrivi **prima il test-scanner** (E3) che li fa fallire tutti, poi correggi la causa (varianti non scelte e `$t()` annidati in parametri; vedi B2, B3, E3), un caso alla volta.
3. **A1** (blocco di Continua). 4. **A2** (single/partner). 5. **D1** (data delle notizie). 6. **C4** (rosa a 11, dopo B3). 7. **C3**, **C2**.
Dopo ogni gruppo: `npx tsc --noEmit`, test pertinenti; a fine blocco suite completa + Playwright. Poi nuova prova dell'utente.

---

## 9. Checklist all'inizio di ogni sessione

1. `git status` e `git log --oneline -5` (ultimo commit di codice: `7d304cc` o successivo; `HANDOFF.md` può avere modifiche da includere nel prossimo commit).
2. Se il lavoro tocca codice: `npx tsc --noEmit`, poi i test pertinenti; suite completa solo a fine blocco.
3. Aggiorna la sez. 0 di questo file man mano che le voci passano da "Da fare" a "Fatto" (con hash del commit).
4. Suggerisci all'utente `/compact` tra un blocco e l'altro e `/clear` tra una fase e l'altra (risparmio token).
