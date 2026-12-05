# LinkStory — LinkedIn PuzzleGames History

Web App leggera, responsive e accessibile tramite link da qualsiasi dispositivo (Windows, macOS incluso Mac Intel 2015, Linux e smartphone) per gestire le classifiche giornaliere dei **Puzzle Games di LinkedIn** tra gruppi privati di amici, con punteggi ponderati, filtri parziali, permessi temporanei via chat, reazioni/commenti e chat testuale.

---

## Funzionalità Principali

* **Auth Gate, Tema `Light`/`Dark` (`☀️`/`🌙`) & Lingua `IT`/`EN` (`🇮🇹`/`🇺🇸`):** schermata iniziale riservata (**Accedi** / **Registrati**) con validazione rigorosa di username/password, pop-up esplicativo **`Come funziona LinkStory?`** e selettori rapidi sincronizzati per **Tema Scuro/Chiaro** e **Lingua Italiano/Inglese US** coerenti tra Login e Home.
* **Privacy Totale dei Gruppi:** nessuno può vedere gruppi di cui non fa parte — **nemmeno l'Admin di sistema** vede i gruppi, le classifiche o le chat degli utenti.
* **Ruolo Amministratore del Gruppo, Casella Posta Inviti & Gestione Membri:**
  * Qualsiasi utente registrato può creare un gruppo diventandone **Amministratore del gruppo**.
  * **Nessuna aggiunta diretta forzata:** quando si invitano altri utenti tramite username (sia in creazione gruppo che in seguito), gli invitati ricevono una richiesta pendente nella **casella della posta** (icona posta in alto di fianco a `Nome Cognome`) che possono **Accettare** o **Rifiutare**.
  * Gli amministratori del gruppo possono **rinominare il gruppo**, **nominare altri membri come co-amministratori**, inviare o annullare inviti, **rimuovere partecipanti** e aggiornare direttamente i punteggi giornalieri (senza mai vedere il pulsante di richiesta modifica punteggi riservato ai soli membri non-amministratori).
* **Permesso Temporaneo Modifica Punteggi via Chat:**
  * I membri non-amministratori del gruppo possono inviare con un clic una **richiesta nella chat del gruppo**.
  * Quando l'amministratore del gruppo la approva in chat, il membro ottiene per **15 minuti** (o fino a revoca) il permesso temporaneo di aggiornare i punteggi, mentre ogni altra azione riservata (rimozione/aggiunta membri, approvazione richieste, creazione giochi/utenti globali) rimane rigorosamente bloccata lato UI e server/DB.
* **Ruolo `Admin` di Sistema & Meccanismo Stagioni:** vede esclusivamente i pulsanti **`+ Aggiungi Gioco`**, **`+ Aggiungi Utente`** e **`Termina Stagione`** (con conferma di sicurezza). La tendina accanto al nome permette a tutti di consultare in sola lettura le stagioni concluse (col vincitore celebrato nel banner) o tornare alla stagione attuale (`Stagione X (attuale)`).
* **Punteggi sul Podio (1° / 2° / 3°), Bonus `+3 pt` En Plein, Parimerito Denso, Banner Leader & Filtri Parziali:**
  * Scala **`3 / 2 / 1 pt`** (altri `0 pt`): **SumBreak**, **Wend**
  * Scala **`6 / 4 / 2 pt`** (altri `0 pt`): **Queens**, **Patches**, **Zip**
  * **Bonus En Plein (`+3 pt`):** chi arriva **1° in tutti i giochi** nello stesso giorno ottiene automaticamente **+3 punti bonus** nella Classifica Generale.
  * Bottoni rapidi **`Primo posto`**, **`Secondo posto`**, **`Terzo posto`** e pannello **`Assegna con parimerito`** con regola del parimerito denso (tutti quelli a parimerito valgono una posizione: possono esserci più primi, più secondi e più terzi nello stesso giorno).
  * **Banner di congratulazioni a scorrimento (effetto Pac-Man)** sopra il podio con frasi simpatiche dinamiche rivolte al leader attuale o al vincitore della stagione archiviata.
  * Somma automatica nella **Classifica Generale** con filtri toggle persistenti durante la sessione e pulsante **`Seleziona tutto`**.
* **Mobile Swipe & Chat di Gruppo con Avvisi del Creatore:** su smartphone si scorre tra **Classifica**, **Giochi** e **Gruppi & Chat** con swipe orizzontale (mantenendo la sezione attiva al refresh). La chat mostra **`@username`**, avvisi automatici e avvisi scritti dal **creatore del gruppo** raggruppati in **`Nascondi avvisi`** / **`Mostra avvisi`**, modifica messaggi entro **15 minuti** ed eliminazione con conferma per gli admin del gruppo.

---

## Palette & Asset Importati

* **Palette Pastello** estratta da `COLORS.jpg` (*LinkedIn Queens*): `#9CBCF8` (azzurrino), `#BCDCA4` (verde pastello), `#E8F094` (giallino tenue), `#F4CC98` (pesca), `#B4A4DC` (lilla), `#D4A0BC` (rosa cipria), `#EC8064` (corallo morbido), `#F9FAFC` (sfondo).
* **Icone Giochi** in `public/assets/games/`: `sumbreak.jpg`, `wend.png`, `queens.jpg`, `patches.jpg`, `zip.png`.

---

## Architettura Dual-Mode (Repository Pattern)

1. **Modalità Locale (sviluppo e test immediato):** quando `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` sono vuote, usa automaticamente il server Express locale (`server/index.ts`) con persistenza atomica su `data/linkstory-db.json`.
2. **Modalità Produzione Online (Supabase PostgreSQL + Realtime):** impostando `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` dopo aver eseguito `supabase/schema.sql`, usa `SupabaseRepository` con RLS, RPC autenticate e Realtime.

---

## Comandi Rapidi

```bash
# Installa le dipendenze
npm install

# Avvia subito l'app in locale (Frontend + Backend persistente)
npm run dev

# Esegui la suite di test automatici
npm test

# Verifica TypeScript e build di produzione
npm run build
```

---

## Documentazione

* [Guida Amministratore di Sistema (`docs/Guida_Admin.md`)](docs/Guida_Admin.md)
* [Guida Utente per gli amici (`docs/Guida_Utente.md`)](docs/Guida_Utente.md)
