# ULTRAS — Handoff per la prossima sessione

> Leggi prima `CLAUDE.md` (fonte di verità, regole di lavoro alla sez. 0), poi questo file.
> Ultimo aggiornamento: 2027-01-02. Branch `main`.
> L'utente (David) scrive in italiano: rispondi in italiano. Codice, commenti e commit in inglese.
> **M8 e M9a sono completate** (0.13 e 0.14), da provare in gioco. **M10 (obiettivi e carriera)** è completata dal 2026-12-29 (0.15). **M9c** ha taratura e misure finite e resta «in corso» per quattro punti (0.16, «Cosa manca»), che si chiudono dentro **M11 «Codice e curva»** (0.29, aperta il 2027-01-02); **M9b viene dopo**, col suo comando. Gli smartphone sono esclusi dal gioco (David, 2026-12-28). La storia delle parti chiuse è in `HANDOFF-STORICO.md`: aprila solo se serve.

---

## 0. Stato attuale

### 0.0 Dove siamo (ripartire da qui)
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

### 0.1 Regole per questo lavoro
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

### 0.2 Dallo storico, cose ancora utili
- **Dove cercare:** `HANDOFF-STORICO.md` ha gli stessi numeri di sezione di prima (0.2–0.8 prove di dicembre, 0.10 M7, 0.11 eventi allo stadio, 0.12 partenza di M8, 0.13 blocchi 1–6 di M8). Non serve leggerlo a ogni sessione: solo se un blocco tocca quella parte.
- **Sistema dei soldi** (valori approvati da David): quota 4 €, tessera 20 € spalmata (lug/ago/set/gen), affitti 150/380, quota del gruppo sul mezzo 25%, tetto 25% della cassa per trasferta e spesa legale. Niente sotto zero; tutto passa da `moveCash` e `moveLegalFund` (0.13). Effetti su soldi: `InboxMessage.money`. Test: `tests/economy.test.ts`.
- **Meteo** (`src/sim/weather/`, `balance/weather.json`): non si salva, si ricava da seme, città e data; prima della partita vale la previsione, al fischio d’inizio il tempo vero. Un testo che dice il tempo vuole la condizione sul meteo.
- **Gli altri gruppi spendono** (`sim/economy/spending.ts`, `sim/curva/spending.ts`): trasferte e coreografie, solo sopra una riserva (`spending.reserve` in `balance/economy.json`).
- **Scelte già riferite a David senza una risposta esplicita:** elenco in 0.10 dello storico; non riaprirle di iniziativa.
- **Strumenti di misura** in `prove.local/strumenti/` (fuori da git): `npx vitest run --config prove.local/strumenti/vitest.config.ts <file>`; `SRC=<cartella>/src` per il codice di prima. Elenco in 0.10 e nei blocchi dello storico.

### 0.9 Da M7 in poi — cosa portarsi dietro

Ordine: M7 → M8 → M9a → **M10** → **M9c** → M9b (David, 2026-12-29: il bilanciamento prima delle piattaforme), una chat per fase. Le voci qui sotto vanno messe nel piano della fase e confermate da David, non fatte di iniziativa.

| Fase | Già fatto o lasciato in sospeso |
|---|---|
| M10 | Piano in 0.15 |
| M9b | **Smartphone esclusi** (David, 2026-12-28): niente formati sotto 1280×720. Mancano icona del sito e icone PWA (`icons: []` in `vite.config.ts`). Il service worker si aggiorna da solo, anche a partita aperta. Mai provati un controller vero e altri browser oltre a Edge. I salvataggi del sito di prima (`f4916fb`) erano in formato 7 e sono rifiutati; da ora chi prova il gioco online ha partite in formato 19: **cambiare ancora formato gliele farebbe perdere** |
| M9c | Simmetria dell’orientamento politico, aiuti dei gemellati senza costo (P10), frequenza degli scontri dopo P5; dalla prova di 10 stagioni (0.13, blocco 11): cassa che sale con un capo NPC, nostro gruppo che raddoppia, cassa legale degli altri che nessuno spende |

P13 (allenamento) resta rimandata: non proporla.

### 0.13 M8 — piano approvato e stato (David: «Confermo tutto», 2026-12-26)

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

#### Decisioni prese di notte (2026-12-27, David non c’era)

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

#### Blocco 11 — chiusura di M8 (2026-12-27, commit `500377e`)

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

### 0.14 M9a — piano approvato e stato (David: «Va bene l’opzione A», cioè «Confermo tutto», 2026-12-27)

**Stato:** **M9a completata il 2026-12-28.** Blocco A in `5d83a80`, blocco B in `5f69909`, blocco C in `2c972e0`; tutti e tre da provare in gioco (qui sotto). Le 13 scelte sono state fatte.

**Regole della fase:** tre blocchi in ordine, A (vista 2D), B (audio), C (interfaccia); alla fine di ognuno fermarsi, riepilogo in chat e attesa del via. Solo Opus 5.6, anche nei subagent. `liveEngine.ts`, risultati e formato 18 dei salvataggi non cambiano: se serve toccarli, o serve cambiare l’architettura, fermarsi e chiedere. Niente `Math.random()`, niente librerie di grafica o animazione, niente file audio o immagine, niente 3D né scene animate dei singoli tiri. Numeri di scena e volumi in `src/data/presentation/` con schema zod, misure in `rem`, testi solo da chiavi i18n in due lingue. Non modificare `src` mentre gira una misura o una suite. Niente commit né push finché David non lo chiede. Fuori da M9a: icona, PWA, controller vero, altri browser (M9b), bilanciamento (M9c).

#### Le 13 scelte (tutte confermate)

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

