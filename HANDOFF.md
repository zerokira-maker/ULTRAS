# ULTRAS — Handoff per la prossima sessione

> Leggi prima `CLAUDE.md` (fonte di verità, regole di lavoro alla sez. 0), poi questo file.
> Ultimo aggiornamento: 2026-12-27. Branch `main`.
> L'utente (David) scrive in italiano: rispondi in italiano. Codice, commenti e commit in inglese.
> **M8 è in corso**, un blocco alla volta (0.13). La storia delle parti chiuse è in `HANDOFF-STORICO.md`: aprila solo se serve.

---

## 0. Stato attuale

### 0.0 Dove siamo (ripartire da qui)
- **Fatto e committato:** MVP, correzioni della prova del 2026-12-23, M7 intera, M8 blocchi 1–8. I dettagli delle parti chiuse sono in `HANDOFF-STORICO.md`. **P13 (allenamento) è rimandata:** non proporla se David non la chiede.
- **Ultimo giro completo dei controlli:** M8, blocco 6 (0.13). **Prossimo: fine del blocco 9** (0.1).
- **Pubblicato il 2026-12-24:** `f4916fb` è online su https://zerokira-maker.github.io/ULTRAS/ (controllato: 11 test su 11 contro il sito vero). Il push lo fa David.
- **Prossimo passo:** M8, **blocco 9** (soldi personali): piano già approvato in 0.13; da dove parte è in fondo a 0.13. Lavoro notturno del 2026-12-27: blocchi 8, 9 e 10 uno dopo l’altro, poi il giro completo dei controlli e fermarsi. Blocchi 1–8 committati (hash in 0.13), da provare. Resta una domanda di M7: i valori agli estremi per gli stili spinti si lasciano a M9c (proposta).
- **Git:** blocchi 1–5 in `0b69b83`, 6 e 7 in `9c5882f`, 8 (con le due correzioni sulle presenze) in `ce933fe`, 8 bis (eventi allo stadio) in `b0ce301`; 9 (correzioni della revisione, cassa delle fusioni) in `7d304cc`. M8: blocco 1 in `a09de9e`, blocco 2 in `393b826`, blocco 3 in `1b67bd8`, blocco 4 in `7ea5b93`, blocco 5 in `28cb94e`, blocco 6 in `ee25753`, blocco 7 in `5c62937`, blocco 8 in `9ab9400`. **Nessun push** dopo `f4916fb` per il gioco (`origin/main` è a `29f0ec9`, che cambia solo documenti e configurazione). Tutto da provare in gioco. Se intanto David riporta cose viste giocando, si fanno una alla volta (0.1).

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
2. **A ogni blocco:** typecheck, lint, `npm run test:fast` (88 file), i test lenti dei sistemi toccati, Playwright solo su `smoke.spec.ts` e sui file delle schermate cambiate, i salvataggi di `prove.local/`, uno sguardo all’interfaccia in italiano e inglese.
3. **Giro completo ogni 2–3 blocchi e a fine fase:** `npx vitest run`, `npx playwright test`, salvataggi. Uno alla volta: la macchina ha 4 core e due insieme danno falsi «tempo scaduto».
4. **Test lenti** (12 file, elenco `SLOW_TESTS` in `vite.config.ts`): `economy`, `economyBooks` (cassa); `m3Curva`, `standing` (curva, gruppo, valori); `trips`; `clashBalance`; `rivals`; `footballSeasons`, `longRun` (calcio, 20 stagioni); `stadiumEvents`, `choiceDates`, `blocking` (eventi e scelte). Un test nuovo sopra i 20 secondi va in quell’elenco; prima di scriverlo, vedere se una simulazione lunga che c’è già può fare il controllo.
5. **Misure prima e dopo** solo se il blocco cambia l’equilibrio (soldi, rispetto, risultati). Contratto breve solo se il lavoro si divide tra più subagent o cambia il modello dati.
6. **Salvataggi di prova:** circa 5 in `prove.local/`, degli ultimi blocchi; gli altri si spostano in `prove.local/archivio/`, senza cancellarli. A un cambio di formato si convertono solo i 5.
7. **David prova ogni due blocchi.** Prossima: i blocchi 1–9 di M8.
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

