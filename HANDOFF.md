# ULTRAS — Handoff

> Cosa è online, cosa è aperto, note tecniche. Le regole sono in `CLAUDE.md`, il gioco in `docs/DESIGN.md`, i lavori chiusi in `HANDOFF-STORICO.md` (da aprire **solo in caso di estrema necessità**, cercando una parola).
> Ultimo aggiornamento: 2027-01-02.
> **Limite: 40 KB.** Un blocco chiuso lascia qui solo le regole ancora utili (sez. 5); racconto e misure vanno in fondo allo storico. «0.13», «0.29» e simili sono sezioni dello storico: dicono da dove viene un'informazione, non sono un invito a leggerle.

---

## 1. Stato

- **Online:** «Injuries say how they happened» (2027-01-02), su https://zerokira-maker.github.io/ULTRAS/ (maiuscolo obbligatorio: in minuscolo dà 404). Dentro ci sono M11, M12, la tensione legata alla rivalità e la causa degli infortuni.
- **Repository:** https://github.com/zerokira-maker/ULTRAS, pubblico. `.github/workflows/deploy.yml` pubblica a ogni push su `main`.
- **Salvataggi:** formato 19, senza migrazioni.

| Fase | Stato |
|---|---|
| M0–M8, M9a, M10 | completate |
| M9c bilanciamento, M11 «Codice e curva» | completate, chiuse in versione breve (David, 2027-01-02) |
| M12 «Imprese» | in corso: le cinque storie sono online, restano i punti della sez. 2 |
| M9b piattaforme e prestazioni | da iniziare, solo con `/fase-m9b` |

**Prossimo passo:** lo sceglie David. In fila ci sono i punti aperti di M12 e poi M9b.

**Ultimi controlli**
- Codice `9c57bbe` (M12): test veloci 1.998 su 1.999 (il rosso, `determinism`, da solo passa), lenti 207 su 207, Playwright 132 su 134 (i due rossi corretti e ripetuti da soli).
- Messaggio e riquadro dell'infortunio (2027-01-02): test veloci 2.015 su 2.015, lenti dei sistemi toccati 150 su 150, Playwright su `smoke`, `guide` e `injury`.
- **Dopo M12 manca ancora un giro completo:** tutti i test lenti e tutto Playwright.

---

## 2. Punti aperti

### Difetti noti
- **Questura, «Membri sotto osservazione»** mostra al massimo 12 persone (`law/views.ts`): con molti diffidati qualcuno col DASPO resta fuori. La scheda «Gruppo» li elenca tutti.
- **`pisana`** crolla in due carriere di misura (190 → 58 persone e 271 → 155). Causa mai cercata.
- **Chi accetta di aiutare i gemellati con la cassa vuota** parte lo stesso e prende l'Onore pieno.
- **Una decisione già aperta quando nasce una tregua** può raccontare uno scontro che poi non c'è (sospetto, raro).
- **`law-witness`** dice «Tu eri lì» anche a chi quel giorno non c'era.
- **Discrepanza dopo un ricaricamento**, segnalata il 2026-12-21, mai riprodotta (storico, sez. 7, punto 4).
- **Frasi al maschile** per il protagonista in qualche evento vecchio (`supervisor-reproach`, `club-new-sponsor`, `coach-under-fire`…): cercare «sei …ato/…ito».

### M12, per chiuderla
- Giocare le storie in inglese e con un controller vero.
- Rileggere tutti i testi.
- Dopo la quarta stagione non arriva più nessuna impresa: il gioco lo dice. Storie nuove solo se David le chiede.

### Equilibrio: traguardi mancati (ultima misura, 0.29, blocco 6)

| Cosa | Oggi | Traguardo |
|---|---|---|
| Diventare capo ultras | 9 carriere su 10 | 6–9 su 20 |
| Persone del gruppo al 10° / 20° anno | 179 / 212 | circa 210 / 270 |
| Incarichi vuoti degli altri gruppi al 10° anno | 5,5 su 17 | al massimo 5 |
| Altri gruppi in curva al 20° anno | 1,9 | almeno 2 |

