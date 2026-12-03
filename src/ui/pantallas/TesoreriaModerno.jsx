import React, { useState } from 'react';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie,
} from 'recharts';
import { Icono } from '../../iconos';
import PaymentSelector from '../../components/PaymentSelector';
import ConfigCuotas from '../../components/tesoreria/ConfigCuotas';
import { saldoDe, numeroRecibo } from '../../analytics/tesoreria';

/* TESORERÍA · interfaz moderna
 *
 * Sólo la vista: cargar, cobrar, becar, anular, liquidar y registrar
 * movimientos siguen en pages/Tesoreria.jsx (con las mismas validaciones).
 *
 * Lo nuevo:
 *  - Cobros: números del estado de cuenta de la categoría (cuánto se debe,
 *    quién pagó el mes) y un filtro que filtra todo, números incluidos.
 *  - Staff: avisa quién del cuerpo técnico tiene usuario en la app pero no
 *    tiene ficha de sueldo, y la crea con el nombre y el rol cargados.
 *  - Caja: entradas y salidas filtrables, con los números del filtro.
 *  - Las ventanas, con el estilo nuevo. */

const plata = (n) => { const v = Math.round(Number(n) || 0); return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('es-AR')}`; };
const ddmm = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');
const ddmmaa = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/').replace(/\/(\d{2})(\d{2})$/, '/$2') : '');
const iniciales = (txt = '') => { const p = txt.trim().split(/[\s,]+/); return ((p[0]?.[0] || '') + (p[1]?.[0] || p[0]?.[1] || '')).toUpperCase() || '?'; };
const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
const ROL_USUARIO = { ct: 'Cuerpo técnico', manager: 'Manager', admin: 'Administración', superuser: 'Superusuario', tesorero: 'Tesorero' };

/* Cuotas, sponsors y extras: tres colores bien distintos (el verde del club y el de entró se confundían). */
const COLORES_INGRESO = ['var(--p)', '#a855f7', '#0ea5e9'];

const PESTANAS = [
  ['cobros', 'Cobros', 'billetera'], ['cuotas', 'Cuotas', 'efectivo'], ['staff', 'Staff', 'usuarios'],
  ['viaticos', 'Viáticos', 'fisico'], ['egresos', 'Caja', 'banco'], ['reportes', 'Reportes', 'grafico'],
];

function Ventana({ rotulo, titulo, onCerrar, pie, ancho = 480, children }) {
  return (
    <div className="tn-modal-fondo" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="tn-modal" style={{ maxWidth: ancho }}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">{rotulo}</div><h2>{titulo}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={16} /></button>
        </div>
        <div className="tn-modal-cuerpo">{children}</div>
        {pie && <div className="tn-modal-pie">{pie}</div>}
      </div>
    </div>
  );
}

const Campo = ({ rotulo, children, ancho }) => (
  <label className="np-campo" style={ancho ? { gridColumn: '1 / -1' } : undefined}><span className="m-rotulo">{rotulo}</span>{children}</label>
);

/* ── COBROS ──────────────────────────────────────────────────────────── */

function EstadoCuenta({ j }) {
  if (j.esBecado && !(j.deudaTotal > 0)) return <span className="dc-estado borde"><Icono nombre="beca" size={12} />Becado</span>;
  if (j.deudaTotal > 0) return <span className="ts-debe"><b>{plata(j.deudaTotal)}</b><small>{(j.pendientes || []).length} {(j.pendientes || []).length === 1 ? 'concepto' : 'conceptos'}</small></span>;
  if (j.pagoEsteMes) return <span className="dc-estado ok"><Icono nombre="listo" size={12} />Pagó el mes</span>;
  return <span className="dc-estado">Al día</span>;
}

function Cobros({ v }) {
  const { jugadoresInfo, categorias, categoria, setCategoria, abrirDetalle, enviarWhatsApp, otorgarBeca, setModalPago, setModalGenerar, periodoTexto } = v;
  const [filtro, setFiltro] = useState('todos');
  const lista = jugadoresInfo.filter((j) => (filtro === 'deben' ? j.deudaTotal > 0 : filtro === 'pagaron' ? !!j.pagoEsteMes : filtro === 'becados' ? j.esBecado : true));
  const deuda = lista.reduce((t, j) => t + (Number(j.deudaTotal) || 0), 0);
  const deben = lista.filter((j) => j.deudaTotal > 0).length;
  const pagaron = lista.filter((j) => j.pagoEsteMes).length;
  return (
    <>
      <div className="m-card fs-barra">
        <div className="fs-barra-fila ts-cab">
          <div className="bt-chips" role="group" aria-label="Categoría">
            {(categorias.length ? categorias : [categoria]).map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={categoria === c} onClick={() => setCategoria(c)}>{c}</button>)}
          </div>
          <button type="button" className="m-btn m-btn-s" onClick={() => setModalGenerar(true)}><Icono nombre="agregar" size={15} />Cuota extraordinaria</button>
        </div>
        <div className="m-seg" role="group" aria-label="Quiénes">
          {[['todos', 'Todos'], ['deben', 'Deben'], ['pagaron', 'Pagaron'], ['becados', 'Becados']].map(([k, t]) => <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>)}
        </div>
      </div>
      <div className="en-kpis">
        <div className="m-card"><small>Jugadores</small><b>{lista.length}</b></div>
        <div className="m-card"><small>Deben</small><b className={deben ? 'alerta' : ''}>{deben}</b></div>
        <div className="m-card"><small>Deuda pendiente</small><b className={deuda ? 'alerta' : 'ok'}>{plata(deuda)}</b></div>
        <div className="m-card"><small>Pagaron {periodoTexto}</small><b className="ok">{pagaron}</b></div>
      </div>
      {lista.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />{jugadoresInfo.length ? 'Nadie coincide con el filtro.' : 'No hay jugadores en esta categoría.'}</div> : (
        <div className="m-card ts-lista">
          {lista.map((j) => {
            const aCobrar = (j.pendientes || [])[0];
            const hayCuotas = (j.misDeudas || []).length > 0;
            return (
              <div key={j.id} className="ts-fila">
                <span className="pl-avatar tr-chico">{iniciales(`${j.apellido} ${j.nombre}`)}</span>
                <div className="ts-nom">
                  <b>{j.apellido}, {j.nombre}{j.activo === false && <span className="dc-estado susp ts-baja">Baja</span>}</b>
                  <small>
                    {j.porcAsistencia == null ? 'Asistencia: pocos datos' : <>Asistencia 30 días: <span className={j.porcAsistencia < 50 ? 'ts-mal' : j.porcAsistencia < 75 ? 'ts-medio' : 'ts-bien'}>{j.porcAsistencia}%</span></>}
                  </small>
                </div>
                <div className="ts-estado"><EstadoCuenta j={j} /></div>
                <div className="ts-acc">
                  {j.deudaTotal > 0 && aCobrar && <button type="button" className="m-btn m-btn-p dc-chico" onClick={() => setModalPago({ visible: true, deuda: aCobrar, jugador: j })}><Icono nombre="efectivo" size={14} />Cobrar</button>}
                  {j.deudaTotal > 0 && <button type="button" className="tn-ico" aria-label="Avisar por WhatsApp" title="Avisar por WhatsApp" onClick={() => enviarWhatsApp(j, j.deudaTotal)}><Icono nombre="whatsapp" size={15} /></button>}
                  {j.deudaTotal > 0 && aCobrar && <button type="button" className="tn-ico" aria-label="Becar la cuota" title="Becar la cuota más vieja" onClick={() => otorgarBeca(aCobrar.id)}><Icono nombre="beca" size={15} /></button>}
                  {hayCuotas && <button type="button" className="tn-ico" aria-label="Cuotas y cobros" title="Cuotas y cobros" onClick={() => abrirDetalle(j)}><Icono nombre="recibo" size={15} /></button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ── STAFF Y VIÁTICOS ────────────────────────────────────────────────── */

function Nomina({ v, viaticos }) {
  const { empleados, nombreMesVencido, staffUsuarios, abrirEdicionEmpleado, pagarEmpleado, nuevaFicha } = v;
  const lista = empleados.filter((e) => (viaticos ? !!e.jugador_id : !e.jugador_id));
  const total = lista.reduce((t, e) => t + (Number(e.sueldo_base) || 0) + (Number(e.bonosExtra) || 0), 0);
  const pagados = lista.filter((e) => e.pagoEsteMes).length;
  const conFicha = new Set(empleados.filter((e) => !e.jugador_id).map((e) => normal(e.nombre_completo)));
  const sinFicha = viaticos ? [] : staffUsuarios.filter((u) => !conFicha.has(normal(u.nombre_completo)));
  const mes = nombreMesVencido.charAt(0) + nombreMesVencido.slice(1).toLowerCase();
  return (
    <>
      <div className="m-card fs-barra">
        <div className="fs-barra-fila ts-cab">
          <div className="ts-titulo"><b>{viaticos ? 'Viáticos de jugadores' : 'Sueldos del staff'}</b><small>Se liquida {mes} (el mes vencido)</small></div>
          <button type="button" className="m-btn m-btn-p" onClick={() => nuevaFicha()}><Icono nombre="agregar" size={15} />{viaticos ? 'Nuevo viático' : 'Nueva ficha'}</button>
        </div>
      </div>
      {sinFicha.length > 0 && (
        <div className="m-card fs-sec ts-sinficha">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="aviso" size={15} />Staff con usuario y sin ficha de sueldo · {sinFicha.length}</span></div>
          <small className="ct-ayuda">Tienen usuario en la app (Mi staff) pero no figuran acá. Si cobran, creales la ficha: viene con el nombre y el rol cargados. Si son ad honorem, no hace falta.</small>
          <div className="ts-sinficha-lista">
            {sinFicha.map((u) => (
              <div key={u.id} className="ts-sinficha-item">
                <span className="pl-avatar tr-chico">{iniciales(u.nombre_completo)}</span>
                <div className="ts-nom"><b>{u.nombre_completo}</b><small>{ROL_USUARIO[u.rol] || u.rol}</small></div>
                <button type="button" className="m-btn m-btn-s dc-chico" onClick={() => nuevaFicha({ nombre_completo: u.nombre_completo || '', rol: ROL_USUARIO[u.rol] || '' })}><Icono nombre="agregar" size={14} />Crear ficha</button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="en-kpis">
        <div className="m-card"><small>Personas</small><b>{lista.length}</b></div>
        <div className="m-card"><small>A pagar en el mes</small><b>{plata(total)}</b></div>
        <div className="m-card"><small>Pagados</small><b className="ok">{pagados}</b></div>
        <div className="m-card"><small>Pendientes</small><b className={lista.length - pagados ? 'aviso' : ''}>{lista.length - pagados}</b></div>
      </div>
      {lista.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />{viaticos ? 'No hay jugadores con viático.' : 'No hay staff con ficha de sueldo.'}</div> : (
        <div className="m-card ts-lista">
          {lista.map((e) => (
            <div key={e.id} className="ts-fila">
              <span className="pl-avatar tr-chico">{iniciales(e.nombre_completo)}</span>
              <div className="ts-nom"><b>{e.nombre_completo}</b><small>{e.rol || (viaticos ? 'Jugador' : 'Sin rol')}</small></div>
              <div className="ts-estado">
                <span className="ts-monto"><b>{plata(e.sueldo_base)}</b>{e.bonosExtra > 0 && <small className="ts-bien">+{plata(e.bonosExtra)} de comisiones</small>}</span>
              </div>
              <div className="ts-acc">
                {e.pagoEsteMes
                  ? <span className="dc-estado ok"><Icono nombre="listo" size={12} />Pagado</span>
                  : <button type="button" className="m-btn m-btn-p dc-chico" onClick={() => pagarEmpleado(e, viaticos)}><Icono nombre="tarjetaCredito" size={14} />Pagar</button>}
                <button type="button" className="tn-ico" aria-label="Editar la ficha" onClick={() => abrirEdicionEmpleado(e)}><Icono nombre="editar" size={15} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/* ── CAJA ────────────────────────────────────────────────────────────── */

function Caja({ v }) {
  const { cajaCompleta, setModalIngresoExtra, setModalGasto, eliminarMovimientoLibroMayor, periodoTexto } = v;
  const [filtro, setFiltro] = useState('todos');
  const lista = cajaCompleta.filter((m) => (filtro === 'entradas' ? m.tipo === 'entrada' : filtro === 'salidas' ? m.tipo === 'salida' : true));
  const ing = lista.filter((m) => m.tipo === 'entrada').reduce((t, m) => t + m.monto, 0);
  const egr = lista.filter((m) => m.tipo === 'salida').reduce((t, m) => t + m.monto, 0);
  return (
    <>
      <div className="en-kpis ts-kpis3">
        <div className="m-card"><small>Entró en {periodoTexto}</small><b className="ok">+{plata(ing)}</b></div>
        <div className="m-card"><small>Salió en {periodoTexto}</small><b className="alerta">-{plata(egr)}</b></div>
        <div className="m-card"><small>Balance</small><b className={ing - egr >= 0 ? 'ok' : 'alerta'}>{plata(ing - egr)}</b></div>
      </div>
      <div className="m-card fs-barra">
        <div className="fs-barra-fila ts-cab">
          <div className="m-seg" role="group" aria-label="Movimientos">
            {[['todos', 'Todos'], ['entradas', 'Entradas'], ['salidas', 'Salidas']].map(([k, t]) => <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>)}
          </div>
          <div className="ts-botones">
            <button type="button" className="m-btn m-btn-p" onClick={() => setModalIngresoExtra(true)}><Icono nombre="bajarFlecha" size={15} />Ingresar plata</button>
            <button type="button" className="m-btn m-btn-s" onClick={() => setModalGasto(true)}><Icono nombre="subirFlecha" size={15} />Registrar salida</button>
          </div>
        </div>
      </div>
      {lista.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay movimientos en este mes.</div> : (
        <div className="m-card ts-lista">
          {lista.map((m) => {
            const manual = m.id.startsWith('eg-') || m.id.startsWith('ext-');
            return (
              <div key={m.id} className="ts-fila ts-mov">
                <span className={`ts-flecha ${m.tipo}`}><Icono nombre={m.tipo === 'entrada' ? 'bajarFlecha' : 'subirFlecha'} size={15} /></span>
                <div className="ts-nom"><b>{m.descripcion || m.categoria}</b><small>{ddmmaa(m.fecha)} · {m.categoria}</small></div>
                <div className="ts-estado"><b className={m.tipo === 'entrada' ? 'ts-bien' : 'ts-mal'}>{m.tipo === 'entrada' ? '+' : '-'}{plata(m.monto)}</b></div>
                <div className="ts-acc">
                  {manual
                    ? <button type="button" className="tn-ico peligro" aria-label="Borrar el movimiento" onClick={() => eliminarMovimientoLibroMayor(m.id)}><Icono nombre="borrar" size={15} /></button>
                    : <span className="ts-auto" title="Lo cargó el sistema (cobro de cuota o sponsor)">Automático</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ── REPORTES ────────────────────────────────────────────────────────── */

const tip = { contentStyle: { background: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--tx)' }, itemStyle: { color: 'var(--tx)' }, labelStyle: { color: 'var(--mut)' } };

function Reportes({ v }) {
  const { datosReporte: d, anio } = v;
  if (!d) return <div className="mb-vacio"><Icono nombre="cargando" size={16} />Armando los reportes…</div>;
  const totalIng = d.dataTortaIngresos.reduce((t, x) => t + x.value, 0);
  return (
    <>
      <div className="en-kpis">
        <div className="m-card"><small>Recaudado en {anio}</small><b className="ok">{plata(d.ingresosTotal)}</b></div>
        <div className="m-card"><small>Gastado en {anio}</small><b className="alerta">{plata(d.egresosTotal)}</b></div>
        <div className="m-card"><small>Caja disponible</small><b className={d.cajaReal >= 0 ? 'ok' : 'alerta'}>{plata(d.cajaReal)}</b></div>
        <div className="m-card"><small>Cobrabilidad</small><b className={d.tasaCobrabilidad > 75 ? 'ok' : 'aviso'}>{d.tasaCobrabilidad}%</b></div>
      </div>
      <div className="ts-rep">
        <section className="m-card fs-sec ts-rep-ancha">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="evolucion" size={15} />Flujo de caja · últimos 6 meses</span></div>
          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={d.dataMeses} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--mut)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--mut)" fontSize={11} width={54} tickLine={false} axisLine={false} tickFormatter={(x) => `$${Math.round(x / 1000)}k`} />
                <Tooltip {...tip} formatter={(x) => plata(x)} />
                <Line type="monotone" name="Entró" dataKey="ingresos" stroke="var(--ok)" strokeWidth={3} dot={{ r: 3 }} />
                <Line type="monotone" name="Salió" dataKey="egresos" stroke="var(--alerta)" strokeWidth={3} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="ts-leyenda"><span><i style={{ background: 'var(--ok)' }} />Entró</span><span><i style={{ background: 'var(--alerta)' }} />Salió</span></div>
        </section>
        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="torta" size={15} />De dónde entra la plata</span></div>
          <div className="ts-torta">
            <div style={{ width: 150, height: 150 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={d.dataTortaIngresos} dataKey="value" innerRadius={45} outerRadius={70} paddingAngle={3} stroke="none">
                  {d.dataTortaIngresos.map((x, i) => <Cell key={i} fill={COLORES_INGRESO[i] || x.color} />)}
                </Pie><Tooltip {...tip} formatter={(x) => plata(x)} /></PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="ts-ref">{d.dataTortaIngresos.map((x, i) => (
              <li key={x.name}><i style={{ background: COLORES_INGRESO[i] || x.color }} /><span>{x.name}</span><b>{plata(x.value)}</b><small>{totalIng ? Math.round((x.value / totalIng) * 100) : 0}%</small></li>
            ))}</ul>
          </div>
        </section>
        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="aviso" size={15} />Los que más deben</span><span className="mb-mut">{plata(d.deudaTotal)} en total</span></div>
          {d.topMorosos.length === 0 ? <div className="mb-vacio"><Icono nombre="listo" size={16} />Nadie debe nada.</div> : (
            <ol className="ts-top">{d.topMorosos.map((m) => <li key={m.nombre}><span>{m.nombre}</span><b className="ts-mal">{plata(m.deuda)}</b></li>)}</ol>
          )}
        </section>
        <section className="m-card fs-sec ts-rep-ancha">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="grafico" size={15} />En qué se gasta</span></div>
          {d.dataCat.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />Sin gastos en el período.</div> : (
            <div style={{ height: Math.max(140, d.dataCat.length * 38) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.dataCat} layout="vertical" margin={{ left: 8, right: 24 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="nombre" width={150} stroke="var(--mut)" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip {...tip} cursor={{ fill: 'transparent' }} formatter={(x) => plata(x)} />
                  <Bar dataKey="monto" name="Gastado" radius={[0, 6, 6, 0]} barSize={18}>
                    {d.dataCat.map((x, i) => <Cell key={i} fill={x.nombre === 'Sueldos y Viáticos' ? 'var(--aviso)' : 'var(--mut)'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

/* ── VENTANAS ────────────────────────────────────────────────────────── */

function Ventanas({ v }) {
  const {
    cargando, modalPago, setModalPago, montoPagar, setMontoPagar, metodoPago, setMetodoPago, procesarPago,
    modalDetalleDeuda, cerrarDetalle, eliminarDeuda, anularCobro, setRecibo,
    modalConfig, setModalConfig, formConfig, setFormConfig, guardarConfigBancaria,
    modalGenerar, setModalGenerar, formCuota, setFormCuota, generarCuotasMasivas, categoria,
    modalSueldo, setModalSueldo, formSueldo, setFormSueldo, registrarPagoSueldo,
    modalGasto, setModalGasto, formGasto, setFormGasto, registrarGastoGeneral,
    modalIngresoExtra, setModalIngresoExtra, formIngresoExtra, setFormIngresoExtra, registrarIngresoExtraordinario,
  } = v;
  const cerrarPago = () => { setModalPago({ visible: false, deuda: null, jugador: null }); setMontoPagar(''); setMetodoPago('Efectivo'); };
  const METODOS = ['Efectivo', 'Transferencia MP', 'Transferencia Banco'];
  return (
    <>
      {modalPago.visible && (
        <Ventana rotulo="Cobrar" titulo={`${modalPago.jugador.apellido}, ${modalPago.jugador.nombre}`} onCerrar={cerrarPago}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={cerrarPago}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={procesarPago} disabled={cargando}><Icono nombre="efectivo" size={15} />Cobrar</button></>}>
          <div className="ts-adeuda"><span>{modalPago.deuda.concepto}</span><b className="ts-mal">Debe {plata(saldoDe(modalPago.deuda))}</b></div>
          <Campo rotulo="Cuánto paga ahora ($)">
            <input className="m-input ts-grande" type="number" inputMode="decimal" min="0" max={saldoDe(modalPago.deuda)} value={montoPagar} onChange={(e) => setMontoPagar(e.target.value)} />
          </Campo>
          {Number(montoPagar) > saldoDe(modalPago.deuda) && <div className="m-aviso alerta"><Icono nombre="aviso" size={15} />Es más de lo que debe esta cuota ({plata(saldoDe(modalPago.deuda))}).</div>}
          <button type="button" className="en-mas" onClick={() => setMontoPagar(String(saldoDe(modalPago.deuda)))}>Paga todo ({plata(saldoDe(modalPago.deuda))})</button>
          <Campo rotulo="Cómo pagó">
            <div className="m-seg">{METODOS.map((m) => <button key={m} type="button" aria-pressed={metodoPago === m} onClick={() => setMetodoPago(m)}>{m.replace('Transferencia ', 'Transf. ')}</button>)}</div>
          </Campo>
        </Ventana>
      )}

      {modalDetalleDeuda.visible && (
        <Ventana rotulo="Cuotas y cobros" titulo={`${modalDetalleDeuda.jugador?.apellido}, ${modalDetalleDeuda.jugador?.nombre}`} onCerrar={cerrarDetalle} ancho={520}>
          <span className="m-rotulo">Lo que debe</span>
          {modalDetalleDeuda.deudas.length === 0 ? <div className="mb-vacio"><Icono nombre="listo" size={16} />No debe nada.</div> : (
            <div className="ts-items">{modalDetalleDeuda.deudas.map((d) => {
              const conCobro = Number(d.monto_pagado) > 0;
              return (
                <div key={d.id} className="ts-item">
                  <div className="ts-nom"><b>{d.concepto}</b><small>Original {plata(d.monto_original)} · pagado <span className={conCobro ? 'ts-bien' : ''}>{plata(d.monto_pagado)}</span></small></div>
                  <button type="button" className="tn-ico peligro" disabled={conCobro || cargando} title={conCobro ? 'Tiene cobros: anulalos primero' : 'Borrar el concepto'} aria-label="Borrar el concepto" onClick={() => eliminarDeuda(d)}><Icono nombre="borrar" size={15} /></button>
                </div>
              );
            })}</div>
          )}
          <span className="m-rotulo">Cobros registrados</span>
          {modalDetalleDeuda.pagos.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />Todavía no tiene cobros.</div> : (
            <div className="ts-items">{modalDetalleDeuda.pagos.map((p) => {
              const concepto = modalDetalleDeuda.todas.find((d) => String(d.id) === String(p.deuda_id))?.concepto;
              const anulado = !!p.anulado_at;
              return (
                <div key={p.id} className={anulado ? 'ts-item anulado' : 'ts-item'}>
                  <div className="ts-nom">
                    <b className={anulado ? '' : 'ts-bien'}>{plata(p.monto)}{p.recibo_numero != null && <small className="ts-recibo"> N° {numeroRecibo(p.recibo_numero)}</small>}</b>
                    <small>{ddmm(p.fecha_pago)} · {p.metodo_pago || 'Sin método'}{concepto ? ` · ${concepto}` : ''}</small>
                    {anulado && <small className="ts-mal">Anulado{p.motivo_anulacion ? `: ${p.motivo_anulacion}` : ''}</small>}
                  </div>
                  <div className="ts-acc">
                    <button type="button" className="tn-ico" aria-label="Ver el recibo" title="Ver el recibo" onClick={() => setRecibo({ jugador: modalDetalleDeuda.jugador, telefono: modalDetalleDeuda.jugador?.contacto, pago: { ...p, concepto } })}><Icono nombre="recibo" size={15} /></button>
                    {!anulado && <button type="button" className="m-btn m-btn-s dc-chico" disabled={cargando} onClick={() => anularCobro(p)}><Icono nombre="deshacer" size={14} />Anular</button>}
                  </div>
                </div>
              );
            })}</div>
          )}
        </Ventana>
      )}

      {modalConfig && (
        <Ventana rotulo="Tesorería" titulo="Datos para cobrar" onCerrar={() => setModalConfig(false)}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setModalConfig(false)}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={guardarConfigBancaria} disabled={cargando}><Icono nombre="guardar" size={15} />Guardar</button></>}>
          <small className="ct-ayuda">Salen en el aviso de deuda por WhatsApp y en el kiosco de los jugadores, para que sepan a dónde transferir.</small>
          <div className="np-campos">
            <Campo rotulo="Alias (Mercado Pago o banco)" ancho><input className="m-input" value={formConfig.alias_cobro || ''} onChange={(e) => setFormConfig({ ...formConfig, alias_cobro: e.target.value })} /></Campo>
            <Campo rotulo="CBU"><input className="m-input" inputMode="numeric" value={formConfig.cbu || ''} onChange={(e) => setFormConfig({ ...formConfig, cbu: e.target.value })} /></Campo>
            <Campo rotulo="CVU"><input className="m-input" inputMode="numeric" value={formConfig.cvu || ''} onChange={(e) => setFormConfig({ ...formConfig, cvu: e.target.value })} /></Campo>
            <Campo rotulo="WhatsApp de tesorería (comprobantes)" ancho><input className="m-input" type="tel" value={formConfig.whatsapp_tesoreria || ''} onChange={(e) => setFormConfig({ ...formConfig, whatsapp_tesoreria: e.target.value })} /></Campo>
          </div>
        </Ventana>
      )}

      {modalGenerar && (
        <Ventana rotulo={`Cuota extraordinaria · ${categoria}`} titulo="Cobrar algo a toda la categoría" onCerrar={() => setModalGenerar(false)}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setModalGenerar(false)}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={generarCuotasMasivas} disabled={cargando}><Icono nombre="agregar" size={15} />Generar</button></>}>
          <small className="ct-ayuda">Se le carga a cada jugador activo de {categoria}. Si alguno ya la tiene con el mismo concepto y mes, no se repite.</small>
          <div className="np-campos">
            <Campo rotulo="Concepto" ancho><input className="m-input" value={formCuota.concepto} onChange={(e) => setFormCuota({ ...formCuota, concepto: e.target.value })} placeholder="Ej: Indumentaria 2026" /></Campo>
            <Campo rotulo="Monto ($)"><input className="m-input" type="number" inputMode="decimal" value={formCuota.monto} onChange={(e) => setFormCuota({ ...formCuota, monto: e.target.value })} /></Campo>
            <Campo rotulo="Mes"><input className="m-input" type="month" value={formCuota.mes} onChange={(e) => setFormCuota({ ...formCuota, mes: e.target.value })} /></Campo>
            <Campo rotulo="Vence" ancho><input className="m-input" type="date" value={formCuota.vencimiento} onChange={(e) => setFormCuota({ ...formCuota, vencimiento: e.target.value })} /></Campo>
          </div>
        </Ventana>
      )}

      {modalSueldo.visible && (
        <Ventana rotulo="Liquidar" titulo={modalSueldo.empleado.nombre_completo} onCerrar={() => setModalSueldo({ visible: false, empleado: null })}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setModalSueldo({ visible: false, empleado: null })}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={registrarPagoSueldo} disabled={cargando}><Icono nombre="tarjetaCredito" size={15} />Pagar</button></>}>
          <div className="np-campos">
            <Campo rotulo="Monto ($)"><input className="m-input ts-grande" type="number" inputMode="decimal" value={formSueldo.monto} onChange={(e) => setFormSueldo({ ...formSueldo, monto: e.target.value })} /></Campo>
            <Campo rotulo="Detalle"><input className="m-input" value={formSueldo.descripcion} onChange={(e) => setFormSueldo({ ...formSueldo, descripcion: e.target.value })} /></Campo>
          </div>
          <div className="ts-pago-sel"><PaymentSelector titulo="¿Con qué pagás?" onMethodSelect={(metodo) => setFormSueldo({ ...formSueldo, cajaOrigen: metodo })} /></div>
          <small className="ct-ayuda">Queda como salida en la caja, a nombre de {modalSueldo.empleado.nombre_completo}.</small>
        </Ventana>
      )}

      {modalGasto && (
        <Ventana rotulo="Caja" titulo="Registrar una salida" onCerrar={() => setModalGasto(false)}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setModalGasto(false)}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={registrarGastoGeneral} disabled={cargando}><Icono nombre="subirFlecha" size={15} />Registrar</button></>}>
          <div className="np-campos">
            <Campo rotulo="En qué"><select className="m-input" value={formGasto.categoria} onChange={(e) => setFormGasto({ ...formGasto, categoria: e.target.value })}>
              {['Alquiler Cancha', 'Arbitrajes', 'Materiales', 'Mantenimiento', 'Comisiones / Terceros', 'Varios'].map((c) => <option key={c} value={c}>{c.replace(' / Terceros', '')}</option>)}
            </select></Campo>
            <Campo rotulo="Monto ($)"><input className="m-input ts-grande" type="number" inputMode="decimal" value={formGasto.monto} onChange={(e) => setFormGasto({ ...formGasto, monto: e.target.value })} /></Campo>
            <Campo rotulo="Detalle" ancho><input className="m-input" value={formGasto.descripcion} onChange={(e) => setFormGasto({ ...formGasto, descripcion: e.target.value })} /></Campo>
          </div>
          <div className="ts-pago-sel"><PaymentSelector titulo="¿Con qué pagás?" onMethodSelect={(metodo) => setFormGasto({ ...formGasto, cajaOrigen: metodo })} /></div>
        </Ventana>
      )}

      {modalIngresoExtra && (
        <Ventana rotulo="Caja" titulo="Ingresar plata" onCerrar={() => setModalIngresoExtra(false)}
          pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setModalIngresoExtra(false)}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={registrarIngresoExtraordinario} disabled={cargando}><Icono nombre="bajarFlecha" size={15} />Sumar a la caja</button></>}>
          <small className="ct-ayuda">Para lo que no son cuotas ni sponsors (esos se cargan solos).</small>
          <div className="np-campos">
            <Campo rotulo="De dónde"><select className="m-input" value={formIngresoExtra.categoria} onChange={(e) => setFormIngresoExtra({ ...formIngresoExtra, categoria: e.target.value })}>
              {[['Bufet / Cantina', 'Bufet / Cantina'], ['Rifas / Eventos', 'Rifas / Eventos'], ['Venta Indumentaria', 'Indumentaria'], ['Donaciones', 'Donaciones'], ['Otros Ingresos', 'Otros ingresos']].map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select></Campo>
            <Campo rotulo="Monto ($)"><input className="m-input ts-grande" type="number" inputMode="decimal" value={formIngresoExtra.monto} onChange={(e) => setFormIngresoExtra({ ...formIngresoExtra, monto: e.target.value })} /></Campo>
            <Campo rotulo="Cómo entró" ancho>
              <div className="m-seg">{METODOS.map((m) => <button key={m} type="button" aria-pressed={formIngresoExtra.metodo_pago === m} onClick={() => setFormIngresoExtra({ ...formIngresoExtra, metodo_pago: m })}>{m.replace('Transferencia ', 'Transf. ')}</button>)}</div>
            </Campo>
            <Campo rotulo="Detalle" ancho><input className="m-input" value={formIngresoExtra.descripcion} onChange={(e) => setFormIngresoExtra({ ...formIngresoExtra, descripcion: e.target.value })} /></Campo>
          </div>
        </Ventana>
      )}
    </>
  );
}

/* ── PANTALLA ────────────────────────────────────────────────────────── */

export default function TesoreriaModerno({ v }) {
  const { vista, setVista, periodo, setPeriodo, setModalConfig, cargando, clubId, showToast } = v;
  return (
    <div className="ts">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Administración · la plata del club</div>
          <h1 className="m-titulo m-titulo-punto">Tesorería</h1>
        </div>
        <div className="cf-cab-acciones">
          <label className="ts-periodo"><span className="m-rotulo">Mes</span><input className="m-input" type="month" value={periodo} onChange={(e) => setPeriodo(e.target.value)} /></label>
          <button type="button" className="m-btn m-btn-s" onClick={() => setModalConfig(true)}><Icono nombre="banco" size={15} />Datos para cobrar</button>
        </div>
      </div>

      <div className="m-seg ts-tabs" role="tablist" aria-label="Secciones de tesorería">
        {PESTANAS.map(([k, t, ic]) => <button key={k} type="button" role="tab" aria-selected={vista === k} aria-pressed={vista === k} onClick={() => setVista(k)}><Icono nombre={ic} size={15} />{t}</button>)}
      </div>

      {cargando && vista !== 'cuotas' ? <div className="mb-vacio"><Icono nombre="cargando" size={16} />Consultando registros…</div> : (
        <>
          {vista === 'cobros' && <Cobros v={v} />}
          {vista === 'cuotas' && <div className="ts-cuotas"><ConfigCuotas clubId={clubId} periodo={periodo} showToast={showToast} onGeneradas={() => setVista('cobros')} /></div>}
          {vista === 'staff' && <Nomina v={v} />}
          {vista === 'viaticos' && <Nomina v={v} viaticos />}
          {vista === 'egresos' && <Caja v={v} />}
          {vista === 'reportes' && <Reportes v={v} />}
        </>
      )}
      <Ventanas v={v} />
    </div>
  );
}
