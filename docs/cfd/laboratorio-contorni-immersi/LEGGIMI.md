# Laboratorio dei contorni immersi

Webapp a moduli per lo studio del metodo dei contorni immersi (*immersed boundary method*, Peskin).
Autore: Prof. Biagio Raucci. Versione 1.1, dicembre 2026.

## Come si apre

Doppio clic su `index.html`. La webapp non richiede rete né installazione: caratteri e librerie sono nella cartella `assets/`.

La prova è stata fatta con Google Chrome, aprendo le pagine direttamente da disco. Se un altro browser blocca qualcosa quando la pagina è aperta da disco (tipicamente i caratteri o il processo di calcolo separato), si può servire la cartella con un server locale:

```
cd IBM_app
python3 -m http.server 8000
```

e aprire `http://localhost:8000/`.

Il calcolo gira in un processo separato dall'interfaccia (Web Worker). Se il browser non lo consente, la webapp ripiega da sola sul calcolo nella pagina: funziona lo stesso, ma l'interfaccia risponde più lentamente. Il cartiglio in fondo a ogni modulo dice quale delle due modalità è in uso.

## Struttura

```
index.html                 menu: una tavola per modulo, generata dal registro
LEGGIMI.md                 questo file
assets/
  css/tavola.css           foglio di stile comune (menu e modulo 3D)
  css/barra.css            barra comune in alto, autonoma: vale anche per i moduli con stile proprio
  css/caratteri.css        caratteri tipografici in locale
  js/moduli.js             REGISTRO DEI MODULI: titolo, descrizione e percorso di ciascuno
  js/barra.js              costruisce la barra comune e gestisce il tema chiaro/scuro
  js/recorder.js           registrazione video a cadenza esatta (WebCodecs + MP4), usata dai moduli 1 e 3
  fonts/                   Barlow, Barlow Condensed, JetBrains Mono (woff2)
  vendor/                  three.js 0.170 con OrbitControls, in un solo file; mp4-muxer (contenitore MP4)
moduli/
  casi2d/index.html        Modulo 1 (un solo file: interfaccia e nucleo numerico)
  cuore2d/                 Modulo 2: core.js (solutore), cases.js (casi), engine.js (motore), ui.js, recorder.js, lib/
  cuore3d/                 Modulo 3: js/core3d.js, cases3d.js, engine3d.js, scena3d.js, ui3d.js
prove/                     controlli numerici, da eseguire con Node.js (modulo 3D; t11_canale.js: modulo 1)
  t1_core.js               nucleo: trasformata di Fourier, vortici di Taylor, dualità
  t2_sphere.js             membrana sferica in pressione (t8_sfera_serie.js: storie temporali)
  t3_heart.js              ventricolo, più battiti
  t5_convergenza.js        studio di convergenza al raffinamento
  t6_accorciamento.js      accorciamento e deformazioni mediati su anelli di punti
  t7_tensione.js           membrana con tensione superficiale (caso di Bao et al.)
  t9_nz.js                 nucleo su griglia non cubica (N × Ny × Nz)
  t10_banco.js             banco prova della valvola a tre lembi
  t18_cuore4.js            cuore a quattro camere, storie temporali (batt2.py: riepilogo battito per battito)
  t11_canale.js            canale di Poiseuille fra pareti immerse (modulo 1): gradiente di pressione, errori, parete idrodinamica
  reg.js                   regressione: stesse cifre dei casi esistenti dopo una modifica del nucleo
                           (node prove/reg.js confronta: confronto con reg-riferimento.txt)
  convergenza/             dati, script di analisi e figura dello studio di convergenza
```

## I tre moduli

In tutti e tre i moduli il pulsante **«Registra video»** sta accanto ai comandi del calcolo (Avvia, Azzera); le impostazioni della ripresa sono nella scheda Video.

### Modulo 1 — Casi standard in due dimensioni

