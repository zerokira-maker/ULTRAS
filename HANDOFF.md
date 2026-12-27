# ULTRAS — Handoff per la prossima sessione

> Leggi prima `CLAUDE.md` (fonte di verità, regole di lavoro alla sez. 0), poi questo file.
> Ultimo aggiornamento: 2026-12-27. Branch `main`.
> L'utente (David) scrive in italiano: rispondi in italiano. Codice, commenti e commit in inglese.
> **M8 è in corso**, un blocco alla volta (0.13). La storia delle parti chiuse è in `HANDOFF-STORICO.md`: aprila solo se serve.

---

## 0. Stato attuale

### 0.0 Dove siamo (ripartire da qui)
- **Fatto e committato:** MVP, correzioni della prova del 2026-12-23, M7 intera, M8 blocchi 1–10. I dettagli delle parti chiuse sono in `HANDOFF-STORICO.md`. **P13 (allenamento) è rimandata:** non proporla se David non la chiede.
- **Ultimo giro completo dei controlli:** M8, blocco 10 (`ec037a6`, 2026-12-27): Vitest 1323 su 1323 (102 file, veloci e lenti), Playwright 71 su 71, i 14 salvataggi `m8-*` giocati 120 giorni e gli 11 vecchi rifiutati. Nessun problema trovato. **Prossimo: fine del blocco 11** (0.1).
- **Pubblicato il 2026-12-24:** `f4916fb` è online su https://zerokira-maker.github.io/ULTRAS/ (controllato: 11 test su 11 contro il sito vero). Il push lo fa David.
- **Prossimo passo:** M8, **blocco 11** (chiusura): da dove parte è in fondo a 0.13. Non è iniziato: aspetta David. Blocchi 1–10 committati (hash in 0.13), da provare; i blocchi 8, 9 e 10 sono del lavoro notturno del 2026-12-27, con le scelte nella tabella «Decisioni prese di notte». Resta una domanda di M7: i valori agli estremi per gli stili spinti si lasciano a M9c (proposta).
- **Git:** blocchi 1–5 in `0b69b83`, 6 e 7 in `9c5882f`, 8 (con le due correzioni sulle presenze) in `ce933fe`, 8 bis (eventi allo stadio) in `b0ce301`; 9 (correzioni della revisione, cassa delle fusioni) in `7d304cc`. M8: blocco 1 in `a09de9e`, blocco 2 in `393b826`, blocco 3 in `1b67bd8`, blocco 4 in `7ea5b93`, blocco 5 in `28cb94e`, blocco 6 in `ee25753`, blocco 7 in `5c62937`, blocco 8 in `9ab9400`, blocco 9 in `73565ec`, blocco 10 in `ec037a6`, spese fisse e storico delle trasferte in `bb768ce`, stipendio minimo dell’autonomo in `89b5824`. **Nessun push** dopo `f4916fb` per il gioco (`origin/main` è a `29f0ec9`, che cambia solo documenti e configurazione). Tutto da provare in gioco. Se intanto David riporta cose viste giocando, si fanno una alla volta (0.1).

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
2. **A ogni blocco:** typecheck, lint, `npm run test:fast` (90 file), i test lenti dei sistemi toccati, Playwright solo su `smoke.spec.ts` e sui file delle schermate cambiate, i salvataggi di `prove.local/`, uno sguardo all’interfaccia in italiano e inglese.
3. **Giro completo ogni 2–3 blocchi e a fine fase:** `npx vitest run`, `npx playwright test`, salvataggi. Uno alla volta: la macchina ha 4 core e due insieme danno falsi «tempo scaduto».
4. **Test lenti** (12 file, elenco `SLOW_TESTS` in `vite.config.ts`): `economy`, `economyBooks` (cassa); `m3Curva`, `standing` (curva, gruppo, valori); `trips`; `clashBalance`; `rivals`; `footballSeasons`, `longRun` (calcio, 20 stagioni); `stadiumEvents`, `choiceDates`, `blocking` (eventi e scelte). Un test nuovo sopra i 20 secondi va in quell’elenco; prima di scriverlo, vedere se una simulazione lunga che c’è già può fare il controllo.
5. **Misure prima e dopo** solo se il blocco cambia l’equilibrio (soldi, rispetto, risultati). Contratto breve solo se il lavoro si divide tra più subagent o cambia il modello dati.
6. **Salvataggi di prova:** circa 5 in `prove.local/`, degli ultimi blocchi; gli altri si spostano in `prove.local/archivio/`, senza cancellarli. A un cambio di formato si convertono solo i 5.
7. **David prova ogni due blocchi.** Prossima: i blocchi 1–10 di M8.
8. **HANDOFF:** quando un blocco nuovo è chiuso, la sezione del precedente passa in `HANDOFF-STORICO.md`; qui restano solo le regole e i limiti ancora utili.

