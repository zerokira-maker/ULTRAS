# ULTRAS — Regole e mappa del progetto

> Questo file si carica da solo in ogni sessione: resta corto (al massimo 16 KB) e contiene solo ciò che vale **oggi**.
> ULTRAS è un gestionale di carriera sul tifo organizzato, profondo come Football Manager, in italiano e inglese, che gira nel browser ed è già online.

## Dove sta cosa

| File | Cosa contiene | Quando si legge |
|---|---|---|
| `CLAUDE.md` | Regole, comandi, mappa del codice | Sempre |
| `HANDOFF.md` | Cosa è online, cosa è aperto, note tecniche per sistema | La sez. 1 sempre; delle altre solo il sistema che si tocca |
| `docs/DESIGN.md` | Come deve essere il gioco, sezioni 1–31 | Solo le sezioni che servono |
| `HANDOFF-STORICO.md` | Lavori chiusi, misure, scelte vecchie | **Solo in caso di estrema necessità** |

**`HANDOFF-STORICO.md` non si apre** a inizio sessione, per un piano o «per sicurezza», e non si passa ai subagent. Si usa solo se un'informazione indispensabile manca dagli altri tre file e dal codice. Anche allora si cerca una parola e si leggono le righe trovate, mai il file intero (oltre 400 KB); l'informazione, se serve ancora, si riporta in `HANDOFF.md`.

**«sez. N» significa sempre `docs/DESIGN.md`.** Commenti del codice, subagent e comandi dicono «sez. N» o «sez. N di CLAUDE.md» perché prima stava tutto qui. I numeri non cambiano mai: centinaia di commenti li citano. Fanno eccezione tre numeri, che ora sono in questo file: **sez. 0** = «Regole», **sez. 28.1** = «Consumi», **sez. 28.3** = «Come si lavora»; lo stato delle fasi (**sez. 28.4**) è in `HANDOFF.md`, sez. 1.

Se due file si contraddicono vale, in ordine: l'ultimo messaggio di David, questo file, `HANDOFF.md`, `docs/DESIGN.md`. Poi si corregge quello sbagliato.

---

## Regole

**Lavoro con David**
- Sviluppiamo in due: David (proprietario) e Claude Code. Si risponde in italiano, breve, dicendo cosa è verificato e cosa no.
- **Una cosa alla volta.** Prima di modificare codice esistente: piano breve, poi si aspetta il suo sì. Il codice nuovo dentro un piano approvato si scrive direttamente. Se il piano cambia in corso d'opera, si chiede.
- **Commit solo se richiesto. Push solo se richiesto:** un push su `main` pubblica il gioco. Messaggi di commit in inglese, titolo breve più corpo.
- Un permesso dato per un lavoro («non fermarti», «pubblica») vale solo per quel lavoro.
- **Solo Opus**, sessione e subagent. `ultras-dev-sonnet` non si usa. Nelle deleghe non si passa il parametro `model`.
- Si chiudono solo i processi che si sono avviati.

**Codice**
- Codice, nomi, commenti e commit **in inglese**.
- **Simulazione deterministica:** stesso seme e stesse scelte, stesso risultato. Mai `Math.random()` in `src/sim` e `src/core`. I sorteggi nuovi usano `lot` (`core/lots.ts`), così l'RNG del motore non si sposta.
- **Numeri** di gioco solo in `src/data/balance/*.json`, di scena e interfaccia in `src/data/presentation/*.json`, con schema zod.
- **Contenuti** in JSON validati da zod: aggiungerne non deve richiedere codice. Ai file di contenuto si aggiunge, non si riscrive.
- **Testi** solo da chiavi i18n, in italiano **e** inglese.
- Nomi: `protagonist` (chi gioca), `footballer` (calciatore), `member` (persona di un gruppo). Mai `player` da solo.
- La simulazione non conosce la UI: la UI riceve viste e invia comandi al worker. Una schermata che vuole più dati chiede una vista sua, non uno snapshot più grande.
- **Formato dei salvataggi 19: non si cambia.** Non esistono migrazioni: una partita di un altro formato viene rifiutata, e chi gioca online la perderebbe. Si aggiungono solo campi facoltativi, con un valore neutro se mancano.
- Il file principale della build deve restare sotto 4.096 KB (limite della PWA).

**Contenuti e diritti** (per intero: sez. 3 e 4)
- Nessuna persona, marchio, logo, partito, simbolo o slogan reale. Club e gruppi con nomi alterati, in `src/data/world/`.
- I cori offensivi sono solo un'etichetta, mai un testo. Nessuna informazione vera su come procurarsi, costruire o usare oggetti illegali.
- Testi e cori originali. Orientamento politico simmetrico: nessun lato avvantaggiato.

**Interfaccia**
- Ogni schermata si usa tutta con mouse, tastiera, touch e **controller**, a partire da 1280×720. Smartphone esclusi.
- Misure in `rem`, mai in `px`. Niente librerie di grafica o animazione, niente file audio o immagine.

---

## Come si lavora

