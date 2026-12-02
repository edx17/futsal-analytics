import React from 'react';
import { Icono } from '../../iconos';

/* TRANSFERENCIAS · interfaz moderna
 *
 * Sólo la vista: leer, registrar (RPC registrar_transferencia), retornar,
 * comprar y eliminar siguen en pages/Transferencias.jsx.
 *
 * Lo nuevo: el filtro de categoría filtra todo (números, préstamos e
 * historial); la vuelta de cada préstamo como barra de días; las notas del
 * préstamo a la vista (antes sólo se veían en la base); y los montos con su
 * moneda: las ventas en pesos y en dólares ya no se suman juntas. */

const ddmmaa = (iso) => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}/${String(iso).slice(2, 4)}` : '—');
const ddmm = (iso) => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}` : '');
const plata = (n, moneda = 'ARS') => {
  const v = Number(n) || 0;
  const s = moneda === 'USD' ? 'US$' : '$';
  if (Math.abs(v) >= 1e6) return `${s}${(v / 1e6).toFixed(1).replace('.', ',')}M`;
  if (Math.abs(v) >= 1e3) return `${s}${Math.round(v / 1e3)}K`;
  return `${s}${v.toLocaleString('es-AR')}`;
};
const TIPO = { Prestamo: ['Préstamo', 'prestamo'], Venta: ['Venta', 'venta'], Libre: ['Libre', 'libre'] };
const ESTADO = { Activo: 'ok', Comprado: 'ok', Retornado: '', Cerrada: '', Cancelada: 'alerta' };
const iniciales = (txt = '') => { const p = txt.trim().split(/\s+/); return ((p[0]?.[0] || '') + (p[1]?.[0] || p[0]?.[1] || '')).toUpperCase() || '?'; };

function Avatar({ info, chico }) {
  return <span className={chico ? 'pl-avatar tr-chico' : 'pl-avatar'}>{info.foto ? <img src={info.foto} alt="" loading="lazy" /> : iniciales(info.nombre)}</span>;
}

/* La vuelta del préstamo: del día que se fue (o llegó) al día que vuelve. */
function Vuelta({ t, diasHasta }) {
  const faltan = diasHasta(t.fecha_retorno);
  if (faltan == null) return <div className="en-vuelta"><span className="en-vuelta-txt"><span>Vuelta a definir</span></span></div>;
  const desde = diasHasta(t.fecha_movimiento);
  const total = desde == null ? null : faltan - desde;
  const pasados = desde == null ? null : -desde;
  const pct = total ? Math.min(100, Math.max(0, Math.round((pasados / total) * 100))) : 0;
  const vencida = faltan < 0;
  return (
    <div className={vencida ? 'en-vuelta vencida' : 'en-vuelta'}>
      <span className="en-vuelta-barra"><i style={{ width: `${vencida ? 100 : pct}%` }} /></span>
      <span className="en-vuelta-txt">
        <span>Desde el {ddmmaa(t.fecha_movimiento)}</span>
        <span>{vencida ? <>Tenía que volver hace <b>{-faltan}</b> {faltan === -1 ? 'día' : 'días'}</> : faltan === 0 ? <b>Vuelve hoy</b> : <>Vuelve en <b>{faltan}</b> {faltan === 1 ? 'día' : 'días'} · {ddmm(t.fecha_retorno)}</>}</span>
      </span>
    </div>
  );
}

