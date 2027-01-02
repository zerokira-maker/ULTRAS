# ULTRAS — Documento di progetto per Claude Code

> Questo file descrive **cosa** costruire e **come**. È la fonte di verità del progetto.
> Ogni sessione di sviluppo parte da qui. Se una scelta non è coperta, scegli l'opzione più coerente con i pilastri (sez. 2), implementala in modo configurabile e aggiungila alla sezione "Punti aperti" (sez. 30).

---

## 0. Regole di lavoro per Claude Code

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

## 1. Visione

**ULTRAS** è un gestionale sportivo con la profondità di Football Manager, ma interamente incentrato sul **tifo organizzato**. Il giocatore non allena la squadra: vive la curva. Parte come semplice tifoso e, stagione dopo stagione, scala la gerarchia di un gruppo ultras fino a diventarne il capo e, potenzialmente, il riferimento dell'intera curva.

- **Genere:** gestionale / simulazione di carriera, partita infinita.
- **Tono:** realistico e serio, come FM. Niente parodia. L'ironia può emergere dalle situazioni, mai dalla scrittura.
- **Pubblico:** videogiocatori appassionati di calcio e di cultura del tifo, abituati a gestionali densi di dati.
- **Ambientazione:** Italia, campionati professionistici (tre serie), città reali, club e gruppi con nomi alterati.
- **Fede unica:** si sceglie la squadra all'inizio e non la si cambia mai. Per un'altra squadra si inizia una nuova partita.

---

## 2. Pilastri di design