**Stato:** blocchi 1 (`a09de9e`), 2 (`393b826`), 3 (`1b67bd8`), 4 (`7ea5b93`), 5 (`28cb94e`), 6 (`ee25753`), 7 (`5c62937`) e 8 (`9ab9400`) **fatti e committati**, da provare; blocchi 9–11 da iniziare. Ordine: prima le spese, poi le entrate, così ogni entrata nuova si misura su casse sane; il meteo presto perché sede e materiale lo usano; la politica in fondo perché tocca quasi tutto.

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

I blocchi 1–7 e le decisioni prese la notte del 26 dicembre sono nello storico, 0.13.

**Vecchie partite (deciso da David, 2026-12-26):** non devono più funzionare. Dal prossimo cambio di formato **niente migrazioni**: una partita vecchia non si apre e un messaggio chiaro dice di iniziarne una nuova. Salvare e ricaricare nella versione attuale deve sempre funzionare. Le migrazioni esistenti sono state tolte nel **blocco 4** (formato v12). Vale solo durante lo sviluppo: **prima dell’uscita per tutti la compatibilità va rimessa** (le vecchie migrazioni sono in `1b67bd8`; serviranno anche quelle da 11 a 12, da 12 a 13, da 13 a 14, da 14 a 15 e da 15 a 16).

**Dal blocco 5 (sede), ancora utile** (il resto nello storico, 0.13): decide il capo, il responsabile sede propone; `sim/group/hq.ts` ha le regole, `hqMoves.ts` è l’unico che cambia posto. Un testo ambientato in sede vuole la condizione `{ "type": "hq", "value": true }`. Capienza 20 / 50 / 150 pezzi; quello che non ci sta va a casa. In 48 stagioni simulate nessuno sfratto: eventi e messaggi sugli arretrati **mai visti nell’interfaccia**, peseranno con il blocco 8. In inglese la sede è «clubhouse» nei testi nuovi, «hub» in un centinaio di testi vecchi.

**Dal blocco 6 (materiale), ancora utile** (il resto nello storico, 0.13): `sim/group/equipment.ts` ha le regole, `equipmentMoves.ts` è l’unico che compra e consuma. Un testo che nomina un tamburo o le bandiere del gruppo vuole la condizione `item` sul pezzo. Due storie dello stesso club differiscono fino a ±8 punti di tifo: servono 24 club per misurare un effetto di 1 punto. La cronaca può nominare tamburi che non ci sono; i club avversari non hanno materiale; `section-banner` non dà ancora niente.

**Dal blocco 7 (merce, raccolte, feste), ancora utile** (il resto nello storico, 0.13): `sim/economy/merch.ts` e `fundraising.ts` hanno le regole, `merchMoves.ts` e `fundraisingMoves.ts` sono gli unici che scrivono. La domanda è limitata (`appetite`), l’invenduto a fine stagione vale il 40%. Condizioni degli eventi `merch` e `fundraiser`. Il prezzo non si sceglie; i club avversari non vendono niente.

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

#### Da dove parte il blocco 9 (soldi personali)
- **Cosa fare:** registro nel Profilo, versamenti alle due casse del gruppo, lavoretti; prezzo vero in `away-trip-offer` (decisione 7); 5 eventi. Formato 17 se serve uno stato nuovo.
- **Un solo punto** scrive `personalMoney`, come `moveCash`. Oggi lo scrivono `career/` (attendance, job, level0, promotion, proposals, setup, tasks), `events/effects.ts`, `law/justice.ts`, `law/lawyers.ts`, `economy/accountsMoves.ts`.
- **Attenzione:** soldi personali che diventano irrilevanti: misurare quanto ha il protagonista prima e dopo. La partita pagata in anticipo (`payAhead`, `paidAhead`) non va pagata due volte.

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
- `src/save/*` salvataggi (Dexie, DB `ultras`; slot `autosave` unico + slot manuali; formato v16, **senza migrazioni** dal blocco 4 di M8: una partita vecchia è rifiutata con un messaggio, vedi 0.13).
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
