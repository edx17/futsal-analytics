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

/* Mensaje de seguimiento según cómo viene el club (textos aprobados el 07/12/2026).
 * Devuelve { asunto, texto }: el asunto y la firma van sólo en el mail. */
const FIRMA = '\n\n—\nEdu Theunynck\nVirtual.Club · La app que le ordena la semana a tu club\nWhatsApp: +54 9 11 6718-2751';

function mensajeSeguimiento(c, e, luz) {
  const nombre = String(c.contacto?.nombre || '').split(' ')[0] || '';
  const hola = `¡Hola${nombre ? ` ${nombre}` : ''}!`;
  if (e.estado === 'por_vencer') {
    const plan = planPorId(c.plan_actual) || planPorId('ct');
    const quedan = e.dias === 1 ? 'queda 1 día' : `quedan ${e.dias} días`;
    return { asunto: e.dias === 0 ? 'Hoy termina tu prueba' : `Te ${quedan} de prueba`,
      texto: `${hola} ${e.dias === 0 ? `Hoy se termina la prueba de Virtual.Club en ${c.nombre}.` : `A ${c.nombre} le ${quedan} de prueba de Virtual.Club.`}\nSi les está sirviendo, el plan ${plan.nombre} sale ${precioDe(plan.id).etiqueta}. Pueden pagar por transferencia o Mercado Pago y subir el comprobante desde Mi suscripción: sigue todo igual, sin cortes y con lo que ya cargaron.\n¿Te paso los datos?` };
  }
  if (luz === 'verde') return { asunto: '¿Cómo vienen con Virtual.Club?',
    texto: `${hola} Soy Edu, de Virtual.Club. Vi que en ${c.nombre} ya arrancaron 💪\n¿Cómo vienen? Dos cosas que al principio ahorran mucho tiempo:\n• La citación: el mensaje para el grupo de WhatsApp sale armado en un minuto.\n• El informe del partido: un PDF que entiende cualquiera, para el cuerpo técnico o los jugadores.\nSi querés, te cuento cómo sacarlos.` };
  if (luz === 'amarillo' && !Number(c.jugadores)) return { asunto: 'Falta un paso para arrancar',
    texto: `${hola} Soy Edu, de Virtual.Club. Vi que crearon ${c.nombre}, pero todavía falta cargar el plantel, que es lo que hace andar todo lo demás.\nSi me pasás la lista (sirve una foto o un Excel), la cargamos juntos en 10 minutos. ¿Te sirve?` };
  return { asunto: '¿Les cerró Virtual.Club?',
    texto: `${hola} Soy Edu, de Virtual.Club. Hace unos días que no veo movimiento en ${c.nombre} y quería saber cómo vienen.\n¿Hubo algo que no les cerró o que no encontraron?${e.esPrueba && e.dias != null && e.dias >= 0 ? ` Les quedan ${e.dias} días de prueba: contame` : ' Contame'} qué necesitan y lo vemos juntos.` };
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
          const msj = mensajeSeguimiento(c, e, luz);
          const link = base && !c.socio_fundador ? `${base}?text=${encodeURIComponent(msj.texto)}` : base;
          return (
            <div key={c.id} className="pal-fila" role="row">
              <span className="pal-club"><i className={`pal-luz ${luz}`} title={SEMAFORO[luz] || 'Socio fundador'} />
                <span><b>{c.nombre}</b><small>{[c.contacto?.nombre, c.contacto?.ciudad].filter(Boolean).join(' · ') || '—'}{link && <> · <a href={link} target="_blank" rel="noreferrer" title="Abre WhatsApp con el mensaje de seguimiento escrito">Escribirle</a></>}
                  {!link && c.contacto?.email && <> · <a href={`mailto:${c.contacto.email}?subject=${encodeURIComponent(msj.asunto)}&body=${encodeURIComponent(msj.texto + FIRMA)}`} title="No dejó WhatsApp: le escribís por mail">Mail</a></>}</small></span></span>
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
