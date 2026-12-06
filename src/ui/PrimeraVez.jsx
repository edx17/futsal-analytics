import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '../supabase';
import { Icono } from '../iconos';
import { recorridoDe } from './recorridos';

/* RECORRIDO DE PRIMERA VEZ (estilo Football Manager): la primera vez que
 * alguien del staff entra a una sección, una pantalla modelo con la captura
 * de esa pantalla y lo que se puede hacer ahí. "Saltar" o "Entendido" la
 * cierran y no vuelve: queda en perfiles.recorridos_vistos (y en el
 * dispositivo, por si la base todavía no tiene la columna). */

const CLAVE_LOCAL = (id) => `vc_recorridos_${id}`;
const leerLocal = (id) => { try { return JSON.parse(localStorage.getItem(CLAVE_LOCAL(id)) || '[]'); } catch { return []; } };

export default function PrimeraVez({ perfil, esMovil }) {
  const { pathname } = useLocation();
  const [vistos, setVistos] = useState(() => new Set([...(perfil?.recorridos_vistos || []), ...leerLocal(perfil?.id)]));
  const r = recorridoDe(pathname);
  if (!perfil?.id || !r || vistos.has(r.clave)) return null;

  const cerrar = () => {
    const nuevos = new Set(vistos).add(r.clave);
    setVistos(nuevos);
    try { localStorage.setItem(CLAVE_LOCAL(perfil.id), JSON.stringify([...nuevos])); } catch { /* modo incógnito */ }
    supabase.from('perfiles').update({ recorridos_vistos: [...nuevos] }).eq('id', perfil.id).then(() => {});
  };
  const img = `/manual/${r.img}${r.soloCel ? '.png' : esMovil ? '-cel.jpg' : '-pc.jpg'}`;

  return (
    <div className="pv-velo" role="dialog" aria-modal="true" aria-label={`Cómo funciona ${r.titulo}`}>
      <div className="pv">
        <div className="pv-cab">
          <div><div className="m-rotulo" style={{ color: 'var(--pt)' }}>Primera vez en esta sección</div><h2 className="m-titulo m-titulo-punto pv-h">{r.titulo}</h2></div>
          <button type="button" className="m-btn m-btn-s" onClick={cerrar}>Saltar</button>
        </div>
        <div className="pv-cuerpo">
          <figure className={`pv-img${r.soloCel || esMovil ? ' cel' : ''}`}><img src={img} alt={`Así se ve ${r.titulo}`} /></figure>
          <ol className="pv-puntos">
            {r.puntos.map(([ico, t, d], i) => (
              <li key={t}><span className="pv-n">{i + 1}</span><span className="pv-ico"><Icono nombre={ico} size={18} /></span><span><b>{t}</b><small>{d}</small></span></li>
            ))}
          </ol>
        </div>
        <div className="pv-pie">
          <a className="mb-enlace" href={`/manual/index.html#${r.ancla}`} target="_blank" rel="noreferrer"><Icono nombre="manual" size={14} />Ver en el manual</a>
          <button type="button" className="m-btn m-btn-p" onClick={cerrar}>Entendido, ir a {r.titulo}</button>
        </div>
      </div>
    </div>
  );
}
