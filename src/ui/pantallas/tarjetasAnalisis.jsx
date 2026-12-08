import React from 'react';
import { Icono } from '../../iconos';
import Expl from '../../components/analisis/Expl';

/* Piezas de las tarjetas de análisis (Resumen por partido y de temporada):
 * nosotros a la izquierda en verde, el rival a la derecha en rojo. */


export function Cara({ t, a, b, fmt = (x) => x }) {
  const na = Number(a) || 0, nb = Number(b) || 0, tot = na + nb;
  return (
    <div className="rj-cara">
      <div className="rj-cara-num"><b className="m-numero nos">{fmt(a)}</b><span>{t}</span><b className="m-numero riv">{fmt(b)}</b></div>
      <div className="rj-barra">{tot > 0 && <><i className="nos" style={{ width: `${(na / tot) * 100}%` }} /><i className="riv" style={{ width: `${(nb / tot) * 100}%` }} /></>}</div>
    </div>
  );
}
export const Fila = ({ t, v, tono }) => <div className="rj-fila"><span>{t}</span><b className={tono}>{v}</b></div>;
export const Zonas = ({ t, z, peligro = true }) => (
  <div className="rj-zonas"><span className="m-rotulo">{t}</span>
    <div>{[['Z1', 'Salida'], ['Z2', 'Elaboración'], ['Z3', 'Ataque'], ['Z4', 'Definición']].map(([k, n], i) => (
      <span key={k} className={peligro && i === 0 ? 'peligro' : ''}><b className="m-numero">{z[k.toLowerCase()] ?? 0}</b><small>{k} · {n}</small></span>
    ))}</div>
  </div>
);
export const Tarjeta = ({ ico, t, sub, explicar, ayuda, children }) => (
  <section className="m-card rj-tarjeta">
    <div className="mb-cab"><span className="mb-rotulo"><Icono nombre={ico} size={15} />{t}</span></div>
    {sub && <p className="rj-sub">{sub}</p>}
    {ayuda && <Expl on={explicar}>{ayuda}</Expl>}
    {children}
  </section>
);
export const Origen = ({ datos, vacio }) => (datos?.length
  ? <div className="rj-origen">{datos.map((d) => <Fila key={d.name} t={d.name} v={d.value} />)}</div>
  : <p className="rj-sub">{vacio}</p>);