I casi di prova della monografia: ellisse che rilassa a Re = 100 e a Re = 1, membrana in rotazione, membrana dotata di massa, fibra aperta in trazione, vortici di Taylor (verifica dell'ordine del solutore), stella, disegno libero della membrana.
Sotto il dominio, accanto ad «Avvia», ci sono «Registra video» (MP4 a cadenza esatta, 720/1080/1440 punti, con firma) e «Parametri», che apre la scheda con le grandezze del fluido (griglia, lato, ρ, μ, Δt, tempo finale, delta) e della membrana (geometria e rigidezze del caso); le modifiche valgono dopo «Applica e azzera». Le impostazioni del video e le esportazioni sono nella scheda «Video e dati».
Numerica: griglia sfalsata (MAC), passo frazionario con Adams–Bashforth 2 e Crank–Nicolson, problemi di Helmholtz e di Poisson risolti con la trasformata di Fourier, delta di Peskin.

**Caso «Canale di Poiseuille».** Moto di Poiseuille fra due pareti piane immerse, in un canale allineato alla griglia, a 45° o ad arctan ½, traslabile rispetto alla griglia. È il problema di prova dell'articolo `articolo-canale-contorni-immersi`, che confronta il metodo con due metodi a celle tagliate di riferimento. Nella scheda dei parametri («Canale e pareti») si scelgono orientazione, traslazione (in celle), arretramento dei marcatori (in celle; 0,42 compensa lo spessore idrodinamico della parete, 0 lo lascia vedere), velocità media e regolazione della portata. A schermo: G/Gₐ nel tempo, scarti dalla parabola nel fluido e velocità nel solido, e nella tabella dei controlli il gradiente calcolato, la posizione delle due pareti idrodinamiche e la portata fuori dal condotto. Per questo caso il nucleo 2D ha quattro aggiunte, che non cambiano di una cifra i casi preesistenti (verificato sul confronto bit per bit di quattro casi): una forza di volume assegnata sui nodi (`setBodyForce`), corpi a marcatori fissi che scambiano forza e velocità nei punti bersaglio (`fixed`), vincolo a memoria finita (`tau`, in secondi) e una funzione chiamata dopo ogni passo (`afterStep`), usata dal regolatore della portata. Il solido dietro le pareti è tenuto fermo da file di marcatori a 4, 8, 12… celle da ciascuna parete. Controllo da riga di comando: `node prove/t11_canale.js` (tre orientazioni, con e senza arretramento; con h = 0,025 m dà G/Gₐ = 1,136 e 0,995 nel canale allineato).

### Modulo 2 — Il cuore sinistro in due dimensioni

Sezione del cuore sinistro: ventricolo a strati di fibre contrattili, atrio, aorta con seni di Valsalva, valvola mitrale con corde tendinee, valvola aortica a lembi, ritorno venoso e carico arterioso come serbatoi. Casi di validazione: membrana circolare in pressione, ellisse, risonanza parametrica.
Numerica: schema del punto medio formalmente del second'ordine (McQueen e Peskin, 2001), delta a 4 o 6 punti, interpolazione e distribuzione a divergenza nulla (Bao, Donev, Griffith, McQueen e Peskin, 2017).
Esporta video, relazione PDF e dati.

### Modulo 3 — Il cuore in tre dimensioni

Estende alla terza dimensione lo schema del modulo 2 e mostra il risultato in una scena tridimensionale (three.js) che si ruota, si ingrandisce e si seziona. Contiene due modelli cardiaci, più i casi di validazione:

- **Cuore a quattro camere** (caso di apertura): due ventricoli, due atri, i due setti, le quattro valvole, radice aortica e tronco polmonare. È descritto più sotto, nella sezione «Cuore a quattro camere».
- **Ventricolo sinistro**: il solo ventricolo con valvole ideali. È il modello dell'articolo tecnico (`articolo-ventricolo-3D`) e non è stato toccato: le prove di regressione (`prove/reg.js`) danno le stesse cifre di prima, a meno degli arrotondamenti. I paragrafi da «Geometria» a «Che cosa è semplificato», più sotto, riguardano questo modello.

**Video.** «Registra video» compone il filmato fotogramma per fotogramma alla definizione scelta (fino a 2560 × 1440), con didascalia (tempo, battito, fase), firma, scale di colore e legenda dei traccianti. Nella scheda Video si sceglie:

- **Impaginazione.** Solo la scena, oppure la scena con una colonna affiancata, come nel modulo 2D: fino a quattro grafici nel tempo (con il cursore sull'istante del fotogramma e i valori correnti; la parte successiva al cursore è attenuata), il diagramma pressione–volume (ventricolo sinistro e, nel cuore completo, destro), il riepilogo dell'ultimo battito completo (volumi, gittata, frazione di eiezione, pressioni) e i parametri del modello in uso. I grafici coprono i fotogrammi ripresi; nella ripresa del calcolo, il battito in corso e quello precedente, anche se la ripresa è cominciata a calcolo avviato.
- **Rotazione della vista.** Rotazione continua o oscillazione avanti e indietro (±20°…±90°), con velocità da 1 a 30 gradi per secondo di video (predefinita 6°/s: un giro al minuto), oppure vista ferma. La velocità è riferita al video finito, quindi non dipende da quanto è veloce il calcolo. L'anteprima mostra sullo schermo la velocità scelta. Durante la ripresa lo spaccato può seguire la vista, così il taglio resta rivolto verso chi guarda. Alla fine la vista torna quella di partenza.
- **Durata di un battito nel video.** Senza rallentamento un battito dura 5,3 s di video a 30 fotogrammi al secondo (160 fotogrammi calcolati). Rallentando 2, 3, 4 o 6 volte, fra due fotogrammi calcolati si inseriscono fotogrammi intermedi interpolati linearmente (posizioni della struttura, sezioni del campo, traccianti): il moto resta continuo anche quando un battito dura mezzo minuto.
- **Che cosa riprendere.** Il calcolo mentre avanza, oppure, a calcolo fermo, i fotogrammi già in memoria (anche due o tre volte di seguito), senza ricalcolare. Premuto «Registra video» a calcolo fermo e senza fotogrammi in memoria, il calcolo parte, e quando si ferma da solo (a fine battito, con l'impostazione predefinita) il file viene chiuso e salvato. In memoria restano gli ultimi fotogrammi calcolati, 160 per battito: circa due battiti per il cuore a quattro camere, tre per il solo ventricolo.

La scheda mostra in anticipo la durata del video e l'angolo complessivo della rotazione.

**Uso.** «Avvia» fa partire il calcolo; ogni fotogramma calcolato resta in memoria. «Un fotogramma» avanza di un solo fotogramma. Con la linea del tempo e le frecce si torna su qualunque fotogramma già calcolato; «Rivedi» li ripropone in sequenza senza ricalcolare. Le schede a destra raccolgono: i casi e le condizioni del ventricolo, i parametri del modello, la discretizzazione, le opzioni di vista, le esportazioni (immagine PNG, dati CSV, video dei fotogrammi).

**Geometria.** Ellissoide di rotazione allungato, troncato alla base: cavità con semiassi 2,5 e 5 cm, volume a riposo circa 102 mL, parete di 0,9 cm suddivisa in tre strati. Il piano valvolare è fisso.

**Parete.** Ogni strato è una superficie triangolata. Su ogni triangolo agisce una fibra contrattile con direzione assegnata: l'angolo d'elica varia da +β all'endocardio a −β all'epicardio (β = 40° di default). La tensione attiva segue una legge lunghezza–tensione con attivazione periodica; una frazione della tensione attiva agisce anche in direzione trasversale alle fibre. La matrice passiva è una rete di legami elastici sui lati dei triangoli; gli strati sono collegati fra loro da un traliccio.

**Strati e griglia.** Un guscio isolato di marcatori lascia filtrare fluido sotto carico: la parete tiene perché le delta regolarizzate di gusci vicini si sovrappongono. Perciò la distanza fra gli strati non supera 1,5 passi di griglia e il loro numero segue la griglia: 3 strati a 32³, 5 a 64³. La parete di riferimento ha rigidezza complessiva 3·Ea e angolo d'elica lineare da +1,5β a −1,5β; ogni strato ne rappresenta una fetta, con la rigidezza e l'angolo medio della fetta (con tre strati: Ea per strato, angoli +β, 0, −β).

**Valvole.** Non sono lembi immersi: sono due porte ideali dentro la cavità, sotto il piano valvolare, che si comportano come diodi (lasciano passare il sangue in un solo verso). Per studiare l'insufficienza si può assegnare una resistenza finita al verso contrario. Le porte sono sorgenti regolarizzate di estensione fisica fissa (3 mm), indipendente dalla griglia: la caduta di pressione attraverso la valvola è quella della resistenza assegnata.

**Atrio e circolazione.** A parametri concentrati: atrio con cedevolezza, resistenza venosa e pressione venosa polmonare; carico arterioso a tre elementi (resistenza caratteristica, cedevolezza, resistenza periferica).

**Fluido.** Navier–Stokes incomprimibile in un cubo periodico di lato 9,6 cm, griglia 32³ di default (passo 3 mm), 64³ a scelta; ρ = 1 g/cm³, μ = 0,04 poise. Trasformata di Fourier tridimensionale; delta di Peskin a 4 punti o delta a 6 punti; interpolazione e distribuzione a divergenza nulla tramite potenziale vettore discreto.

**Passo temporale.** Δt = 2·√(ρh³/E_max), con E_max la rigidezza complessiva delle fibre; alla risoluzione di default Δt ≈ 3,5·10⁻⁴ s, cioè circa 2300 passi per battito.

**Che cosa è semplificato.** Geometria idealizzata; valvole ideali; atrio e arterie non risolti nello spazio; nessun ventricolo destro né pericardio. A 32³ la cavità è descritta da una quindicina di nodi per diametro: sono significative le grandezze globali (pressioni, volumi, portate), che lo studio di convergenza colloca entro il 2–5% dalla griglia più fitta; la rotazione dell'apice è sovrastimata di circa il 15%; i dettagli fini del moto non sono risolti.

## Verifiche eseguite sul modulo 3D

Il resoconto completo di modello, verifiche e convergenza è nell'articolo *A three-dimensional immersed boundary model of the left ventricle: formulation, verification and grid convergence* (cartella `articolo-ventricolo-3D`, accanto a questa).

Tutti i numeri sono stati ottenuti con gli script della cartella `prove/` (Node.js) e, per la sfera, anche nel browser. Sono stati ricontrollati dopo le correzioni introdotte dallo studio di convergenza.

**Nucleo numerico** (`node prove/t1_core.js`)

| Controllo | Risultato |
|---|---|
| Trasformata di Fourier 3D, andata e ritorno | errore 3·10⁻¹⁶ |
| Vortici di Taylor, errore sulla velocità | 1,16·10⁻³ a 16³, 2,90·10⁻⁴ a 32³: ordine 2,00 |
| Vortici di Taylor, ordine sulla pressione | 2,08 |
| Dualità fra interpolazione e distribuzione | soddisfatta a 10⁻¹⁶, con e senza divergenza nulla |

**Membrana sferica in pressione** (`node prove/t2_sphere.js`; griglia 32³, t = 1; soluzione esatta: fluido in quiete, Δp = 8)

| Schema | Errore relativo di volume | Velocità spuria | Δp |
|---|---|---|---|
| delta a 4 punti, convenzionale | 1,6·10⁻² | 3,9·10⁻² | 8,11 |
| delta a 4 punti, divergenza nulla | 4,3·10⁻⁵ | 1,2·10⁻³ | 8,06 |
| delta a 6 punti, divergenza nulla | 2,2·10⁻⁶ | 1,4·10⁻⁴ | 8,02 |

**Membrana sferica con tensione superficiale** (`node prove/t7_tensione.js 128 <suddivisioni> <df|std> k6 0.5 uscita.dat`). È il caso tridimensionale di Bao et al. (2017), par. 5.4, con gli stessi parametri: sfera di raggio 0,1 nel cubo unitario, griglia 128³, delta a 6 punti, fluido inizialmente in quiete; soluzione esatta: fluido in quiete, Δp = 20. A t = 0,5:

| Passo dei marcatori | Convenzionale: errore di volume · Δp | Divergenza nulla: errore di volume · Δp |
|---|---|---|
| circa h (2562 punti) | 1,6·10⁻² · 20,07 | 1,6·10⁻⁵ · 19,96 |
| circa h/2 (10 242 punti) | 1,5·10⁻² · 20,09 | 6,3·10⁻⁷ · 19,98 |
| circa h/4 (40 962 punti) | 1,5·10⁻² · 20,09 | 3,4·10⁻⁸ · 19,99 |

Sono riprodotti i due comportamenti riportati nell'articolo di riferimento: con la divergenza nulla l'errore è di almeno due ordini di grandezza più piccolo (qui da tre a quasi sei) e continua a scendere raffinando i marcatori; con gli operatori convenzionali non migliora. L'articolo dà i risultati solo in forma grafica, quindi il confronto è su queste affermazioni, non sui numeri. Ogni calcolo a 128³ richiede circa 10 minuti.

**Ventricolo, parametri di default, quattro battiti** (`node prove/t3_heart.js '{}' 3.52 500 uscita.dat`)

| Grandezza | Battito 2 | Battito 3 | Battito 4 |
|---|---|---|---|
| Volume telediastolico (mL) | 120,9 | 122,4 | 123,4 |
| Volume telesistolico (mL) | 46,9 | 47,9 | 48,8 |
| Gittata (mL) | 74,1 | 74,5 | 74,6 |
| Frazione di eiezione | 0,61 | 0,61 | 0,60 |
| Pressione ventricolare massima (mmHg) | 133 | 134 | 135 |
| Pressione aortica max/min (mmHg) | 122/72 | 124/76 | 126/78 |
| Pressione atriale media (mmHg) | 8,8 | 8,7 | 8,7 |
| Portata aortica di picco (mL/s) | 591 | 627 | 613 |
| Rotazione dell'apice (gradi) | −19,7 | −19,2 | −18,9 |
| Accorciamento longitudinale (%) | 22,5 | 23,1 | 23,4 |
| Difetto di bilancio di volume (mL) | fra −0,1 e +0,6 | fra −0,1 e +0,5 | fra −0,4 e +0,3 |

Con gli operatori convenzionali (senza divergenza nulla) lo stesso calcolo perde fino a 8,2 mL nel primo ciclo, l'11% della gittata.

Letture da fare con prudenza: al quarto battito la pressione aortica sale ancora di circa 2 mmHg per battito (il serbatoio arterioso non è del tutto a regime); portata di picco e accorciamento longitudinale sono nella parte alta dell'intervallo fisiologico, la rotazione dell'apice pure. L'accorciamento longitudinale è lo spostamento assiale dell'anello di endocardio a un decimo del meridiano dall'apice, rapportato alla lunghezza della cavità. Il difetto di bilancio di volume è la differenza fra il volume geometrico della cavità e il volume immesso dalle porte, sommato passo per passo dentro il solutore: misura quanto fluido attraversa la parete per errore numerico.

## Studio di convergenza al raffinamento della griglia

Impostato sul modello di Kaiser et al. (vedi «Materiale di confronto»): stesso modello matematico, griglia via via più fitta, confronto delle grandezze globali e delle curve nel tempo. Si calcola il primo ciclo cardiaco (0,8 s) partendo dalla quiete. Raffinando cambiano il passo di griglia h, il passo dei marcatori (pari ad h) e il passo temporale (proporzionale a h^1,5); geometria, parametri e porte restano fissi. I dati sono in `prove/convergenza/`, le tabelle e la figura si rigenerano con `python3 prove/convergenza/analisi.py`.

**Risultato (serie definitiva: cinque strati, h = 3 – 2 – 1,5 mm)**

| Grandezza | 3,0 mm | 2,0 mm | 1,5 mm | Variazioni successive |
|---|---|---|---|---|
| Volume telediastolico (mL) | 121,5 | 121,8 | 122,0 | +0,2% · +0,2% |
| Volume telesistolico (mL) | 44,0 | 44,9 | 45,3 | +2,0% · +0,8% |
| Gittata (mL) | 77,5 | 76,8 | 76,7 | −0,9% · −0,2% |
| Frazione di eiezione | 0,638 | 0,631 | 0,629 | −1,1% · −0,3% |
| Pressione ventricolare massima (mmHg) | 120,3 | 118,6 | 118,6 | −1,4% · 0,0% |
| Pressione ventricolare media in eiezione (mmHg) | 105,3 | 103,7 | 103,5 | −1,5% · −0,3% |
| Portata aortica di picco (mL/s) | 630 | 642 | 647 | +1,9% · +0,7% |
| Portata aortica media in eiezione (mL/s) | 364 | 366 | 365 | +0,6% · −0,3% |
| Portata mitralica di picco dopo la sistole (mL/s) | 648 | 660 | 639 | +1,9% · −3,2% |
| Rotazione dell'apice (gradi) | −18,7 | −18,1 | −17,7 | +3,6% · +1,9% |
| Accorciamento longitudinale (%) | 23,0 | 21,6 | 20,9 | −6,8% · −3,0% |
| Difetto di bilancio di volume (mL) | fra −0,3 e +0,4 | fra −0,3 e +0,1 | fra −0,3 e 0,0 | |

Picchi di pressione e di portata sono medie mobili su 20 ms, per non confondere la convergenza con le oscillazioni sovrapposte alle curve. Scarto relativo delle curve rispetto alla griglia più fitta, in norma L² (3,0 mm → 2,0 mm): pressione 2,7% → 1,1%; volume 2,5% → 0,7%; portata aortica 4,6% → 2,5%; portata mitralica 3,5% → 3,3%; rotazione 6,7% → 2,5%.

Lettura: volumi, pressioni e portata aortica convergono, con variazioni che si riducono di un fattore fra 2 e 5 a ogni raffinamento. La rotazione dell'apice converge al primo ordine. Il picco mitralico cambia di pochi punti percentuali senza andamento monotono. Converge anche l'accorciamento longitudinale, da quando è misurato su un anello di punti (vedi sotto).

**Accorciamento longitudinale.** In origine era lo spostamento assiale del polo della triangolazione all'apice, e non convergeva: 25,3 · 22,8 · 20,7% della lunghezza della cavità sulle tre griglie. Ricalcolando il ciclo con lo spostamento mediato su anelli di punti, a posizioni fisse lungo il meridiano (frazione s della sua lunghezza a partire dall'apice), risulta che:

| Spostamento assiale di picco dell'endocardio (cm) | 3,0 mm | 2,0 mm | 1,5 mm | Variazioni successive |
|---|---|---|---|---|
| polo (s = 0) | 1,77 | 1,60 | 1,45 | −11,9% · −10,4% |
| s = 0,05 | 1,68 | 1,53 | 1,50 | −9,8% · −2,2% |
| s = 0,1 | 1,61 | 1,51 | 1,47 | −6,8% · −3,0% |
| s = 0,3 | 1,25 | 1,17 | 1,15 | −6,6% · −1,7% |
| s = 0,5 | 0,86 | 0,79 | 0,78 | −8,4% · −2,1% |

La mancata convergenza è confinata attorno al polo, entro il 5% del meridiano (circa 4 mm). Lì il campo di fibre ha un punto singolare: la direzione circonferenziale non è definita e la tensione delle fibre non può essere continua, quindi l'equilibrio della calotta è risolto in modo diverso da ogni triangolazione. Lo spostamento del polo non è una grandezza significativa. L'accorciamento longitudinale è ora misurato sull'anello a s = 0,1; il valore sulla griglia di default (21,4%) non cambia.

Resta una dipendenza dalla griglia nella zona apicale: la differenza fra lo spostamento assiale dell'endocardio e quello dell'epicardio a s = 0,1, cioè l'ispessimento della parete all'apice, vale 0,43 · 0,36 · 0,21 cm e non è a convergenza. Le deformazioni circonferenziali dei tre strati sono invece a convergenza entro il 2%, quelle longitudinali entro il 3–6%.

**Griglia di default (3,0 mm, tre strati) rispetto alla più fitta (1,5 mm, cinque strati)**

| Grandezza | Scarto |
|---|---|
| Volume telediastolico, telesistolico, gittata | −0,4% · +1,5% · −1,6% |
| Pressione ventricolare massima e media in eiezione | +1,5% · +1,2% |
| Portata aortica di picco e media | −4,0% · −2,8% |
| Portata mitralica di picco dopo la sistole | −3,9% |
| Rotazione dell'apice | 15% in più, in modulo |
| Accorciamento longitudinale | +2% |
| Curve nel tempo, norma L² | pressione 2,2% · volume 3,0% · portata aortica 4,9% · portata mitralica 9,4% · rotazione 14,8% |

**Controlli collaterali**

- *Dominio periodico.* Raddoppiando il lato del cubo (9,6 → 19,2 cm) a parità di griglia, volumi, pressioni, portate di picco e rotazione cambiano di meno dello 0,3% (la portata media in eiezione dell'1%): le immagini periodiche non influenzano il risultato.
- *Numero di strati a griglia fissa* (3,0 mm; 3 · 4 · 5 · 7 strati): gittata 75,5 · 76,6 · 77,5 · 78,1 mL; pressione massima 120,3 · 121,2 · 120,3 · 120,4 mmHg; rotazione dell'apice −20,4 · −19,3 · −18,7 · −18,4 gradi.

**Che cosa ha corretto lo studio.** Le prime due serie non convergevano, per due dipendenze dalla griglia che non fanno parte del modello. Sono state rimosse, e in entrambi i casi il calcolo sulla griglia di default è rimasto identico cifra per cifra.

1. *Tenuta della parete.* Con tre gusci su tutte le griglie il difetto di volume passava da 0,5 mL (3,0 e 2,0 mm) a 2,9 mL (1,5 mm). A 1,5 mm i gusci distano tre passi di griglia e le loro delta non si sovrappongono più. Verifica diretta a 3,0 mm: con tre, due, un guscio il difetto a fine ciclo è 0,4 · 1,0 · 3,1 mL. Rimedio: numero di strati legato alla griglia, e ancoraggio degli orli alla base espresso per unità di lunghezza.
2. *Resistenza delle porte.* Con le porte regolarizzate alla larghezza della griglia, la pressione media in eiezione saliva (105 · 108 · 113 mmHg) e la portata aortica di picco scendeva (630 · 558 · 497 mL/s). La caduta di pressione fra centro della cavità e porta aortica seguiva ΔP = k·Q², con k quindici volte maggiore a 1,5 mm che a 3,0 mm: circa 0 · 12 · 19 mmHg al picco. Raffinando, la porta si restringeva verso il disco nudo (0,9 cm²). Rimedio: porte di estensione fisica fissa.

I dati delle prime due serie (`S1_*`, `S2_*`) sono conservati come documentazione: il codice attuale non li riproduce, perché contiene le correzioni.

**Avvertenza sul passo lagrangiano.** Con marcatori più radi di h la parete perde fluido in modo sensibile (con passo 1,5 h e delta a 4 punti, circa 12 mL in 0,3 s). Il default è passo h.

**Tempi di calcolo misurati** (macchina di prova a due core, senza GPU): a 32³ circa 20–30 passi al secondo nel browser, cioè circa due minuti per battito. A 64³ circa 2 passi al secondo nel browser, cioè 45–50 minuti per battito; con Node.js 35–40 minuti.

## Cuore a quattro camere

### Geometria e strutture

Dominio periodico di 19,2 × 9,6 × 19,2 cm, griglia 64 × 32 × 64 (passo 3 mm, fisso), circa 17 300 punti lagrangiani. Assi: x dalla sinistra alla destra del cuore, y dalla faccia anteriore a quella posteriore, z dall'apice alla base.

Per questo dominio il nucleo di calcolo è stato esteso alle griglie non cubiche (N × Ny × Nz). `prove/t9_nz.js` ne ripete i controlli: ordine 2,00 sui vortici di Taylor, con gli stessi errori della griglia cubica, e volume di una membrana sferica in pressione conservato entro 4·10⁻⁵ con interpolazione a divergenza nulla (1,6·10⁻² con quella convenzionale).

- **Ventricolo sinistro**: lo stesso del caso «Ventricolo sinistro» (stessa maglia, stesse fibre, tre strati).
- **Ventricolo destro**: due gusci di fibre contrattili (elica ±30°), porzione di un superellissoide esterna al ventricolo sinistro e cucita al suo epicardio. La parete del ventricolo sinistro compresa fra le due cavità è il **setto interventricolare**.
- **Scheletro fibroso** (rigido): sopra la base, due vestiboli alti 1,05 cm e il piano valvolare con i quattro orifizi. Sul lato posteriore le valvole atrioventricolari, su quello anteriore le arteriose.
- **Atri**: una cupola elastica passiva sopra la parte posteriore del piano valvolare, divisa in due dal **setto interatriale** (membrana elastica cucita alla cupola).
- **Radice aortica e tronco polmonare**: tubi rigidi con tre seni, chiusi in alto, con il serbatoio arterioso collegato all'interno.
- **Valvole**: mitrale e tricuspide a due lembi (imbuto aperto verso il ventricolo, con le corde tendinee), aortica e polmonare a tre lembi.
- **Circolazione**: per ciascun lato un serbatoio venoso con cedevolezza (sorgente nell'atrio) e un carico arterioso a tre elementi (pozzo nella radice). Nella scheda Modello, oltre ai parametri del caso del solo ventricolo (che qui agiscono sul cuore sinistro), si cambiano durante il calcolo la contrattilità del ventricolo destro, la resistenza periferica polmonare e la pressione venosa sistemica.

### Tre scelte imposte dal passo di 3 mm

Il banco prova delle valvole (caso «Valvola semilunare al banco», `prove/t10_banco.js`) ha mostrato che a questa risoluzione le strutture sottili vanno trattate diversamente dalle pareti del ventricolo.

1. **Pareti rigide e lembi con scorrimento.** La condizione di aderenza, imposta con la delta regolarizzata, ferma il fluido per circa due passi di griglia attorno a ogni parete, e un orifizio largo pochi nodi ne esce strozzato. Lo strato limite reale, spesso circa un millimetro, è molto più sottile del passo di griglia: pareti rigide e lembi vincolano allora la sola velocità normale (`Solver.slipSetup` in `core3d.js`). Gli anelli in cui due superfici si incontrano restano vincoli completi: lasciati a scorrimento, lo spigolo perde.
2. **Piano valvolare con delta stretta.** I punti del piano valvolare usano nel proprio piano la delta lineare a due nodi, che non allarga il bordo degli orifizi; lungo la normale resta la delta a quattro punti. Per questi punti interpolazione e distribuzione sono quelle convenzionali (la versione a divergenza nulla con la delta lineare è instabile al passo temporale del modello).
3. **Valvole a cinematica guidata.** Un lembo libero, a 3 mm, o strozza o non chiude (tabella qui sotto). I lembi sono perciò superfici impermeabili che passano dalla forma chiusa a quella aperta secondo un grado di apertura ζ, e ζ segue la differenza di pressione letta nel campo calcolato fra monte e valle (legge di Mynard e coautori, 2012), con chiusura alla massima velocità quando il flusso si inverte. È la stessa idea delle superfici immerse resistive di Astorino e coautori (2012): la dinamica dell'apertura viene dal campo di moto, la forma del lembo è assegnata.

Le misure del banco: orifizio di raggio 1,4 cm (4,7 passi di griglia, area 6,2 cm²), 80 mmHg a valle, impulso di pressione a monte fino a 125 mmHg, 0,6 s. Il salto di pressione è letto sull'asse, fra monte e valle, all'istante del picco di portata.

| Prova | Portata di picco (mL/s) | Salto al picco (mmHg) | A valvola chiusa |
|---|---|---|---|
| Orifizio senza lembi, aderenza, delta a quattro punti | 475 | 50 | — |
| Orifizio senza lembi, scorrimento, delta a quattro punti | 503 | 20 | — |
| Orifizio senza lembi, scorrimento, delta stretta sul piano | 496 | 12 | — |
| Lembi liberi con aderenza | 327 | 27 | perde 5 mL/s |
| Lembi liberi con scorrimento | 490 | 24 | non chiude: riflusso di 440–690 mL/s |
| Lembi a cinematica guidata (il modello adottato) | 554 | 7 | perde meno di 0,5 mL/s |

Con i lembi guidati il volume che torna indietro durante la chiusura è di 9,5 mL. Per riprodurre le sei prove, nell'ordine della tabella:

```
node prove/t10_banco.js bancoSL '{"leaf":false,"hat":false,"slipWall":false}' 0.6
node prove/t10_banco.js bancoSL '{"leaf":false,"hat":false}' 0.6
node prove/t10_banco.js bancoSL '{"leaf":false}' 0.6
node prove/t10_banco.js bancoSL '{"fabric":true,"slipLeaf":false,"Bs":0.95,"bulge":0.35}' 0.6
node prove/t10_banco.js bancoSL '{"fabric":true,"slipLeaf":true,"Bs":0.95,"bulge":0.35}' 0.6
node prove/t10_banco.js bancoSL '{}' 0.6
```

Il coefficiente della legge di apertura (0,012 cm²/(dyn·s)), il filtro sulla pressione (8 ms) e il limite di velocità (40 ms per aprire o chiudere) sono scelte di questo modello, non valori presi dalla letteratura.

### Primi risultati

Calcolo di riferimento: due battiti a 75 battiti al minuto, parametri predefiniti, partenza da fermo; l'attivazione comincia a 0,30 s e il primo battito va da 0,30 a 1,10 s.

```
node prove/t18_cuore4.js '{}' 1.92 uscita.dat 5
python3 prove/batt2.py uscita.dat
```

| Grandezza | Battito 1 | Battito 2 |
|---|---|---|
| Ventricolo sinistro, volume telediastolico / minimo (mL) | 149,9 / 79,2 | 149,3 / 78,9 |
| Ventricolo sinistro, gittata e frazione di eiezione | 70,7 mL · 47 % | 70,4 mL · 47 % |
| Ventricolo destro, volume telediastolico / minimo (mL) | 136,7 / 74,3 | 130,8 / 72,9 |
| Ventricolo destro, gittata e frazione di eiezione | 62,4 mL · 46 % | 57,8 mL · 44 % |
| Pressione massima, sinistro / destro (mmHg) | 137 / 34 | 137 / 32 |
| Serbatoio arterioso sistemico, minimo–massimo (mmHg) | 65–91 | 66–90 |
| Serbatoio arterioso polmonare, minimo–massimo (mmHg) | 12–19 | 12–19 |
| Portata di picco aortica / polmonare (mL/s) | 452 / 287 | 403 / 280 |
| Portata di picco mitralica / tricuspidale (mL/s) | 516 / 193 | 511 / 187 |
| Salto di pressione al picco aortico, ventricolo − radice (mmHg) | 31 | 25 |
| Volume refluo nel battito, aortica / polmonare / mitrale / tricuspide (mL) | 8,9 / 5,7 / 6,8 / 5,2 | 8,8 / 5,9 / 7,0 / 4,7 |
| Rotazione dell'apice · accorciamento longitudinale | −18,6° · 19,6 % | −18,6° · 20,1 % |
| Difetto di volume, minimo … massimo (mL) | −12,9 … −3,9 | −14,0 … −4,4 |

Come leggere queste cifre:

- **Ripetibilità.** I volumi del ventricolo sinistro si ripetono entro l'1 %, la portata di picco aortica no (452 e 403 mL/s); il destro parte con 6 mL in meno, perché nel primo battito il volume entrato dalla tricuspide (50 mL) è minore di quello uscito dalla polmonare (59 mL). Due battiti non sono un regime periodico.
- **Frazione di eiezione.** I volumi comprendono i vestiboli rigidi (33,8 mL a sinistra, 22,7 mL a destra), che non si contraggono. Riferita al solo volume contrattile, la frazione del primo battito è 70,7/(149,9 − 33,8) = 61 % a sinistra e 62,4/(136,7 − 22,7) = 55 % a destra.
- **Valvole arteriose.** Il salto di 25–31 mmHg fra ventricolo e radice al picco è quello di una valvola ristretta: in un cuore sano sono pochi mmHg. Il volume refluo aortico (circa 9 mL, il 13 % di quello espulso) è più alto del volume di chiusura di una valvola vera.
- **Velocità massima.** Il massimo locale del campo (fino a 6 m/s) sta in cima alla radice aortica, sull'asse, dove il carico arterioso preleva il fluido in un volume di pochi nodi: è l'effetto del pozzo concentrato, non il getto della valvola.
- **Difetto di volume.** È il volume misurato delle camere (ventricoli e atri) meno il volume netto immesso dalle sorgenti. Si forma nel primo riempimento (−8,7 mL a 0,30 s), oscilla con la pressione e non si accumula: −8,1 mL all'inizio del secondo battito, −8,5 mL alla fine. Nel caso del solo ventricolo lo stesso bilancio chiude entro 0,4 mL.
- **Tempo di calcolo.** 183 ms per passo in Node su un solo nucleo di una macchina modesta, cioè 7 minuti per battito; nel browser, sulla stessa macchina, 4,6 passi al secondo, cioè circa 8,5 minuti per battito. Su un MacBook Pro con processore Apple, in Node dentro una macchina virtuale Linux, 108 ms per passo: circa 4 minuti per battito.

### Limiti

- **Valvole**: la forma dei lembi è assegnata, non calcolata; le corde tendinee sono disegnate (legami deboli) e non portano carico.
- **Orifizi e vestiboli**: per avere aree efficaci accettabili gli anelli arteriosi sono più larghi del vero (raggio 1,35 cm l'aortico e 1,3 cm il polmonare, contro circa 1,2 cm in un adulto); l'anello mitralico misura 3,8 × 2,5 cm, il tricuspidale 2,5 × 2,6 cm. Il piano valvolare è rialzato di 1,05 cm rispetto alla base, sopra due vestiboli rigidi che aggiungono volume non contrattile (33,8 mL a sinistra, 22,7 mL a destra, compresi nei volumi ventricolari mostrati).
- **Atri**: non si contraggono; la spinta atriale è un aumento di pressione nel serbatoio venoso.
- **Tenuta**: il bilancio di volume è molto meno preciso che nel caso del solo ventricolo (vedi «Difetto di volume»). Con tutte le valvole chiuse e le camere in pressione la perdita misurata è di circa 1,5 mL/s; con le valvole atrioventricolari aperte, a riposo, di 5–6 mL/s. Non è stato ancora stabilito quanto del difetto sia perdita attraverso le pareti, quanto cedevolezza delle parti rigide e quanto errore della misura dei volumi.
- **Verifica**: il modello a quattro camere non ha ancora né studio di convergenza né confronto con dati; l'unica griglia è quella a 3 mm. Vale come primo modello funzionante, non come risultato quantitativo.
- **Tempo di calcolo**: circa quattro volte quello del solo ventricolo per ogni passo.

## Come estendere

**Aggiungere un modulo.**
1. Creare `moduli/<nome>/index.html`, con `<html lang="it" data-root="../../" data-modulo="<nome>">`.
2. Caricare `../../assets/css/tavola.css` (oppure, se il modulo ha uno stile proprio, solo `caratteri.css` e `barra.css`) e, in fondo alla pagina, `../../assets/js/moduli.js` e `../../assets/js/barra.js`.
3. Aggiungere una voce in `assets/js/moduli.js`. Menu e barra si aggiornano da soli.

**Aggiungere un caso al modulo 3D.** In `moduli/cuore3d/js/cases3d.js` scrivere una funzione che restituisce la struttura (punti, legami, fibre, vincoli, superfici), la configurazione del solutore, le serie da registrare e la funzione `measure`, poi aggiungerla all'elenco `list`. I casi `sphere` ed `ellipsoid` sono il modello più semplice da copiare.

**Vincolo da rispettare.** `core3d.js`, `cases3d.js` ed `engine3d.js` sono scritti ciascuno come una sola funzione senza dipendenze esterne (`IB3D_FACTORY`, `CASES3D_FACTORY`, `ENGINE3D_FACTORY`): il testo di queste funzioni viene passato al processo di calcolo separato, ed è questo che permette alla webapp di funzionare aperta da disco. Lo stesso vale per `core.js`, `cases.js` ed `engine.js` del modulo 2.

## Riferimenti

- C. S. Peskin, *Flow patterns around heart valves: a numerical method*, J. Comput. Phys. 10 (1972).
- C. S. Peskin, *The immersed boundary method*, Acta Numerica 11 (2002).
- D. M. McQueen, C. S. Peskin, *Heart simulation by an immersed boundary method with formal second-order accuracy and reduced numerical viscosity*, in *Mechanics for a New Millennium* (ICTAM 2000), Kluwer, 2001, pp. 429–444.
- Y. Bao, A. Donev, B. E. Griffith, D. M. McQueen, C. S. Peskin, *An immersed boundary method with divergence-free velocity interpolation and force spreading*, J. Comput. Phys. 347 (2017).
- Y. Bao, J. Kaye, C. S. Peskin, *A Gaussian-like immersed-boundary kernel with three continuous derivatives and improved translational invariance*, J. Comput. Phys. 316 (2016).
- J. P. Mynard, M. R. Davidson, D. J. Penny, J. J. Smolich, *A simple, versatile valve model for use in lumped parameter and one-dimensional cardiovascular models*, Int. J. Numer. Meth. Biomed. Engng. 28 (2012), 626–641.
- M. Astorino, J. Hamers, S. C. Shadden, J.-F. Gerbeau, *A robust and efficient valve model based on resistive immersed surfaces*, Int. J. Numer. Meth. Biomed. Engng. 28 (2012), 937–959.

## Materiale di confronto

- A. D. Kaiser, N. K. Schiavone, C. J. Elkins, D. B. McElhinney, J. K. Eaton, A. L. Marsden, *Comparison of immersed boundary simulations of heart valve hemodynamics against in vitro 4D flow MRI data*, arXiv:2111.00720. Valvola polmonare a lembi risolti in un banco prova, confrontata con misure di velocità: è il riferimento per il metodo di confronto (norme d'errore, studio di convergenza al raffinamento), non per i numeri del ventricolo di questo modulo, che ha valvole ideali e nessun banco prova corrispondente. In quel lavoro la portata massima cambia dell'11,7% e del 6,1% in due raffinamenti successivi.
- Codice: https://github.com/alexkaiser/heart_valves (C++ su IBAMR, generatore delle valvole in MATLAB).

## Licenze dei componenti inclusi

- three.js: licenza MIT (`assets/vendor/three.LICENSE.txt`).
- Barlow, Barlow Condensed, JetBrains Mono: SIL Open Font License 1.1 (`assets/fonts/LICENZA-*.txt`).
- jsPDF e mp4-muxer (modulo 2, cartella `lib/`): licenza MIT.