#### Come si legge il motore senza toccarlo
- Campo e audio usano le righe di cronaca già mostrate e, al massimo, quelle dello stesso minuto già scaricate (la coda di `match/logic.ts`).
- Due punti di sola lettura cambiano nel worker: `chronicle.ts` (ogni riga porta in più famiglia, variante e calciatore coinvolto, e sceglie il punto del legno) e `src/sim/football/stageView.ts`, nuovo, con una richiesta in `simService.ts` (presenze da `supportTermsFor`, moduli e numeri, tipo e durata dei cori, tipo di coreografia).
- Una tabella per variante dice al campo cosa mostra ogni frase di tiro e di gol (alto, largo, bloccato, respinto…). Le frasi dei legni stanno anche in `closedFamilies` e `absent` di `chronicle.json`: aggiornarle insieme.
- Orologio a passi fissi: stessa partita identica a 1× e 4× e a qualunque framerate, pause comprese. La durata resta di circa 4 minuti a 1× (`pacing.pauseMs` non cambia); il rallentatore sta dentro le pause.

#### Blocco A — vista 2D (2026-12-27, `5d83a80`)
Fatto; il racconto intero, con le scelte e le misure, è in `HANDOFF-STORICO.md`, 0.14.
- **Struttura:** `director.ts` mette in scena una riga alla volta (scene in `scenes.ts`), `show.ts` tiene insieme campo, telecamera, effetti e curve, `pitchCanvas.ts` e `standsCanvas.ts` disegnano; `match/useMatchPlayback.ts` è l’unico orologio di campo, testo, tabellone e suoni.

**Non verificato:** controller vero e altri browser (M9b); scheda nascosta e cambio di schermo provati solo con tempi finti; l’aspetto lo giudica David.

**Da provare:** una partita intera a 1× e una con «Occasioni»; un gol nostro e uno subito; un palo o una traversa (circa 0,7 a partita); una coreografia e i cori dal pannello, se il ruolo lo permette; Impostazioni, «Giorno di partita»: solo cronaca, effetti, qualità; «Animazioni: Ridotte».

**Strumenti nuovi** in `prove.local/strumenti/`: `schermate-m9a.cjs`, `gol-m9a.cjs`, `prova-m9a.cjs`, `prova-qualita.cjs` (porta e cartella immagini, con `fotogrammi-server.cjs` acceso), `scena.cjs` (una scena scelta), `campo-m9a.measure.ts`. Immagini e misure in `out/m9a/`.

#### Blocco B — audio (2026-12-28, `5f69909`)
Fatto; il racconto intero, con le scelte e le misure, è in `HANDOFF-STORICO.md`, 0.14.
- **Struttura** (`src/render/audio/`): `score.ts` sceglie i suoni, `synth.ts` li calcola, `mixer.ts` li suona, `speaker.ts` parla col browser, `check.ts` è la «Prova»; `match/useMatchSound.ts` decide quando si sente. Tutti i numeri sono in `src/data/presentation/audio.json`.

**Non verificato:** il suono all’ascolto (timbro e volumi li giudica David); controller vero e altri browser (M9b).

**Da provare:** «Prova» in Impostazioni e una partita con l’audio. Se un suono non piace, la tabella «Da ascoltare» nello storico dice quale numero cambiare.

#### Blocco C — interfaccia (2026-12-28, `2c972e0`)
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

#### Misura del framerate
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

### 0.15 M10 — Obiettivi e carriera: piano approvato (David: «Confermo tutto», 2026-12-28)

Si fa **prima** di M9b e M9c, col comando `/fase-m10`. **Stato:** blocchi A, B, C e D **chiusi** (sotto, «Blocco A: fatto» e seguenti). Chiuso anche il **blocco E**, chiesto da David il 2026-12-29 («E6: chiusura di M10»). **M10 è completata.**

#### Perché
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

#### Cosa si costruisce
**Obiettivi personali.** A luglio, e quando uno si chiude, il gioco ne propone tre adatti a ruolo e situazione; il giocatore ne segue al massimo due. Ognuno ha misura, scadenza, premio e un piccolo costo se fallisce. Esempi: 10 trasferte in una stagione, un ruolo entro due stagioni, ricucire con una persona, una stagione senza guai con la questura, mettere da parte una somma.
**Primi passi.** Al livello 0 gli obiettivi sono una guida che segue le regole vere: tre partite in curva, quattro serate in sede, farsi conoscere da qualcuno (rapporto 15), chiedere la tessera (luglio–ottobre, 30 €). Nessuna schermata di tutorial.
**Obiettivi del gruppo.** Due a stagione, decisi a luglio: dal livello 5 li sceglie il giocatore, al 4 li vota, ai livelli 1–3 li riceve dal direttivo, con un capo NPC li sceglie il gruppo. Esempi: 300 in trasferta, coreografia al derby, cassa legale a una certa cifra, più gente in curva. A giugno pesano sul consenso del capo, NPC compreso.
**Mozione di sfiducia.** Dal livello 4, con i requisiti da capo, si può chiedere il voto dell’assemblea. Prima si vede quanto è probabile (basso, medio, alto) e chi sta con te. Chi perde paga.
**Storie.** Eventi in 3–4 passaggi con le stesse persone, costruiti con il motore che c’è già (`chain`, `delay`, `flag`).

#### Blocchi, in ordine (alla fine di ognuno: controlli di 0.1, riepilogo, attesa del via)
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

