# Gli strumenti di bordo

Slide interattive per la LIM — Biagio Raucci, ITIS «E. Majorana» di Somma Vesuviana.

19 slide sugli strumenti di bordo:
- la T di base e il passaggio agli schermi;
- la bussola magnetica;
- la presa statica e il tubo di Pitot;
- la capsula aneroide;
- l'altimetro e il calaggio (QNE, QNH, QFE);
- il variometro;
- l'anemometro;
- IAS, EAS, TAS e Mach;
- rigidità e precessione del giroscopio;
- l'orizzonte artificiale e il suo erettore;
- il virosbandometro;
- girodirezionale e girobussola;
- i giroscopi senza parti in movimento.

Con interattivi e calcolatori.

## Come si apre

**In locale.** Fare doppio clic su `index.html`. Funziona senza internet: caratteri, formule (KaTeX) e codice sono tutti nella cartella `assets/`. Si consigliano Chrome o Edge aggiornati.

**Su GitHub Pages.**
1. Caricare l'intera cartella nel repository del corso, lasciando invariata la struttura, compreso il file nascosto `.nojekyll`.
2. Pubblicare il ramo che la contiene da *Settings → Pages*.

Il numero della slide compare nell'indirizzo (`#/7`), quindi si può condividere il collegamento a una slide precisa.

## Comandi

- Frecce, barra spaziatrice o telecomando di presentazione per avanzare; sulla LIM, scorrimento del dito.
- `F` schermo intero.
- `I` indice.
- `P` penna per scrivere sulla slide.
- `T` tema chiaro o scuro.
- `B` schermo nero.
- `Esc` chiude.

## Interattivi

- **La T di base**: strumenti classici e schermo, nella stessa disposizione.
- **Prese di pressione**: Pitot e presa statica con un disallineamento.
- **Altimetro**: quota indicata e quota vera al variare del QNH e del calaggio.
- **Variometro**: ritardo del capillare, confronto fra VSI e IVSI.
- **Anemometro**: pressione dinamica ed effetto di un errore della presa statica.
- **Velocità**: EAS, TAS e Mach al variare della quota, in aria tipo.
- **Giroscopio**: dove si spinge e dove si muove (precessione), con la tenacia del rotore.
- **Orizzonte artificiale**: lo strumento e la vista dal finestrino.
- **Erettore**: errore dopo una virata e scale dei tempi.
- **Virosbandometro**: rollio per una virata corretta, pallina e forze viste da dietro.
- **Bussola, girodirezionale e girobussola**: rotta indicata nel tempo, al variare della deriva.

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: una slide per pagina, con tutti i passi visibili.

## Struttura

```
strumenti-di-bordo-slide/
├── index.html                  tutte le slide
├── .nojekyll                   per GitHub Pages
├── README.md
└── assets/
    ├── css/base.css            motore grafico comune alla serie
    ├── css/strumenti.css       stili di questa presentazione
    ├── js/deck.js              navigazione, penna, indice, temi
    ├── js/interattivi.js       simulazioni e calcolatori
    ├── fonts/                  Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/           KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

## Fonti dei dati

Impostazione, formule e valori numerici vengono da *Gli impianti di bordo*, capitolo «Gli strumenti di bordo». I valori sono stati ricalcolati in modo indipendente; altimetro e velocità usano l'aria tipo internazionale.

Alcuni modelli sono semplificazioni didattiche.

**Variometro**
- Ritardo del capillare del primo ordine, con costante di tempo di 2,5 s.
- La risposta si assesta in 6–9 s.

**Giroscopio**
- Valori di esempio: disco da 1 kg e 4 cm di raggio, momento parassita di 0,01 N·m.

**Girobussola**
- L'errore della bussola in virata è una forma qualitativa.
- La girobussola si riallinea sulla bussola con una costante di tempo di 3 minuti.