- **Pronti e mai misurati** in `prove.local`: `blocco7.sh`, `strategie7.measure.ts`, `capo7.cjs` e le copie `m11-b7-incarichi`, `m11-b7-svelto`, `m11-b7-lungo`.
- **Incarichi degli altri gruppi:** far salire prima il rispetto degli NPC è stato provato e ritirato, perché riempiva anche i posti del nostro gruppo e rallentava il protagonista. Serve una regola che tocchi solo gli altri.
- `mv-tired` (campagna nazionale) esce quasi mai. L'Onore degli altri gruppi della nostra curva resta fermo a 50.
- Specchio politico non rifatto dopo l'ultima correzione di M11.

### Scelte che spettano a David
- **M11, da confermare giocando:** le soglie elencate in 0.29, «Da confermare con David» (scontri alla pari, costi della campagna, tregue, diffidati, solidarietà, affari).
- La riga «Soldi da fuori» nei movimenti la vede ogni membro: nasconderla?
- Lutto e tregua: collegarli chiede una scelta nuova nella storia `st-mourning-meet`.
- Presidente (ambizione, integrità, disponibilità economica), residenza e quartiere non hanno effetti; Costanza non è usata da nessuna parte. Dargliene uno?
- L'informatore che confessa risulta fra chi «se n'è andato»: per distinguerlo serve un campo nuovo.
- «Gente che non conosciamo» (`host-newcomers`) torna quasi tre volte a stagione a chi guida il gruppo.

### Proposte non fatte
- Una società ostile che faccia male davvero; più di una coreografia al mese; composizione politica delle città (è in DESIGN 14.1, nel codice non esiste).
- Una riga nel Profilo che dica cosa comporta una condizione fisica bassa.
- I compiti del gruppo nel calendario di «Lavoro».
- Altri animali e domande con scelte per Puntino.
- **P13 (allenamento): rimandata, non proporla.**

### Testi
- **Mai riscritti nel blocco 7 di 0.19:** `group-ideology`, `inbox-recurring`, `inbox-group`, `group-factions`, `group-votes`, `group-splits`, `life-pressure`, `clashes-aftermath`, `law-police`, `trips-encounters`, `career-basics`; ruoli, cori e interfaccia.
- Le decisioni nuove finiscono dopo dieci stagioni: da lì le ripetizioni risalgono.

### Per M9b
- **Mai provati:** un controller vero, uno schermo touch vero, browser diversi da Edge (Safari non sfoca la curva), la tastiera a schermo di una console, lettori di schermo.
- Il file principale è a 3.559 KB su 4.096.
- Il motore è vicino ai limiti dei suoi test di velocità (`liveMatch` 150 ms).

### Prima di un'uscita vera
- **Rimettere le migrazioni** dei salvataggi: le vecchie sono nel commit `1b67bd8`, mancano quelle da 11 a 19.
- **Rivedere i nomi** alterati di club e gruppi, e i quartieri (scritti senza verificarli su fonti).
- Da decidere: monetizzazione, coppe europee, figli del protagonista, editor delle coreografie, campioni audio veri, grafica 3D (rinviata).

### Da provare in gioco
David non ha ancora riferito prove di gran parte delle voci da M7 in poi: l'elenco, con i salvataggi, è nello storico (0.0). Le più recenti sono M11 (Onore, campagna, tregue, diffidati, solidarietà, affari), le cinque imprese e la tensione nei derby. Una cosa vista giocando si corregge una alla volta.

---

## 3. Come preferisce lavorare David