#### Traguardi (stessa misura, 6 carriere, prima e dopo)
| Cosa | Oggi | Traguardo |
|---|---|---|
| Decisioni diverse in 10 stagioni | 109–120 | almeno 160 |
| Ripetute nella stessa stagione | 28–32% | al massimo 15% |
| Già viste, dalla sesta stagione | 91–92% | al massimo 85% |
| Tipi di incarico vuoti al decimo anno (su 17) | 9,5 | al massimo 2 |
| Stagioni per diventare capo, puntandoci | mai in 10, nella carriera provata | possibile fra 7 e 12 |
| Obiettivi raggiunti da chi ci prova | — | fra 50 e 75% |

#### Le 10 scelte (tutte confermate)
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

#### Test
Ogni obiettivo si può proporre, raggiungere e fallire; il progresso non torna indietro dopo un caricamento; stesso seme e stesse scelte danno lo stesso stato; ogni storia arriva a una fine da ogni scelta, anche se la persona lascia il gruppo; mozione vinta, persa e rifiutata senza requisiti; Home usabile a 1280×720 con tastiera e controller.

#### Rischi
- **Più candidati per il protagonista** con gli incarichi pieni: mai misurato. Si guarda nel blocco A, prima di andare avanti.
- **Il consenso del capo** cambia per tutti i gruppi: attenzione a non far cadere un capo ogni giugno.
- **Peso dei testi:** stanno sia nel file principale sia nel worker. Dopo ogni blocco si controlla il peso della build.
- **Fuori dalla fase:** sezioni territoriali, figli del protagonista, allenamento (P13), bilanciamento della cassa (M9c).

#### Blocchi A, B e C: chiusi (2026-12-28), dettagli e misure in `HANDOFF-STORICO.md` (0.15)
Ancora utile:
- **Rispetto con gli anni** (`sim/members/system.ts`, `earnRespect`; `balance/members.json`, `seniority`): quello degli NPC tende a un livello che cresce di 2 punti l’anno per al massimo 6 anni. Il protagonista è escluso.
- **Obiettivi** (`src/sim/goals/`; `balance/goals.json`, `data/goals/*.json`): 26 personali più 4 primi passi, tre proposti e due seguiti; 14 del gruppo, due a stagione, che a giugno pesano sul consenso del capo (+5, −3).
- **Mozione di sfiducia** (`sim/career/motion.ts`, `motionView.ts`; `balance/career.json`, `motion`): dal livello 4, una volta a stagione, si vota dopo 7 giorni.
- **Storie** (`events/stories-*.json`): ogni passaggio `chain` ha un messaggio di chiusura (`otherwise`) se una persona lascia il gruppo o il protagonista cambia ruolo.
- **Da guardare in M9c:** «più amici» riesce l’8% delle volte e «Società» mai, con il giocatore simulato.
- **Misure:** `carriere.sh <TAG>` e `riassunto-carriere.cjs <TAG…>` (sei carriere, 4 minuti), `cariche.sh` e `riassunto-cariche.cjs`, `lunga.sh` e `riassunto-lunga.cjs`; `SRC=` per un’altra copia del codice. Partenza della fase: `prove.local/prima-m10/src`.
- **Mai provato:** un controller vero.

#### Blocco D: chiuso (2026-12-29)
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

#### Blocco E: catalogo lungo e rifiniture (richiesto da David il 2026-12-29, chiuso)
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

### 0.16 M9c — Bilanciamento (aperta il 2026-12-29, prima di M9b per scelta di David)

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

### 0.17 Intervallo, riquadri, albero dei ruoli, chi fa cosa (David, 2026-12-31; pubblicato lo stesso giorno su sua richiesta)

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

### 0.18 Riquadri su tutte le scritte fisse (David, 2026-12-31; committato e pubblicato in `9d3afcd`)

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

### 0.19 Dinamiche: partita, curva, scontri e trasferte, carriera e gruppo, esperienza d'uso, interfaccia, testi (David, 2026-12-31; blocchi 1-7, testi in parte; pubblicati lo stesso giorno, codice `fcb6f8c`)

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

### 0.20 Grafica: stemmi, icone, volti, albero dei ruoli (David, 2026-12-31; blocchi 0-5 fatti; pubblicati lo stesso giorno, codice `2eb6158`)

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

### 0.21 Telecamera della partita e vista tiro (David, 2026-12-31; pubblicata lo stesso giorno, codice `711e164`)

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

### 0.22 «Continua» spento il giorno della partita (David, 2027-01-01; pubblicata lo stesso giorno, codice `d11c101`)

- Finché la partita di oggi non è finita, «Continua» è spento (anche C, Spazio e Start): si va avanti solo con Gioca o Simula. Una decisione in sospeso viene prima («Devi decidere» resta attivo).
- Lo dice `snapshot.flags.matchToPlay`; il blocco è in `gameStore.continueGame`, l'aspetto in `ContinueBox`. Il motore non cambia: il suo `continue()` gioca ancora la partita da solo (test lunghi e script).
- Se nelle Impostazioni si toglie «Giorno di partita» da ciò che ferma il tempo, le partite vengono ancora saltate e simulate.
- Nei test Playwright: `pressContinue` simula da solo la partita di oggi; `continueToMatchday` si ferma lì.

### 0.23 Velocità della partita ricordata (David, 2027-01-01; pubblicata lo stesso giorno, codice `9ada31b`)

- La velocità scelta in partita e quella in Impostazioni («Velocità della partita», ora anche «Solo occasioni») sono la stessa preferenza, `prefs.matchSpeed`: l'ultima scelta vale per la partita dopo. «Simula il resto» non la cambia.
- È una preferenza del browser, non del salvataggio: vale per tutte le partite salvate su quel browser.

### 0.24 Pezze rubate, notizie dei gemellati, barra di ricerca (David, 2027-01-01; **pubblicato**)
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

