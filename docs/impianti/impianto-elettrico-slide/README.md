# L'impianto elettrico dell'aeromobile

Slide interattive per la LIM — Evangelista Giacomo, ITIS «E. Majorana» di Cassino.

28 slide su generazione, conversione, distribuzione, protezione ed emergenza dell'impianto elettrico di bordo (capitolo ATA 24), con interattivi, esercizi svolti e un quiz finale.

## Come si apre

**In locale.** Fare doppio clic su `index.html`. Funziona senza internet: font, formule (KaTeX) e codice sono tutti nella cartella `assets/`. Si consigliano Chrome o Edge aggiornati.

**Su GitHub Pages.**

1. Caricare l'intera cartella nel repository del corso, lasciando invariata la struttura (anche il file `.nojekyll`).
2. In *Settings → Pages* pubblicare il ramo che la contiene.
3. La presentazione sarà raggiungibile all'indirizzo `https://<utente>.github.io/<repository>/impianto-elettrico-slide/`.

Il numero di slide compare nell'indirizzo (`#/12`): si può condividere un collegamento a una slide precisa.

## Comandi

| Azione | LIM / mouse | Tastiera o telecomando |
|---|---|---|
| Avanti, anche passo per passo | pulsante blu in basso a destra, oppure scorrimento del dito verso sinistra | → ↓ barra spaziatrice PagGiù |
| Indietro | pulsante ‹ | ← ↑ PagSu |
| Indice di tutte le slide | pulsante con i quadratini | I |
| Penna per scrivere sulla slide | pulsante con la matita | P (Esc per chiudere) |
| Tema chiaro (aula illuminata) o scuro | pulsante con il cerchio | T |
| Schermo intero | pulsante con gli angoli | F |
| Schermo nero | — | B |

Il numerino arancione sul pulsante Avanti indica quanti passi mancano nella slide corrente prima di passare alla successiva. I disegni fatti con la penna restano legati alla slide su cui sono stati fatti finché la pagina resta aperta.

## Interattivi

- Mappa delle utenze sul velivolo (punti da toccare)
- Schema a blocchi con generazione primaria in CA o in CC
- Calcolatore della massa dei cavi al variare della tensione
- Effetto della frequenza su nucleo del trasformatore, effetto pelle e giri del generatore
- Fasori e forme d'onda del sistema trifase, con tensione concatenata e potenza istantanea
- CSD e IDG: frequenza a giri del motore variabili
- Le quattro fasi di un TRU
- Autonomia della batteria con distacco dei carichi
- Simulatore delle avarie di un bimotore di linea ispirato all'A320 (scenari: volo normale, avaria di un generatore, APU, emergenza con RAT, alimentazione a terra, solo batterie)
- Curva tempo-corrente di un interruttore automatico, con prova d'intervento
- Caduta di tensione nei cavi con i limiti della FAA AC 43.13-1B
- Estrazione della RAT
- Quiz di verifica con 9 domande

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: si ottiene una slide per pagina con tutti i passi visibili. Gli interattivi compaiono nello stato iniziale.

## Struttura

```
impianto-elettrico-slide/
├── index.html              tutte le slide
├── .nojekyll               per GitHub Pages
├── README.md
└── assets/
    ├── css/slides.css      aspetto, temi chiaro e scuro
    ├── js/deck.js          navigazione, penna, indice, tema
    ├── js/interattivi.js   calcolatori, simulatore, quiz
    ├── fonts/              Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/       KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

Per modificare un testo basta aprire `index.html` con un editor: ogni slide è una `<section class="slide">` con il titolo nell'attributo `data-title`. Le formule si scrivono in LaTeX tra `\(` e `\)` oppure tra `\[` e `\]`.

## Fonti dei dati

- Ripartizione dei carichi e tensioni ammesse: *Manuale di aerotecnica, strutture ed impianti*, ITIS «A. Volta» di Alessandria.
- Dati A320 (generatori da 90 kVA, generatore d'emergenza da 5 kVA, inverter statico da 1 kVA, batterie 24 V 23 Ah, TR da 200 A), A380 (4 × 150 kVA a frequenza variabile 370–770 Hz, 2 × 120 kVA APU) e B787 (circa 1,45 MW, 235 V CA 360–800 Hz, ±270 V CC): documentazione tecnica pubblica dei costruttori e stampa specializzata.
- Cadute di tensione ammesse: FAA AC 43.13-1B, cap. 11.
- I valori delle utenze nell'esercizio sulla batteria e la curva dell'interruttore sono didattici.
