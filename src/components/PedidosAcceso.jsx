import React, { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { Icono } from '../iconos';

/* PEDIDOS DE ACCESO · los que entraron a la app y piden sumarse a este club
 * (desde la Bienvenida, "Mi club ya usa Virtual.Club"). Lo ven el manager y
 * la administración en Mi staff. Aprobar le da el rol y las categorías al
 * usuario y la próxima vez que entra ya está adentro del club.
 */

const ROLES = [['ct', 'Cuerpo técnico'], ['admin', 'Administración'], ['tesorero', 'Tesorería']];
const hace = (iso) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
};

function Pedido({ p, categorias, onListo }) {
  const [rol, setRol] = useState(['ct', 'admin', 'tesorero'].includes(p.rol) ? p.rol : 'ct');
  const pedida = categorias.find((c) => c.toLowerCase() === String(p.categoria || '').trim().toLowerCase());
  const [cats, setCats] = useState(pedida ? [pedida] : []);
  const [nota, setNota] = useState('');
  const [rechazando, setRechazando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const resolver = async (aprobar) => {
    setEnviando(true); setError('');
    const { error: err } = await supabase.rpc('resolver_pedido_acceso', { p_id: p.id, p_aprobar: aprobar, p_rol: rol, p_categorias: rol === 'ct' ? cats : [], p_nota: nota.trim() });
    setEnviando(false);
    if (err) return setError('No se pudo guardar. Probá de nuevo.');
    onListo();
  };
  return (
    <div className="pa-pedido">
      <div className="pa-quien">
        <span className="pa-ini">{String(p.nombre || p.email || '?').charAt(0).toUpperCase()}</span>
        <div>
          <b>{p.nombre || 'Sin nombre'}</b>
          <small>{p.email} · {hace(p.created_at)}</small>
          <small>Pide entrar como <b>{ROLES.find(([k]) => k === p.rol)?.[1] || 'staff'}</b>{p.categoria ? ` · ${p.categoria}` : ''}</small>
          {p.mensaje && <p className="pa-msj">"{p.mensaje}"</p>}
        </div>
      </div>
      {!rechazando ? (
        <>
          <div className="pa-fila">
            <span className="m-rotulo">Darle acceso como</span>
            <div className="m-seg m-seg-chico">{ROLES.map(([k, t]) => <button key={k} type="button" aria-pressed={rol === k} onClick={() => setRol(k)}>{t}</button>)}</div>
          </div>
          {rol === 'ct' && categorias.length > 0 && (
            <div className="pa-fila">
              <span className="m-rotulo">Categorías que va a ver</span>
              <div className="bt-chips">{categorias.map((c) => (
                <button key={c} type="button" className="mc-chip" aria-pressed={cats.includes(c)} onClick={() => setCats((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]))}>{c}</button>
              ))}</div>
            </div>
          )}
          {error && <p className="bv-error">{error}</p>}
          <div className="pa-botones">
            <button type="button" className="m-btn m-btn-p" disabled={enviando || (rol === 'ct' && categorias.length > 0 && cats.length === 0)} onClick={() => resolver(true)}><Icono nombre="listo" size={15} />Aprobar</button>
            <button type="button" className="m-btn m-btn-s" disabled={enviando} onClick={() => setRechazando(true)}>Rechazar</button>
          </div>
        </>
      ) : (
        <>
          <input className="m-input" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Una nota para esta persona (opcional)" />
          <div className="pa-botones">
            <button type="button" className="m-btn m-btn-s pa-rechazar" disabled={enviando} onClick={() => resolver(false)}>Rechazar el pedido</button>
            <button type="button" className="m-btn m-btn-s" onClick={() => setRechazando(false)}>Volver</button>
          </div>
        </>
      )}
    </div>
  );
}

export default function PedidosAcceso({ clubId, categorias = [], onCambio }) {
  const [pedidos, setPedidos] = useState([]);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!clubId) return undefined;
    let vivo = true;
    supabase.from('solicitudes_acceso').select('id, user_id, nombre, email, rol, categoria, mensaje, created_at')
      .eq('club_id', clubId).eq('estado', 'pendiente').order('created_at')
      .then(({ data }) => { if (vivo) setPedidos(data || []); });
    return () => { vivo = false; };
  }, [clubId, vuelta]);
  if (!pedidos.length) return null;
  return (
    <section className="m-card pa-caja">
      <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="usuarios" size={15} />Pedidos de acceso</span><span className="pa-n">{pedidos.length}</span></div>
      <p className="pa-sub">Personas que entraron a Virtual.Club y dicen ser de tu club. Aprobá sólo a quien conocés.</p>
      {pedidos.map((p) => <Pedido key={p.id} p={p} categorias={categorias} onListo={() => { setVuelta((x) => x + 1); onCambio?.(); }} />)}
    </section>
  );
}
