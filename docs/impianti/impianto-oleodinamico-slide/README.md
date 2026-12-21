# L'impianto oleodinamico dell'aeromobile

Slide interattive per la LIM — Biagio Raucci, ITIS «E. Majorana» di Somma Vesuviana.

24 slide sul capitolo ATA 29 (impianto idraulico): come si trasferisce energia con un fluido, richiami di Pascal e perdite di carico, il martinetto, perché a bordo si sceglie l'olio, l'architettura a circuiti indipendenti, pompe e regolazione, valvole, servovalvole, attuatori, accumulatori, serbatoi, filtri e guarnizioni. Con interattivi e calcolatori.

## Come si apre

**In locale.** Fare doppio clic su `index.html`. Funziona senza internet: caratteri, formule (KaTeX) e codice sono tutti nella cartella `assets/`. Si consigliano Chrome o Edge aggiornati.

**Su GitHub Pages.** Caricare l'intera cartella nel repository del corso, lasciando invariata la struttura (anche il file nascosto `.nojekyll`), e pubblicare il ramo che la contiene da *Settings → Pages*. Il numero di slide compare nell'indirizzo (`#/12`): si può condividere un collegamento a una slide precisa.

## Comandi

- Frecce, barra spaziatrice o telecomando di presentazione per avanzare; scorrimento del dito sulla LIM
- `F` schermo intero, `I` indice, `P` penna per scrivere sulla slide, `T` tema chiaro o scuro, `B` schermo nero, `Esc` chiude

## Interattivi

- Torchio idraulico: diametri, forza e corsa, con pressione e forza in uscita
- Perdite di carico in una linea di mandata: Reynolds, regime di moto e profilo di velocità
- Martinetto a due vie: forza e velocità in uscita e al rientro
- Aria o olio: diametro del pistone a parità di forza, in scala
- Circuiti verde, blu e giallo dell'A320 con PTU, pompa elettrica e RAT
- Pompa a pistoncini assiali: piattello, cilindrata, portata e pulsazione con 1, 7, 8 o 9 pistoncini
- Regolazione a valvola o con retroazione sulla pompa: potenza utile e potenza persa in calore
- Valvola distributrice a 4 vie e 3 posizioni collegata a un martinetto
- Servovalvola a doppio ugello: pressioni di pilotaggio e cassetto principale
- Accumulatore a gas: carica isoterma, scarica adiabatica e volume di progetto
- O-ring a riposo, in pressione, in estrusione e con anello antiestrusione

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: una slide per pagina, con tutti i passi visibili.

## Struttura

```
impianto-oleodinamico-slide/
├── index.html                  tutte le slide
├── .nojekyll                   per GitHub Pages
├── README.md
└── assets/
    ├── css/base.css            motore grafico comune alla serie
    ├── css/oleodinamico.css    stili di questa presentazione
    ├── js/deck.js              navigazione, penna, indice, temi
    ├── js/interattivi.js       simulazioni e calcolatori
    ├── fonts/                  Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/           KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

## Fonti dei dati

- Impostazione, formule e valori numerici: *Gli impianti di bordo*, capitoli «Trasmettere potenza con i fluidi» e «L'impianto oleodinamico» (rielaborazione da L. Puccinelli, P. Astori, *Impianti Aerospaziali*, Politecnico di Milano).
- Circuiti verde, blu e giallo, PTU e RAT dell'A320: documentazione pubblica del velivolo; schema semplificato a scopo didattico.
- Impianti a 5000 psi di A380 e B787: comunicazioni di Airbus e dei fornitori delle pompe (Eaton).