- «Una cosa alla volta»: si propone il passo dopo, non si accorpano interventi.
- Spiegazioni brevi. Se sbaglia lui, o sbagli tu, si dice con precisione.
- Prova il gioco su un portatile con schermo 1366×768, 2 core fisici (i7-5600U) e grafica Intel HD 5500.
- I «puntatori» scritti nei documenti sono letture veloci del codice: prima si riproduce, poi si corregge.
- Le scelte già riferite a David senza una sua risposta non si riaprono di iniziativa.

**Subagent** (`.claude/agents/`): `ultras-dev-opus` scrive codice, `ultras-content` testi, JSON e traduzioni, `ultras-reviewer` rivede in sola lettura.

---

## 4. Test, build e Windows

- **Due TypeScript, apposta:** `@typescript/native` (7) controlla i tipi, `typescript` (6) serve a typescript-eslint. Tutti e due installano `tsc`: per questo si usa `npm run typecheck`.
- **I test veloci condividono i moduli** (`isolate: false`): un test che modifica dati importati lavora su una copia o rimette tutto com'era. Per provare ordini diversi: `--sequence.shuffle.files --sequence.seed=11`.
- **Test lenti:** un test nuovo sopra i 20 secondi va in `SLOW_TESTS` (`vite.config.ts`); prima si guarda se una simulazione lunga che c'è già può fare il controllo. Per sistema: `economy`, `economyBooks` (cassa); `m3Curva`, `standing` (curva e gruppo); `trips`; `clashBalance`; `rivals`; `footballSeasons`, `longRun` (calcio); `stadiumEvents`, `choiceDates`, `blocking` (eventi).
- **A computer carico** cadono per il tempo `liveMatch` (velocità), `determinism`, `standing` e `trips`: si rifanno da soli. I 20 anni di `longRun` non si accorciano.
- **Playwright** avvia da solo `npm run build && vite preview` su `127.0.0.1:4173` e riusa un server già acceso. Se la porta è occupata o la build fallisce esce con «exit code 2»: avviare `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort` e fermarlo col suo PID (chiudere il guscio non ferma il figlio). Un `preview` lasciato acceso su un'altra porta lo blocca.
- **Dev server:** un secondo `vite` sulla stessa cartella fallisce. Quello di David (5173) non si tocca.
- **Git Bash:** `pkill` non c'è (si usa `Stop-Process` da PowerShell); `python` non ha librerie (per le immagini, Edge con Playwright).
- «LF will be replaced by CRLF» è rumore: non cambiare `core.autocrlf`.
- **Mai `prettier --write` su file interi:** molti sorgenti non sono formattati. `it.json` ed `en.json` hanno le chiavi nello stesso ordine.

**Nei test**
- `GameEngine.newGame(seed, data, {}, setup)`: il setup è il **quarto** argomento. `answerPending` sceglie la prima opzione (negli scontri è la prima linea, il caso peggiore). Per avere le partite in casa si imposta `career.seasonTicketSeason` a ogni passo. Club validi: `atalanda`, `bolognia`.
- Chi usa i comandi della curva deve andare alla partita: `goToMatch` (`tests/helpers.ts`).
- Stati rari in Playwright: si esporta il salvataggio, si modifica il JSON, si reimporta (`e2e/formerMembers.spec.ts`). Aiuti in `e2e/helpers.ts`: `playAFewStops`, `openInbox`, `pressContinue` (simula da solo la partita di oggi), `continueToMatchday` (si ferma lì), `actionsIn` (conta le azioni di un pannello: le parole con un riquadro sono pulsanti anche loro), `canBeLate` e `answerLate` (ritardi del worker).
- I test che dipendono dal giorno in cui il gioco si ferma si rompono a ogni evento nuovo: meglio fissare la data.
- Cambia una vista? Vanno aggiornati i test che la confrontano intera.

