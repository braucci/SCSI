# L'impianto ossigeno

Slide interattive per la LIM — Biagio Raucci, ITIS «E. Majorana» di Somma Vesuviana.

14 slide sul capitolo ATA 35: perché non si arricchisce d'ossigeno la cabina dei civili, il limite fisiologico dei 33 000 ft, la decompressione e il tempo di coscienza utile, la riserva in bombole, i generatori chimici, l'ossigeno sui militari con la maschera a domanda, l'ossigeno gassoso e liquido, l'OBOGS e il confronto fra civile e militare. Con interattivi e calcolatori.

## Come si apre

**In locale.** Fare doppio clic su `index.html`. Funziona senza internet: caratteri, formule (KaTeX) e codice sono tutti nella cartella `assets/`. Si consigliano Chrome o Edge aggiornati.

**Su GitHub Pages.** Caricare l'intera cartella nel repository del corso, lasciando invariata la struttura (anche il file nascosto `.nojekyll`), e pubblicare il ramo che la contiene da *Settings → Pages*. Il numero di slide compare nell'indirizzo (`#/12`): si può condividere un collegamento a una slide precisa.

## Comandi

- Frecce, barra spaziatrice o telecomando di presentazione per avanzare; scorrimento del dito sulla LIM
- `F` schermo intero, `I` indice, `P` penna per scrivere sulla slide, `T` tema chiaro o scuro, `B` schermo nero, `Esc` chiude

## Interattivi

- Pressione differenziale con cabina a 8000 e a 20 000 ft, al variare della quota di volo
- Ossigeno negli alveoli respirando aria o ossigeno puro, e percentuale necessaria
- Riserva d'ossigeno in bombole per i passeggeri
- Generatore chimico al clorato di sodio, con l'innesco della reazione

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: una slide per pagina, con tutti i passi visibili.

## Struttura

```
impianto-ossigeno-slide/
├── index.html                  tutte le slide
├── .nojekyll                   per GitHub Pages
├── README.md
└── assets/
    ├── css/base.css            motore grafico comune alla serie
    ├── css/ossigeno.css        stili di questa presentazione
    ├── js/deck.js              navigazione, penna, indice, temi
    ├── js/interattivi.js       simulazioni e calcolatori
    ├── fonts/                  Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/           KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

## Fonti dei dati

- Impostazione, formule e valori numerici: *Gli impianti di bordo*, capitolo «L'impianto ossigeno».
- Tempo di coscienza utile: tabella della FAA (AC 61-107B), valori medi indicativi.
- Apertura automatica delle maschere verso i 14 000 ft di quota cabina e durata dei generatori chimici: SKYbrary e documentazione pubblica dell'A320.
