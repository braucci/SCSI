# L'impianto combustibile

Slide interattive per la LIM — Biagio Raucci, ITIS «E. Majorana» di Somma Vesuviana.

17 slide sul capitolo ATA 28: scopo dell'impianto, benzina avio e cherosene, densità e massa, perché il combustibile sta nelle ali, fusoliera e trasferimenti, tipi di serbatoio, rifornimento, scarico rapido, architettura interna del serbatoio, sonda capacitiva, alimentazione incrociata, pompe booster e diagramma di funzionamento della pompa. Con interattivi e calcolatori.

## Come si apre

**In locale.** Fare doppio clic su `index.html`. Funziona senza internet: caratteri, formule (KaTeX) e codice sono tutti nella cartella `assets/`. Si consigliano Chrome o Edge aggiornati.

**Su GitHub Pages.** Caricare l'intera cartella nel repository del corso, lasciando invariata la struttura (anche il file nascosto `.nojekyll`), e pubblicare il ramo che la contiene da *Settings → Pages*. Il numero di slide compare nell'indirizzo (`#/12`): si può condividere un collegamento a una slide precisa.

## Comandi

- Frecce, barra spaziatrice o telecomando di presentazione per avanzare; scorrimento del dito sulla LIM
- `F` schermo intero, `I` indice, `P` penna per scrivere sulla slide, `T` tema chiaro o scuro, `B` schermo nero, `Esc` chiude

## Interattivi

- Massa di combustibile al variare della temperatura
- Sgravio del momento flettente alla radice dell'ala (bending relief)
- Scarico rapido: quantità da scaricare e tempo
- Sonda capacitiva in un serbatoio non prismatico: livello, volume e capacità
- Alimentazione incrociata di un bimotore: avaria delle pompe, motore spento, squilibrio
- Banda di funzionamento della pompa al variare delle perdite

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: una slide per pagina, con tutti i passi visibili.

## Struttura

```
impianto-combustibile-slide/
├── index.html                  tutte le slide
├── .nojekyll                   per GitHub Pages
├── README.md
└── assets/
    ├── css/base.css            motore grafico comune alla serie
    ├── css/combustibile.css    stili di questa presentazione
    ├── js/deck.js              navigazione, penna, indice, temi
    ├── js/interattivi.js       simulazioni e calcolatori
    ├── fonts/                  Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/           KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

## Fonti dei dati

- Impostazione, formule e valori numerici: *Gli impianti di bordo*, capitolo «L'impianto combustibile»; i valori sono stati ricalcolati in modo indipendente.
