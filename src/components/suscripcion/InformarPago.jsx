import React, { useEffect, useState } from 'react';
import { supabase } from '../../supabase';
import { precioDe, fechaCorta, formatARS } from '../../utils/planes';
import { Icono } from '../../iconos';

/* "YA PAGUÉ" del club (Mi suscripción): sube el comprobante y queda informado
 * hasta que Virtual.Club lo confirma; ahí se extiende el vencimiento. */

const ESTADO = { informado: 'En revisión', confirmado: 'Confirmado', rechazado: 'Rechazado' };

export default function InformarPago({ club, planId, ciclo }) {
  const [archivo, setArchivo] = useState(null);
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [msj, setMsj] = useState('');
  const [pagos, setPagos] = useState([]);
  const [vuelta, setVuelta] = useState(0);
  const precio = precioDe(planId, ciclo);

  useEffect(() => {
    if (!club?.id) return;
    supabase.from('suscripcion_pagos').select('id, fecha, monto, moneda, estado, hasta, nota').eq('club_id', club.id)
      .order('created_at', { ascending: false }).limit(6).then(({ data }) => setPagos(data || []));
  }, [club?.id, vuelta]);

  const enviar = async () => {
    if (!archivo) return setMsj('Elegí la foto o el PDF del comprobante.');
    if (archivo.size > 8 * 1024 * 1024) return setMsj('El archivo pesa más de 8 MB.');
    setEnviando(true); setMsj('');
    const ruta = `${club.id}/${Date.now()}-${archivo.name.replace(/[^\w.-]+/g, '_').slice(-60)}`;
    const { error: e1 } = await supabase.storage.from('comprobantes').upload(ruta, archivo, { contentType: archivo.type || undefined });
    if (e1) { setEnviando(false); return setMsj(`No se pudo subir el comprobante (${e1.message}).`); }
    const { error: e2 } = await supabase.rpc('informar_pago', {
      p_monto: ciclo === 'anual' ? precio?.usd : precio?.ars, p_moneda: ciclo === 'anual' ? 'USD' : 'ARS',
      p_medio: 'transferencia', p_plan: planId, p_ciclo: ciclo, p_comprobante: ruta, p_nota: nota,
    });
    setEnviando(false);
    if (e2) return setMsj(`No se pudo avisar el pago (${e2.message}).`);
    setArchivo(null); setNota(''); setMsj('¡Listo! Lo revisamos y te extendemos el acceso. Te avisamos cuando esté confirmado.');
    setVuelta((v) => v + 1);
  };

  return (
    <div className="su-via ipg">
      <span className="m-rotulo"><Icono nombre="recibo" size={13} />Ya pagué · subir el comprobante</span>
      <label className="ipg-archivo"><input type="file" accept="image/*,application/pdf" onChange={(e) => setArchivo(e.target.files?.[0] || null)} />
        <span>{archivo ? archivo.name : 'Elegir foto o PDF del comprobante'}</span></label>
      <input className="m-input" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota (opcional): fecha, desde qué cuenta…" />
      <button type="button" className="m-btn m-btn-p" disabled={enviando} onClick={enviar}><Icono nombre="subir" size={15} />{enviando ? 'Enviando…' : 'Enviar comprobante'}</button>
      {msj && <small className="ct-ayuda">{msj}</small>}
      {pagos.length > 0 && (
        <div className="ipg-hist">
          {pagos.map((p) => (
            <div key={p.id} className={`pgc-pago ${p.estado}`}>
              <span><b>{p.monto == null ? '—' : p.moneda === 'USD' ? `USD ${Number(p.monto)}` : formatARS(Number(p.monto))}</b>
                <small>{fechaCorta(String(p.fecha))} · {ESTADO[p.estado]}{p.hasta ? ` · acceso hasta ${fechaCorta(String(p.hasta))}` : ''}{p.estado === 'rechazado' && p.nota ? ` · ${p.nota}` : ''}</small></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