**`prove.local/`** (fuori da git)
- `strumenti/`: `npx vitest run --config prove.local/strumenti/vitest.config.ts <file>`; `SRC=<cartella>/src` misura un'altra copia del codice.
- `SAVES=<cartella> … verifica-finale` apre e gioca i salvataggi (`DAYS=120`; con 60 `m10-storia-a-meta` non passa). Circa 5 salvataggi degli ultimi blocchi; gli altri in `archivio/`, mai cancellati.
- Equilibrio: `strategie.sh` (una carriera per stile), `stili7.cjs`, `partenza.cjs base11 <TAG>` (confronto con la partenza di M11), `prima-dopo.cjs`, `simmetria-diff.measure.ts` (specchio politico), `m12.sh` (imprese), `tensione.measure.ts`. Le altre sono nello storico, sezione per sezione.
- Sito vero: `npx playwright test -c prove.local/strumenti/sito/playwright.config.ts` (le copie dei test vanno rifatte se i test cambiano).

---

## 5. Note tecniche per sistema

### Testi ed eventi
- **Lessico IT→EN** in `src/i18n/glossary.md`. Sede = «clubhouse» nei testi nuovi, «hub» in quelli vecchi. In inglese virgolette dritte e «the curva». I nomi delle testate restano in italiano.
- **Club con l'articolo:** `{club, del}`, `{club, il_cap}`, `{opponent, il}` (`i18n/articles.ts`). Mai un articolo davanti al nome di un gruppo: si scrive «il gruppo The Bozyz».
- **Date:** `{due, day}`, `{due, il_day}`, `{from, dal_day}` (`i18n/dates.ts`); in inglese solo `day`. Niente giorni della settimana nei testi, tranne le eccezioni elencate in `dayNames.test.ts`.
- **Genere:** se manca il parametro `<attore>_g`, la parte col `gender` **sparisce**, non esce il maschile. Nei messaggi che possono già stare in un salvataggio, frasi senza accordo.
- **Un testo deve essere vero in quel momento.** Condizioni da mettere:

| Il testo parla di | Condizione |
|---|---|
| giorno di partita o scontro, con scelte | `goesToMatch` o `activityToday`, altrimenti l'evento va in `ELSEWHERE` di `stadiumEvents.test.ts` |
| decisione del capo | `leaderOnly` |
| sede | `{ "type": "hq", "value": true }` |
| tamburo, bandiere, materiale del gruppo | `item` sul pezzo |
| tempo atmosferico | la condizione sul meteo |
| tifosi ospiti | `{ "type": "guests", "value": true }`, `match: "next"` per la prossima partita |
| misura del governo | `measure`, con `match: "today"` o `"next"` |
| merce, raccolte, conti | `merch`, `fundraiser`, `accounts` |

- **Elenchi scritti a mano nei test**, da completare con una decisione nuova: `matchPresence`, `leaderDecisions`, `partner`, `dayNames`, `eventContext`. Un flag `clash.*` o `law.*` nuovo va in `FLAG_LITERALS` di `i18n.test.ts`. Un campo con orientamento politico va anche in `mirrorWorld` di `ideology.test.ts`.
- **Decisioni già viste:** meglio niente che un ripetuto. `isStale` in `sim/events/engine.ts`, numeri `novelty` in `balance/events.json` (10 anni, 73% di silenzio).
- **Condizioni sul passato** (`sim/events/past.ts`): `past`, `tenure`, `minDays` su `event`, `groupPeople`. Leggono archivi tagliati (12 episodi per coppia di tifoserie, 100 schede di ex membri, 10 mozioni, 60 obiettivi).
- **Storie** (`events/stories-*.json`): ogni passaggio `chain` ha una chiusura `otherwise` se la persona lascia il gruppo o il protagonista cambia ruolo. Chi non risponde riceve in genere l'esito più mite.
- **Rischio e riuscita sono nascosti** nelle scelte dell'inbox (David, «per ora»): le etichette restano nei dati (`riskHint`, `successHint`), per rimostrarle basta una riga in `InboxActions.tsx`.

