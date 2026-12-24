# -*- coding: utf-8 -*-
"""Studio di convergenza del ventricolo 3D: tabelle e figura.
Uso:  python3 analisi.py        (richiede numpy; matplotlib solo per la figura)
Legge i file .dat di questa cartella, prodotti da ../t5_convergenza.js, e stampa le grandezze di confronto."""
import os, sys, json
import numpy as np
QUI = os.path.dirname(os.path.abspath(__file__)) + os.sep
COL = 't Plv Pao Pla Vlv Qmi Qao twist short act leak lam umax'.split()
CASI = [  # sigla, file, descrizione, h (cm)
    ('A',  'A_h30_3strati.dat',     'h = 3,0 mm, 3 strati (default)', 0.30),
    ('A4', 'A_h30_4strati.dat',     'h = 3,0 mm, 4 strati', 0.30),
    ('A5', 'A_h30_5strati.dat',     'h = 3,0 mm, 5 strati', 0.30),
    ('A7', 'A_h30_7strati.dat',     'h = 3,0 mm, 7 strati', 0.30),
    ('B',  'B_h30_dominio19.dat',   'h = 3,0 mm, 3 strati, dominio 19,2 cm', 0.30),
    ('C1', 'S1_h20_3strati.dat',    'serie 1: h = 2,0 mm, 3 strati', 0.20),
    ('D1', 'S1_h15_3strati.dat',    'serie 1: h = 1,5 mm, 3 strati', 0.15),
    ('C2', 'S2_h20_5strati.dat',    'serie 2: h = 2,0 mm, 5 strati, porte legate alla griglia', 0.20),
    ('D2', 'S2_h15_5strati.dat',    'serie 2: h = 1,5 mm, 5 strati, porte legate alla griglia', 0.15),
    ('C3', 'S3_h20_5strati.dat',    'serie 3: h = 2,0 mm, 5 strati, porte di estensione fissa', 0.20),
    ('D3', 'S3_h15_5strati.dat',    'serie 3: h = 1,5 mm, 5 strati, porte di estensione fissa', 0.15)]

def carica(f):
    if not os.path.exists(QUI + f): return None
    d = np.loadtxt(QUI + f, skiprows=1)
    return {c: d[:, i] for i, c in enumerate(COL)} if d.ndim == 2 and len(d) > 300 else None

def liscia(y, n=10):  # media mobile su 20 ms (campioni ogni 2 ms)
    return np.convolve(y, np.ones(n) / n, mode='same')

def grandezze(r):
    t, V, P, Q, Qm = r['t'], r['Vlv'], r['Plv'], r['Qao'], r['Qmi']; dt = np.gradient(t); m = {}
    m['EDV'] = V[(t > 0.25) & (t < 0.45)].max(); k = t > 0.45; m['ESV'] = V[k].min(); m['SV'] = m['EDV'] - m['ESV']; m['EF'] = m['SV'] / m['EDV']
    ej = Q > 5; sis = (t > 0.3) & (t < 0.7)
    m['Pmax'] = liscia(P)[sis].max(); m['Pej'] = np.sum(P[ej] * dt[ej]) / np.sum(dt[ej])
    m['Qmax'] = liscia(Q)[sis].max(); m['Qmed'] = np.sum(Q[ej] * dt[ej]) / np.sum(dt[ej]); m['Tej'] = np.sum(dt[ej])
    m['tEj0'] = t[np.where(ej)[0][0]]; m['tEj1'] = t[np.where(ej)[0][-1]]
    m['Qmi0'] = Qm[t < 0.3].max(); m['QmiE'] = liscia(Qm)[t > 0.6].max()
    m['tors'] = r['twist'].min(); m['acc'] = r['short'].max()
    m['dmin'] = r['leak'].min(); m['dmax'] = r['leak'].max()
    # caduta di pressione fra centro della cavità e porta aortica: dP = k Q^2 + m dQ/dt (minimi quadrati sull'eiezione)
    Ps, Pa, Qs = liscia(P), liscia(r['Pao']), liscia(Q); dQ = np.gradient(Qs, t); w = (Qs > 30) & (t > 0.4) & (t < 0.63)
    x = np.linalg.lstsq(np.c_[Qs[w] ** 2, dQ[w]], (Ps - Pa)[w], rcond=None)[0]; m['kporta'] = x[0] * 1e5; m['dPpicco'] = x[0] * Qs[w].max() ** 2
    return m

NOMI = [('EDV', 'Volume telediastolico (mL)', 1), ('ESV', 'Volume telesistolico (mL)', 1), ('SV', 'Gittata (mL)', 1), ('EF', 'Frazione di eiezione', 3),
        ('Pmax', 'Pressione ventricolare massima, media su 20 ms (mmHg)', 1), ('Pej', 'Pressione ventricolare media in eiezione (mmHg)', 1),
        ('Qmax', 'Portata aortica di picco, media su 20 ms (mL/s)', 0), ('Qmed', 'Portata aortica media in eiezione (mL/s)', 0), ('Tej', 'Durata dell\'eiezione (s)', 3),
        ('QmiE', 'Portata mitralica di picco dopo la sistole (mL/s)', 0), ('tors', 'Rotazione dell\'apice (gradi)', 1), ('acc', 'Accorciamento longitudinale (%)', 1),
        ('dPpicco', 'Caduta di pressione cavità-porta aortica al picco (mmHg)', 1), ('dmin', 'Difetto di volume, minimo (mL)', 2), ('dmax', 'Difetto di volume, massimo (mL)', 2)]

R = {s: carica(f) for s, f, _, _ in CASI}; M = {s: grandezze(R[s]) for s in R if R[s] is not None}