### 0.2 Dallo storico, cose ancora utili
- **Dove cercare:** `HANDOFF-STORICO.md` ha gli stessi numeri di sezione di prima (0.2–0.8 prove di dicembre, 0.10 M7, 0.11 eventi allo stadio, 0.12 partenza di M8, 0.13 blocchi 1–6 di M8). Non serve leggerlo a ogni sessione: solo se un blocco tocca quella parte.
- **Sistema dei soldi** (valori approvati da David): quota 4 €, tessera 20 € spalmata (lug/ago/set/gen), affitti 150/380, quota del gruppo sul mezzo 25%, tetto 25% della cassa per trasferta e spesa legale. Niente sotto zero; tutto passa da `moveCash` e `moveLegalFund` (0.13). Effetti su soldi: `InboxMessage.money`. Test: `tests/economy.test.ts`.
- **Meteo** (`src/sim/weather/`, `balance/weather.json`): non si salva, si ricava da seme, città e data; prima della partita vale la previsione, al fischio d’inizio il tempo vero. Un testo che dice il tempo vuole la condizione sul meteo.
- **Gli altri gruppi spendono** (`sim/economy/spending.ts`, `sim/curva/spending.ts`): trasferte e coreografie, solo sopra una riserva (`spending.reserve` in `balance/economy.json`).
- **Scelte già riferite a David senza una risposta esplicita:** elenco in 0.10 dello storico; non riaprirle di iniziativa.
- **Strumenti di misura** in `prove.local/strumenti/` (fuori da git): `npx vitest run --config prove.local/strumenti/vitest.config.ts <file>`; `SRC=<cartella>/src` per il codice di prima. Elenco in 0.10 e nei blocchi dello storico.

### 0.9 Da M7 in poi — cosa portarsi dietro

Ordine: M7 → M8 → M9a → M9b → M9c, una chat per fase. Le voci qui sotto vanno messe nel piano della fase e confermate da David, non fatte di iniziativa.

| Fase | Già fatto o lasciato in sospeso |
|---|---|
| M9a | La vista 2D esiste già (P14, `src/render/`): restano movimento più ricco e rifinitura visiva |
| M9b | Telefoni: sotto 1100×640 la partita scorre ancora. Mancano icona del sito e icone PWA (`icons: []` in `vite.config.ts`). Mai provati un controller vero, il touch, altri browser oltre a Edge e il caricamento di un salvataggio creato con la versione pubblicata prima (`a6ef918`) |
| M9c | Simmetria dell’orientamento politico, aiuti dei gemellati senza costo (P10), frequenza degli scontri dopo P5 |

P13 (allenamento) resta rimandata: non proporla.

### 0.13 M8 — piano approvato e stato (David: «Confermo tutto», 2026-12-26)

**Regole della fase:** solo Opus 5.6, anche nei subagent; un blocco alla volta, poi fermarsi; a fine blocco i controlli di 0.1; numeri di bilanciamento già esistenti solo dopo averlo chiesto; misure prima e dopo; **niente commit né push finché David non lo chiede**.

