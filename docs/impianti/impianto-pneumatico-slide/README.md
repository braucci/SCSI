# L'impianto pneumatico dell'aeromobile

Slide interattive per la LIM — Biagio Raucci, ITIS «E. Majorana» di Somma Vesuviana.

17 slide sul capitolo ATA 36: le utenze dell'aria compressa, lo spillamento dai compressori dei motori, l'APU e le sorgenti di terra, la regolazione di pressione e temperatura, i circuiti separati e il crossbleed, le valvole di protezione, la rilevazione delle perdite, gli attuatori pneumatici, le turbinette e l'avviamento. Con interattivi e calcolatori.

## Come si apre

**In locale.** Fare doppio clic su `index.html`. Funziona senza internet: caratteri, formule (KaTeX) e codice sono tutti nella cartella `assets/`. Si consigliano Chrome o Edge aggiornati.

**Su GitHub Pages.** Caricare l'intera cartella nel repository del corso, lasciando invariata la struttura (anche il file nascosto `.nojekyll`), e pubblicare il ramo che la contiene da *Settings → Pages*. Il numero di slide compare nell'indirizzo (`#/12`): si può condividere un collegamento a una slide precisa.

## Comandi

- Frecce, barra spaziatrice o telecomando di presentazione per avanzare; scorrimento del dito sulla LIM
- `F` schermo intero, `I` indice, `P` penna per scrivere sulla slide, `T` tema chiaro o scuro, `B` schermo nero, `Esc` chiude

## Interattivi

- Prese IP e HP al variare del regime, con i guasti «valvola HP bloccata aperta» e «senza valvola di non ritorno»
- Potenza termica dell'aria spillata da un motore e da un'APU
- Valvola regolatrice, valvola di sovrapressione e precooler, con i loro guasti
- Impianto di un bimotore con APU e crossbleed: volo normale, motore spento, APU a terra, avviamento, perdita in un'ala
- Martinetto ad aria e martinetto a olio sotto lo stesso aumento di carico
- Turbinetta: temperatura d'uscita e potenza all'albero

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: una slide per pagina, con tutti i passi visibili.

## Struttura

```
impianto-pneumatico-slide/
├── index.html                  tutte le slide
├── .nojekyll                   per GitHub Pages
├── README.md
└── assets/
    ├── css/base.css            motore grafico comune alla serie
    ├── css/pneumatico.css      stili di questa presentazione
    ├── js/deck.js              navigazione, penna, indice, temi
    ├── js/interattivi.js       simulazioni e calcolatori
    ├── fonts/                  Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/           KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

## Fonti dei dati

- Impostazione, formule e valori numerici: *Gli impianti di bordo*, capitolo «L'impianto pneumatico».
- Prese IP e HP, PRV a circa 44 psi, OPV, precooler a circa 200 °C, crossbleed, APU e rilevazione delle perdite: documentazione tecnica pubblica dell'A320; schemi semplificati a scopo didattico.