1. **Profondità stile FM.** Attributi numerici, tabelle, dati, conseguenze a lungo termine. Il giocatore deve poter leggere tutto e decidere su base informata.
2. **Ogni scelta ha un prezzo.** Nessuna azione è sempre giusta o sempre sbagliata. Lo scontro, la contestazione, la pirotecnica, la trattativa con la società: tutto dipende dal contesto e ha esiti probabilistici con conseguenze concrete (rispetto, reputazione, attenzione delle forze dell'ordine, DASPO, finanze, morale).
3. **La carriera è il cuore.** Si cresce da tifoso a capo ultras attraverso almeno 30 ruoli. Ogni livello cambia ciò che il giocatore controlla.
4. **Il mondo vive senza di te.** Gli altri gruppi, le tifoserie rivali, la società, la questura, i media e la politica agiscono in autonomia.
5. **Leggibile ovunque.** Si gioca bene nel browser da PC e dal browser di una console con controller.

---

## 3. Contenuti sensibili: come rappresentarli

La violenza, l'illegalità e lo scontro con le istituzioni sono **parte integrante e realistica** del gioco, rappresentati come **sistemi decisionali astratti**:

- Gli scontri si risolvono con un motore probabilistico e vengono raccontati con testo e cronaca. Niente grafica esplicita.
- Gli oggetti illegali (es. pirotecnica, bombe carta) esistono solo come **oggetti di inventario con statistiche di gioco** (impatto, rischio, attenzione generata). Il gioco non contiene alcuna informazione reale su come procurarli, costruirli o usarli.
- **Cori e striscioni discriminatori:** non esistono testi reali di questo tipo nel gioco. Esiste una categoria di comportamento "cori offensivi" che genera sanzioni (multe al club, chiusura del settore, attenzione mediatica) e può essere scelta o evitata, rappresentata solo come etichetta di categoria, senza testo.
- Le conseguenze devono essere realistiche: arresti, DASPO, processi, perdita di membri, perdita di consenso pubblico, misure governative restrittive.
- **Orientamento politico** (sez. 14.1): rappresentato solo come meccanica. Nessun partito o politico reale, nessun simbolo, slogan, saluto o riferimento a movimenti estremisti reali, nessun contenuto d'odio. Le regole sono simmetriche: nessun orientamento è avvantaggiato dal gioco.

---

## 4. Diritti e nomenclatura

Obiettivo: atmosfera riconoscibile senza violare marchi o diritti.

- **Città reali:** sì.
- **Club:** nome alterato leggermente (lettere cambiate, prefissi o suffissi diversi), colori sociali mantenuti, **nessun logo reale**. Stemmi generati proceduralmente o semplici.
- **Gruppi ultras:** quelli storici ispirati a gruppi reali hanno nomi alterati in modo simile. Esempi forniti dal proprietario (Roma): "The Boys" → **"The Bozyz"**, "Fedayn" → **"Fetaim"**. Gli altri gruppi sono generati.
- **Persone:** nessuna persona reale (né calciatori, né presidenti, né ultras, né politici). Tutti i nomi sono generati.
- **Campionati:** il nome è configurabile in `/src/data/world/leagues.json`. Default prudente: **"Serie AH", "Serie BH", "Serie CH"** (i nomi originali sono marchi registrati). Cambiare il nome deve richiedere solo la modifica del file.
- **Istituzioni e media:** nomi generici o alterati (es. testate giornalistiche inventate). Termini giuridici generici come "DASPO", "questura" e "prefettura" sono utilizzabili.
- **Cori:** testi originali scritti per il gioco. Non usare melodie o testi di canzoni esistenti.
- Tutti i nomi alterati stanno in file dati separati (`/src/data/world/`), così da poterli rivedere o sostituire in blocco.

---

## 5. Piattaforme e requisiti

- **Target primario:** browser desktop (Chrome, Edge, Firefox, Safari recenti).
- **Browser console:** Xbox (Edge) e Steam Deck. Nota: PS5 e Switch non hanno un browser generalista utilizzabile, quindi non sono target.
- **Smartphone:** esclusi (scelta di David, 28/12/2026). Nessuna schermata va adattata o provata sotto 1280×720.
- **Input:** mouse e tastiera, touch (Steam Deck e portatili con schermo touch), **controller** (Gamepad API) con navigazione a focus spaziale completa. Ogni schermata deve essere usabile al 100% con il solo controller.
- **Risoluzione minima:** 1280×720 in orizzontale. Scala fino a 4K. Interfaccia leggibile da divano (testo minimo 14px a 720p, scalabile dalle impostazioni).
- **Prestazioni:** avanzamento di un giorno simulato in meno di 200 ms su desktop. Dalla fase M9a, la vista partita 2D deve girare a 60 fps su hardware modesto (browser console, portatili di fascia bassa).
- **Offline:** PWA installabile; dopo il primo caricamento il gioco funziona senza connessione.
- **Lingue:** italiano (default) e inglese.
- **Modello:** free to play. Nessuna monetizzazione nella prima versione; l'architettura non deve impedire di aggiungerla in futuro.
- **Modding / editor:** non previsti.

---

## 6. Stack tecnico

| Area | Scelta |
|---|---|
| Linguaggio | TypeScript (strict) |
| Build | Vite |
| UI | React 18 + CSS Modules (o Tailwind, a scelta, ma coerente) |
| Stato UI | Zustand |
| Simulazione | TypeScript puro, senza DOM, eseguita in **Web Worker** (comunicazione via Comlink) |
| Vista partita 2D | Canvas 2D nativo (niente engine pesanti) |
| Persistenza | IndexedDB tramite Dexie; esportazione e importazione del salvataggio come file JSON compresso |
| Validazione dati | zod |
| i18n | i18next |
| Controller | Gamepad API + libreria di navigazione spaziale (es. `@noriginmedia/norigin-spatial-navigation`) |
| Audio | Web Audio API, suoni generati in codice (nessun file audio nell'MVP) |
| PWA | vite-plugin-pwa |
| Test | Vitest (logica di simulazione), Playwright (smoke test UI) |
| RNG | PRNG seedabile (es. sfc32 o mulberry32) con stato salvato nel salvataggio |

---

## 7. Architettura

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

## 8. Tempo e loop di gioco

### 8.1 Avanzamento (come FM)
- Il tempo avanza **giorno per giorno** con il pulsante "Continua".
- "Continua" avanza automaticamente fino al prossimo evento che richiede attenzione (messaggio importante, decisione, giorno di partita, scadenza).
- Le impostazioni permettono di scegliere cosa interrompe l'avanzamento.

### 8.2 Ciclo della stagione
- **Luglio:** pre-campionato, campagna tesseramenti, ritiro estivo (trasferta facoltativa), preparazione materiale.
- **Agosto–maggio:** campionato e Coppa Italia (nome configurabile), una o due partite a settimana.
- **Giugno:** fine stagione, bilanci, assemblea del gruppo, elezioni o rinnovi delle cariche, abbandoni e nuovi ingressi, festa del gruppo.
- Ricorrenze: anniversario di fondazione del gruppo, derby, partite storiche, commemorazioni.

### 8.3 Ciclo settimanale tipico
1. Notizie e messaggi (inbox).
2. Riunione del gruppo / direttivo (secondo il ruolo).
3. Preparazione della partita: coreografia, cori, striscioni, trasferta, piano di sicurezza.
4. Giorno della partita (sez. 16).
5. Conseguenze: media, questura, società, morale, finanze.

### 8.4 Partita infinita
Non esiste un finale. Esistono:
- **Obiettivi personali** generati (es. "diventa lanciacori entro due stagioni").
- **Obiettivi del gruppo** stagionali (es. "trasferta con 300 presenze", "coreografia per il derby").
- **Condizioni di crisi**, non di game over: espulsione dal gruppo, DASPO lungo, scioglimento del gruppo. Da ognuna esiste una via d'uscita (rientro, fondazione di un nuovo gruppo, ripartenza da un ruolo inferiore). L'unico game over è la scelta volontaria di ritirarsi.

---

## 9. Carriera: i ruoli

Il protagonista inizia come **tifoso occasionale** della squadra scelta e sale attraverso **36 ruoli** organizzati in 6 livelli. I ruoli dei livelli 1–3 sono **rami paralleli** (specializzazioni), che convergono nel direttivo. Un membro può avere un ruolo principale e al massimo un ruolo secondario.

| # | Ruolo | Livello | Funzione | Attributi chiave |
|---|---|---|---|---|
| 1 | Tifoso occasionale | 0 – Fuori dal gruppo | Va allo stadio ogni tanto | — |
| 2 | Abbonato | 0 | Presente a ogni partita in casa | Passione |
| 3 | Tifoso di curva | 0 | Sta in curva, segue i cori | Voce, Passione |
| 4 | Simpatizzante | 0 | Frequenta il gruppo e la sede | Socialità, Lealtà |
| 5 | Tesserato | 1 – Base | Membro ufficiale | Lealtà |
| 6 | Membro attivo | 1 | Partecipa a tutte le attività | Disponibilità, Determinazione |
| 7 | Sbandieratore | 1 | Bandiere e bandieroni | Sbandieramento, Resistenza |
| 8 | Tamburino | 1 | Tiene il ritmo | Ritmo, Resistenza |
| 9 | Addetto striscioni | 1 | Montaggio e custodia striscioni allo stadio | Affidabilità, Fisicità |
| 10 | Pittore di striscioni | 1 | Realizza striscioni e pezze | Manualità, Creatività |
| 11 | Addetto materiale | 1 | Magazzino e inventario | Organizzazione, Affidabilità |
| 12 | Addetto propaganda | 1 | Volantini, adesivi, presenza in città | Socialità, Discrezione |
| 13 | Fotografo / videomaker | 1 | Documenta il tifo | Creatività, Tecnologia |
| 14 | Social media manager | 2 – Specialisti | Canali social del gruppo | Comunicazione, Tecnologia |
| 15 | Addetto merchandising | 2 | Produzione e vendita | Gestione denaro, Creatività |
| 16 | Addetto biglietti e tessere | 2 | Biglietti di gruppo, tesseramenti | Organizzazione, Contatti |
| 17 | Organizzatore trasferte | 2 | Mezzi, percorsi, costi | Organizzazione, Negoziazione |
| 18 | Responsabile sede | 2 | Gestione della sede | Organizzazione, Socialità |
| 19 | Servizio d'ordine | 2 | Sicurezza interna, controllo dei membri | Fisicità, Disciplina, Sangue freddo |
| 20 | Addetto coreografie | 2 | Prepara le coreografie | Manualità, Organizzazione |
| 21 | Lanciacori di settore | 2 | Secondo megafono | Voce, Carisma |
| 22 | Custode della pezza | 3 – Responsabili | Difende lo striscione storico del gruppo | Lealtà, Coraggio, Affidabilità |
| 23 | Tesoriere | 3 | Cassa del gruppo | Gestione denaro, Onestà (nascosto) |
| 24 | Responsabile coreografie | 3 | Progetta e approva le coreografie | Creatività, Leadership |
| 25 | Responsabile reclutamento | 3 | Giovani e nuovi ingressi | Carisma, Socialità |
| 26 | Responsabile relazioni esterne | 3 | Gemellaggi e rivalità | Negoziazione, Contatti |
| 27 | Responsabile rapporti istituzionali | 3 | Società, SLO, questura | Negoziazione, Comunicazione, Sangue freddo |
| 28 | Responsabile legale | 3 | Cassa legale, avvocati, processi | Organizzazione, Contatti |
| 29 | Responsabile di sezione | 3 | Guida una sezione territoriale | Leadership, Organizzazione |
| 30 | Responsabile comunicazione | 3 | Comunicati ufficiali, media | Comunicazione, Discrezione |
| 31 | Membro del direttivo | 4 – Direttivo | Vota le decisioni del gruppo | Leadership, Rispetto |
| 32 | Lanciacori principale | 4 | Guida i cori di tutto il settore | Voce, Carisma, Leadership |
| 33 | Vice capo | 4 | Sostituisce il capo, gestisce il quotidiano | Leadership, Organizzazione |
| 34 | Capo del gruppo | 5 – Vertice | Guida il gruppo | Leadership, Carisma, Rispetto |
| 35 | Portavoce di curva | 5 | Rappresenta tutti i gruppi della curva | Negoziazione, Carisma |
| 36 | Capo ultras | 5 | Riferimento riconosciuto dell'intera curva | Tutti, Rispetto altissimo |

### 9.1 Cosa controlla il protagonista a ogni livello
- **Livello 0:** solo sé stesso. Sceglie a quali partite andare, se abbonarsi, dove stare in curva, se frequentare la sede, con chi stringere rapporti.
- **Livello 1:** riceve **compiti** dai superiori (es. "dipingi lo striscione entro sabato", "porta il tamburo in trasferta"). Esito basato su attributi e scelte. Partecipa alle decisioni come singolo (es. restare o scappare in uno scontro).
- **Livello 2:** gestisce un'**area** (budget e piccole squadre di membri assegnate). Propone iniziative al direttivo.
- **Livello 3:** gestisce un **reparto** completo con budget proprio. Può proporre promozioni ed espulsioni nel suo reparto.
- **Livello 4:** **vota** le decisioni del gruppo, può proporre mozioni, partecipa alla diplomazia.
- **Livello 5:** **controllo completo** del gruppo stile FM: assegnazione dei ruoli, piano partita, bilancio, diplomazia, disciplina. Da portavoce e capo ultras coordina anche gli altri gruppi della curva.

### 9.2 Promozioni
- Un ruolo diventa disponibile quando è vacante o creato (crescita del gruppo).
- **Punteggio di candidatura** = Rispetto × a + media attributi chiave del ruolo × b + anzianità × c + relazione con chi decide × d + presenze stagionali × e (pesi in `balance/career.json`).
- Chi decide: livelli 1–2 il responsabile di area; livello 3 il direttivo; livelli 4–5 voto del direttivo o assemblea. I membri NPC votano in base al loro rapporto con il candidato e ai propri interessi (fazioni).
- Ci si può **candidare** attivamente o essere **proposti**. Si può anche essere **retrocessi** o **espulsi** (tradimento, gestione disastrosa, comportamenti che danneggiano il gruppo).
- **Via alternativa:** fondare un nuovo gruppo a seguito di una scissione (evento), ripartendo dal vertice di un gruppo piccolo.

### 9.3 Vita privata del protagonista
- **Lavoro o studio:** orari che limitano la disponibilità (trasferte infrasettimanali), stipendio, rischio di perdere il lavoro per assenze, DASPO o notizie sui media.
- **Soldi personali**, separati dalla cassa del gruppo: biglietti, trasferte, abbonamento, merchandising, spese legali personali.
- **Relazioni personali:** partner e famiglia come fonte di eventi (es. tempo da dedicare, pressioni a smettere) che influenzano la disponibilità.
- **Stato giudiziario:** precedenti, DASPO, obbligo di firma, processi in corso.
- **Condizione fisica:** infortuni da scontro o incidenti, che rendono indisponibili per un periodo.

---

## 10. Attributi (membri e protagonista)

Scala **1–20** come FM. Il protagonista usa lo stesso modello dei membri.

**Tifo**
- Voce, Resistenza (durata nei 90'), Ritmo, Sbandieramento, Manualità, Creatività, Conoscenza cori.

**Mentali**
- Passione, Lealtà, Coraggio, Disciplina, Determinazione, Sangue freddo, Aggressività, Temperamento, Leadership, Carisma, Ambizione.

**Fisici**
- Fisicità, Velocità, Resistenza fisica.

**Organizzativi e sociali**
- Organizzazione, Negoziazione, Comunicazione, Socialità, Contatti, Gestione denaro, Tecnologia, Discrezione.

**Nascosti** (visibili solo con il tempo, tramite relazioni e osservazione, come FM)
- Onestà (rischio di appropriazione di fondi), Affidabilità, Propensione a collaborare con le forze dell'ordine (rischio informatore), Costanza, Resistenza alla pressione.

**Stato**
- Età, quartiere / città di residenza (fuori sede incluso), anni nel gruppo, presenze (casa / trasferta / stagione / carriera), Rispetto (0–100, nella curva), Morale, Disponibilità (lavoro, famiglia), Attenzione delle forze dell'ordine (0–100), DASPO attivo, condizione fisica.

**Dinamica**
- Crescita e declino in base a età, esperienza, ruolo svolto e allenamento implicito (es. chi canta sempre migliora la Voce, chi organizza trasferte migliora Organizzazione).
- Eventi di vita: lavoro fuori città, figli, matrimonio, malattia, che riducono la disponibilità o portano all'abbandono.
- Ritiro naturale con l'età; i "vecchi" possono restare come figure storiche con influenza sul direttivo.

---

## 11. Relazioni e fazioni

- **Grafo sociale:** ogni coppia di membri ha un valore di relazione (−100 / +100) con etichette (amicizia, rivalità, mentore, rancore).
- **Fazioni** emergenti: gruppi di membri con relazioni forti e interessi simili (es. "vecchia guardia" vs "giovani"). Le fazioni votano compatte e possono provocare **scissioni**.
- Il protagonista costruisce relazioni con azioni (aiutare, difendere, offrire, coprire, mediare) e le perde con altre (tradire, scappare, accusare).
- **Coesione del gruppo** = funzione delle relazioni interne, dei risultati, del morale e delle tensioni tra fazioni.

---

## 12. Il gruppo

**Identità:** nome, anno di fondazione, colori, simbolo, motto, settore della curva occupato, pezza storica, orientamento politico e sua intensità (sez. 14.1).

**Statistiche principali**
- Membri e tesserati.
- Rispetto in curva (egemonia).
- Reputazione nel mondo ultras nazionale.
- Immagine pubblica (opinione dei cittadini e dei media).
- Coesione interna.
- Cassa del gruppo e cassa legale.
- Attenzione delle forze dell'ordine sul gruppo.
- Rapporto con la società.
- Inventario: striscioni, bandiere, tamburi, megafoni, materiale per coreografie, oggetti illegali.

**Struttura**
- Direttivo, ruoli, **sezioni territoriali** (quartieri, città della provincia, sezioni fuori regione).

**La pezza (striscione storico)**
- È l'oggetto più importante del gruppo. Perderla in uno scontro è un disonore enorme: crollo del Rispetto, crisi interna, tradizionalmente può portare allo scioglimento.
- Le pezze conquistate ad altri gruppi sono trofei con grande impatto sulla reputazione (e sull'odio della tifoseria derubata).

**Sede**
- Livelli: nessuna, garage, locale piccolo, sede completa.
- Funzioni sbloccabili: magazzino (capacità inventario), laboratorio (velocità di preparazione striscioni e coreografie), bar (entrate), sala riunioni (coesione).
- Costi di affitto, posizione nel quartiere, rischio perquisizioni.

---

## 13. La curva

- Ogni club ha una curva (o più settori) con **2–6 gruppi**, alcuni storici e altri generati.
- **Egemonia:** il gruppo con più Rispetto guida la curva (posizione centrale, lanciacori principale, decisioni comuni).
- Rapporti tra gruppi della stessa curva: alleanza, convivenza, tensione, conflitto aperto.
- Eventi: fusioni, scissioni, nascita di nuovi gruppi, scioglimenti, conflitti per la posizione in curva.
- Il ruolo di **portavoce** e **capo ultras** richiede consenso tra i gruppi della curva.

---

## 14. Tifoserie avversarie

- Ogni club ha una **tifoseria** (insieme dei suoi gruppi) con attributi aggregati: forza numerica, valori nello scontro, organizzazione, reputazione, propensione alle trasferte, stile.
- **Matrice dei rapporti** tra tifoserie: gemellaggio, amicizia, neutralità, rivalità, odio storico. Seed iniziale in `/src/data/world/rivalries.json`, poi evoluzione dinamica con gli eventi.
- Gli eventi modificano i rapporti (scontri, aiuti, striscioni, sgarbi, pezze rubate, solidarietà in caso di lutti).
- Gemellati possono intervenire come rinforzo, ospitare in trasferta, partecipare a iniziative comuni.

### 14.1 Orientamento politico

Nella realtà l'identità politica pesa su alleanze, rivalità e vita interna dei gruppi. Nel gioco è una meccanica a tutti gli effetti.

**Modello**
- **Asse a 5 valori:** sinistra marcata, sinistra, apolitico, destra, destra marcata.
- **Intensità (0–100):** quanto la politica conta nell'identità del gruppo. Un gruppo "di destra" con intensità 15 è diverso da uno con intensità 90.
- Hanno un orientamento: il **protagonista**, ogni **membro**, ogni **gruppo** (derivato dai membri più influenti e dalla storia), ogni **tifoseria** (aggregato dei suoi gruppi).

**Scelta del giocatore**
- Alla creazione della partita il protagonista sceglie il proprio orientamento, apolitico compreso.
- Può cambiare lentamente nel tempo tramite eventi e frequentazioni, mai con un clic.
- Da capo, può spingere l'orientamento del gruppo (più o meno politicizzato, in una direzione o nell'altra), con il rischio di perdere i membri che non si riconoscono nella nuova linea.

**Effetti**
- **Vita interna:** la distanza tra l'orientamento di un membro e quello del gruppo pesa su relazioni, morale, coesione e fedeltà. Distanze forti alimentano fazioni e scissioni.
- **Carriera:** in un gruppo molto politicizzato, un protagonista con orientamento lontano fatica a salire (meno voti nel direttivo).
- **Reclutamento:** l'orientamento attira o respinge i nuovi membri in base alla composizione del quartiere e della città (dato generato per città).
- **Rapporti tra tifoserie:** l'affinità politica favorisce gemellaggi e amicizie, l'opposizione genera rivalità. Il peso è proporzionale all'intensità di entrambe le parti. Si riflette anche nel seed iniziale di `rivalries.json`.
- **Curva:** gruppi con orientamenti opposti nella stessa curva hanno più tensioni e conflitti per l'egemonia.
- **Esterno:** un'intensità alta aumenta l'attenzione di media e forze dell'ordine e rende più delicato il rapporto con la società. L'effetto è identico per entrambi i lati dell'asse.
- **Striscioni ed eventi a tema politico** esistono come categoria con rischi (sanzioni, notizie, reazioni dei rivali), senza testi o simboli reali.

**Implementazione**
- Nel codice si chiama `ideology`, per non confonderlo con il sistema `politics` (misure governative, sez. 22.2).
- Pesi e soglie in `balance/ideology.json`. Valori iniziali di gruppi e tifoserie in `/src/data/world/`.

---

## 15. Società (club)

- **Stato del club:** presidente (NPC con carattere), allenatore, rosa semplificata (forza complessiva e almeno 11 calciatori generati), obiettivo stagionale, situazione finanziaria, risultati.
- **Rapporto con il gruppo** (−100 / +100): influenza biglietti agevolati, spazi per il materiale, permessi per coreografie, autorizzazioni per striscioni.
- **SLO** (supporter liaison officer): canale di dialogo.
- **Strumenti del gruppo:** trattativa, comunicato, contestazione (striscioni, silenzio, sciopero del tifo, abbandono dello stadio, presidio alla sede del club).
- **Impatto della pressione:** può contribuire a esoneri, dimissioni, scelte di mercato. Effetto limitato e probabilistico.
- **Sanzioni al club causate dalla curva:** multe (pirotecnica, cori offensivi, invasioni), chiusura del settore, partite a porte chiuse. Peggiorano il rapporto con la società.

---

## 16. Giorno della partita

### 16.1 Pre-partita
- **Piano partita** (schermata dedicata, come la tattica in FM): coreografia, scaletta dei cori, striscioni, sbandieratori e tamburi assegnati, servizio d'ordine, eventuale contestazione, piano di arrivo.
- Raduno, corteo verso lo stadio (eventi possibili: incontri con altre tifoserie, polizia), ingresso (controlli, confisca di materiale vietato, ritardi).

### 16.2 Partita: simulata o giocata (come FM)
- **Simula:** risultato e conseguenze calcolati direttamente, con riepilogo.
- **Gioca:** nell'MVP, **cronaca testuale** in tempo reale (velocità regolabile, pausa) con tabellino, barometro del tifo delle due curve e pannello della curva. La vista 2D arriva dopo l'MVP (fase M9a).

**Cronaca testuale (MVP)**
- Il motore partita produce eventi; il sistema di cronaca li trasforma in righe di testo a template (sez. 26.1), con ritmo variabile: momenti morti più rapidi, azioni pericolose più dettagliate.
- La cronaca racconta anche la curva: cori propri e avversari, coreografie, tensioni, interventi degli steward.

**Vista 2D (fase M9a)**
- Specifica completa in sez. 16.5. La cronaca testuale resta sempre disponibile e si può affiancare o sostituire alla vista 2D dalle impostazioni.

**Pannello della curva (azioni durante la partita)**
- Lancia coro (dalla scaletta o dalla libreria), avvia coreografia, sbandierata, battimani, silenzio di protesta, contestazione, risposta ai cori avversari, pirotecnica (rischio sanzioni e attenzione), striscione estemporaneo.
- Ogni azione consuma **energia della curva**, che si rigenera nel tempo e cala con stanchezza, freddo, risultato negativo.
- Eventi della curva: tensione con il settore ospite, lancio di oggetti, intervento degli steward, malori, crisi interna.

### 16.3 Post-partita
- Deflusso, possibili incontri o scontri (sez. 18), dichiarazioni, notizie, reazioni della società e della questura.

### 16.4 Effetto del tifo sul risultato
Effetto **reale ma contenuto** (realismo):
- **Indice di tifo (IT, 0–100)** = presenza normalizzata × w1 + media(Voce, Resistenza) dei presenti × w2 + coordinamento (Leadership e Voce del lanciacori, Ritmo dei tamburi) × w3 + bonus coreografia × w4 + modificatore meteo + modificatore momento partita + morale × w5.
- **Vantaggio campo** = base × (0,5 + IT_casa / 100) − riduzione × IT_ospiti / 100. Si traduce in un piccolo aumento dei gol attesi e del morale dei calciatori di casa. Tetto massimo configurabile (il tifo non decide da solo una partita).

### 16.5 Vista 2D e audio (fase M9a)

**Obiettivo:** la partita deve essere reattiva e avvincente da guardare, restando 2D, leggera e leggibile. Niente 3D e niente scene animate dei singoli tiri (rinviate, sez. 30). La grafica vive solo nel livello di presentazione: **non influenza mai la simulazione**, che resta deterministica.

**Stile: "tattico moderno"**
- Forme vettoriali pulite, colori dei due club, campo con strisce di taglio dell'erba, linee sottili, luci morbide e scie. Nessun asset immagine pesante: tutto disegnato in codice.
- Tema coerente con l'interfaccia (sez. 26). Il colore d'accento è quello del club del giocatore.

**Telecamera**
- Vista dall'alto. La telecamera segue il pallone con inerzia (smorzamento), con zoom dinamico: largo nel possesso, più stretto vicino all'area, stretto nelle occasioni.
- Piccole scosse e zoom rapido su gol, palo e traversa. Intensità regolabile, azzerata con "riduci animazioni".

**Giocatori e palla (reattività)**
- Ogni giocatore ha posizione di formazione, ruolo, velocità massima e accelerazione. Si muove con comportamenti di sterzata (seguire la palla, mantenere la linea, smarcarsi, pressare), con inerzia e rotazione del corpo. Mai teletrasporti: gli eventi del motore generano obiettivi, non posizioni forzate.
- Il portatore di palla e i giocatori coinvolti sono evidenziati (anello, numero visibile, nome nelle azioni importanti).
- Palla con fisica semplificata: velocità, attrito, rimbalzo sui pali e sulla traversa, altezza simulata con ombra e scala, rotazione.
- Passaggi con linea di direzione che compare un attimo; scia della palla nei tiri e nei lanci lunghi.
- Interpolazione e timestep fisso: il disegno resta fluido anche a velocità di simulazione alta o bassa.

**Ritmo delle azioni**
- Il motore partita fornisce gli eventi; il livello grafico li mette in scena con ritmo variabile: rapido nei momenti morti, rallentato leggermente (ralenti breve) sulle occasioni, tiro, parata, gol.
- Le occasioni importanti sono segnalate da una barra di pericolo ai lati dell'area e dal barometro del tifo che sale.
- Pausa, velocità regolabile e salto dei momenti morti sempre disponibili, anche col controller.

**Effetti sugli esiti** (con un feedback visivo distinto per ciascuno)
- **Gol:** lampo breve, rete che ondeggia, esplosione di particelle nei colori del club che segna, panoramica rapida sul punteggio.
- **Palo, traversa, incrocio:** vibrazione del legno, scintilla, scossa della telecamera.
- **Parata:** anello sul portiere, pallone deviato con scia.
- **Tiro fuori:** pallone che esce con il segnale del settore che reagisce.
- **Fallo, cartellino, fuorigioco, rigore:** icona e colore, pausa breve, giocatori coinvolti evidenziati.

**La curva nella vista**
- Un'area laterale o inferiore mostra i settori con tifosi stilizzati che reagiscono agli eventi: salto, bandiere, braccia alzate, silenzio dopo un gol subito. Il movimento è guidato dal barometro del tifo, dai cori attivi e dalle coreografie in corso.
- Le coreografie scelte nel piano partita si vedono come sequenze semplici nel settore.

**Prestazioni**
- 60 fps su hardware modesto (sez. 5). Livelli statici disegnati una sola volta su canvas fuori schermo, nessuna allocazione per fotogramma, numero massimo di particelle.
- **Qualità adattiva:** se il tempo di fotogramma supera la soglia per alcuni secondi, riduci in ordine particelle, luci e scie, poi la complessità dei tifosi. Impostazione manuale: alta, media, bassa.

**Audio** (Web Audio API, **generato in codice**, nessun file audio per l'MVP, così niente licenze e peso minimo)
- **Fischi dell'arbitro:** uno all'inizio e per i falli, **due alla fine del primo tempo, tre alla fine della partita**, con timbro riconoscibile.
- **Pubblico di base:** rumore filtrato con intensità legata a presenze e barometro del tifo.
- **Boato:** crescente sulle occasioni, pieno sul gol di casa; sul gol subito si abbassa e dal settore ospite arriva il boato. Un "oooh" sul palo e sulla traversa.
- **Fischi e proteste del pubblico** su decisioni contestate o silenzio di protesta.
- **Tamburi** con battito legato al ritmo dei cori e alle coreografie.
- Volume generale, effetti e ambiente regolabili, muto, riduzione automatica del volume dell'ambiente durante i fischi.
- L'audio parte solo dopo il primo gesto dell'utente (regole dei browser). **Ogni informazione importante data dal suono ha anche un segnale visivo.**
- Le modalità di test (Playwright) funzionano senza audio.

**Impostazioni** (sez. 26): qualità grafica, intensità effetti e scosse, riduci animazioni, volumi, visualizzazione cronaca testuale.

---

## 17. Trasferte

- Decisione: partecipare o no, con quanti.
- **Mezzi:** pullman, minivan, auto, treno, aereo per le distanze lunghe. Ognuno con costi, capienza, rischi (es. stazioni = incontri frequenti; autogrill = incontri casuali).
- **Biglietti:** disponibilità del settore ospiti, vincoli di tessera (sistema fittizio analogo), divieti per residenti decisi dalle autorità, prezzi.
- **Prescrizioni della questura:** percorsi obbligati, scorta, orari, divieto totale di trasferta.
- **Eventi di viaggio:** guasti, ritardi, controlli, soste, incontri con tifoserie amiche o rivali, accoglienza dei gemellati.
- Presenze in trasferta = fattore principale di reputazione nazionale.

---

## 18. Scontri e azioni illegali

### 18.1 Principio
Nessuna azione è sempre da evitare o sempre da fare. Le decisioni dipendono dalla situazione e producono esiti probabilistici con conseguenze concrete.

Esempi di riferimento (dal proprietario):
- Decidi di affrontare una tifoseria con valori molto più forti: alta probabilità di esito negativo (sconfitta, feriti, perdita di materiale, crollo del morale).
- Decidi di affrontare una tifoseria di forza pari fuori dalla stazione: puoi vincere e trovare il loro materiale, ad esempio **bombe carta** che avrebbero usato. Scegli se **buttarle** (nessun rischio) o **tenerle** (oggetto in inventario: può essere usato in futuro con più impatto, ma aumenta il rischio in caso di perquisizione o fermo).

### 18.2 Quando nasce uno scontro
- Incontri pianificati o casuali: stazioni, autogrill, corteo, prepartita, deflusso, città, agguati.
- Il gruppo (o il protagonista, ai livelli bassi) riceve una **decisione**: affrontare, evitare, ritirarsi, trattare, chiamare rinforzi (gemellati, altri gruppi della curva), tendere un'imboscata.

### 18.3 Risoluzione
- **Potenza** di una parte = N_eff × (0,40 × Fisicità + 0,25 × Coraggio + 0,20 × Coesione + 0,15 × Organizzazione) / 20 × modificatore morale × modificatore terreno × modificatore sorpresa × modificatore oggetti.
  - N_eff = numero di partecipanti^0,8 (rendimenti decrescenti).
- Probabilità di esito con curva logistica su log(Potenza_A / Potenza_B) più rumore. Esiti: vittoria netta, vittoria, pareggio, sconfitta, fuga, **intervento della polizia** (probabilità in base al luogo, alla presenza di scorta e all'attenzione corrente).
- Il protagonista ai livelli bassi fa scelte individuali (prima linea, retrovie, proteggere un compagno, scappare) che influenzano il suo Rispetto e il suo rischio personale.

### 18.4 Conseguenze
- Rispetto e reputazione (su o giù).
- Feriti: membri indisponibili per un periodo.
- Fermi, arresti, denunce, DASPO.
- Bottino: striscioni, pezze, materiale, oggetti illegali.
- Perdita del proprio materiale (fino alla pezza storica).
- Attenzione delle forze dell'ordine e dei media.
- Variazione dei rapporti tra tifoserie (nuove rivalità, vendette future).
- Reazione politica in caso di eventi gravi (sez. 22).

### 18.5 Oggetti illegali
- Inventario con statistiche: impatto nello scontro o nella curva, rischio in caso di perquisizione, attenzione generata dall'uso.
- Possono essere trovati, ottenuti tramite contatti (evento), usati, nascosti in sede, buttati.

---

## 19. Forze dell'ordine e giustizia

- **Attenzione (0–100)** per membro e per gruppo. Sale con le azioni, scende lentamente nel tempo (decadimento settimanale configurabile).
- Soglie che attivano: controlli più severi, perquisizioni in sede o a casa, pedinamenti, convocazioni in questura, misure preventive.
- **Questore:** NPC con livello di severità che cambia nel tempo.
- **DASPO:** durata (mesi o anni), con o senza obbligo di firma durante le partite. Chi ha un DASPO non entra allo stadio ma può lavorare dietro le quinte (sede, striscioni, organizzazione).
- **Processi:** durata, costo dell'avvocato (cassa legale), esiti probabilistici.
- **Informatori:** un membro con alta propensione nascosta può passare informazioni. Scoprirlo genera eventi interni pesanti.

---

## 20. Coreografie, cori, striscioni

### 20.1 Coreografie (menu ora, sistema più articolato in futuro)
- Catalogo data-driven (`/src/data/content/choreographies.json`). Tipi: cartoncini a mosaico, bandierine, telone, striscione gigante, sciarpata, bandieroni, fumogeni colorati (illegali), scenografia a più livelli.
- Ogni coreografia ha: costo, materiali, persone necessarie, giorni di preparazione, necessità di autorizzazione (società / questura), sensibilità al meteo (vento, pioggia), qualità attesa, impatto su IT e reputazione.
- Esito: riuscita, parziale, fallita (meteo, sabotaggio, confisca, pochi presenti).
- Il modello dati deve prevedere già campi per una futura personalizzazione (disegno, colori, testo).

### 20.2 Cori (libreria)
- Catalogo data-driven (`/src/data/content/chants.json`), testi originali.
- Attributi: tipo (sostegno, contro gli avversari, protesta verso la società, ricordo, storico del gruppo), difficoltà, energia richiesta, durata, effetto su IT, **conoscenza della curva** (un coro nuovo va imparato con il tempo).
- Categoria "offensivi" rappresentata solo come etichetta, senza testo, con rischio di sanzioni (sez. 3).

### 20.3 Striscioni
- Pezza del gruppo, striscioni di sezione, striscioni a messaggio (testo libero del giocatore, con filtro per volgarità e insulti).
- Messaggi che modificano rapporti (società, rivali, media, istituzioni) e possono essere vietati all'ingresso.

---

## 21. Economia

**Cassa del gruppo**
- Entrate: tesseramenti, quote, merchandising (sciarpe, felpe, adesivi, magliette: produzione, magazzino, vendita), bar della sede, feste ed eventi, raccolte straordinarie, donazioni.
- Uscite: affitto sede, materiale per coreografie e striscioni, mezzi per le trasferte, biglietti anticipati, spese legali, stampa e produzione.
- Bilancio mensile, report come FM, storico.
- Rischio: un tesoriere con bassa Onestà può sottrarre fondi (evento scoperta).

**Cassa legale**
- Fondo separato per difesa legale dei membri.

**Finanze personali del protagonista**
- Separate dalla cassa del gruppo (sez. 9.3).

---

## 22. Contesto esterno: meteo, stagioni, politica

### 22.1 Meteo e stagione
- Meteo generato per città e mese (dati climatici semplificati per area: Nord, Centro, Sud, Isole).
- Effetti (tabella in `balance/weather.json`), esempi:
  - Freddo intenso: sbandierare più difficile, Resistenza ridotta, meno presenze.
  - Pioggia: meno presenze, coreografie di carta a rischio, energia della curva ridotta.
  - Vento: rischio fallimento teloni e bandierine.
  - Caldo estremo (inizio stagione): energia ridotta, più malori.
  - Partite serali invernali e infrasettimanali: presenze ridotte.

### 22.2 Politica e istituzioni
- Misure governative dinamiche, attivate da eventi gravi a livello nazionale o da cicli politici: divieti di trasferta generalizzati, inasprimento dei DASPO, tessere obbligatorie, limiti sulla vendita dei biglietti, settori chiusi, tolleranza zero sulla pirotecnica.
- Ogni misura ha durata, ambito (nazionale, regionale, singola partita) ed effetti sui sistemi.
- Il sistema è pensato per essere ampliato in seguito con nuove dinamiche.

---

## 23. Media e reputazione

- Testate inventate (locali e nazionali), TV, social.
- Le notizie reagiscono agli eventi: coreografie riuscite, scontri, contestazioni, sanzioni, gesti di solidarietà.
- **Immagine pubblica** del gruppo: influenza la severità delle istituzioni, il rapporto con la società, il reclutamento.
- **Social del gruppo:** follower, post (scelta del tono), crisi di comunicazione.
- Comunicati ufficiali del gruppo come strumento (risposta a notizie, prese di posizione).

---

## 24. Motore eventi (data-driven)

- Eventi in JSON (`/src/data/events/*.json`) con: id, condizioni (data, ruolo del protagonista, stato del gruppo, rapporti, meteo, misure politiche…), peso di probabilità, testo (chiave i18n), **scelte**, ed effetti per ogni scelta (anche probabilistici e ritardati).
- Ogni scelta mostra, dove ha senso, un'indicazione del rischio (come FM, senza numeri esatti: basso / medio / alto).
- Effetti possibili: modifica di attributi, statistiche, relazioni, inventario, finanze, attenzione; avvio di altri eventi a catena; creazione di notizie.
- Validazione con zod all'avvio e test che verificano che tutte le chiavi i18n esistano.

---

## 25. Generazione del mondo

- **Tre serie** professionistiche (20 / 20 / 60 squadre, la terza divisa in tre gironi da 20), con promozioni e retrocessioni. Coppa nazionale.
- Club con nomi alterati e colori reali, città reali (sez. 4). Dataset in `/src/data/world/clubs.json`.
- Calciatori e staff generati (nomi italiani e stranieri plausibili, dataset nomi in `/src/data/names/`).
- Per ogni club: curva con 2–6 gruppi (storici con nomi alterati da `/src/data/world/groups.json`, gli altri generati), membri generati con attributi coerenti con la storia del gruppo.
- Rapporti iniziali tra tifoserie da `/src/data/world/rivalries.json`.
- Nuova partita: scelta della squadra, nome e aspetto base del protagonista, età, lavoro/studio, quartiere, orientamento politico. Seed visibile e reimpostabile.

---

## 26. Interfaccia (stile FM)

**Layout**
- Barra laterale di navigazione, barra superiore con data, cassa, pulsante **Continua** sempre visibile.
- Tabelle dense, ordinabili e filtrabili; schede profilo con attributi a griglia colorata (1–20); grafici semplici per storico e bilanci.

**Schermate principali**
1. Home / riepilogo.
2. Inbox (messaggi, notizie, decisioni).
3. Profilo del protagonista (attributi, carriera, vita privata, stato giudiziario).
4. Gruppo (identità, statistiche, direttivo, sezioni).
5. Membri (elenco e profilo singolo, relazioni, fazioni).
6. Ruoli e organigramma.
7. Calendario e partite.
8. Piano partita (coreografie, cori, striscioni, assegnazioni).
9. Vista partita 2D con pannello della curva.
10. Trasferte.
11. Curva (gruppi e rapporti).
12. Tifoserie e rapporti (gemellaggi / rivalità).
13. Società.
14. Questura e giustizia (attenzione, DASPO, processi).
15. Economia (cassa, merchandising, bilanci).
16. Sede e inventario.
17. Media e social.
18. Classifiche e risultati dei campionati.
19. Impostazioni (lingua, dimensione testo, velocità partita, interruzioni del Continua, controlli).
20. Salvataggi.

**Input**
- Controller: ogni elemento interattivo raggiungibile con il focus, anello di focus ben visibile, dorsali per cambiare tab, tasto dedicato per "Continua", tasto indietro coerente.
- Touch: target minimi 44px, nessuna interazione che richieda l'hover.
- Tastiera: scorciatoie principali (Continua, inbox, indietro).

**Stile grafico**
- **MVP:** interfaccia essenziale. Componenti standard, font di sistema, tema scuro, un colore d'accento preso dai colori del club scelto. Niente illustrazioni, icone personalizzate o animazioni decorative. Restano obbligatori leggibilità e usabilità con controller, touch e tastiera.
- **Dopo l'MVP (fase M9a):** rifinitura visiva (sez. 26.2), vista partita 2D e audio (sez. 16.5).

### 26.2 Interfaccia: feedback e transizioni (fase M9a)

Obiettivo: l'interfaccia deve dare la stessa sensazione di risposta immediata di FM, senza peso grafico.

- **Transizioni** brevi (150–250 ms) tra schermate e schede: dissolvenza e piccolo spostamento. Nessuna animazione che blocchi l'input. Rispettare "riduci animazioni" e `prefers-reduced-motion`.
- **Feedback sulle variazioni:** ogni numero che cambia mostra la differenza con freccia e colore (verde, rosso, neutro), evidenziazione breve della cella, conteggio animato per cassa, rispetto, attenzione, coesione.
- **Tabelle in stile FM:** intestazioni fisse, ordinamento e filtri con risposta immediata, righe evidenziate al passaggio e al focus, colori per fasce di valore (attributi 1–20), indicatori di tendenza.
- **Notifiche:** badge e contatori su inbox e sezioni, avvisi non bloccanti per eventi, avvisi evidenti per decisioni con scadenza.
- **Pulsante Continua:** stato chiaro (pronto, in attesa di decisione, giorno di partita), anteprima di cosa lo interrompe.
- **Stati vuoti, caricamento e errori** con messaggi chiari.
- **Controller, touch e tastiera:** il focus ha sempre un'animazione leggibile; i target restano da almeno 44px.
- **Peso:** nessuna libreria di animazione pesante; CSS e canvas, controllo del costo per fotogramma nelle schermate dense.

### 26.1 Testi (priorità dell'MVP)

Nell'MVP il gioco si regge sui testi: eventi, compiti, cronaca, notizie, messaggi. Devono essere curati quanto i sistemi.

**Tono e lingua**
- Realistico e serio, come FM (sez. 1). Italiano naturale e asciutto, con il lessico della curva usato con naturalezza (direttivo, pezza, lanciacori, diffidato, trasferta, settore ospiti, corteo).
- Niente toni da fumetto, niente frasi fatte ripetute, niente spiegazioni didascaliche del mondo ultras: il giocatore lo conosce.
- I personaggi parlano in modo diverso in base a età, ruolo e carattere (un vecchio del direttivo non scrive come un ragazzo appena tesserato).
- Limiti di contenuto delle sez. 3 e 4 sempre validi.

**Struttura tecnica**
- Testi a template con variabili (`{member}`, `{club}`, `{rival}`, `{minute}`…), con gestione di genere e numero.
- Più varianti per ogni situazione, scelte con l'RNG del motore e con memoria delle ultime usate per evitare ripetizioni ravvicinate.
- Ogni testo ha una chiave i18n. Nell'MVP si scrive prima tutto in italiano; la traduzione inglese arriva in fase M6.

**Volumi minimi per l'MVP** (in italiano)
| Tipo | Quantità |
|---|---|
| Eventi con scelte | 150 |
| Compiti dei livelli 0–3 | 40 |
| Righe di cronaca (varianti) | 400 |
| Modelli di notizia | 80 |
| Cori | 40 |
| Coreografie | 12 |
| Descrizioni dei ruoli | 36 |
| Messaggi di inbox ricorrenti | 60 |

---

## 27. Modello dati (bozza)

Interfacce indicative in TypeScript, da rifinire in sviluppo:

```ts
type ID = string;
type Attr = number; // 1–20

interface World { seed: number; rngState: unknown; date: string; season: number;
  leagues: League[]; clubs: Record<ID, Club>; fanbases: Record<ID, Fanbase>;
  groups: Record<ID, Group>; members: Record<ID, Member>; protagonistId: ID;
  rivalries: Record<string, Rivalry>; politics: PoliticalMeasure[]; news: NewsItem[]; }

interface Club { id: ID; name: string; city: string; colors: [string, string];
  leagueId: ID; strength: number; president: Npc; coach: Npc; footballers: ID[];
  relationWithGroups: Record<ID, number>; sanctions: Sanction[]; }

interface Fanbase { clubId: ID; groupIds: ID[]; hegemonGroupId: ID | null;
  aggregate: { numbers: number; clashPower: number; organization: number; reputation: number }; }

interface Group { id: ID; name: string; founded: number; colors: [string, string];
  motto: string; sector: string; historicBanner: Banner; memberIds: ID[];
  roles: Record<RoleId, ID[]>; boardIds: ID[]; sections: Section[];
  stats: { respect: number; reputation: number; publicImage: number; cohesion: number; heat: number };
  ideology: Ideology;
  treasury: number; legalFund: number; hq: Headquarters | null; inventory: Item[]; }

interface Member { id: ID; name: string; age: number; residence: string;
  attributes: Record<AttributeKey, Attr>; hidden: Record<HiddenKey, Attr>;
  status: { respect: number; morale: number; availability: number; heat: number;
    daspo: Daspo | null; injuryUntil: string | null };
  groupId: ID | null; roles: RoleId[]; yearsInGroup: number;
  attendance: { home: number; away: number; career: number };
  relations: Record<ID, number>; factionId: ID | null; ideology: Ideology; }

interface Ideology { axis: 'far_left' | 'left' | 'apolitical' | 'right' | 'far_right'; intensity: number; } // intensity 0–100

interface Protagonist extends Member { job: Job | null; personalMoney: number;
  personalLife: PersonalLife; legalRecord: LegalCase[]; goals: Goal[]; }

interface Rivalry { a: ID; b: ID; type: 'twinned' | 'friendly' | 'neutral' | 'rival' | 'hatred'; value: number; history: string[]; }

interface MatchdayPlan { matchId: ID; choreographyId: ID | null; chantSetlist: ID[];
  banners: ID[]; assignments: Record<string, ID[]>; protest: ProtestType | null; travel: TripPlan | null; }

interface Item { id: ID; type: string; illegal: boolean; impact: number; searchRisk: number; heatOnUse: number; }

interface GameEvent { id: string; conditions: Condition[]; weight: number; textKey: string;
  choices: { textKey: string; riskHint?: 'low' | 'medium' | 'high'; effects: Effect[] }[]; }
```

---

## 28. Fasi di sviluppo e modelli

### 28.1 Priorità e controllo dei costi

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

### 28.2 Fasi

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

### 28.3 Come si avvia e si svolge una fase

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

### 28.4 Stato delle fasi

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

### 28.5 Subagent

Definiti in `.claude/agents/`. Gli alias `opus` e `sonnet` puntano sempre all'ultima versione di ciascuna famiglia.

| Subagent | Modello | Uso |
|---|---|---|
| `ultras-dev-opus` | Opus | Solo parti strutturali: architettura, modello dati, motori, formule |
| `ultras-dev-sonnet` | Sonnet | Implementazione di tutto il resto, seguendo la struttura esistente |
| `ultras-content` | Sonnet | Testi e contenuti JSON, traduzioni (sez. 26.1) |
| `ultras-reviewer` | Sonnet | Revisione a fine fase, sola lettura |


---

## 29. Qualità e test

- Test unitari su ogni sistema di simulazione (formule, esiti, casi limite).
- Test di determinismo: due simulazioni con lo stesso seed e gli stessi comandi producono lo stesso stato dopo N stagioni.
- Test di lunga durata: simulare 20 stagioni senza errori, senza crescite di memoria anomale e con statistiche plausibili (es. nessun gruppo con 10.000 membri).
- Validazione di tutti i JSON di contenuto all'avvio e in CI.
- Smoke test Playwright: nuova partita, avanzamento di un mese, una partita giocata, salvataggio e caricamento.

---

## 30. Punti aperti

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