**Stato:** blocchi 1 (`a09de9e`), 2 (`393b826`), 3 (`1b67bd8`), 4 (`7ea5b93`), 5 (`28cb94e`), 6 (`ee25753`), 7 (`5c62937`), 8 (`9ab9400`), 9 (`73565ec`) e 10 (`ec037a6`) **fatti e committati**, da provare; blocco 11 da iniziare. Ordine: prima le spese, poi le entrate, così ogni entrata nuova si misura su casse sane; il meteo presto perché sede e materiale lo usano; la politica in fondo perché tocca quasi tutto.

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

I blocchi 1–9 e le decisioni prese la notte del 26 dicembre sono nello storico, 0.13.

**Vecchie partite (deciso da David, 2026-12-26):** non devono più funzionare. Dal prossimo cambio di formato **niente migrazioni**: una partita vecchia non si apre e un messaggio chiaro dice di iniziarne una nuova. Salvare e ricaricare nella versione attuale deve sempre funzionare. Le migrazioni esistenti sono state tolte nel **blocco 4** (formato v12). Vale solo durante lo sviluppo: **prima dell’uscita per tutti la compatibilità va rimessa** (le vecchie migrazioni sono in `1b67bd8`; serviranno anche quelle da 11 a 12, da 12 a 13, da 13 a 14, da 14 a 15, da 15 a 16, da 16 a 17 e da 17 a 18).

**Dal blocco 5 (sede), ancora utile** (il resto nello storico, 0.13): decide il capo, il responsabile sede propone; `sim/group/hq.ts` ha le regole, `hqMoves.ts` è l’unico che cambia posto. Un testo ambientato in sede vuole la condizione `{ "type": "hq", "value": true }`. Capienza 20 / 50 / 150 pezzi; quello che non ci sta va a casa. In 48 stagioni simulate nessuno sfratto: eventi e messaggi sugli arretrati **mai visti nell’interfaccia**, peseranno con il blocco 8. In inglese la sede è «clubhouse» nei testi nuovi, «hub» in un centinaio di testi vecchi.

**Dal blocco 6 (materiale), ancora utile** (il resto nello storico, 0.13): `sim/group/equipment.ts` ha le regole, `equipmentMoves.ts` è l’unico che compra e consuma. Un testo che nomina un tamburo o le bandiere del gruppo vuole la condizione `item` sul pezzo. Due storie dello stesso club differiscono fino a ±8 punti di tifo: servono 24 club per misurare un effetto di 1 punto. La cronaca può nominare tamburi che non ci sono; i club avversari non hanno materiale; `section-banner` non dà ancora niente.

**Dal blocco 7 (merce, raccolte, feste), ancora utile** (il resto nello storico, 0.13): `sim/economy/merch.ts` e `fundraising.ts` hanno le regole, `merchMoves.ts` e `fundraisingMoves.ts` sono gli unici che scrivono. La domanda è limitata (`appetite`), l’invenduto a fine stagione vale il 40%. Condizioni degli eventi `merch` e `fundraiser`. Il prezzo non si sceglie; i club avversari non vendono niente.

**Dal blocco 8 (tesoriere che ruba), ancora utile** (il resto nello storico, 0.13): `sim/economy/accounts.ts` ha le regole, `accountsMoves.ts` è l’unico che scrive. Un onesto non ruba mai; le voci nascono anche dal disordine e da sole non provano niente. Condizione ed effetto `accounts`. Un debito con la cassa si perde se chi deve i soldi esce dal gruppo. Mai visti nell’interfaccia: `acc-caught`, `acc-temptation`, il silenzio che viene fuori.