function Prestamo({ t, v }) {
  const { infoJugador, diasHasta, handleRetornar, handleComprado, handleEliminar, verCategoria } = v;
  const info = infoJugador(t);
  const entrante = t.direccion === 'Entrante';
  return (
    <article className={`m-card tr-prestamo ${entrante ? 'entra' : 'sale'}`}>
      <header className="tr-cab">
        <Avatar info={info} />
        <div className="tr-nom">
          <h3>{info.dorsal != null && <span className="tr-dorsal">#{info.dorsal}</span>}{info.nombre}</h3>
          <div className="en-chips tr-chips">
            <span className={`tr-dir ${entrante ? 'entra' : 'sale'}`}><Icono nombre={entrante ? 'volver' : 'avanzar'} size={12} />{entrante ? 'Llegó a préstamo' : 'Cedido'}</span>
            {info.posicion && <span className="pl-tag">{info.posicion}</span>}
            {verCategoria && t.categoria && <span className="pl-tag">{t.categoria}</span>}
          </div>
        </div>
      </header>
      <div className="tr-club">{entrante ? 'Viene de' : 'Cedido a'} <b>{t.club_destino || '—'}</b></div>
      <Vuelta t={t} diasHasta={diasHasta} />
      <div className="tr-datos">
        {t.opcion_compra
          ? <span className="tr-op"><Icono nombre="listo" size={13} />Opción de compra {plata(t.opcion_compra, t.moneda)}{t.opcion_compra_vence ? ` · vence ${ddmmaa(t.opcion_compra_vence)}` : ''}</span>
          : <span className="mb-mut">Sin opción de compra</span>}
        {Number(t.monto) > 0 && <span>Cargo {plata(t.monto, t.moneda)}</span>}
        {t.compensacion_extra && <span><Icono nombre="sponsors" size={13} />{t.compensacion_extra}</span>}
      </div>
      {t.notas && <div className="tr-notas"><Icono nombre="nota" size={13} />{t.notas}</div>}
      <div className="en-acciones">
        <button type="button" className="m-btn m-btn-s" onClick={() => handleRetornar(t)}><Icono nombre="deshacer" size={15} />Retornó</button>
        {t.opcion_compra && <button type="button" className="m-btn m-btn-s" onClick={() => handleComprado(t)}><Icono nombre="listo" size={15} />Se compró</button>}
        <button type="button" className="tn-ico tr-borrar" aria-label="Eliminar movimiento" onClick={() => handleEliminar(t)}><Icono nombre="borrar" size={16} /></button>
      </div>
    </article>
  );
}

function Historial({ v }) {
  const { historial, filtroTipo, setFiltroTipo, infoJugador, handleEliminar, verCategoria } = v;
  return (
    <section className="m-card fs-sec">
      <div className="mb-cab">
        <span className="mb-rotulo"><Icono nombre="lista" size={15} />Todos los movimientos · {historial.length}</span>
        <div className="bt-chips" role="group" aria-label="Tipo">
          {[['Todos', 'Todos'], ['Prestamo', 'Préstamos'], ['Venta', 'Ventas'], ['Libre', 'Libres']].map(([k, t]) => <button key={k} type="button" className="mc-chip" aria-pressed={filtroTipo === k} onClick={() => setFiltroTipo(k)}>{t}</button>)}
        </div>
      </div>
      {historial.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay movimientos con ese filtro.</div> : (
        <ul className="tr-lista">
          {historial.map((t) => {
            const info = infoJugador(t);
            const [txt, cls] = TIPO[t.tipo_movimiento] || TIPO.Libre;
            const entrante = t.direccion === 'Entrante';
            return (
              <li key={t.id}>
                <Avatar info={info} chico />
                <div className="tr-l-nom"><b>{info.nombre}</b><small>{ddmmaa(t.fecha_movimiento)}{verCategoria && t.categoria ? ` · ${t.categoria}` : ''}</small></div>
                <span className={`tr-tipo ${cls}`}>{txt}</span>
                <span className="tr-l-club"><Icono nombre={entrante ? 'volver' : 'avanzar'} size={13} />{entrante ? 'de' : 'a'} {t.club_destino || '—'}</span>
                <span className="tr-l-plata">
                  {Number(t.monto) > 0 ? <b>{plata(t.monto, t.moneda)}</b> : t.compensacion_extra ? <span title={t.compensacion_extra}>En especie</span> : <span className="mb-mut">Sin cargo</span>}
                  {Number(t.porcentaje_futura_venta) > 0 && <small>{t.porcentaje_futura_venta}% de una venta futura</small>}
                </span>
                <span className={`dc-estado ${ESTADO[t.estado] ?? ''}`}>{t.estado || '—'}</span>
                <button type="button" className="tn-ico tr-borrar" aria-label={`Eliminar el movimiento de ${info.nombre}`} onClick={() => handleEliminar(t)}><Icono nombre="borrar" size={15} /></button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const Campo = ({ rotulo, children, clase = '' }) => <label className={`np-campo ${clase}`}><span className="m-rotulo">{rotulo}</span>{children}</label>;

function Formulario({ v }) {
  const { form, setForm, setModalAbierto, jugadores, seleccionarJugador, categoriasDisponibles, handleGuardar } = v;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const prestamo = form.tipo_movimiento === 'Prestamo';
  const entrante = form.direccion === 'Entrante';
  const cerrar = () => setModalAbierto(false);
  const ordenados = [...jugadores].sort((a, b) => `${a.apellido}`.localeCompare(`${b.apellido}`));
  return (
    <div className="tn-modal-fondo" onClick={cerrar}>
      <div className="tn-modal" role="dialog" aria-label="Nuevo movimiento" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">Transferencias</div><h2>Nuevo movimiento</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={cerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">
          <div className="np-campos tr-form">
            <Campo rotulo="Tipo" clase="en-ancho4">
              <div className="m-seg">{[['Prestamo', 'Préstamo'], ['Venta', 'Venta'], ['Libre', 'Libre']].map(([k, t]) => <button key={k} type="button" aria-pressed={form.tipo_movimiento === k} onClick={() => setForm({ ...form, tipo_movimiento: k })}>{t}</button>)}</div>
            </Campo>
            {prestamo && (
              <Campo rotulo="Dirección" clase="en-ancho4">
                <div className="m-seg">{[['Saliente', 'Cedo un jugador'], ['Entrante', 'Recibo un jugador']].map(([k, t]) => <button key={k} type="button" aria-pressed={form.direccion === k} onClick={() => setForm({ ...form, direccion: k })}>{t}</button>)}</div>
              </Campo>
            )}
            <Campo rotulo={entrante ? 'Jugador (si no está en el plantel, escribilo abajo)' : 'Jugador'} clase="en-ancho4">
              <select className="m-input" value={form.jugador_id} onChange={(e) => seleccionarJugador(e.target.value)}>
                <option value="">Elegir del plantel</option>
                {ordenados.map((j) => <option key={j.id} value={j.id}>{j.apellido}, {j.nombre}{j.dorsal != null ? ` (#${j.dorsal})` : ''}{j.categoria ? ` · ${j.categoria}` : ''}</option>)}
              </select>
              {entrante && !form.jugador_id && <input className="m-input" value={form.jugador_nombre} onChange={set('jugador_nombre')} placeholder="Nombre del jugador que llega" />}
            </Campo>
            <Campo rotulo={entrante ? 'Club de origen' : 'Club destino'} clase="en-ancho2"><input className="m-input" value={form.club_destino} onChange={set('club_destino')} placeholder="Ej: Defensores FC" /></Campo>
            <Campo rotulo="Categoría" clase="en-ancho2">
              <select className="m-input" value={form.categoria} onChange={set('categoria')}><option value="">—</option>{categoriasDisponibles.map((c) => <option key={c}>{c}</option>)}</select>
            </Campo>
            <Campo rotulo="Fecha del movimiento" clase="en-ancho2"><input type="date" className="m-input" value={form.fecha_movimiento} onChange={set('fecha_movimiento')} /></Campo>
            {prestamo && <Campo rotulo="Fecha de vuelta" clase="en-ancho2"><input type="date" className="m-input" value={form.fecha_retorno} onChange={set('fecha_retorno')} /></Campo>}
            <Campo rotulo="Monto" clase="en-ancho2"><input type="number" className="m-input" value={form.monto} onChange={set('monto')} placeholder="0" /></Campo>
            <Campo rotulo="Moneda" clase="en-ancho2"><div className="m-seg">{['ARS', 'USD'].map((m) => <button key={m} type="button" aria-pressed={form.moneda === m} onClick={() => setForm({ ...form, moneda: m })}>{m === 'ARS' ? 'Pesos' : 'Dólares'}</button>)}</div></Campo>
            {prestamo && <>
              <Campo rotulo="Opción de compra (monto)" clase="en-ancho2"><input type="number" className="m-input" value={form.opcion_compra} onChange={set('opcion_compra')} placeholder="Opcional" /></Campo>
              <Campo rotulo="Vence la opción" clase="en-ancho2"><input type="date" className="m-input" value={form.opcion_compra_vence} onChange={set('opcion_compra_vence')} /></Campo>
            </>}
            {form.tipo_movimiento === 'Venta' && <Campo rotulo="% de una venta futura que se queda el club" clase="en-ancho4"><input type="number" className="m-input" value={form.porcentaje_futura_venta} onChange={set('porcentaje_futura_venta')} placeholder="Ej: 15" /></Campo>}
            <Campo rotulo="Compensación en especie" clase="en-ancho4"><input className="m-input" value={form.compensacion_extra} onChange={set('compensacion_extra')} placeholder="Ej: 5 pelotas y 2 juegos de pecheras" /></Campo>
            <Campo rotulo="Notas y seguimiento" clase="en-ancho4"><textarea className="m-input" rows={3} value={form.notas} onChange={set('notas')} placeholder="Ej: No puede jugar contra su club." /></Campo>
          </div>
        </div>
        <div className="tn-modal-pie">
          <button type="button" className="m-btn m-btn-s" onClick={cerrar}>Cancelar</button>
          <button type="button" className="m-btn m-btn-p" onClick={handleGuardar}><Icono nombre="guardar" size={15} />Registrar</button>
        </div>
      </div>
    </div>
  );
}

export default function TransferenciasModerno({ v }) {
  const { loading, transferencias, transFiltradas, prestamosActivos, tab, setTab, filtroCategoria, setFiltroCategoria, categoriasDisponibles, abrirModal, modalAbierto } = v;
  const activos = (lista) => lista.filter((t) => t.estado === 'Activo');
  const cedidos = activos(transFiltradas).filter((t) => t.tipo_movimiento === 'Prestamo' && t.direccion === 'Saliente').length;
  const refuerzos = activos(transFiltradas).filter((t) => t.tipo_movimiento === 'Prestamo' && t.direccion === 'Entrante').length;
  const ventas = transFiltradas.filter((t) => t.tipo_movimiento === 'Venta' && t.direccion === 'Saliente');
  const porMoneda = ['ARS', 'USD'].map((m) => [m, ventas.filter((t) => (t.moneda || 'ARS') === m).reduce((a, t) => a + (Number(t.monto) || 0), 0)]).filter(([, x]) => x > 0);
  const derechos = transFiltradas.filter((t) => Number(t.porcentaje_futura_venta) > 0);
  const opciones = activos(transFiltradas).filter((t) => t.opcion_compra).length;
  const cuenta = (c) => (c === 'Todas' ? transferencias : transferencias.filter((t) => t.categoria === c)).length;
  const cats = ['Todas', ...categoriasDisponibles];
  const w = { ...v, verCategoria: filtroCategoria === 'Todas' };

  return (
    <div className="tr">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Plantel · préstamos, ventas y libres</div>
          <h1 className="m-titulo m-titulo-punto">Transferencias</h1>
        </div>
        <div className="cf-cab-acciones"><button type="button" className="m-btn m-btn-p" onClick={abrirModal}><Icono nombre="agregar" size={16} />Nuevo movimiento</button></div>
      </div>

      <div className="m-card fs-barra">
        <div className="bt-chips" role="group" aria-label="Categoría">
          {cats.map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={filtroCategoria === c} onClick={() => setFiltroCategoria(c)}>{c}{cuenta(c) > 0 && <small>{cuenta(c)}</small>}</button>)}
        </div>
        <div className="m-seg" role="group" aria-label="Vista">
          {[['activos', `Préstamos · ${prestamosActivos.length}`], ['historial', 'Historial']].map(([k, t]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>)}
        </div>
      </div>

      <div className="en-kpis tr-kpis">
        <div className="m-card"><small>Cedidos</small><b>{cedidos}</b></div>
        <div className="m-card"><small>Llegaron a préstamo</small><b>{refuerzos}</b></div>
        <div className="m-card"><small>Ventas</small><b>{porMoneda.length ? porMoneda.map(([m, x]) => plata(x, m)).join(' + ') : '—'}</b></div>
        <div className="m-card"><small>Con % de venta futura</small><b>{derechos.length}{derechos.length > 0 && <span> · {Math.round(derechos.reduce((a, t) => a + Number(t.porcentaje_futura_venta), 0) / derechos.length)}% prom.</span>}</b></div>
        <div className="m-card"><small>Opciones de compra</small><b className={opciones ? 'aviso' : ''}>{opciones}</b></div>
      </div>

      {loading ? <div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Cargando…</div>
        : tab === 'activos' ? (
          prestamosActivos.length === 0
            ? <div className="m-card en-vacio"><Icono nombre="transferencias" size={28} /><b>No hay préstamos activos</b><span>Cuando cedas o recibas un jugador a préstamo, aparece acá con la cuenta de cuándo vuelve.</span><button type="button" className="m-btn m-btn-p" onClick={abrirModal}><Icono nombre="agregar" size={16} />Registrar un movimiento</button></div>
            : <div className="en-grilla">{prestamosActivos.map((t) => <Prestamo key={t.id} t={t} v={w} />)}</div>
        ) : <Historial v={w} />}

      {modalAbierto && <Formulario v={v} />}
    </div>
  );
}
