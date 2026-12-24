/* ============================================================================
   REGISTRO DEI MODULI
   Il menu e la barra di navigazione sono generati da questo elenco.
   Per aggiungere un modulo: creare la sua cartella in moduli/, con una pagina index.html che carichi
   assets/css/tavola.css e assets/js/barra.js, e aggiungere qui una voce.
   ============================================================================ */
window.IBM_APP = {
  titolo: 'Laboratorio dei contorni immersi',
  autore: 'Prof. Biagio Raucci',
  versione: '1.0 · dicembre 2026',
  moduli: [
    {
      id: 'casi2d', sigla: '2D', breve: 'Casi 2D', titolo: 'Casi standard in due dimensioni', percorso: 'moduli/casi2d/index.html',
      descrizione: 'I casi di prova della monografia: membrane elastiche chiuse che rilassano o ruotano, membrana dotata di massa, fibra aperta in trazione, vortici di Taylor per la verifica del solutore, e una membrana da disegnare a mano libera.',
      dettagli: ['griglia sfalsata e trasformata di Fourier', 'delta di Peskin a quattro punti', 'pressione, vorticità, linee di corrente', 'studio di convergenza']
    },
    {
      id: 'cuore2d', sigla: '♥', breve: 'Cuore 2D', titolo: 'Il cuore sinistro in due dimensioni', percorso: 'moduli/cuore2d/index.html',
      descrizione: 'Sezione del cuore sinistro con ventricolo a strati di fibre contrattili, atrio, aorta, valvola mitrale con corde tendinee e valvola aortica a lembi. Comprende i casi di validazione a volume conservato: membrana in pressione, ellisse, risonanza parametrica.',
      dettagli: ['schema del second\'ordine di McQueen e Peskin', 'interpolazione a divergenza nulla', 'carico arterioso a tre elementi', 'video, relazione PDF, dati']
    },
    {
      id: 'cuore3d', sigla: '3D', breve: 'Cuore 3D', titolo: 'Il cuore in tre dimensioni', percorso: 'moduli/cuore3d/index.html',
      descrizione: 'Estensione alla terza dimensione. Cuore a quattro camere: due ventricoli a fibre contrattili con il setto, due atri, le quattro valvole, radice aortica e tronco polmonare. Resta il caso del solo ventricolo sinistro con valvole ideali. La scena si esplora in tre dimensioni, si rivede fotogramma per fotogramma e si registra in video con la vista che ruota.',
      dettagli: ['cuore a quattro camere e ventricolo sinistro', 'fibre a elica e torsione', 'valvole, sezioni, vettori e traccianti', 'video con rotazione della vista']
    }
  ]
};