### 0.25 Il gioco si aggiorna da solo (David, 2027-01-01; **pubblicato**)
Prima la versione nuova si vedeva solo alla seconda apertura: il service worker mostra la copia che ha e intanto scarica l'altra. Ora (`src/ui/update.ts`, `src/ui/shell/UpdateBar.tsx`, tempi in `presentation/interface.json` → `update`):
- **Menu iniziale:** appena comincia lo scaricamento compare «Aggiornamento in corso…» (al massimo 15 secondi, poi il menu torna), e a versione pronta la pagina si ricarica. Senza connessione il gioco parte con la versione che ha.
- **In partita:** barra «Aggiornamento pronto» con **Salva e aggiorna** (salva nel posto del salvataggio automatico, ricarica, riapre quella partita) e Nascondi. Mai nella schermata Partita. Si cerca una versione nuova all'apertura, ogni 30 minuti e quando si torna sulla scheda.
- **Data e ora** in fondo al menu: il momento della build (`__BUILD_TIME__`, `vite.config.ts`), nell'ora del computer.
- `skipWaiting` e `clientsClaim` sono scritti a mano in `vite.config.ts`: con `injectRegister: false` il plugin non mette il secondo, e senza quello il gioco non si accorge di niente. Chi aggiunge codice caricato a pezzi (`import()`) deve ripensarci: i file vecchi spariscono dalla memoria mentre la pagina vecchia è aperta.
- Se un aggiornamento cambia il formato dei salvataggi, le partite vecchie vengono rifiutate come prima (0.13): il pulsante non lo sa e non avvisa.
- Prove: `tests/update.test.ts`, `e2e/update.spec.ts` (serve la build, poi una seconda versione).

### 0.26 Piccole correzioni dopo la 0.25 (David, 2027-01-01)
- **Nuova partita** (pubblicato): titolo visibile sopra ogni gruppo di scelte (`OptionGroup`, `titled`).
- **Scheda di un membro** (pubblicato): un nome in qualunque schermata, o una riga dell'elenco, porta dritto alla scheda; «Torna all'elenco» riporta alla riga. `uiStore.memberSought` dice che la scheda è stata chiesta, `useArrival` la porta in vista una volta sola. Dal menu la schermata Membri parte sempre dall'elenco. Prove: `e2e/memberCard.spec.ts`.
- L'aggiornamento automatico (0.25) è stato visto funzionare sul sito vero, nel menu: `node prove.local/strumenti/aggiorna.cjs <cartella profilo>` prima e dopo una pubblicazione.
- **Blocco prima della vista tiro** (pubblicato): `shotCanvas.ts` sfocava i tifosi uno per uno (`ctx.filter` su ogni cerchio), e il gioco si fermava da 2 a 8 secondi (Intel HD 5500). Ora la curva è disegnata nitida su un foglio a parte e sfocata una volta: fotogramma più lungo all'apertura da 1.933 a 34 ms. **Mai un `ctx.filter` dentro un ciclo.** Misure: `prove.local/strumenti/tiri-browser.cjs` (partita vera, anteprima sulla 4173), `sfoca.cjs` (confronto), `tiri.measure.test.ts` con `tiri.config.ts` (attesa voluta prima del tiro: con «Solo occasioni» 2,9 secondi di solito, circa 6,5 sui rigori).
- **Versione e aggiornamenti dentro la partita** (pubblicato): in Salvataggi, a partita aperta, una riga con data e ora della versione e «Cerca aggiornamenti» (`src/ui/shell/VersionRow.tsx`); se c'è una versione nuova il pulsante diventa «Salva e aggiorna». In quella schermata la barra non compare. Con `npm run dev` il pulsante non c'è, perché manca il service worker.
- **Risposta a «Offriti di occupartene»** (pubblicato): al posto del pulsante un riquadro verde («Te ne occupi tu») o rosso («Se ne occupa …») con chi ha detto di sì o di no (`src/ui/screens/matchplan/PartAnswer.tsx`), in Piano partita e in Trasferte. Nell'elenco «Se ne occupano altri» la parte resta con il suo riquadro, verde o rosso; il pannello che un sì apre più in basso non lo ripete (scelta di David). La risposta prende il focus dove c'era il pulsante. Regole e probabilità invariate.

### 0.27 Schermata «Lavoro» (1 gennaio 2027: pubblicata)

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

### 0.28 Risposta alle candidature, boato nella vista tiro, partita in TV (David, 2027-01-01: pubblicata)

