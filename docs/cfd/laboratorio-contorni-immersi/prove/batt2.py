# riepilogo battito per battito di una storia del cuore a quattro camere
# node prove/t18_cuore4.js '{}' 1.92 uscita.dat 5 ; python3 prove/batt2.py uscita.dat
import numpy as np, sys
f=sys.argv[1]; L=[l.split() for l in open(f) if not l.startswith('#')]
h=L[0]; A=np.array([[float(v) for v in r] for r in L[1:] if len(r)==len(h)]); c={k:A[:,i] for i,k in enumerate(h)}; t=c['t']; dt=np.diff(t,prepend=0)
Tc=0.8; t0=0.30
print('t finale %.3f, righe %d, umax max %.0f cm/s a t=%.3f'%(t[-1],len(t),c['umax'].max(),t[np.argmax(c['umax'])]))
k=0
while t0+Tc*k < t[-1]-0.2:
    a=t0+Tc*k; b=min(a+Tc,t[-1]+1e-9); m=(t>=a-1e-9)&(t<b); i0=np.argmin(abs(t-a)); s=(t>=a)&(t<a+0.5)
    def I(q,pos): 
        v=c[q][m]; v=v.clip(0,None) if pos else v.clip(None,0); return (v*dt[m]).sum()
    print('battito %d  [%.2f, %.2f) s'%(k+1,a,b))
    print('  VS: telediast. %.1f  min %.1f (t=%.3f)  gittata %.1f  FE %.0f%% | VD: %.1f  %.1f (t=%.3f)  %.1f  FE %.0f%%'%(c['Vlv'][i0],c['Vlv'][m].min(),t[m][np.argmin(c['Vlv'][m])],c['Vlv'][i0]-c['Vlv'][m].min(),100*(c['Vlv'][i0]-c['Vlv'][m].min())/c['Vlv'][i0],c['Vrv'][i0],c['Vrv'][m].min(),t[m][np.argmin(c['Vrv'][m])],c['Vrv'][i0]-c['Vrv'][m].min(),100*(c['Vrv'][i0]-c['Vrv'][m].min())/c['Vrv'][i0]))
    j=np.argmax(np.where(m,c['Qao'],-1e9)); jp=np.argmax(np.where(m,c['Qpu'],-1e9))
    print('  P max VS %.0f VD %.0f | Pwk ao min %.0f max %.0f | Pwk polm min %.0f max %.0f | Pla %.1f..%.1f Pra %.1f..%.1f'%(c['Plv'][m].max(),c['Prv'][m].max(),c['Pwk'][m].min(),c['Pwk'][m].max(),c['PwkP'][m].min(),c['PwkP'][m].max(),c['Pla'][m].min(),c['Pla'][m].max(),c['Pra'][m].min(),c['Pra'][m].max()))
    print('  picco aortico %.0f mL/s (t=%.3f): Plv %.0f, radice %.0f, serbatoio %.0f | picco polmonare %.0f (t=%.3f): Prv %.0f, tronco %.0f, serbatoio %.0f'%(c['Qao'][j],t[j],c['Plv'][j],c['Pao'][j],c['Pwk'][j],c['Qpu'][jp],t[jp],c['Prv'][jp],c['Ppa'][jp],c['PwkP'][jp]))
    print('  volumi in avanti: ao %.1f pu %.1f mi %.1f tr %.1f | all\'indietro: ao %.1f pu %.1f mi %.1f tr %.1f'%(I('Qao',1),I('Qpu',1),I('Qmi',1),I('Qtr',1),I('Qao',0),I('Qpu',0),I('Qmi',0),I('Qtr',0)))
    print('  picchi mitrale %.0f tricuspide %.0f | torsione apice %.1f deg, accorciamento %.1f %% | difetto di volume: inizio %.1f min %.1f fine %.1f'%(c['Qmi'][m].max(),c['Qtr'][m].max(),c['twist'][m][np.argmax(abs(c['twist'][m]))],100*c['short'][m].max() if c['short'][m].max()<2 else c['short'][m].max(),c['leak'][i0],c['leak'][m].min(),c['leak'][m][-1]))
    print('  valvole: zAo max %.2f min %.2f | zMi max %.2f min %.2f | zPu max %.2f min %.2f | zTr max %.2f min %.2f'%(c['zAo'][m].max(),c['zAo'][m].min(),c['zMi'][m].max(),c['zMi'][m].min(),c['zPu'][m].max(),c['zPu'][m].min(),c['zTr'][m].max(),c['zTr'][m].min()))
    k+=1
i0=np.argmin(abs(t-0.30)); print('prima della sistole (t<0.30): Vlv %.1f -> %.1f, Vrv %.1f -> %.1f, Vat %.1f -> %.1f, difetto %.1f'%(c['Vlv'][0],c['Vlv'][i0],c['Vrv'][0],c['Vrv'][i0],c['Vat'][0],c['Vat'][i0],c['leak'][i0]))