### Interfaccia
- **Salvare in sottofondo:** `dispatch` rende il gioco occupato e un «Continua» premuto in quell'istante si perde. Per scritture silenziose vedi `markRead`.
- **Focus:** un pulsante `disabled={busy}` che apre una finestra o aggiorna il suo riquadro deve stare in un riquadro con `useKeptFocus`, altrimenti il focus si perde.
- **Variazioni** (`ui/changes.ts`): l'id di un valore deve dire di chi è (gruppo, partner, lavoro) e arrivare dalla stessa risposta del valore, altrimenti nasce una differenza finta. `Figure` per un numero, `CellChange` per una cella, `Money` per le casse.
- **Tabelle:** `TableBox`, `SortHeader`, `useSort`; righe senza niente da premere: `FocusRow`. Vuoto, caricamento, errore: `States.tsx`. Risposte verdi e rosse: `components/Answer.tsx`.
- **Riquadri che spiegano:** `<FactWord topic="word.area.voce">`, `<RoleWord>`, oppure `hint`/`topic`, più il testo in `guide.word.*` nelle due lingue. Numeri e poteri li legge `ui/guide/rules.ts` dai dati. `words.test.ts` cade se manca qualcosa. Mai dentro: rischio, riuscita, valori nascosti. Pulsanti spenti con riquadro: `aria-disabled` (`FocusButton`).
- **Grafica in codice** (`ui/art/`): icona nuova = voce in `ICONS` e collegamento in `iconMap.ts`; stemma da correggere = `CHOSEN` in `Crest.tsx`; volti con `PersonFace`; coreografia di tipo nuovo = un caso in `ChoreoArt.tsx`. I tratti nascono dall'id, mai dall'RNG. Mai segni vicini a stemmi veri o simboli politici.
- **Colori del club** (`--club-1`, `--club-2`) solo per strisce e fasce, mai sotto un testo.
- **«Continua»** è spento finché la partita di oggi non è giocata (`snapshot.flags.matchToPlay`, `gameStore.continueGame`); il motore da solo la gioca ancora.
- **Ricerca** (`ui/search/`, scorciatoia `/`): i nomi arrivano da `getSearchIndex`.

### Aggiornamento automatico
- `ui/update.ts`, `shell/UpdateBar.tsx`, `VersionRow.tsx`. `skipWaiting` e `clientsClaim` sono scritti a mano in `vite.config.ts` e servono tutti e due. Chi aggiunge codice caricato a pezzi (`import()`) deve ripensarci: i file vecchi spariscono mentre la pagina vecchia è aperta.

### Partita 2D, vista tiro, audio
- **Un solo orologio:** `match/useMatchPlayback.ts` per campo, testo, tabellone e suoni. `director.ts` mette in scena una riga alla volta (`scenes.ts`), `show.ts` tiene insieme tutto, `pitchCanvas.ts` e `standsCanvas.ts` disegnano.
- **La grafica non decide niente:** legge la cronaca già mostrata e `stageView.ts`. Stessa partita identica a ogni velocità e framerate.
- **Mai un `ctx.filter` dentro un ciclo:** bloccava il gioco da 2 a 8 secondi.
- **Frasi dei legni:** anche in `closedFamilies` e `absent` di `chronicle.json`, da aggiornare insieme.
- **Vista tiro** (`shotScene.ts`, `shotCanvas.ts`; `stage.json`, `camera` e `shotView`): solo per la squadra seguita e per i tiri con rallentatore (`slowFromWeight`); mai a 4×, con «Simula il resto» o con le animazioni ridotte.
- **Da casa** si guarda la TV (`match/TvPanel.tsx`, `snapshot.flags.matchOnTv`) e non si danno ordini: il motore li rifiuta. A fine partita vale l'ultimo `place` visto.
- **Audio** (`render/audio/`): `score.ts` sceglie, `synth.ts` calcola, `mixer.ts` suona. Numeri in `audio.json`.
- **Velocità** ricordata nel browser (`prefs.matchSpeed`), non nel salvataggio.