1. **Piano.** Si leggono solo le sezioni che servono e il codice. Il piano dice: cosa si riusa, cosa è nuovo, file, testi con le quantità, test, rischi, scelte che spettano a David con una proposta. Poi **si aspetta**.
2. **Sviluppo.** Con più subagent, perimetri chiusi e file disgiunti; uno solo alla volta scrive in `it.json` ed `en.json`. I rapporti dei subagent vanno verificati. Durante il lavoro: `typecheck` e, se serve, il singolo file di test.
3. **Revisione**, poi correzioni.
4. **Controlli di fine blocco, una volta sola:** typecheck, lint, test veloci, test lenti dei sistemi toccati, build, Playwright su `smoke.spec.ts` e sulle schermate cambiate, salvataggi di `prove.local/`. Se qualcosa è rosso si corregge tutto insieme e si rilancia **solo il rosso**.
5. **Giro completo** (tutta Vitest, tutto Playwright, salvataggi) a fine fase o ogni 2–3 blocchi. Una suite alla volta: il PC ha 2 core fisici e due insieme danno falsi «tempo scaduto».
6. **Misure prima e dopo** solo se cambia l'equilibrio, su copie del codice, con gli stessi semi. Al massimo due giri di numeri.
7. **Chiusura.** Riepilogo breve (fatto, non provato, aperto) e documenti aggiornati. Poi **ci si ferma**.

Le fasi con un comando (`/fase-m9b`) partono col comando; tutto il resto parte da un messaggio di David.

**Consumi:** non stampare file interi né output lunghi; deleghe precise; suggerire `/compact` fra un blocco e l'altro e `/clear` fra una fase e l'altra.

**Documenti**
- Ogni informazione sta **in un posto solo**. «Cosa è online» e «cosa è aperto» stanno solo in `HANDOFF.md`, sez. 1 e 2.
- `HANDOFF.md` non supera **40 KB**. Chiuso un blocco: le regole ancora utili vanno nelle note del loro sistema (sez. 5), il racconto e le misure in fondo a `HANDOFF-STORICO.md`.
- Una regola superata si cancella, non si affianca a quella nuova.

---

## Comandi

```powershell
npm run dev          # server di sviluppo, porta 5173
npm run typecheck    # TypeScript 7, circa 5 s. Mai `npx tsc`
npx eslint . --ignore-pattern prove.local
npm run test:fast -- --maxWorkers=2    # circa 5 min
npm run test:slow    # 12 file che simulano stagioni intere (elenco SLOW_TESTS in vite.config.ts)
npx vitest run tests/<file>.test.ts    # un file solo, durante il lavoro
npx vitest run       # tutta Vitest, da sola
npm run build        # typecheck e vite build
npx playwright test e2e/smoke.spec.ts  # circa 1 min
npx playwright test  # tutto Playwright, da solo
```

Trabocchetti di test, build e Windows: `HANDOFF.md`, sez. 4.

**Inizio sessione:** `git status` e `git log --oneline -5`, poi `HANDOFF.md` sez. 1 e 2.

---

## Mappa del codice

Vite, React 18, Zustand, CSS Modules, TypeScript strict; simulazione in un Web Worker (Comlink); Dexie; zod; i18next; PWA; Vitest; Playwright. Node 22 o più.

```
src/core       motore: tempo, ordine dei sistemi (systemOrder.ts), comandi, RNG, snapshot, stato (world.ts)
src/sim        un sistema per cartella
  football       campionati, calendario, motore partita, cronaca
  support        giorno di partita: piano, cori, coreografie, pannello della curva
  career         protagonista: ruoli, candidature, voti, compiti, lavoro, vita privata
  members        persone: attributi, crescita, rapporti
  group          gruppo: coesione, fazioni, reclutamento, sede, materiale, Onore, solidarietà
  curva          gruppi della nostra curva e delle altre, egemonia
  rivals         rapporti fra tifoserie, gemellaggi, tregue, chiamate dei gemellati
  banners        pezze rubate, bruciate, gruppi che finiscono e rinascono
  clashes        scontri
  trips          trasferte
  law            questura, DASPO, processi, diffidati, informatori
  club           società, allenatore, richieste, contestazioni
  media          notizie, social, comunicati
  economy        casse, conti, merce, raccolte, soldi personali, affari in curva
  politics       misure del governo
  movement       campagne nazionali contro il calcio moderno
  ideology       orientamento politico
  weather        meteo
  goals          obiettivi personali e del gruppo
  events         motore degli eventi
  ventures       Imprese: le cinque storie lunghe
src/data       balance (numeri), presentation (scena e interfaccia), schemas (zod), events, tasks, goals, ventures, content, world, names
src/i18n       it.json, en.json, ventures/, glossary.md, articles.ts, dates.ts
src/render     partita 2D, vista tiro, audio
src/ui         schermate, componenti, guide (riquadri), art (stemmi, icone, volti), input, shell
src/save       salvataggi
src/worker     ponte fra simulazione e UI
tests, e2e     Vitest, Playwright
prove.local    fuori da git: salvataggi di prova, strumenti di misura, copie del codice
```

**Un sistema nuovo** tocca: `core/world.ts` (stato facoltativo), `core/systemOrder.ts`, `core/commands.ts`, `data/loader.ts` e il suo schema, `worker/simService.ts`. **Una schermata nuova:** `ui/uiStore.ts`, `ui/shell/Shell.tsx`, `ui/art/iconMap.ts` e i testi `guide.*`. Un buon modello recente è `src/sim/movement`.