**Dal blocco 9 (soldi personali), ancora utile** (il resto nello storico, 0.13): `movePurse` in `sim/economy/purse.ts` è l’unico che scrive `personalMoney`; `giving.ts` e `oddJobs.ts` hanno le regole. `matchCost` è il prezzo vero della partita, `payInFull` il pagamento anticipato, `bannedTrip` il rimborso. Le spese fisse sono state alzate dopo il blocco 10 (qui sotto). Mai visti nell’interfaccia: i cinque eventi `purse-*` e il rimborso di una trasferta vietata.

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

#### Da dove parte il blocco 11 (chiusura di M8)
- **Cosa fare:** prova da 10 stagioni, revisione di tutta la fase (`ultras-reviewer`), correzioni, documenti; poi M8 «completata» in CLAUDE.md 28.4 e proposta di pubblicare (il push lo fa David).
- **Prova lunga:** guardare cassa nostra e degli altri gruppi, sfratti, trasferte giocate e vietate, misure a stagione, soldi personali, dimensione del salvataggio. Finora le misure sono di 4 stagioni.
- **Da decidere con David:** le voci della tabella «Decisioni prese di notte» e la proposta sul dipendente con lo stipendio più basso («Dopo il blocco 10»).
- **Da guardare in gioco:** quello che finora non si è visto nell’interfaccia è scritto nei blocchi 8, 9 e 10.

---

## 1. Stato del progetto

**L'MVP (fasi M0–M6) è completato.** Il gioco è giocabile dall'inizio a più stagioni, in italiano e inglese.
David ha deciso (2026-12-24) di completare le fasi M7–M9c (28.2 di CLAUDE.md): M7 è completata, M8 è in corso (0.13), M9a–M9c da iniziare. Ognuna parte **solo** col suo comando (`/fase-m7` …).

I commit più vecchi di M8, con il loro contenuto, sono in `HANDOFF-STORICO.md` (sez. 1).

**Remote `origin`:** https://github.com/zerokira-maker/ultras (ultimo commit pubblicato: `29f0ec9`, stesso gioco di `f4916fb`). Il workflow `.github/workflows/deploy.yml` pubblica a ogni push su `main`; link https://zerokira-maker.github.io/ULTRAS/ (maiuscolo obbligatorio: in minuscolo dà 404; online e verificato il 2026-12-24, versione `f4916fb`).

---

## 2. Stack e comandi

Vite + React 18 + Zustand + TypeScript strict; simulazione in Web Worker (Comlink); Dexie/IndexedDB; zod; i18next; PWA; Vitest; Playwright. Node ≥ 22.

```powershell
npm run dev          # server di sviluppo (porta 5173)
npm run build        # tsc --noEmit + vite build
npm run typecheck
npx eslint . --ignore-pattern prove.local   # gli strumenti locali non seguono le regole
npm run test:fast    # ~3,5 min, 86 file: a ogni blocco
npm run test:slow    # i 12 file che simulano stagioni intere
npx vitest run       # ~9 min, tutta la suite: giro completo, da sola
npx vitest run tests/<file>.test.ts   # singoli file (usali durante il lavoro)
npx playwright test  # 63 test, ~4 min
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
- `src/save/*` salvataggi (Dexie, DB `ultras`; slot `autosave` unico + slot manuali; formato v18, **senza migrazioni** dal blocco 4 di M8: una partita vecchia è rifiutata con un messaggio, vedi 0.13).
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

1. `git status` e `git log --oneline -5` (ultimo commit di codice: `9ab9400` o successivo; `HANDOFF.md` può avere modifiche da includere nel prossimo commit).
2. Se il lavoro tocca codice: `npx tsc --noEmit`, poi i test pertinenti; a fine blocco i controlli di 0.1.
3. Aggiorna la sez. 0 di questo file man mano che le voci passano da "Da fare" a "Fatto" (con hash del commit).
4. Suggerisci all'utente `/compact` tra un blocco e l'altro e `/clear` tra una fase e l'altra (risparmio token).