### Motore partita e curva
- **Inerzia, cambi, infortuni** (`football/flow.ts`, `bench.ts`): 18 estrazioni fisse al minuto. Cambiarne il numero cambia tutte le partite.
- **Resa di un gesto della curva** (`support/stand.ts`, `panel.stand`): ripetizione, momento, fiato, tensione; il totale resta fra 0,25 e 2,2. Una curva può spostare l'inerzia, mai i dadi.
- **Tensione** (`support/panel.ts`, `panel.rivalry`): parte dal rapporto fra le tifoserie e ci torna. Nei derby il rischio di sanzione è il 9,6%.
- **Meteo** (`sim/weather/`): non si salva, si ricava da seme, città e data. Prima della partita vale la previsione.
- **Misurare il tifo:** due storie dello stesso club differiscono di ±8 punti; per vedere un punto servono 24 club.

### Carriera e poteri
- **Chi può fare cosa:** una sola fonte, `balance/powers.json`, letta da `career/powers.ts`. *Di persona* serve essere allo stadio; *dirige* ordina; *può solo proporre* si offre una volta prima della partita, e dopo un no aspetta 10 minuti. Ciò che non tocca a lui lo fanno gli altri (`support/othersPlan.ts`). La tabella ruolo per ruolo è in 0.17.
- **Ruoli** (`career/roles.ts`, `promotion.ts`): vale il più alto, al massimo due incarichi. Un incarico passato apre ancora i successivi, **tranne** per portavoce e capo ultras, dove conta solo quello di oggi.
- **Fiducia e compiti** (`trust.ts`): da 62 e con due compiti riusciti di fila arrivano quelli importanti (×1,5). Il direttivo ha compiti suoi, il capo no.
- **Mozione di sfiducia** (`motion.ts`): dal livello 4, una a stagione.
- **Rispetto:** il suo cala verso 60 (`fadeRespect`, 6% al mese); quello degli NPC cresce con gli anni (`earnRespect`).
- **Condizione fisica** (`condition.ts`): risale di 0,33 al giorno; sotto 100 aumenta i rischi negli scontri.
- **Infortunio** (`condition.ts`): `injureProtagonist` salva la causa (`status.injuryCause`, facoltativa), `tellInjury` manda il messaggio importante con un id suo. Un effetto `injury` negli eventi vuole `cause`, con il testo `profile.injuryCause.<cause>` in due lingue (lo controlla `tests/injuryCause.test.ts`).
- **Lavoro** (`work.ts`): orari non salvati, sorteggi fissi; si salva solo `job.leave`. La partita impegna da 3 ore prima, più il viaggio.
- **Obiettivi** (`sim/goals/`): tre proposti e due seguiti; due a stagione per il gruppo, che a giugno pesano sul consenso del capo.

### Gruppo, curva, Onore
- **Onore** (`group/honour.ts`, unico che lo scrive): da 0 a 100, torna verso 50 del 4% al mese, al massimo 10 punti netti al mese. Lo pagano chi combatte e chi guida la curva avversaria, non i rinforzi.
- **Rispetto del gruppo** (`group/standing.ts`): sopra 60 cala; sotto 40 risale piano, ma solo per il gruppo del protagonista.
- **Fazioni** (`group/demands.ts`): umore da −3 a 3, una richiesta ogni 100 giorni al massimo.
- **Scissione:** quella automatica non scatta quasi mai (chiede coesione 40, mai vista sotto 45); arriva dall'evento `sp-ultimatum`. Non aumentarle.
- **Solidarietà** (`group/solidarity.ts`): una o due occasioni a stagione, resa decrescente; `ld-ward` e `ld-park` contano fra queste.
- **Campagna nazionale** (`sim/movement/`): una a stagione, da settembre a marzo, mai insieme a quella contro allenatore o presidente.
- **Animale del gruppo** (`group/pet.ts`, `content/pets.json`): solo colore, dadi suoi.

