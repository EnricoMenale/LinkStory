# Guida Amministratore di Sistema — LinkStory

> **Documento riservato esclusivamente all'Amministratore di sistema.** Non condividere questa guida con i giocatori (per gli amici usa esclusivamente `docs/Guida_Utente.md`).

---

## 1. Credenziali e Ruolo dell'Account `Admin`

All'inizializzazione del sistema viene creato automaticamente l'account Amministratore di sistema:

* **Username:** `Admin`
* **Password:** `689951`

### Regole di Privacy e Visibilità
* **Privacy totale sui gruppi:** l'account `Admin` **NON vede e NON può accedere** a nessun gruppo creato dagli utenti, né alle loro classifiche, podi o chat.
* **Esclusione dalle classifiche:** l'account `Admin` non partecipa ai gruppi e non compare mai nei punteggi.
* **Pulsanti esclusivi `Admin`:** i pulsanti **`+ Aggiungi Gioco`**, **`+ Aggiungi Utente`** e **`Termina Stagione`** sono visibili **esclusivamente** effettuando il login come `Admin` (sono completamente nascosti a tutti gli altri utenti e protetti anche lato server/database).
* **Chi aggiorna i punteggi nei gruppi?** Poiché l'`Admin` di sistema non vede i gruppi, ogni gruppo è gestito in autonomia dai propri **Amministratori del gruppo** (il creatore più eventuali altri membri da lui nominati), i quali possono rinominare il gruppo, aggiornare direttamente i punteggi giornalieri oppure approvare in chat una richiesta temporanea (15 minuti) inviata da un membro non-amministratore.

---

## 2. Funzioni Esclusive dell'Admin di Sistema

Effettuando l'accesso con `Admin` / `689951` si apre il **Pannello Amministratore di Sistema**, da cui puoi gestire il catalogo globale dei giochi e la creazione manuale di account utente.

### A. Catalogo Giochi Predefiniti e Scala Punti Podio
Al primo avvio sono già attivi per tutti i gruppi questi 5 giochi (0 pt dal 4° posto in giù, con regola automatica del parimerito):

| Gioco | 1° posto | 2° posto | 3° posto | Dal 4° in giù |
| :--- | :---: | :---: | :---: | :---: |
| **SumBreak** | **3 pt** | **2 pt** | **1 pt** | 0 pt |
| **Wend** | **3 pt** | **2 pt** | **1 pt** | 0 pt |
| **Queens** | **6 pt** | **4 pt** | **2 pt** | 0 pt |
| **Patches** | **6 pt** | **4 pt** | **2 pt** | 0 pt |
| **Zip** | **6 pt** | **4 pt** | **2 pt** | 0 pt |

### B. Aggiungere un nuovo gioco globale (`+ Aggiungi Gioco`)
1. Accedi come `Admin` e clicca **`+ Aggiungi Gioco`**.
2. Compila:
   * **Nome del gioco** (es. *Tango*, *Pinpoint*, *Crossclimb*).
   * **Scala punti podio (1° / 2° / 3° posto)**: seleziona **`3 / 2 / 1 pt`**, **`6 / 4 / 2 pt`** oppure **`Personalizzato`** (moltiplicatore intero `X` → `3X / 2X / 1X pt`).
   * **Icona del gioco**: carica un'immagine dal tuo dispositivo (viene ritagliata e salvata in modo persistente).
   * **Colore pastello**: scegli una tinta dalla palette *Queens*.
3. Clicca **`Salva gioco`**: il nuovo gioco diventa subito disponibile per tutti i gruppi nella sidebar sinistra, nella Classifica Generale e nei filtri toggle.

### C. Creare manualmente un utente (`+ Aggiungi Utente`)
1. Clicca **`+ Aggiungi Utente`**.
2. Inserisci **Nome**, **Cognome**, **Username** (inizia con lettera, almeno 3 lettere, nessuno spazio, univoco) e **Password** (minimo 6 caratteri).
3. Clicca **`Crea utente`**. L'utente potrà accedere con quelle credenziali e ricevere inviti ai gruppi nella propria casella della posta tramite il suo username.

### D. Gestione delle Stagioni (`Termina Stagione`)
1. Il sistema parte dalla **Stagione 1**.
2. Quando desideri chiudere la stagione corrente e far ripartire la competizione, accedi come `Admin` (`689951`) e clicca **`Termina Stagione`** (in alto o nel Pannello Amministratore), poi conferma nella finestra `"Sei sicuro di voler terminare la Stagione...?"`.
3. Tutti i punteggi e i bonus della stagione appena conclusa restano archiviati in sola lettura nella tendina **Stagioni** accanto al nome di ogni utente (col vincitore celebrato nel banner), mentre per tutti i gruppi inizia subito la stagione successiva (`Stagione 2 (attuale)`, ecc.) da `0 pt`.

---

## 3. Come Pubblicare LinkStory Online Gratuitamente (Guida Passo-Passo)

Per ottenere un **link pubblico permanente e gratuito** (con sincronizzazione in tempo reale tra PC, Mac e smartphone) ti bastano due servizi gratuiti: **Supabase** (database) e **Vercel** oppure **Netlify** (hosting web).

### Fase 1 — Crea o aggiorna il database gratuito su Supabase (5 minuti)
1. Vai su [https://supabase.com](https://supabase.com), accedi e crea un progetto gratuito (**New Project**).
2. Nel menu laterale sinistro apri **SQL Editor** e clicca **+ New query**.
3. Apri il file `supabase/schema.sql` presente in questo progetto, copia **tutto il contenuto** e incollalo nell'editor SQL di Supabase.
4. Clicca **Run** (in basso a destra) fino a visualizzare `Success. No rows returned`.
   * Lo script configura tabelle, chiavi esterne, sicurezza RLS, funzioni RPC per gruppi/permessi temporanei, Realtime, account `Admin` e i 5 giochi iniziali.
5. Vai su **Project Settings** -> **API** e copia:
   * **Project URL** (es. `https://xxxx.supabase.co`)
   * **anon / public key**

### Fase 2 — Pubblica il sito gratuitamente su Vercel o Netlify (3 minuti)

#### Opzione A — Vercel (consigliata)
1. Carica la cartella `LinkStory` su un repository **GitHub** (anche privato).
2. Su [https://vercel.com](https://vercel.com) clicca **Add New -> Project** e importa il repository `LinkStory`.
3. In **Environment Variables** aggiungi:
   * `VITE_SUPABASE_URL` = *(il tuo Project URL)*
   * `VITE_SUPABASE_ANON_KEY` = *(la tua anon public key)*
4. Clicca **Deploy** per ottenere il link definitivo da condividere agli amici insieme a `docs/Guida_Utente.md`.

#### Opzione B — Netlify
1. Su [https://app.netlify.com](https://app.netlify.com) clicca **Add new site -> Import an existing project** e seleziona `LinkStory` (configurato automaticamente tramite `netlify.toml`).
2. In **Environment variables** aggiungi `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. Clicca **Deploy site**.

---

## 4. Avvio e Test in Locale

Per eseguire LinkStory in locale senza configurare Supabase:

```bash
npm install
npm run dev
```

Apri `http://localhost:5173`. Tutti i dati locali vengono salvati automaticamente su disco in `data/linkstory-db.json`.