def tabella(sigle, titolo, variazioni=False):
    sigle = [s for s in sigle if s in M]
    if len(sigle) < 2: return
    print('\n' + titolo); print('%-58s' % '' + ''.join('%9s' % s for s in sigle) + ('   variazioni relative' if variazioni else ''))
    for k, nome, dg in NOMI:
        v = [M[s][k] for s in sigle]; riga = '%-58s' % nome + ''.join(('%9.' + str(dg) + 'f') % x for x in v)
        if variazioni and k not in ('dmin', 'dmax', 'dPpicco'): riga += '   ' + '  '.join('%+5.1f%%' % (100 * (v[i + 1] - v[i]) / abs(v[-1])) for i in range(len(v) - 1))
        print(riga)

def scarti(sigle, rif):
    if rif not in M: return
    tg = np.arange(0.002, 0.8, 0.002); print('  scarto relativo in norma L2 delle curve rispetto a ' + rif + ':')
    for c, nome in (('Plv', 'pressione'), ('Vlv', 'volume'), ('Qao', 'portata aortica'), ('Qmi', 'portata mitralica'), ('twist', 'rotazione')):
        ref = np.interp(tg, R[rif]['t'], R[rif][c]); base = ref - (ref[0] if c == 'Vlv' else 0)
        print('    %-18s' % nome + '  '.join('%s %.3f' % (s, np.linalg.norm(np.interp(tg, R[s]['t'], R[s][c]) - ref) / np.linalg.norm(base)) for s in sigle if s in M))

tabella(['A', 'B'], 'DOMINIO PERIODICO (lato 9,6 e 19,2 cm)')
tabella(['A', 'A4', 'A5', 'A7'], 'NUMERO DI STRATI A GRIGLIA FISSA (h = 3 mm): 3, 4, 5, 7')
tabella(['A', 'C1', 'D1'], 'SERIE 1: tre strati su tutte le griglie', True); scarti(['A', 'C1'], 'D1')
tabella(['A5', 'C2', 'D2'], 'SERIE 2: cinque strati, porte regolarizzate con il passo di griglia', True); scarti(['A5', 'C2'], 'D2')
tabella(['A5', 'C3', 'D3'], 'SERIE 3: cinque strati, porte di estensione fissa', True); scarti(['A5', 'C3'], 'D3')
tabella(['A', 'D3'], 'GRIGLIA DI DEFAULT CONTRO LA PIÙ FITTA', True); scarti(['A'], 'D3')
json.dump(M, open(QUI + 'grandezze.json', 'w'), indent=1)

if '--senza-figura' not in sys.argv:
    try:
        import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
        from matplotlib.ticker import FuncFormatter
    except ImportError:
        sys.exit(0)
    serie = [('A', 'griglia di default: h = 3,0 mm, 3 strati', '#d9430a', '--'), ('A5', 'h = 3,0 mm, 5 strati', '#1d5fbf', '-'), ('C3', 'h = 2,0 mm, 5 strati', '#1f8a5f', '-'), ('D3', 'h = 1,5 mm, 5 strati', '#8a4fb8', '-')]
    if 'D3' not in M: serie = [('A', serie[0][1], '#d9430a', '--'), ('A5', serie[1][1], '#1d5fbf', '-'), ('C2', serie[2][1], '#1f8a5f', '-'), ('D2', serie[3][1], '#8a4fb8', '-')]
    INK, MUTE, LINE, SHEET = '#0f1c2e', '#516074', '#bcc6d3', '#f7f9fb'
    plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9.5, 'axes.edgecolor': LINE, 'axes.labelcolor': MUTE, 'xtick.color': MUTE, 'ytick.color': MUTE, 'text.color': INK, 'axes.linewidth': 0.8})
    pann = [('Plv', 'Pressione ventricolare (mmHg)'), ('Vlv', 'Volume ventricolare (mL)'), ('Qao', 'Portata aortica (mL/s)'), ('Qmi', 'Portata mitralica (mL/s)'), ('twist', 'Rotazione dell\'apice (gradi)'), ('leak', 'Difetto di bilancio di volume (mL)')]
    fig, axs = plt.subplots(2, 3, figsize=(13.2, 7.0), dpi=150); fig.patch.set_facecolor(SHEET); virg = FuncFormatter(lambda v, p: ('%g' % v).replace('.', ',')); hs = []
    for ax, (k, tit) in zip(axs.flat, pann):
        ax.set_facecolor(SHEET); ax.grid(True, color=LINE, lw=0.5, alpha=0.7); ax.set_axisbelow(True)
        for sp in ('top', 'right'): ax.spines[sp].set_visible(False)
        for s, lab, c, ls in serie:
            if s not in M: continue
            l, = ax.plot(R[s]['t'], R[s][k], color=c, ls=ls, lw=1.6 if s == 'A' else 1.9, label=lab, zorder=3 if s.startswith('D') else 2)
            if ax is axs.flat[0]: hs.append(l)
        ax.set_title(tit, loc='left', fontsize=10.5, color=INK, fontweight='bold', pad=6); ax.set_xlim(0, 0.8); ax.xaxis.set_major_formatter(virg); ax.yaxis.set_major_formatter(virg); ax.tick_params(length=0)
        if ax in axs[1]: ax.set_xlabel('tempo (s)')
    fig.legend(handles=hs, loc='upper center', ncol=4, frameon=False, fontsize=10, bbox_to_anchor=(0.5, 0.955), handlelength=2.6)
    fig.suptitle('Ventricolo 3D · convergenza al raffinamento della griglia · primo ciclo cardiaco', x=0.012, y=0.992, ha='left', fontsize=13, fontweight='bold', color=INK)
    fig.tight_layout(rect=(0, 0, 1, 0.915)); fig.savefig(QUI + 'convergenza.png', facecolor=SHEET)
