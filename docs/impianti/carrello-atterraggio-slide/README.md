# Il carrello d'atterraggio

Slide interattive per la LIM — Biagio Raucci, ITIS «E. Majorana» di Somma Vesuviana.

21 slide sul capitolo ATA 32:
- compiti del carrello;
- numero di ruote e di gambe;
- posizione del baricentro;
- ruotino anteriore e posteriore;
- cinematismo di retrazione e sicurezze;
- ammortizzatore oleopneumatico: legge di reazione, rendimento, corsa e carico massimo;
- freni a dischi multipli: coppia, aderenza, dimensionamento termico;
- antiskid e spazio di arresto;
- pneumatici e forza di deriva;
- ruote e spina fusibile.

Con interattivi e calcolatori.

## Come si apre

**In locale.** Fare doppio clic su `index.html`. Funziona senza internet: caratteri, formule (KaTeX) e codice sono tutti nella cartella `assets/`. Si consigliano Chrome o Edge aggiornati.

**Su GitHub Pages.**
1. Caricare l'intera cartella nel repository del corso, lasciando invariata la struttura, compreso il file nascosto `.nojekyll`.
2. Pubblicare il ramo che la contiene da *Settings → Pages*.

Il numero della slide compare nell'indirizzo (`#/12`), quindi si può condividere il collegamento a una slide precisa.

## Comandi

- Frecce, barra spaziatrice o telecomando di presentazione per avanzare; sulla LIM, scorrimento del dito.
- `F` schermo intero.
- `I` indice.
- `P` penna per scrivere sulla slide.
- `T` tema chiaro o scuro.
- `B` schermo nero.
- `Esc` chiude.

## Interattivi

- **Baricentro e carichi**: carichi su carrello principale e ruotino al variare del passo.
- **Ruotino anteriore e posteriore**: risposta a un disturbo laterale, fino al *ground loop*.
- **Cinematismo di retrazione**: controvento a ginocchio e martinetto, con il consenso del sensore di schiacciamento e l'estrazione di emergenza per gravità.
- **Reazione dell'ammortizzatore**: componente statica e viscosa, con l'asintoto della corsa.
- **Rendimento dell'ammortizzatore**: simulazione dello schiacciamento all'atterraggio al variare della strozzatura.
- **Corsa e reazione massima**: dipendenza da velocità verticale, rendimento e fattore di contingenza, con il limite di ammissibilità.
- **Coppia frenante e aderenza**: confronto su pista asciutta, bagnata e ghiacciata.
- **Temperatura dei dischi**: confronto fra dischi in acciaio e in carbonio.
- **Antiskid**: simulazione della frenata senza antiskid, con un sistema di prima generazione e con un sistema digitale.
- **Spazio di arresto**: confronto fra pista asciutta, bagnata e ghiacciata.

## Stampa o PDF

Dal browser, *Stampa → Salva come PDF*: una slide per pagina, con tutti i passi visibili.

## Struttura

```
carrello-atterraggio-slide/
├── index.html                  tutte le slide
├── .nojekyll                   per GitHub Pages
├── README.md
└── assets/
    ├── css/base.css            motore grafico comune alla serie
    ├── css/carrello.css        stili di questa presentazione
    ├── js/deck.js              navigazione, penna, indice, temi
    ├── js/interattivi.js       simulazioni e calcolatori
    ├── fonts/                  Barlow, Barlow Condensed, JetBrains Mono (licenza SIL OFL)
    ├── vendor/katex/           KaTeX 0.19 per le formule (licenza MIT)
    └── favicon.svg
```

## Fonti dei dati

- Impostazione, formule e valori numerici vengono da *Gli impianti di bordo*, capitolo «Il carrello d'atterraggio». I valori sono stati ricalcolati in modo indipendente.

I due modelli dinamici sono semplificazioni didattiche.

**Rendimento dell'ammortizzatore**
- Massa di 4000 kg per gamba, velocità verticale di 3 m/s.
- Portanza uguale al peso.
- Strozzatura a sezione costante.

**Antiskid**
- Un quarto del velivolo per ruota frenata.
- Curva di aderenza con picco per slittamento di circa il 12 %.
- Pressione massima di 8 MPa.
- Il sistema di prima generazione riduce la pressione all'80 % del valore del segnale, poi la fa risalire di 6 MPa/s.
- Il sistema digitale insegue uno slittamento del 12 %.
- Gli spazi di arresto che ne risultano servono al confronto fra i tre sistemi e non sono dati di un velivolo reale.
