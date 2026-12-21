# Sicurezza e impianto antincendio

Slide interattive per la LIM — Biagio Raucci, ITIS «E. Majorana» di Somma Vesuviana.

15 slide sul capitolo ATA 26:
- sicurezza attiva e passiva;
- sistemi di allarme e codice dei colori;
- rilevatori di temperatura puntuali e continui;
- logica a due sensori;
- zone sorvegliate e valvola tagliafuoco;
- triangolo del fuoco ed estinguenti (alogenati, gas inerti freddi, schiumogeni);
- crash switch e acqua nebulizzata;
- inertizzazione dei serbatoi.

Contiene interattivi e calcolatori.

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

- Pannello degli allarmi: lampeggio, riconoscimento con MASTER WARNING e MASTER CAUTION, segnale acustico che resta attivo finché c'è un allarme non riconosciuto.
- Logica a due sensori: allarme, avviso e probabilità di falso allarme e di mancata rilevazione per un sensore e per due sensori in AND e in OR.
- Valvola tagliafuoco: combustibile rimasto nella linea e tempo per cui alimenta ancora il motore, con animazione della chiusura.
- Triangolo del fuoco: cosa interrompe ciascun estinguente.
- Massa di agente alogenato per un vano motore.
- Anidride carbonica: effetto di raffreddamento e di diluizione dell'ossigeno.
- Inertizzazione del cielo del serbatoio con azoto.

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: una slide per pagina, con tutti i passi visibili.

## Struttura

```
impianto-antincendio-slide/
├── index.html                  tutte le slide
├── .nojekyll                   per GitHub Pages
├── README.md
└── assets/
    ├── css/base.css            motore grafico comune alla serie
    ├── css/antincendio.css     stili di questa presentazione
    ├── js/deck.js              navigazione, penna, indice, temi
    ├── js/interattivi.js       simulazioni e calcolatori
    ├── fonts/                  Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/           KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

## Fonti dei dati

- Impostazione, formule e valori numerici: *Gli impianti di bordo*, capitolo «Sicurezza e impianto antincendio».
- I valori sono stati ricalcolati in modo indipendente.
- Per l'agente alogenato si usa la massa molare dell'Halon 1301 (148,9 g/mol).
