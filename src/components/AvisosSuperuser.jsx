import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabase';
import { Icono } from '../iconos';
import { estadoSuscripcion, fechaCorta } from '../utils/planes';

/* AVISOS DE VIRTUAL.CLUB · sólo el superusuario, en el encabezado (también en
 * la Vista global, donde no hay campanita de club).
 *   · De avisos_sistema: club nuevo (registro o bienvenida), usuario nuevo
 *     sin club y pedido de acceso. Se marcan como vistos.
 *   · Calculados de los clubes: prueba o suscripción por vencer, en gracia o
 *     en solo lectura (los fundadores no). Se van solos cuando se renueva.
 */

const TIPOS = {
  club_nuevo: { ico: 'club', tono: 'ok', t: (d) => `Club nuevo: ${d.club || 'sin nombre'}` },
  usuario_nuevo: { ico: 'usuario', tono: 'info', t: () => 'Usuario nuevo sin club' },
  pedido_acceso: { ico: 'usuarios', tono: 'info', t: (d) => `Pedido de acceso a ${d.club || 'un club'}` },
  pago_informado: { ico: 'recibo', tono: 'ok', t: (d) => `${d.club || 'Un club'} informó un pago` },
};
const ORIGEN = { registro: 'se registró con mail', bienvenida: 'lo creó desde la bienvenida' };

const hace = (iso) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 6e4);
  if (min < 60) return `hace ${Math.max(1, min)} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
};
const waDe = (n) => {
  const dig = String(n || '').replace(/\D/g, '');
  if (dig.length < 8) return null;
  return `https://wa.me/${dig.startsWith('54') ? dig : `549${dig.replace(/^0/, '').replace(/^15/, '')}`}`;
};

function itemsDeClubes(clubes, ahora = new Date()) {
  return (clubes || []).filter((c) => !c.socio_fundador).map((c) => ({ c, e: estadoSuscripcion(c, ahora) }))
    .filter(({ e }) => ['por_vencer', 'gracia', 'solo_lectura'].includes(e.estado))
    .map(({ c, e }) => {
      const que = e.esPrueba ? 'La prueba' : 'La suscripción';
      const t = e.estado === 'por_vencer' ? `${que} de ${c.nombre} ${e.dias === 0 ? 'vence hoy' : `vence en ${e.dias} ${e.dias === 1 ? 'día' : 'días'}`}`
        : e.estado === 'gracia' ? `${c.nombre} venció: en gracia ${e.dias + 1} ${e.dias === 0 ? 'día' : 'días'} más`
          : `${c.nombre} está en solo lectura`;
      return { id: `susc-${c.id}`, ico: e.estado === 'por_vencer' ? 'reloj' : 'aviso', tono: e.estado === 'por_vencer' ? 'aviso' : 'mal', t,
        sub: `Vence ${fechaCorta(e.vence)}${c.contacto?.nombre ? ` · ${c.contacto.nombre}` : ''}`, wa: waDe(c.contacto?.whatsapp), urgente: true };
    });
}

export default function AvisosSuperuser() {
  const navigate = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [avisos, setAvisos] = useState([]);
  const [clubes, setClubes] = useState([]);
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    let vivo = true;
    const desde = new Date(Date.now() - 30 * 864e5).toISOString();
    Promise.all([
      supabase.from('avisos_sistema').select('id, tipo, club_id, datos, creado_at, visto_at').gte('creado_at', desde).order('creado_at', { ascending: false }).limit(40),
      supabase.from('clubes').select('id, nombre, plan_actual, suscripcion_activa, fecha_vencimiento, socio_fundador, contacto'),
    ]).then(([a, c]) => { if (vivo) { setAvisos(a.data || []); setClubes(c.data || []); } });
    return () => { vivo = false; };
  }, [vuelta]);

  const porClub = new Map(clubes.map((c) => [c.id, c]));
  const deSuscripcion = itemsDeClubes(clubes);
  const nuevos = avisos.filter((a) => !a.visto_at).length;
  const total = nuevos + deSuscripcion.length;

  const marcarVistos = async () => {
    const ids = avisos.filter((a) => !a.visto_at).map((a) => a.id);
    if (!ids.length) return;
    setAvisos((x) => x.map((a) => (a.visto_at ? a : { ...a, visto_at: new Date().toISOString() })));
    await supabase.from('avisos_sistema').update({ visto_at: new Date().toISOString() }).in('id', ids);
    setVuelta((v) => v + 1);
  };
  const ir = (ruta) => { setAbierto(false); navigate(ruta); };

  return (
    <div className="avs">
      <button type="button" className="m-icono-btn avs-btn" aria-label={`Avisos de Virtual.Club${total ? `: ${total}` : ''}`} aria-expanded={abierto} onClick={() => setAbierto((x) => !x)}>
        <Icono nombre="cohete" size={18} />
        {total > 0 && <span className={`avs-n${nuevos ? '' : ' solo-susc'}`}>{total > 99 ? '99+' : total}</span>}
      </button>
      {abierto && (
        <>
          <div className="avs-velo" onClick={() => setAbierto(false)} />
          <div className="m-card avs-panel" role="dialog" aria-label="Avisos de Virtual.Club">
            <div className="avs-cab">
              <div><div className="m-rotulo" style={{ color: 'var(--pt)' }}>Virtual.Club</div><b>Avisos</b></div>
              {nuevos > 0 && <button type="button" className="m-btn m-btn-s avs-vistos" onClick={marcarVistos}><Icono nombre="listo" size={14} />Marcar vistos</button>}
            </div>
            <div className="avs-lista">
              {deSuscripcion.length > 0 && <div className="avs-grupo">Suscripciones</div>}
              {deSuscripcion.map((it) => (
                <div key={it.id} className={`avs-item ${it.tono}`}>
                  <span className="avs-ico"><Icono nombre={it.ico} size={16} /></span>
                  <button type="button" className="avs-txt" onClick={() => ir('/admin/suscripciones')}><b>{it.t}</b><small>{it.sub}</small></button>
                  {it.wa && <a className="avs-wa" href={it.wa} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp"><Icono nombre="whatsapp" size={16} /></a>}
                </div>
              ))}
              {avisos.length > 0 && <div className="avs-grupo">Altas y pedidos · últimos 30 días</div>}
              {avisos.map((a) => {
                const tipo = TIPOS[a.tipo] || { ico: 'info', tono: 'info', t: () => a.tipo };
                const d = a.datos || {};
                const club = porClub.get(a.club_id);
                const wa = a.tipo === 'club_nuevo' ? waDe(club?.contacto?.whatsapp) : null;   // en un pedido, el contacto del club no es el que pide
                const sub = [d.email, ORIGEN[d.origen], club?.contacto?.ciudad, hace(a.creado_at)].filter(Boolean).join(' · ');
                return (
                  <div key={a.id} className={`avs-item ${tipo.tono}${a.visto_at ? ' visto' : ''}`}>
                    <span className="avs-ico"><Icono nombre={tipo.ico} size={16} /></span>
                    <button type="button" className="avs-txt" onClick={() => ir(a.tipo === 'usuario_nuevo' ? '/usuarios' : '/admin/suscripciones')}>
                      <b>{tipo.t(d)}</b><small>{sub}</small>
                    </button>
                    {wa && <a className="avs-wa" href={wa} target="_blank" rel="noreferrer" aria-label="Escribir por WhatsApp"><Icono nombre="whatsapp" size={16} /></a>}
                  </div>
                );
              })}
              {!avisos.length && !deSuscripcion.length && <div className="avs-vacio">Sin novedades. Cuando alguien se registre, cree un club o pida acceso, aparece acá.</div>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
