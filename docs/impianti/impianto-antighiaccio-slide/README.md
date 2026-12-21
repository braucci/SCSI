# L'impianto antighiaccio dell'aeromobile

Slide interattive per la LIM — Biagio Raucci, ITIS «E. Majorana» di Somma Vesuviana.

21 slide sul capitolo ATA 30: formazione del ghiaccio, effetti sul volo, strategie anti-ice e de-ice, sistemi termici, meccanici e chimici, rilevazione e sghiacciamento a terra. Con interattivi e calcolatori.

## Come si apre

**In locale.** Fare doppio clic su `index.html`. Funziona senza internet: caratteri, formule (KaTeX) e codice sono tutti nella cartella `assets/`. Si consigliano Chrome o Edge aggiornati.

**Su GitHub Pages.** Caricare l'intera cartella nel repository del corso, lasciando invariata la struttura (anche il file nascosto `.nojekyll`), e pubblicare il ramo che la contiene da *Settings → Pages*. Il numero di slide compare nell'indirizzo (`#/12`): si può condividere un collegamento a una slide precisa.

## Comandi

| Azione | LIM / mouse | Tastiera o telecomando |
|---|---|---|
| Avanti, anche passo per passo | pulsante blu in basso a destra, oppure scorrimento del dito verso sinistra | → ↓ barra spaziatrice PagGiù |
| Indietro | pulsante ‹ | ← ↑ PagSu |
| Indice di tutte le slide | pulsante con i quadratini | I |
| Penna per scrivere sulla slide | pulsante con la matita | P (Esc per chiudere) |
| Tema chiaro o scuro | pulsante con il cerchio | T |
| Schermo intero | pulsante con gli angoli | F |
| Schermo nero | — | B |

Il numerino arancione sul pulsante Avanti indica quanti passi mancano nella slide corrente.

## Interattivi

- Tipo di ghiaccio (bianco, misto, vetroso, SLD, cristalli) al variare di temperatura e dimensione delle gocce
- Traiettorie delle gocce attorno al bordo d'attacco, con efficienza di raccolta e limite d'impatto
- Riscaldamento cinetico al punto di ristagno
- Curva di portanza con e senza ghiaccio e aumento della velocità di stallo
- Zone protette sul velivolo (punti da toccare)
- Anti-ice ad aria calda con il tubo piccolo e calcolo della portata d'aria
- Riscaldamento elettrico a zone con calcolo della potenza media
- Boots pneumatici in modalità FAST e SLOW, con la cresta di ghiaccio da gocce grandi
- Rilevatore magnetostrittivo: frequenza della sonda, soglia e allarme ICE

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: una slide per pagina, con tutti i passi visibili.

## Struttura

```
impianto-antighiaccio-slide/
├── index.html                  tutte le slide
├── .nojekyll                   per GitHub Pages
├── README.md
└── assets/
    ├── css/base.css            motore grafico comune alla serie
    ├── css/antighiaccio.css    stili di questa presentazione
    ├── js/deck.js              navigazione, penna, indice, tema
    ├── js/interattivi.js       simulazioni e calcolatori
    ├── fonts/                  Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/           KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

## Fonti dei dati

- Tipi di ghiaccio, perdite di portanza e resistenza, sistemi termici, meccanici, elettromagnetici e chimici, rilevatore del Piaggio P.180: *Manuale di aerotecnica, strutture ed impianti*, ITIS «A. Volta» di Alessandria.
- Condizioni di ghiaccio al decollo: CS-25 / 14 CFR Part 25, Appendice C.
- Gocce comuni e gocce sopraffuse grandi: NASA, *A Pilot's Guide to Inflight Icing*.
- Roselawn 1994 e cicli dei boots dell'ATR 72: NTSB AAR-96/01 e FAA, *Lessons Learned*.
- Frequenza nominale del rilevatore Rosemount 871 (40 kHz) e funzionamento: documentazione brevettuale Rosemount Aerospace; NASA Airborne Science.
- Fluidi di sghiacciamento di tipo I–IV: FAA, linee guida sui tempi di protezione.
- A320: protezione degli slat 3, 4 e 5 e delle prese d'aria dei motori.
- Potenze del riscaldamento a zone: valori didattici.
