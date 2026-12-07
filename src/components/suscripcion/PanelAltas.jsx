import React, { useEffect, useState } from 'react';
import { supabase } from '../../supabase';
import { estadoSuscripcion, semaforoUso, fechaCorta, precioDe, planPorId } from '../../utils/planes';

/* PANEL DE ALTAS (superusuario): cada club con su prueba, cuánto lo usan y el
 * semáforo. Los fundadores van aparte, al final, porque no se les hace seguimiento. */

const hace = (iso) => {
  if (!iso) return 'nunca';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
};
const wa = (n) => { const d = String(n || '').replace(/\D/g, ''); return d.length >= 8 ? `https://wa.me/${d.startsWith('54') ? d : `549${d}`}` : null; };
const SEMAFORO = { verde: 'Lo está usando', amarillo: 'Tibio', rojo: 'Frío' };

/* Mensaje de seguimiento según cómo viene el club (textos aprobados el 07/12/2026). */
function mensajeSeguimiento(c, e, luz) {
  const nombre = String(c.contacto?.nombre || '').split(' ')[0] || '';
  const hola = `¡Hola${nombre ? ` ${nombre}` : ''}!`;
  if (e.estado === 'por_vencer') {
    const plan = planPorId(c.plan_actual) || planPorId('ct');
    return `${hola} A ${c.nombre} le quedan ${e.dias} días de prueba. ¿Seguimos? El plan ${plan.nombre} sale ${precioDe(plan.id).etiqueta}. Si querés te paso los datos para transferir, o desde Mi suscripción podés subir el comprobante.`;
  }
  if (luz === 'verde') return `${hola} Vi que ya están usando Virtual.Club en ${c.nombre} 🙌 ¿Cómo les va? Si querés te muestro cómo sacar el informe PDF del partido o cómo citar al grupo en un minuto.`;
  if (luz === 'amarillo' && !Number(c.jugadores)) return `${hola} Te escribo de Virtual.Club. Vi que creaste ${c.nombre} pero todavía no cargaste el plantel. ¿Te paso la planilla para cargarlo de una? En 10 minutos lo dejamos andando.`;
  return `${hola} ¿Cómo va todo en ${c.nombre}? Hace unos días que no entran a Virtual.Club. ¿Hubo algo que no les cerró?${e.esPrueba && e.dias != null ? ` Te quedan ${e.dias} días de prueba y` : ''} te ayudo con lo que necesites.`;
}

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
          const base = wa(c.contacto?.whatsapp);
          const link = base && !c.socio_fundador ? `${base}?text=${encodeURIComponent(mensajeSeguimiento(c, e, luz))}` : base;
          return (
            <div key={c.id} className="pal-fila" role="row">
              <span className="pal-club"><i className={`pal-luz ${luz}`} title={SEMAFORO[luz] || 'Socio fundador'} />
                <span><b>{c.nombre}</b><small>{[c.contacto?.nombre, c.contacto?.ciudad].filter(Boolean).join(' · ') || '—'}{link && <> · <a href={link} target="_blank" rel="noreferrer" title="Abre WhatsApp con el mensaje de seguimiento escrito">Escribirle</a></>}
                  {!link && c.contacto?.email && <> · <a href={`mailto:${c.contacto.email}?subject=${encodeURIComponent('Tu prueba de Virtual.Club')}&body=${encodeURIComponent(mensajeSeguimiento(c, e, luz))}`} title="No dejó WhatsApp: le escribís por mail">Mail</a></>}</small></span></span>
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