- **Candidature:** nel messaggio di risposta e nell'albero dei ruoli («L'ultima volta») il riquadro verde o rosso di `components/Answer.tsx`. Regole invariate.
- **Boato nella vista tiro:** parata e palo 0,75, traversa e incrocio 0,92 (gol 1), poi cala in 2,2 secondi: `audio.json` → `crowd.near`. Lo fa solo la curva di chi tira, e solo nella vista tiro; dall'alto i suoni sono quelli di prima.
- **Partita in TV:** chi non è allo stadio, qualunque sia il motivo (biglietto, DASPO, lavoro, settore chiuso), vede il campo dentro un televisore (`PitchView`, `tv`) e al posto dei comandi ha `match/TvPanel.tsx`. I due pulsanti scuotono il televisore e non toccano la simulazione. Pausa, velocità e «Simula il resto» restano. Con la sola cronaca non c'è televisore, ma i pulsanti sì.
- **«Guarda in TV»** al posto di «Gioca» (Home, barra del giorno di partita, Calendario, Partita) quando oggi non va allo stadio: `snapshot.flags.matchOnTv`, con la stessa regola di chi entra (`goesToday`).
- **Segnale perso:** la TV si copre di scariche con «NO SIGNAL», la partita va avanti sotto, e «Dai una botta alla TV» la riporta. Da 1 volta a partita (Tecnologia 20) a 5 (Tecnologia 1), una per ogni parte uguale della partita: `interface.json` → `tv`, minuti in `match/tvSignal.ts`. È solo grafica. Senza segnale la vista tiro non parte; audio, cronaca e punteggio continuano. Con la sola cronaca non succede.
- **Corretto dopo la pubblicazione:** allo stadio, a fine partita, per un attimo compariva la TV senza segnale. Il motore chiude la partita prima che lo schermo ne mostri gli ultimi minuti: da quel momento `CurvaPanelView.over` è vero e `there` non vale più, perciò `MatchScreen` tiene l'ultimo valore di prima (`place`).
- **Regola cambiata:** da casa non arriva più nessun ordine, nemmeno di chi comanda (prima sì, «per telefono»); il motore li rifiuta. Coreografia e risposta ai cori avversari in quel caso le danno gli altri (`matchday.ts`, `byOthers`).
- Prove: `e2e/tv.spec.ts`, `powers.test.ts`, `matchSound.test.ts`. Nei test chi usa i comandi della curva deve andare alla partita: `goToMatch` in `tests/helpers.ts`.

### 0.29 M11 — Codice e curva, e chiusura di M9c: piano approvato (David: «Confermo, parti», 2027-01-02)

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

#### Notte fra il 2 e il 3 gennaio 2027: blocchi 1–7 di seguito (David: «non fermarti tra un blocco e l'altro»)
Al posto delle regole di 0.1 e di questa sezione: niente attesa fra i blocchi, un solo giro di revisione e test dopo il blocco 5, commit locali uno per blocco, **niente push**. I nomi condivisi fra codice e testi (condizioni, effetti, eventi) sono in `prove.local/contratti/m11.md`; le bozze dei testi in `prove.local/bozze-m11/`.

##### Da confermare con David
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

##### Giro unico dopo il blocco 5 (2027-01-02)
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

##### Blocco 6, equilibrio: fatto (2027-01-02)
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

##### Blocco 7: interrotto da David, nessun dato (2027-01-02)
Nessuna misura, niente entra in `src`: capo ultras, incarichi vuoti e ritmi di carriera restano come sono. Pronti e mai misurati, in `prove.local`: gli strumenti `blocco7.sh`, `strategie7.measure.ts` e `capo7.cjs`, le copie `m11-b7-incarichi`, `m11-b7-svelto` e `m11-b7-lungo`.