### Tifoserie, scontri, pezze
- **Scontri** (`clashes/phases.ts`): tre fasi; le quote di ogni fattore sommano a 1, quindi le probabilità restano quelle della potenza. Tutti passano da `openClash`: lì si fermano le tregue.
- **Tregue** (`rivals/truces.ts`): 60–120 giorni, una alla volta. **Gemellati** che chiamano: `rivals/allyCall.ts`.
- **Pezze** (`sim/banners/`): una pezza bruciata è la fine del gruppo. Solo il gruppo del protagonista può conservarne una, e finché la tiene il derubato non può sparire (`isHostage`). La nostra persa chiude il gruppo a fine giornata (`endOurGroups`), poi `joinAfterEnd` o `foundAfterEnd`.
- I gruppi che aspettano di rinascere (`world.banners.rebirths`) hanno un orientamento politico.

### Soldi
Niente va mai sotto zero. Ogni cassa ha un solo punto che scrive:

| Cosa | Regole | Chi scrive |
|---|---|---|
| Cassa e cassa legale del gruppo | `sim/economy/` | `moveCash`, `moveLegalFund` |
| Soldi del protagonista | `giving.ts`, `oddJobs.ts` | `movePurse` (`purse.ts`) |
| Merce, raccolte, feste | `merch.ts`, `fundraising.ts` | `merchMoves.ts`, `fundraisingMoves.ts` |
| Conti e ammanchi | `accounts.ts` | `accountsMoves.ts` |
| Sede | `group/hq.ts` | `hqMoves.ts` |
| Materiale | `group/equipment.ts` | `equipmentMoves.ts` |
| Affari in curva | `dealings.ts` | `dealingsMoves.ts` |

- **Valori approvati da David:** quota 4 €, tessera 20 €, affitti 150 e 380 €, quota del gruppo sul mezzo 25%, tetto del 25% della cassa per trasferta o spesa legale, versamenti personali 100 € al mese.
- **Prezzo di una partita:** `matchCost`; pagamento anticipato `payInFull`; rimborso di una trasferta vietata `bannedTrip`.
- Un capo NPC spende quasi sempre quando la cassa supera la riserva, al massimo una coreografia al mese.
- La dipendenza dagli affari si mostra a parole, mai con un numero.

### Questura e misure del governo
- **Diffidati** (`law/banned.ts`): quattro gesti con la memoria dell'ultimo; dimenticati dopo 90 giorni.
- **Misure** (`sim/politics/`): `decide.ts` dice quando e quale, `measures.ts` cosa cambia (`rulesFor`, `tripForbidden`, `guestsOut`, `daspoFactor`). Mai più di due insieme. A trasferta vietata la nostra curva quel giorno non c'è.

### Imprese (`src/sim/ventures/`)
- **Parti:** `arrival`, `run` (serate), `finale` (a turni), `consequences`, `relief` (le **sole** letture per gli altri sistemi), `auto` (giocatore automatico, solo test).
- **Dati:** `data/ventures/<id>.json`, `i18n/ventures/<id>.{it,en}.json`, `balance/ventures.json`. Una storia nuova: id in `VENTURE_IDS`, tre file, un traguardo in `finale.target`. Controllo: `node prove.local/check-venture.mjs <id>` (la storia 4 non rispetta la soglia di serate: è voluto). Contratto: `prove.local/contratti/m12.md`.
- **Regole:** il giorno del finale «Continua» si ferma sempre, e la partita di quel giorno non si gioca finché la storia è aperta (`finaleBefore`, `finaleFirst`). Finale non giocato entro sera = sconfitta. Le mosse fallite si ritentano dalla settimana dopo.
- **Quanto si vince, a caso e con metodo:** 1/84, 6/67, 7/81, 17/73, 13/58% (storie 1–5).
- Chi ha il nome di battesimo del protagonista ne prende un altro in quella partita (`namesake`).
