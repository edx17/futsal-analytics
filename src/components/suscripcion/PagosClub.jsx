import React, { useEffect, useState } from 'react';
import { supabase } from '../../supabase';
import { PLANES, precioDe, renovar, fechaCorta, formatARS } from '../../utils/planes';

/* PAGOS DE UN CLUB (superusuario, en "Gestionar" de Suscripciones): registrar
 * un pago (el vencimiento nuevo se calcula solo), confirmar o rechazar los que
 * informó el club con su comprobante, y el historial. */

const MEDIOS = [['transferencia', 'Transferencia'], ['mercadopago', 'Mercado Pago'], ['efectivo', 'Efectivo'], ['otro', 'Otro']];
const ESTADO = { informado: 'Informado por el club', confirmado: 'Confirmado', rechazado: 'Rechazado' };
const plata = (m, moneda) => (m == null ? '—' : moneda === 'USD' ? `USD ${Number(m)}` : formatARS(Number(m)));

export default function PagosClub({ club, onCambio }) {
  const [pagos, setPagos] = useState([]);
  const [vuelta, setVuelta] = useState(0);
  const planInicial = PLANES.some((p) => p.id === club.plan_actual) ? club.plan_actual : 'ct';
  const [f, setF] = useState({ plan: planInicial, ciclo: 'mensual', meses: 1, moneda: 'ARS', monto: precioDe(planInicial, 'mensual')?.ars || '', medio: 'transferencia', nota: '', informado: null });
  const [msj, setMsj] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    supabase.from('suscripcion_pagos').select('*').eq('club_id', club.id).order('created_at', { ascending: false }).limit(20)
      .then(({ data }) => setPagos(data || []));
  }, [club.id, vuelta]);

  const cambiar = (k, v) => setF((x) => {
    const n = { ...x, [k]: v };
    if (k === 'ciclo') { n.meses = v === 'anual' ? 12 : 1; n.moneda = v === 'anual' ? 'USD' : x.moneda; }
    if (k === 'plan' || k === 'ciclo' || k === 'moneda') { const p = precioDe(n.plan, n.ciclo); n.monto = n.moneda === 'USD' ? p?.usd : p?.ars ?? ''; }
    return n;
  });
  const nuevoVence = renovar(club.fecha_vencimiento, { meses: Number(f.meses) || 1 });

  const verComprobante = async (ruta) => {
    const { data } = await supabase.storage.from('comprobantes').createSignedUrl(ruta, 300);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener');
  };
  const confirmarDesde = (p) => setF((x) => ({ ...x, plan: p.plan || x.plan, ciclo: p.ciclo || x.ciclo, meses: p.ciclo === 'anual' ? 12 : 1, moneda: p.moneda, monto: p.monto ?? x.monto, medio: p.medio || x.medio, informado: p.id }));
  const registrar = async () => {
    setEnviando(true); setMsj('');
    const { data, error } = await supabase.rpc('registrar_pago', { p_club: club.id, p_monto: Number(f.monto) || null, p_moneda: f.moneda, p_medio: f.medio, p_plan: f.plan, p_ciclo: f.ciclo, p_meses: Number(f.meses), p_nota: f.nota, p_informado: f.informado });
    setEnviando(false);
    if (error) return setMsj(`No se pudo registrar: ${error.message}`);
    setMsj(`Pago registrado. Vence el ${fechaCorta(String(data))}.`);
    setF((x) => ({ ...x, informado: null, nota: '' }));
    setVuelta((v) => v + 1); onCambio?.();
  };
  const rechazar = async (p) => {
    const nota = window.prompt('¿Por qué se rechaza? (lo ve el club)') ?? null;
    if (nota === null) return;
    await supabase.rpc('rechazar_pago', { p_id: p.id, p_nota: nota });
    setVuelta((v) => v + 1);
  };

  return (
    <div className="pgc">
      <div className="pgc-tit">{f.informado ? 'Confirmar el pago informado' : 'Registrar un pago'}</div>
      <div className="pgc-grid">
        <label>Plan<select className="m-input" value={f.plan} onChange={(e) => cambiar('plan', e.target.value)}>{PLANES.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label>Ciclo<select className="m-input" value={f.ciclo} onChange={(e) => cambiar('ciclo', e.target.value)}><option value="mensual">Mensual</option><option value="anual">Anual</option></select></label>
        <label>Meses<input className="m-input" type="number" min="1" max="36" value={f.meses} onChange={(e) => cambiar('meses', e.target.value)} /></label>
        <label>Moneda<select className="m-input" value={f.moneda} onChange={(e) => cambiar('moneda', e.target.value)}><option>ARS</option><option>USD</option></select></label>
        <label>Monto<input className="m-input" type="number" min="0" value={f.monto} onChange={(e) => cambiar('monto', e.target.value)} /></label>
        <label>Medio<select className="m-input" value={f.medio} onChange={(e) => cambiar('medio', e.target.value)}>{MEDIOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label className="pgc-ancho">Nota<input className="m-input" value={f.nota} onChange={(e) => cambiar('nota', e.target.value)} placeholder="Opcional" /></label>
      </div>
      <div className="pgc-vence">Vence hoy: <b>{club.fecha_vencimiento ? fechaCorta(String(club.fecha_vencimiento)) : 'sin fecha'}</b> → con este pago: <b>{fechaCorta(nuevoVence)}</b></div>
      <div className="pgc-botones">
        <button type="button" className="m-btn m-btn-p" disabled={enviando} onClick={registrar}>{enviando ? 'Guardando…' : f.informado ? 'Confirmar y extender' : 'Registrar y extender'}</button>
        {f.informado && <button type="button" className="m-btn m-btn-s" onClick={() => setF((x) => ({ ...x, informado: null }))}>Cancelar</button>}
      </div>
      {msj && <p className="pgc-msj">{msj}</p>}

      <div className="pgc-tit">Historial</div>
      {pagos.length === 0 ? <p className="pgc-vacio">Todavía no hay pagos.</p> : pagos.map((p) => (
        <div key={p.id} className={`pgc-pago ${p.estado}`}>
          <span><span><b>{plata(p.monto, p.moneda)}</b> · {MEDIOS.find(([k]) => k === p.medio)?.[1] || p.medio || '—'}{p.plan ? ` · ${String(p.plan).toUpperCase()} ${p.ciclo || ''}` : ''}</span>
            <small>{fechaCorta(String(p.fecha))} · {ESTADO[p.estado]}{p.hasta ? ` · hasta ${fechaCorta(String(p.hasta))}` : ''}{p.nota ? ` · ${p.nota}` : ''}</small></span>
          <span className="pgc-acc">
            {p.comprobante && <button type="button" className="mb-enlace" onClick={() => verComprobante(p.comprobante)}>Comprobante</button>}
            {p.estado === 'informado' && <><button type="button" className="mb-enlace" onClick={() => confirmarDesde(p)}>Confirmar</button><button type="button" className="mb-enlace pgc-rech" onClick={() => rechazar(p)}>Rechazar</button></>}
          </span>
        </div>
      ))}
    </div>
  );
}