##### Blocco 8: chiuso in versione breve, per scelta di David (2027-01-02)
- **Non fatti dopo il blocco 6:** misura finale con semi nuovi, specchio politico, suite veloce e lenta complete, Playwright, salvataggi. Gli ultimi test verdi sono i 310 veloci e i 99 lenti del blocco 6.
- **Revisione del blocco 6:** niente da cambiare in `src`. Typecheck, lint e build verdi su `ddd1668`.
- **Traguardi ancora mancati:** persone al 10° e al 20° anno, incarichi vuoti degli altri gruppi (5,5 su 17), altri gruppi in curva (1,9), capo ultras troppo frequente (9 su 10 nell'ultima misura).
- **Schermate guardate** (1280×720, italiano e inglese): Gruppo, Curva, Tifoserie con la tregua, Questura con dieci diffidati, Economia con gli affari. Nessuno sbordo, nessuna chiave mancante, nessun errore di pagina.
- **Corretto:** in Curva, «Stanchezza dei nostri: poco» è diventato «Quanto sono stanchi i nostri: poco» (solo `it.json`). Dopo: typecheck e lint verdi; build, test e schermata non rifatti.
- **Difetto annotato, non corretto:** in Questura, «Membri sotto osservazione» mostra al massimo 12 persone in ordine di attenzione (`law/views.ts`): con molti diffidati qualcuno con il DASPO resta fuori. La scheda «Gruppo» li elenca tutti.
- **Strumenti:** `salvataggio-m11.measure.ts` crea il salvataggio di prova, `schermate-m11.cjs` e `schermate-m11-extra.cjs` (tregua, schede di Economia) fanno le immagini in `prove.local/schermate/m11`.

##### Blocco 1, Onore: piano breve
1. `sim/group/honour.ts` + `balance/honour.json`: l'unico che scrive l'Onore (`honour?` su `Group` e `AggregateGroup`), ultimi motivi, tetto di 10 punti netti al mese, ritorno verso 50 del 4% al mese.
2. Scontri: `applyClash` chiama l'Onore con i numeri, rinforzi compresi; una pezza presa in uno scontro impari vale metà; variazione e motivo su `ClashRecord`, detti in «Com'è andata». Pagano anche i gruppi guidati da NPC e la tifoseria avversaria.
3. Chiamata dei gemellati (`sim/rivals/allyCall.ts`): una o due a stagione, risposta, viaggio pagato, scontro col motore di oggi; promessa non mantenuta -8.
4. Lutto: la storia `st-mourning-*` riusata, con l'effetto `honour`.
5. Pesi piccoli: `answerTerms` (gemellaggi), umore delle fazioni (`reactToClash` e mese), coesione (±3), lealtà e affidabilità dei nuovi (±1), rapporti in curva.
6. Schermate: Gruppo e Tifoserie con riquadro. 15 eventi. Test nuovi; `mirrorWorld` con le rinascite.

**Fatto** tutto quanto sopra; solo `typecheck`, il resto non ancora provato. Test nuovo `tests/honour.test.ts`. Test vecchi ritoccati: `ideology` (rinascite nello specchio), `fanbasesUi` e `i18nM5` (campi e chiavi nuovi), `eventContext` (parametri nuovi; il controllo «gli eventi sugli amici ne richiedono uno» esclude `hn-call-*`, che il codice fa partire solo quando l'amico c'è: lo copre `honour.test.ts`). **Manca:** vedere a schermo Gruppo, Tifoserie e «Com'è andata»; pesi e frequenza delle chiamate si misurano nel blocco 6.

##### Blocco 2, calcio moderno e tregue: piano breve
1. `sim/movement/` + `balance/movement.json`, stato in `world.movement`: una causa vera (caro biglietti, orari TV, tessera, settori ospiti chiusi; le ultime due dalle misure di `sim/politics`), al massimo una campagna a stagione, mai insieme a quella contro allenatore o presidente.
2. Il capo decide, il direttivo vota; relazioni esterne e comunicazione propongono. Le altre tifoserie aderiscono secondo Onore, rapporti e reputazione.
3. Costi: meno tifo, rapporto con la società, fazione contraria, stanchezza. Esiti: vittoria piena rara, parziale, compromesso, fallimento.
4. `sim/rivals/truces.ts`: tregua di 60–120 giorni, una alla volta; sospende quasi tutti gli scontri fra i due; romperla costa molto Onore, mantenerla ne dà poco; piccola probabilità che qualcuno la rompa per conto suo.
5. Schermate Curva, Tifoserie, Media, Piano partita. 20 eventi.

**Fatto**, solo `typecheck`, non ancora provato. Lo stop agli scontri è in un punto solo (`openClash`). Test nuovi `movement` e `truces`; `eventContext` e `i18nM5` hanno solo aggiunte. **Manca:** un riquadro in Media (le notizie ci arrivano già); collegare lutto e solidarietà alle tregue (blocco 4); vedere a schermo Curva, Tifoserie e Piano partita; frequenze nel blocco 6.

##### Blocco 3, diffidati: piano breve
1. `sim/law/banned.ts` + `balance/banned.json`: quattro gesti (striscione e coro, colletta, visita, incarico fuori), con la memoria dell'ultimo; nessuna spesa automatica.
2. Sostenuti: lealtà, morale, coesione, Onore. Dimenticati, solo dopo un abbandono prolungato: abbandoni, rancore, più rischio che qualcuno parli.
3. Costi: soldi, attenzione della questura, società. Se il diffidato è il protagonista si vede come lo tratta il gruppo; i capi NPC fanno i gesti con una regola semplice.
4. Schermata Questura, scheda del gruppo. 15 eventi.

**Fatto**, solo `typecheck`, non ancora provato. La scheda «Gruppo» della Questura si apre anche a chi non ha poteri, se ci sono diffidati. Test nuovo `banned`; `i18nM5`, `eventContext`, `stadiumEvents` hanno solo aggiunte. **Manca:** un test Playwright del pannello; vederlo a schermo con molti diffidati (tre pulsanti per riga).

##### Blocco 4, solidarietà: piano breve
1. `sim/group/solidarity.ts` + `balance/solidarity.json`: una o due occasioni a stagione, `ld-ward` e `ld-park` comprese; soldi, materiale o volontari; resa decrescente.
2. Effetti su immagine, Onore, società; per pubblicità immagine sì, Onore no. Con una tifoseria rivale può aprire una tregua.
3. Si vede in Gruppo. 12 eventi.

**Fatto**, solo `typecheck`, non ancora provato. Corretto anche `truces.ts` (chi è appena sotto la soglia di rivale riceve una risposta vera) e una voce di guida mancante del blocco 3. Test nuovo `solidarity`; in `leaderDecisions` l'elenco degli eventi solo del capo comprende i nuovi. **Manca:** vedere a schermo Gruppo ed Economia; quante occasioni escono davvero (blocco 6).

##### Blocco 5, affari: piano breve
1. `sim/economy/dealings.ts` + `balance/dealings.json`: offerte crescenti (merce, biglietti, servizi, prestiti), entrate mensili limitate, dipendenza detta solo a parole.
2. Poi favori, pressioni, fratture, indagini e perdita di Onore. Si esce sempre, più tardi costa di più. Accettano anche i capi NPC poco onesti.
3. Ai livelli bassi: tacere, parlarne dentro, opporsi, approfittarne. Solo scelte astratte.
4. Economia, conti. 20 eventi.

**Fatto**, solo `typecheck`, non ancora provato. Corretti tre punti dei blocchi 1–4: spese per diffidati e solidarietà assenti dall'elenco del resoconto mensile, Onore perso in scissioni e rinascite, messaggi delle tregue quando il gruppo finisce. Test nuovo `dealings`; i mondi di prova di `clubHelpers` hanno le offerte spente, come le altre iniziative NPC. **Manca:** vedere a schermo il riquadro in Economia; cassa e decisioni (blocco 6).

#### Cosa chiede ogni blocco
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

#### Le 11 scelte (tutte confermate)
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

#### Struttura prevista
- **File nuovi:** `sim/group/honour.ts` (l'unico che scrive l'Onore), `sim/movement/`, `sim/rivals/truces.ts`, `sim/law/banned.ts`, `sim/group/solidarity.ts`, `sim/economy/dealings.ts`, con i loro file in `data/balance`.
- **Campi facoltativi:** `honour` su `Group` e `AggregateGroup`, variazione e motivi su `ClashRecord`; `world.movement`, `world.truces`; `Group.banned`, `Group.solidarity`, `Group.dealings`.
- **Poteri** (`powers.json`, aree nuove `movement`, `banned`, `solidarity`, `dealings`; le tregue stanno in `ties`). Il capo decide sempre; ai livelli 0–1 si reagisce da singoli. Aiuto ai gemellati: capo e vice, propone relazioni esterne. Tregua e campagna: capo con voto del direttivo, propongono relazioni esterne e (campagna) comunicazione; per l'intera curva portavoce o capo ultras. Diffidati: responsabile legale e vice, propongono tesoriere e responsabile sede. Solidarietà: vice, propongono responsabili di sezione, comunicazione e reclutamento. Affari: decide il capo, le offerte arrivano da fuori.
- **Schermate:** nessuna nuova. Gruppo, Tifoserie, Curva, Media, Questura (scheda del gruppo), Economia (conti), Piano partita, «Com'è andata», riquadri dei ruoli.
- **Freni contro gli effetti a catena:** tetto mensile e un solo punto di scrittura per l'Onore; peso piccolo su coesione e fazioni; sui nuovi ingressi conta la qualità, non il numero; entrate degli affari limitate; i diffidati dimenticati pesano solo dopo un abbandono prolungato; gli 82 eventi restano nel ritmo attuale e non si sommano agli altri.

#### 0A: focus corretto, «Rinuncia» compresa (2027-01-02): chiuso
- **Riprodotto sempre** ritardando le risposte del worker da 20 ms in su: `prove.local/strumenti/focus/ritardo.spec.ts`. Senza ritardo non succede.
- **Causa:** il pulsante premuto si disattiva (`disabled={busy}`) e dopo circa 15 ms è **il browser**, non la libreria, a togliergli il focus. `useKeptFocus` lo prende per un'uscita; all'arrivo dei dati non fa nulla e 300 ms dopo la libreria porta il focus sul primo pulsante.
- **Correzione** in `useKeptFocus.ts`: se il focus è perso da un controllo disattivato e non è andato altrove, il riquadro lo considera ancora suo; se intanto il giocatore si è spostato, non lo riporta indietro. In `CareerGoals.tsx`, con i posti pieni il focus va su «Rinuncia» e non sulle proposte spente (caso trovato dalla revisione). Test fisso: `e2e/keptFocus.spec.ts`.
- **Provati con 300 ms di ritardo** i cinque riquadri che disattivano il pulsante durante il comando. `HomeGoals` e `CareerGoals` avevano il difetto. In `GroupGoalsPanel`, `MotionPanel` e `TodoPanel` il focus finisce nello stesso punto con e senza ritardo, prima e dopo la correzione. Gli altri 14 componenti non disattivano il pulsante così.
- **«Rinuncia»** (David: «Correggi», 2027-01-02): alla chiusura `Dialog.tsx` ridava il focus al pulsante che l'ha aperta, spento in quel momento. Ora la libreria resta su quella chiave e `useKeptFocus` fa il resto. **Regola:** un pulsante `disabled={busy}` che apre una finestra deve stare in un riquadro con `useKeptFocus`, altrimenti, se resta a schermo, il focus va perso. Per questo `RestartPanel` («Fonda il gruppo» con un nome rifiutato) ora lo usa. Nei test il ritardo si fa con `canBeLate` e `answerLate` (`e2e/helpers.ts`).

- **Controlli (2027-01-02):** typecheck e lint puliti; Playwright 77 su 77 (avvio, obiettivi e tutte le schermate con finestre o col gancio); veloci 1.748 su 1.749. Il rosso è la velocità di `liveMatch` (limite 100 ms): caduto anche da solo 6 volte su 6, fra 100 e 108 ms, su una simulazione identica a `6b739b0`. Da guardare: il motore è al limite del test (il traguardo del gioco è 200 ms al giorno). Salvataggi e test lenti non rifatti: cambia solo l'interfaccia.

#### 0B: resta 90, regola coerente (David: «90 e regola coerente», 2027-01-02)
David ha chiesto una misura da 10 minuti: 10 carriere invece di 20 (due per stile, partono da capo), fra 14 e 17 stagioni, codice di oggi. Strumento e risultati in `prove.local/strumenti/capo-ultras/`. 85 e 82 sono candidature provate su copie della partita, non partite intere.
- **Con 90 ci arrivano 9 su 10**, in mediana dopo 5,7 anni: il ruolo non è più raro, è troppo frequente rispetto al traguardo (6–9 su 20). A 85 e 82 sempre 9 su 10 (mediana 5,6 e 5,7 anni). Senza malus di fazione 10 su 10.
- **Ostacoli a 90:** rispetto sotto 90 nell'86% dei controlli; delle 132 candidature provate, 92 respinte dal punteggio (75), 34 dal voto, 6 riuscite.
- **Regola incoerente:** per candidarsi basta essere stati capo in passato (`pastOffices`), ma a giugno `confirmCurvaRoles` toglie il ruolo a chi non è capo o portavoce oggi. In 3 carriere su 10 il ruolo si perde a giugno e si riprende, fino a 9 volte; 2 delle 9 ci arrivano solo così, senza guidare un gruppo.

- **Regola nuova** (`promotion.ts`): per i ruoli di curva, portavoce e capo ultras, conta solo il ruolo che ha oggi, come nella conferma di giugno. Per gli altri ruoli vale ancora il passato. Testi: `guide.needs.anyRoleNow`, `oneRoleNow` e la regola dell'albero.
- **Rimisurato** sulle stesse 10 carriere (`prima/` e `regola-coerente/`): il va e vieni è sparito (al massimo 2 periodi, prima 10), ma ci arrivano ancora 9 su 10, in mediana dopo 5,9 anni: chi perde il gruppo se lo riprende e ci riprova. **Traguardo 6–9 su 20 non raggiunto:** da rivedere nel blocco 7. Portare il rispetto a 95 non sembra bastare: su copie, 3 candidature riuscite contro 4 a 90.
- **Controlli:** typecheck e lint puliti; Playwright 19 su 19 (`smoke`, `guide`, `goals`); lenti `m3Curva` e `standing` 19 su 19; veloci 1.749 su 1.750, il rosso è sempre la velocità di `liveMatch` (108 ms). Salvataggi non rifatti: a fine blocco 0.

#### 0C: punto di partenza, versione ridotta (2027-01-02): chiuso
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

#### Da sapere per 0B
I «7 su 20» e «2 su 20» di 0.16 sono carriere che **partono da capo**, misurate quando i due posti pieni (capo e portavoce) impedivano al portavoce di candidarsi. Oggi un incarico di curva sostituisce quello inferiore. In una sola partita di prova di 5 stagioni gli ostacoli di oggi sono: rispetto sotto 90 (254 tentativi), punteggio sotto 75 (3), voto degli altri capi (3 votazioni perse, sempre con il malus di fazione di 0,3). È un indizio: si rimisura prima il 90. Gli NPC non occupano mai i ruoli di curva e l'egemonia non è un requisito.

### 0.30 M12 — «Imprese» (David, 2027-01-02: «costruisci completa e pubblica»)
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

### 0.31 Tensione in partita legata alla rivalità (David, 2027-01-02; pubblicata lo stesso giorno)
Prima la tensione partiva da 0 in ogni partita e ci tornava: Iuventas-Taurino valeva come una partita qualsiasi.
- **Regole** (`support/panel.ts`, numeri in `balance/matchday.json`, `panel.rivalry` / `facts` / `aloneFloor`): parte da una base data dal rapporto fra le tifoserie e torna a quella, anche dal basso; gli episodi con gli ospiti sono più frequenti nelle partite ostili; gol, cartellini e rigori la muovono. Con gli ospiti vietati la base è la metà. `PanelSetup.rivalry` e `PanelState.felt` sono facoltativi: una partita salvata a metà prosegue come neutrale.
- **`post.outflowTension` da 40 a 50:** con 40 quasi ogni derby avrebbe reso più probabili gli incidenti al deflusso.
- **Misura** (600 partite per rapporto, nessun ordine): odio storico media 39, picco mediano 52, sopra 50 nel 13% dei minuti; rivalità 26 e 38; neutrali circa 9 e 21.
- **Equilibrio** (4 squadre, 3 stagioni, prima e dopo): multe 30 e 27, chiusure 2 e 0, scontri 103 e 98, attenzione media della curva 11,2 e 11,0. Nei derby il rischio di sanzione a partita passa dal 6,6% al 9,6%.
- Strumenti: `tensione.measure.ts`, `tensione-minuti.measure.ts` (`OUT=<file>`). Test: `tests/matchTension.test.ts`.
- **Limite del test di velocità** in `liveMatch.test.ts` (una giornata di circa 50 partite): da 100 a 150 ms, scelta di David. Nella suite completa superava i 100 (105 ms), da solo no.

## 1. Stato del progetto

**L'MVP (fasi M0–M6) è completato.** Il gioco è giocabile dall'inizio a più stagioni, in italiano e inglese.
David ha deciso (2026-12-24) di completare le fasi M7–M9c (28.2 di CLAUDE.md): M7, M8 e M9a sono completate (0.14). Il 2026-12-28 ha aggiunto M10 (0.15), da fare prima di M9b e M9c. Ognuna parte **solo** col suo comando (`/fase-m7` …).

I commit più vecchi di M8, con il loro contenuto, sono in `HANDOFF-STORICO.md` (sez. 1).

**Remote `origin`:** https://github.com/zerokira-maker/ultras (ultimo commit pubblicato: quello di passaggio subito dopo il codice `d135652`, 2027-01-01; prima quello dopo `9ada31b`; GitHub ora chiama il repository `ULTRAS`, il vecchio indirizzo rimanda da solo). Il workflow `.github/workflows/deploy.yml` pubblica a ogni push su `main`; link https://zerokira-maker.github.io/ULTRAS/ (maiuscolo obbligatorio: in minuscolo dà 404; online e verificato il 2026-12-24, versione `f4916fb`).

---

## 2. Stack e comandi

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

## 3. Struttura (riassunto; dettagli in CLAUDE.md sez. 7)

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

## 6. Decisioni e questioni aperte

**Pubblicazione su GitHub Pages:** configurata (`1f0bcac`; la base è passata dal workflow con `--base`). Resta aperto: sez. 30 punto 6 di CLAUDE.md (revisione dei nomi alterati di club e gruppi).

**Avere un partner** (deciso da David): fatto in M7, blocco 8.

**Punti aperti di CLAUDE.md sez. 30:** invariati (bilanciamento orientamento politico in M9c, coppe europee escluse, ecc.).

---

## 9. Checklist all'inizio di ogni sessione

1. `git status` e `git log --oneline -5` (ultimo commit di codice: `500377e` o successivo; `HANDOFF.md` può avere modifiche da includere nel prossimo commit).
2. Se il lavoro tocca codice: `npx tsc --noEmit`, poi i test pertinenti; a fine blocco i controlli di 0.1.
3. Aggiorna la sez. 0 di questo file man mano che le voci passano da "Da fare" a "Fatto" (con hash del commit).
4. Suggerisci all'utente `/compact` tra un blocco e l'altro e `/clear` tra una fase e l'altra (risparmio token).
