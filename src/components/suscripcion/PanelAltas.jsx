import React, { useEffect, useState } from 'react';
import { supabase } from '../../supabase';
import { estadoSuscripcion, semaforoUso, fechaCorta } from '../../utils/planes';

/* PANEL DE ALTAS (superusuario): cada club con su prueba, cuánto lo usan y el
 * semáforo. Los fundadores van aparte, al final, porque no se les hace seguimiento. */

const hace = (iso) => {
  if (!iso) return 'nunca';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
};
const wa = (n) => { const d = String(n || '').replace(/\D/g, ''); return d.length >= 8 ? `https://wa.me/${d.startsWith('54') ? d : `549${d}`}` : null; };
const SEMAFORO = { verde: 'Lo está usando', amarillo: 'Tibio', rojo: 'Frío' };

export default function PanelAltas() {
  const [clubes, setClubes] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    supabase.rpc('panel_altas').then(({ data, error: e }) => { if (e) setError(e.message); else setClubes(data || []); });
  }, []);
  if (error) return <div className="m-card pal"><b>Panel de altas</b><p className="pal-sub">No se pudo cargar ({error}). ¿Se corrió la migración 20261207150000?</p></div>;
  if (!clubes) return <div className="m-card pal"><b>Panel de altas</b><p className="pal-sub">Cargando…</p></div>;
  const lista = [...clubes.filter((c) => !c.socio_fundador), ...clubes.filter((c) => c.socio_fundador)];
  return (
    <section className="m-card pal">
      <div className="pal-cab"><div><div className="m-rotulo">Seguimiento</div><b>Panel de altas</b></div>
        <div className="pal-ley">{Object.entries(SEMAFORO).map(([k, t]) => <span key={k}><i className={`pal-luz ${k}`} />{t}</span>)}</div></div>
      <div className="pal-tabla" role="table">
        <div className="pal-fila pal-head" role="row"><span>Club</span><span>Alta</span><span>Plan</span><span>Jugadores</span><span>Partidos</span><span>Actividad 14 d</span><span>Último ingreso</span></div>
        {lista.map((c) => {
          const e = estadoSuscripcion(c);
          const luz = c.socio_fundador ? 'fundador' : semaforoUso(c);
          const plan = c.socio_fundador ? 'Fundador'
            : e.esPrueba ? (e.estado === 'gracia' || e.estado === 'solo_lectura' ? 'Prueba vencida' : `Prueba · ${e.dias ?? '–'} días`)
              : `${String(c.plan_actual || '').toUpperCase()}${c.fecha_vencimiento ? ` · ${fechaCorta(String(c.fecha_vencimiento))}` : ''}`;
          const link = wa(c.contacto?.whatsapp);
          return (
            <div key={c.id} className="pal-fila" role="row">
              <span className="pal-club"><i className={`pal-luz ${luz}`} title={SEMAFORO[luz] || 'Socio fundador'} />
                <span><b>{c.nombre}</b><small>{[c.contacto?.nombre, c.contacto?.ciudad].filter(Boolean).join(' · ') || '—'}{link && <> · <a href={link} target="_blank" rel="noreferrer">WhatsApp</a></>}</small></span></span>
              <span data-t="Alta">{hace(c.fecha_creacion)}</span>
              <span data-t="Plan" className={e.estado === 'gracia' || e.estado === 'solo_lectura' ? 'pal-mal' : ''}>{plan}</span>
              <span data-t="Jugadores">{c.jugadores}</span>
              <span data-t="Partidos">{c.partidos}{c.ultimo_partido ? <small> · último {fechaCorta(String(c.ultimo_partido))}</small> : null}</span>
              <span data-t="Actividad 14 d">{c.eventos_14d} acciones</span>
              <span data-t="Último ingreso">{hace(c.ultimo_ingreso)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
