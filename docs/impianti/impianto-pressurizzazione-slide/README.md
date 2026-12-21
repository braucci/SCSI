# Pressurizzazione e condizionamento

Slide interattive per la LIM — Biagio Raucci, ITIS «E. Majorana» di Somma Vesuviana.

20 slide sul capitolo ATA 21: ossigeno e quota, condizioni di benessere, principio e valvole della pressurizzazione, pressione differenziale standard, diagramma di pressurizzazione, tensioni nella fusoliera, missione tipica, bilancio termico, ciclo operativo, cicli ad aria Joule e bootstrap, deumidificazione, miscelazione, ciclo a vapore e distribuzione dell'aria. Con interattivi e calcolatori.

## Come si apre

**In locale.** Fare doppio clic su `index.html`. Funziona senza internet: caratteri, formule (KaTeX) e codice sono tutti nella cartella `assets/`. Si consigliano Chrome o Edge aggiornati.

**Su GitHub Pages.** Caricare l'intera cartella nel repository del corso, lasciando invariata la struttura (anche il file nascosto `.nojekyll`), e pubblicare il ramo che la contiene da *Settings → Pages*. Il numero di slide compare nell'indirizzo (`#/12`): si può condividere un collegamento a una slide precisa.

## Comandi

- Frecce, barra spaziatrice o telecomando di presentazione per avanzare; scorrimento del dito sulla LIM
- `F` schermo intero, `I` indice, `P` penna per scrivere sulla slide, `T` tema chiaro o scuro, `B` schermo nero, `Esc` chiude

## Interattivi

- Pressione parziale dell'ossigeno con la quota, aria tipo ISA
- Valvole della cabina: crociera, avaria dell'alimentazione, sovrapressione, pressione esterna maggiore
- Diagramma di pressurizzazione con la quota cabina e la quota massima
- Tensioni circonferenziale e longitudinale nella fusoliera
- Missione: chi detta i tempi della discesa, velivolo o cabina
- Bilancio termico della cabina in crociera e a terra al sole
- Ciclo Joule inverso e ciclo bootstrap: temperature e lavori
- Miscelazione dell'aria calda e fredda
- Distribuzione lungo un condotto con otto bocchette, con e senza strozzature

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: una slide per pagina, con tutti i passi visibili.

## Struttura

```
impianto-pressurizzazione-slide/
├── index.html                  tutte le slide
├── .nojekyll                   per GitHub Pages
├── README.md
└── assets/
    ├── css/base.css            motore grafico comune alla serie
    ├── css/pressurizzazione.css stili di questa presentazione
    ├── js/deck.js              navigazione, penna, indice, temi
    ├── js/interattivi.js       simulazioni e calcolatori
    ├── fonts/                  Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/           KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

## Fonti dei dati

- Impostazione, formule e valori numerici: *Gli impianti di bordo*, capitolo «Pressurizzazione e condizionamento».
- Pressioni dell'aria tipo: atmosfera standard ISA; i valori sono stati ricalcolati in modo indipendente.
