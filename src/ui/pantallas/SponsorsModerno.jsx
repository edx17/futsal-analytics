import React, { useState } from 'react';
import { Icono } from '../../iconos';

/* SPONSORS · interfaz moderna
 *
 * Sólo la vista: guardar sponsors y registrar cobros (con la comisión que va
 * a Tesorería) siguen en pages/Sponsors.jsx.
 * Lo nuevo: lo que se cobró de cada sponsor en el año y el último cobro (antes
 * los cobros se guardaban pero no se veían en ningún lado), cuánto aportan
 * por mes los activos, y los acuerdos que vencen pronto. El filtro filtra
 * todo, números incluidos. */

const PERIODO = { mensual: 'por mes', anual: 'por año', unico: 'pago único', especie: 'en especie' };
const FILTROS = [['activos', 'Activos'], ['vencen', 'Vencen'], ['todos', 'Todos'], ['bajas', 'Bajas']];
const plata = (n) => `$${(Number(n) || 0).toLocaleString('es-AR')}`;
const ddmmaa = (iso) => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}/${String(iso).slice(2, 4)}` : '');
const diasHasta = (iso) => (iso ? Math.ceil((new Date(`${String(iso).slice(0, 10)}T12:00:00`) - new Date()) / 86400000) : null);
/* Lo que aporta por mes, para sumar acuerdos con distinta periodicidad. */
const porMes = (s) => (s.periodicidad === 'mensual' ? Number(s.monto_aporte) || 0 : s.periodicidad === 'anual' ? (Number(s.monto_aporte) || 0) / 12 : 0);
const vencePronto = (s) => { const d = diasHasta(s.fecha_vencimiento); return d != null && d >= 0 && d <= 30; };

function Sponsor({ s, cobros, puedeEditar, editar, cobrar }) {
  const d = diasHasta(s.fecha_vencimiento);
  const vencido = d != null && d < 0;
  const anio = String(new Date().getFullYear());
  const delAnio = cobros.filter((c) => String(c.fecha_pago || '').startsWith(anio));
  const cobrado = delAnio.reduce((t, c) => t + (Number(c.monto) || 0), 0);
  const canjes = delAnio.filter((c) => c.metodo_pago === 'Especie').length;
  const ultimo = cobros[0];
  return (
    <article className={vencido ? 'm-card sp-ficha vencido' : 'm-card sp-ficha'}>
      <header className="ms-cab">
        <span className="pl-avatar">{(s.nombre || '?').slice(0, 2).toUpperCase()}</span>
        <div className="ms-nom"><b>{s.nombre}</b><small>{s.contacto_nombre || 'Sin contacto'}</small></div>
        {puedeEditar && <button type="button" className="tn-ico" aria-label="Editar el sponsor" onClick={() => editar(s)}><Icono nombre="editar" size={15} /></button>}
      </header>
      <div className="em-monto"><small>Acuerdo</small><b>{s.periodicidad === 'especie' ? 'Canje' : plata(s.monto_aporte)}<span> {PERIODO[s.periodicidad] || s.periodicidad}</span></b></div>
      <div className="en-chips">
        <span className={s.estado === 'activo' ? 'dc-estado ok' : 'dc-estado borde'}>{s.estado === 'activo' ? 'Activo' : s.estado === 'baja' ? 'Baja' : 'Pausado'}</span>
        {d == null
          ? <span className="pl-tag">Sin vencimiento</span>
          : <span className={vencido ? 'dc-estado susp' : d <= 30 ? 'dc-estado borde' : 'pl-tag'}><Icono nombre="calendario" size={12} />{vencido ? `Venció el ${ddmmaa(s.fecha_vencimiento)}` : d === 0 ? 'Vence hoy' : `Vence en ${d} ${d === 1 ? 'día' : 'días'}`}</span>}
      </div>
      <div className="sp-cobros">
        <div><small>Cobrado en {anio}</small><b>{plata(cobrado)}</b>{canjes > 0 && <span>+ {canjes} {canjes === 1 ? 'canje' : 'canjes'}</span>}</div>
        <div><small>Último cobro</small>{ultimo ? <b>{ddmmaa(ultimo.fecha_pago)}</b> : <span className="mb-mut">Ninguno todavía</span>}{ultimo && <span>{ultimo.metodo_pago === 'Especie' ? 'Canje' : plata(ultimo.monto)}</span>}</div>
      </div>
      {puedeEditar && <button type="button" className="m-btn m-btn-s" onClick={() => cobrar(s)}><Icono nombre="efectivo" size={15} />Registrar cobro</button>}
    </article>
  );
}

function ModalSponsor({ v }) {
  const { formSponsor, setFormSponsor, setModalSponsor, guardarSponsor, cargando } = v;
  const f = formSponsor;
  const set = (k) => (e) => setFormSponsor({ ...f, [k]: e.target.value });
  return (
    <div className="tn-modal-fondo" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && !cargando && setModalSponsor(false)}>
      <div className="tn-modal" style={{ maxWidth: 500 }}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">Sponsors</div><h2>{f.id ? 'Editar sponsor' : 'Nuevo sponsor'}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={() => setModalSponsor(false)}><Icono nombre="cerrar" size={16} /></button>
        </div>
        <div className="tn-modal-cuerpo">
          <div className="np-campos">
            <label className="np-campo" style={{ gridColumn: '1 / -1' }}><span className="m-rotulo">Empresa o marca</span><input className="m-input" value={f.nombre ?? ''} onChange={set('nombre')} /></label>
            <label className="np-campo" style={{ gridColumn: '1 / -1' }}><span className="m-rotulo">Persona de contacto</span><input className="m-input" value={f.contacto_nombre ?? ''} onChange={set('contacto_nombre')} /></label>
            <label className="np-campo"><span className="m-rotulo">Monto acordado ($)</span><input className="m-input" type="number" inputMode="decimal" value={f.monto_aporte ?? ''} onChange={set('monto_aporte')} /></label>
            <label className="np-campo"><span className="m-rotulo">Periodicidad</span>
              <select className="m-input" value={f.periodicidad} onChange={set('periodicidad')}><option value="mensual">Mensual</option><option value="anual">Anual</option><option value="unico">Pago único</option><option value="especie">En especie o canje</option></select>
            </label>
            <label className="np-campo"><span className="m-rotulo">Estado</span>
              <select className="m-input" value={f.estado} onChange={set('estado')}><option value="activo">Activo</option><option value="inactivo">Pausado</option><option value="baja">Baja</option></select>
            </label>
            <label className="np-campo"><span className="m-rotulo">Vence</span><input className="m-input" type="date" value={f.fecha_vencimiento ?? ''} onChange={set('fecha_vencimiento')} /></label>
          </div>
        </div>
        <div className="tn-modal-pie">
          <button type="button" className="m-btn m-btn-s" onClick={() => setModalSponsor(false)}>Cancelar</button>
          <button type="button" className="m-btn m-btn-p" onClick={guardarSponsor} disabled={cargando}>{cargando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  );
}

function ModalCobro({ v }) {
  const { modalPago, setModalPago, formPago, setFormPago, registrarPago, cargando, jugadores } = v;
  const f = formPago;
  const set = (k) => (e) => setFormPago({ ...f, [k]: e.target.value });
  const especie = f.metodo_pago === 'Especie';
  const comision = !especie && f.aplicaComision && Number(f.monto) > 0 && Number(f.porcentajeComision) > 0
    ? (Number(f.monto) * Number(f.porcentajeComision)) / 100 : null;
  const cerrar = () => setModalPago({ visible: false, sponsor: null });
  return (
    <div className="tn-modal-fondo" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && !cargando && cerrar()}>
      <div className="tn-modal" style={{ maxWidth: 500 }}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">Registrar cobro</div><h2>{modalPago.sponsor?.nombre}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={cerrar}><Icono nombre="cerrar" size={16} /></button>
        </div>
        <div className="tn-modal-cuerpo">
          <div className="m-seg" role="group" aria-label="Cómo pagó">
            {[['Transferencia', 'Transferencia'], ['Efectivo', 'Efectivo'], ['Especie', 'Canje']].map(([k, t]) => (
              <button key={k} type="button" aria-pressed={f.metodo_pago === k} onClick={() => setFormPago({ ...f, metodo_pago: k, aplicaComision: k === 'Especie' ? false : f.aplicaComision })}>{t}</button>
            ))}
          </div>
          <div className="np-campos">
            <label className="np-campo"><span className="m-rotulo">Fecha</span><input className="m-input" type="date" value={f.fecha_pago} onChange={set('fecha_pago')} /></label>
            {!especie && <label className="np-campo"><span className="m-rotulo">Monto ($)</span><input className="m-input" type="number" inputMode="decimal" value={f.monto} onChange={set('monto')} /></label>}
          </div>
          <label className="np-campo"><span className="m-rotulo">{especie ? 'Qué entregó' : 'Detalle (opcional)'}</span>
            <textarea className="m-input" rows={2} value={f.descripcion} onChange={set('descripcion')} placeholder={especie ? 'Ej: 10 pelotas y 5 pecheras' : 'Detalles del cobro'} />
          </label>
          {!especie && (
            <div className="sp-comision">
              <label className="sp-check"><input type="checkbox" checked={f.aplicaComision} onChange={(e) => setFormPago({ ...f, aplicaComision: e.target.checked })} />Paga comisión a quien lo trajo</label>
              {f.aplicaComision && (
                <div className="np-campos">
                  <label className="np-campo"><span className="m-rotulo">Comisión (%)</span><input className="m-input" type="number" inputMode="decimal" placeholder="Ej: 10" value={f.porcentajeComision} onChange={set('porcentajeComision')} /></label>
                  <label className="np-campo"><span className="m-rotulo">Lo trajo</span>
                    <select className="m-input" value={f.tipoReferido} onChange={set('tipoReferido')}><option value="jugador">Un jugador (viático)</option><option value="externo">Un agente o externo</option></select>
                  </label>
                  {f.tipoReferido === 'jugador'
                    ? <label className="np-campo" style={{ gridColumn: '1 / -1' }}><span className="m-rotulo">Jugador</span>
                        <select className="m-input" value={f.jugadorReferidoId} onChange={set('jugadorReferidoId')}><option value="">Elegí un jugador</option>{jugadores.map((j) => <option key={j.id} value={j.id}>{j.apellido}, {j.nombre}</option>)}</select>
                      </label>
                    : <label className="np-campo" style={{ gridColumn: '1 / -1' }}><span className="m-rotulo">Nombre</span><input className="m-input" value={f.nombreReferidoExterno} onChange={set('nombreReferidoExterno')} placeholder="Nombre completo" /></label>}
                  {comision != null && <small className="ct-ayuda" style={{ gridColumn: '1 / -1' }}>Se carga un egreso de {plata(comision.toFixed(2))} en Tesorería.</small>}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="tn-modal-pie">
          <button type="button" className="m-btn m-btn-s" onClick={cerrar}>Cancelar</button>
          <button type="button" className="m-btn m-btn-p" onClick={registrarPago} disabled={cargando}>{cargando ? 'Registrando…' : 'Confirmar cobro'}</button>
        </div>
      </div>
    </div>
  );
}

export default function SponsorsModerno({ v }) {
  const { sponsors, pagos, puedeEditar, nuevo, editar, cobrar, modalSponsor, modalPago } = v;
  const [filtro, setFiltro] = useState('activos');

  const visibles = sponsors.filter((s) => (
    filtro === 'activos' ? s.estado === 'activo'
      : filtro === 'vencen' ? s.estado === 'activo' && vencePronto(s)
        : filtro === 'bajas' ? s.estado !== 'activo' : true));
  const ids = new Set(visibles.map((s) => s.id));
  const cobrosDe = (id) => pagos.filter((p) => p.sponsor_id === id);
  const anio = String(new Date().getFullYear());
  const cobradoAnio = pagos.filter((p) => ids.has(p.sponsor_id) && String(p.fecha_pago || '').startsWith(anio)).reduce((t, p) => t + (Number(p.monto) || 0), 0);
  const mensual = visibles.filter((s) => s.estado === 'activo').reduce((t, s) => t + porMes(s), 0);
  const porVencer = visibles.filter((s) => s.estado === 'activo' && vencePronto(s)).length;

  return (
    <div className="sp">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Administración · alianzas comerciales</div>
          <h1 className="m-titulo m-titulo-punto">Sponsors</h1>
        </div>
        {puedeEditar && <button type="button" className="m-btn m-btn-p" onClick={nuevo}><Icono nombre="agregar" size={15} />Nuevo sponsor</button>}
      </div>

      {sponsors.length === 0 ? (
        <div className="m-card fs-sec em-vacio">
          <Icono nombre="sponsors" size={28} />
          <b>Todavía no hay sponsors cargados</b>
          <span>Cargá cada acuerdo con su monto y su vencimiento. Cada cobro entra a Tesorería y, si alguien lo trajo, se le carga la comisión.</span>
          {puedeEditar && <button type="button" className="m-btn m-btn-p" onClick={nuevo}><Icono nombre="agregar" size={15} />Cargar el primero</button>}
        </div>
      ) : (
        <>
          <div className="en-kpis">
            <div className="m-card"><small>Sponsors</small><b>{visibles.length}</b></div>
            <div className="m-card"><small>Aportan por mes</small><b>{plata(Math.round(mensual))}</b></div>
            <div className="m-card"><small>Cobrado en {anio}</small><b className="ok">{plata(cobradoAnio)}</b></div>
            <div className="m-card"><small>Vencen en 30 días</small><b className={porVencer ? 'aviso' : ''}>{porVencer}</b></div>
          </div>

          <div className="m-card fs-barra">
            <div className="m-seg" role="group" aria-label="Qué sponsors">
              {FILTROS.map(([k, t]) => <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>)}
            </div>
          </div>

          {visibles.length === 0
            ? <div className="mb-vacio"><Icono nombre="info" size={16} />Ningún sponsor coincide con el filtro.</div>
            : <div className="ms-grilla">{visibles.map((s) => <Sponsor key={s.id} s={s} cobros={cobrosDe(s.id)} puedeEditar={puedeEditar} editar={editar} cobrar={cobrar} />)}</div>}
        </>
      )}

      {puedeEditar && modalSponsor && <ModalSponsor v={v} />}
      {puedeEditar && modalPago.visible && <ModalCobro v={v} />}
    </div>
  );
}
