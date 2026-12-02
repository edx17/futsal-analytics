import React from 'react';
import { Icono } from '../../iconos';

/* WELLNESS · interfaz moderna (staff)
 *
 * Sólo la vista: leer y guardar siguen en pages/CargaWellness.jsx. El kiosco
 * (los jugadores cargando lo suyo) usa siempre la vista de siempre.
 * Colores fijos: verde, amarillo y rojo por readiness y por RPE. */

const nivelScore = (s) => (s >= 80 ? 'ok' : s >= 60 ? 'aviso' : 'alerta');
const nivelRpe = (r) => (r <= 4 ? 'ok' : r <= 7 ? 'aviso' : 'alerta');
const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const COLORES = ['#ef4444', '#f97316', '#eab308', '#84cc16', '#22c55e'];

const PRE = [['sueno', 'Calidad de sueño', 'Mala', 'Excelente'], ['estres', 'Estrés', 'Relajado', 'Muy estresado', true], ['fatiga', 'Fatiga general', 'Fresco', 'Agotado', true], ['dolor_muscular', 'Dolor muscular', 'Sin dolor', 'Mucho dolor', true]];
const MENTAL = [['animo', 'Estado de ánimo', 'Apagado', 'Muy bien'], ['motivacion', 'Motivación', 'Sin ganas', 'A full'], ['ansiedad', 'Ansiedad', 'Relajado', 'Muy ansioso', true], ['confianza', 'Confianza y foco', 'Dudoso', 'Seguro']];

function Escala({ rotulo, valor, onCambio, bajo, alto, invertido }) {
  const col = invertido ? [...COLORES].reverse() : COLORES;
  return (
    <div className="wl-escala">
      <div className="wl-escala-cab"><span>{rotulo}</span><b style={{ color: col[valor - 1] }}>{valor}/5</b></div>
      <div className="wl-escala-botones" role="radiogroup" aria-label={rotulo}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={valor === n} style={{ '--c': col[n - 1] }} onClick={() => onCambio(n)}>{n}</button>
        ))}
      </div>
      <div className="wl-escala-pie"><span>{bajo}</span><span>{alto}</span></div>
    </div>
  );
}

function Barras({ rotulo, valor, invertido }) {
  const col = (invertido ? [...COLORES].reverse() : COLORES)[valor - 1] || 'var(--line)';
  return (
    <div className="wl-barras"><span>{rotulo}</span><span className="wl-barras-v">{[1, 2, 3, 4, 5].map((n) => <i key={n} style={{ background: n <= valor ? col : undefined }} />)}<b style={{ color: col }}>{valor || '–'}</b></span></div>
  );
}

function Detalle({ v }) {
  const { detalleRegistro: d, setDetalleRegistro, calcularScoreReadiness } = v;
  const r = d.registro;
  const s = calcularScoreReadiness(r);
  const cerrar = () => setDetalleRegistro(null);
  return (
    <div className="tn-modal-fondo" onClick={cerrar}>
      <div className="tn-modal" role="dialog" aria-label="Wellness del día" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">Wellness · {ddmm(d.dia)}</div><h2>{d.jugador.apellido}, {d.jugador.nombre}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={cerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">
          {s != null ? (
            <div className={`wl-resumen ${nivelScore(s)}`}>
              <span className="wl-anillo">{s}%</span>
              <span><b>{s >= 80 ? 'Óptimo para entrenar' : s >= 60 ? 'Para monitorear' : 'Bandera roja: adaptar la carga'}</b><small>Readiness: bienestar físico{r.animo != null ? ' y mental' : ''} del día.</small></span>
            </div>
          ) : <div className="mb-vacio"><Icono nombre="info" size={16} />No cargó cómo llegó (pre ni mental) ese día.</div>}
          <div className="wl-detalle-cols">
            {r.sueno != null && <section><span className="m-rotulo">Pre · físico</span>{PRE.map(([k, t, , , inv]) => <Barras key={k} rotulo={t} valor={r[k]} invertido={inv} />)}</section>}
            {r.animo != null && <section><span className="m-rotulo">Mental</span>{MENTAL.map(([k, t, , , inv]) => <Barras key={k} rotulo={t} valor={r[k]} invertido={inv} />)}</section>}
          </div>
          {r.notas_mentales && <div className="m-aviso"><Icono nombre="comentario" size={15} />{r.notas_mentales}</div>}
          {r.rpe != null && (
            <div className={`wl-post ${nivelRpe(r.rpe)}`}><span className="m-rotulo">Post · carga</span><b>RPE {r.rpe}/10</b><span>{r.tipo_sesion || 'Sesión'} · {r.minutos_actividad || 0} min · carga {(r.rpe || 0) * (r.minutos_actividad || 0)} UA</span></div>
          )}
        </div>
      </div>
    </div>
  );
}

function Reporte({ v }) {
  const {
    modoVistaReporte, setModoVistaReporte, categoriasMostrar, filtroCategoria, setFiltroCategoria, navegarPeriodo, getTextoPeriodo,
    setFechaReferenciaReporte, cargandoReporte, jugadoresFiltrados, diasReporte, datosReporte, calcularScoreReadiness, setDetalleRegistro, hoy,
  } = v;
  const reg = (j, f) => datosReporte.find((d) => d.jugador_id === j.id && d.fecha === f);
  const abrir = (j, r, f) => r && (calcularScoreReadiness(r) != null || r.rpe) && setDetalleRegistro({ jugador: j, registro: r, dia: f });
  /* Resumen del período: cuántos cargaron, el promedio y quiénes en rojo. */
  const fechas = new Set(diasReporte.map((d) => d.fechaStr));
  const delPeriodo = datosReporte.filter((d) => fechas.has(d.fecha) && jugadoresFiltrados.some((j) => j.id === d.jugador_id));
  // Primero los que cargaron algo en el período; los demás, abajo y en orden.
  const cargaron = new Set(delPeriodo.map((d) => d.jugador_id));
  const ordenados = [...jugadoresFiltrados.filter((j) => cargaron.has(j.id)), ...jugadoresFiltrados.filter((j) => !cargaron.has(j.id))];
  const scores = delPeriodo.map(calcularScoreReadiness).filter((x) => x != null);
  const prom = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const ultimoDia = diasReporte.some((d) => d.fechaStr === hoy) ? hoy : diasReporte[diasReporte.length - 1]?.fechaStr;
  const delDia = delPeriodo.filter((d) => d.fecha === ultimoDia);
  const enRojo = delDia.filter((d) => { const s = calcularScoreReadiness(d); return s != null && s < 60; }).length;

  return (
    <>
      <div className="m-card wl-barra">
        <select className="m-input" aria-label="Categoría" value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
          {categoriasMostrar.map((c) => <option key={c} value={c}>{c === 'Todas' ? 'Todas las categorías' : c}</option>)}
        </select>
        <div className="m-seg" role="group" aria-label="Vista">
          {[['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']].map(([k, t]) => <button key={k} type="button" aria-pressed={modoVistaReporte === k} onClick={() => setModoVistaReporte(k)}>{t}</button>)}
        </div>
        <div className="mc-nav">
          <button type="button" className="tn-ico" aria-label="Anterior" onClick={() => navegarPeriodo(-1)}><Icono nombre="volver" size={18} /></button>
          <span className="mc-periodo">{getTextoPeriodo()}</span>
          <button type="button" className="tn-ico" aria-label="Siguiente" onClick={() => navegarPeriodo(1)}><Icono nombre="avanzar" size={18} /></button>
          <button type="button" className="m-btn m-btn-s mc-hoy" onClick={() => setFechaReferenciaReporte(new Date())}>Hoy</button>
        </div>
      </div>

      <div className="wl-kpis">
        <div className="m-card"><small>{ultimoDia === hoy ? 'Cargaron hoy' : `Cargaron el ${ddmm(ultimoDia || '')}`}</small><b>{new Set(delDia.map((d) => d.jugador_id)).size}<span> de {jugadoresFiltrados.length}</span></b></div>
        <div className="m-card"><small>Readiness promedio</small><b className={prom != null ? `wl-k-${nivelScore(prom)}` : ''}>{prom != null ? `${prom}%` : '–'}</b></div>
        <div className="m-card"><small>En rojo {ultimoDia === hoy ? 'hoy' : 'ese día'}</small><b className={enRojo ? 'wl-k-alerta' : ''}>{enRojo}</b></div>
      </div>

      {cargandoReporte ? <div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Cargando…</div>
        : jugadoresFiltrados.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay jugadores en esta categoría.</div> : (
          <div className={`wl-grilla ${modoVistaReporte}`}>
            {ordenados.map((j, i) => (
              <React.Fragment key={j.id}>
              {i === cargaron.size && i > 0 && <div className="wl-corte">Sin carga en este período · {ordenados.length - i}</div>}
              <section className={cargaron.has(j.id) ? 'm-card wl-jug' : 'm-card wl-jug sin'}>
                <div className="wl-jug-cab"><b>{j.apellido}, {j.nombre}</b>{j.posicion && <small>{j.posicion}</small>}</div>
                {modoVistaReporte === 'dia' && (() => {
                  const f = diasReporte[0]?.fechaStr; const r = reg(j, f); const s = calcularScoreReadiness(r);
                  if (!r || (s == null && !r.rpe)) return <span className="mb-mut wl-sin">Sin datos ese día</span>;
                  return (
                    <button type="button" className="wl-dia" onClick={() => abrir(j, r, f)}>
                      {s != null && <span className={`wl-tile ${nivelScore(s)}`}><small>Readiness</small><b>{s}%</b></span>}
                      {r.rpe != null && <span className={`wl-tile ${nivelRpe(r.rpe)}`}><small>RPE</small><b>{r.rpe}</b><small>{r.minutos_actividad} min</small></span>}
                    </button>
                  );
                })()}
                {modoVistaReporte === 'semana' && (
                  <div className="wl-semana">
                    {diasReporte.map((d) => {
                      const r = reg(j, d.fechaStr); const s = calcularScoreReadiness(r);
                      return (
                        <button key={d.fechaStr} type="button" className={d.fechaStr === hoy ? 'wl-dia-col hoy' : 'wl-dia-col'} onClick={() => abrir(j, r, d.fechaStr)} disabled={!r}>
                          <small>{d.nombre.slice(0, 2)}</small>
                          <span className={s != null ? `wl-pill ${nivelScore(s)}` : 'wl-pill vacio'}>{s != null ? s : '·'}{r?.notas_mentales && <i />}</span>
                          <span className={r?.rpe ? `wl-pill rpe ${nivelRpe(r.rpe)}` : 'wl-pill vacio'}>{r?.rpe || '·'}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {modoVistaReporte === 'mes' && (() => {
                  const primero = new Date(`${diasReporte[0]?.fechaStr}T12:00:00`).getDay();
                  const offset = primero === 0 ? 6 : primero - 1;
                  return (
                    <div className="wl-mes">
                      {Array.from({ length: offset }, (_, i) => <span key={`v${i}`} />)}
                      {diasReporte.map((d) => {
                        const r = reg(j, d.fechaStr); const s = calcularScoreReadiness(r);
                        const nivel = s != null ? nivelScore(s) : r?.rpe ? nivelRpe(r.rpe) : 'vacio';
                        return <button key={d.fechaStr} type="button" title={ddmm(d.fechaStr)} className={`wl-celda ${nivel}${d.fechaStr === hoy ? ' hoy' : ''}`} onClick={() => abrir(j, r, d.fechaStr)} disabled={!r}>{d.numero}</button>;
                      })}
                    </div>
                  );
                })()}
              </section>
              </React.Fragment>
            ))}
          </div>
        )}
      {modoVistaReporte === 'semana' && <span className="ct-ayuda">Arriba el readiness del día (%), abajo el RPE de la sesión. El punto violeta es una nota del jugador.</span>}
    </>
  );
}

function Carga({ v }) {
  const {
    categoriasMostrar, filtroCategoria, setFiltroCategoria, jugadores, jugadoresFiltrados, jugadorSeleccionado, setJugadorSeleccionado,
    fecha, setFecha, modo, setModo, readiness, setReadiness, mental, setMental, cargaPost, setCargaPost, guardarWellness, cargando,
  } = v;
  return (
    <div className="wl-carga">
      <div className="m-card wl-carga-barra">
        <select className="m-input" aria-label="Categoría" value={filtroCategoria} onChange={(e) => {
          const c = e.target.value; setFiltroCategoria(c);
          const lista = c === 'Todas' ? jugadores : jugadores.filter((j) => j.categoria === c);
          setJugadorSeleccionado(lista[0]?.id || '');
        }}>{categoriasMostrar.map((c) => <option key={c} value={c}>{c === 'Todas' ? 'Todas las categorías' : c}</option>)}</select>
        <select className="m-input" aria-label="Jugador" value={jugadorSeleccionado} onChange={(e) => setJugadorSeleccionado(e.target.value)}>
          {jugadoresFiltrados.map((j) => <option key={j.id} value={j.id}>{j.apellido}, {j.nombre}</option>)}
        </select>
        <input type="date" className="m-input" aria-label="Fecha" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </div>
      <div className="m-seg wl-modos" role="group" aria-label="Qué se carga">
        {[['pre', 'Pre · cómo llega', 'sol'], ['mental', 'Mental', 'cerebro'], ['post', 'Post · la sesión', 'bateria']].map(([k, t, ico]) => <button key={k} type="button" aria-pressed={modo === k} onClick={() => setModo(k)}><Icono nombre={ico} size={15} />{t}</button>)}
      </div>
      <section className="m-card wl-form">
        {modo === 'pre' && <>
          <span className="ct-ayuda">Cómo se levantó hoy, antes de la actividad.</span>
          {PRE.map(([k, t, b, a, inv]) => <Escala key={k} rotulo={t} bajo={b} alto={a} invertido={inv} valor={readiness[k]} onCambio={(n) => setReadiness({ ...readiness, [k]: n })} />)}
        </>}
        {modo === 'mental' && <>
          <span className="ct-ayuda">Cómo está de la cabeza. Es confidencial para el cuerpo técnico.</span>
          {MENTAL.map(([k, t, b, a, inv]) => <Escala key={k} rotulo={t} bajo={b} alto={a} invertido={inv} valor={mental[k]} onCambio={(n) => setMental({ ...mental, [k]: n })} />)}
          <label className="np-campo"><span className="m-rotulo">¿Algo que lo esté afectando? (opcional)</span><textarea className="m-input mcm-area" value={mental.notas} onChange={(e) => setMental({ ...mental, notas: e.target.value })} placeholder="Ej: exámenes, dormí mal, problemas en casa…" /></label>
        </>}
        {modo === 'post' && <>
          <span className="ct-ayuda">A los 30 minutos de terminar: cómo fue la sesión completa.</span>
          <div className="np-campos">
            <label className="np-campo"><span className="m-rotulo">Tipo de sesión</span><select className="m-input" value={cargaPost.tipo_sesion} onChange={(e) => setCargaPost({ ...cargaPost, tipo_sesion: e.target.value })}><option value="Entrenamiento">Entrenamiento</option><option value="Gimnasio">Gimnasio</option><option value="Partido">Partido</option><option value="Recuperación">Kinesio / recuperación</option></select></label>
            <label className="np-campo"><span className="m-rotulo">Minutos</span><input type="number" min="0" className="m-input" value={cargaPost.minutos_actividad} onChange={(e) => setCargaPost({ ...cargaPost, minutos_actividad: e.target.value })} /></label>
          </div>
          <div className={`wl-rpe ${nivelRpe(Number(cargaPost.rpe))}`}>
            <div className="wl-escala-cab"><span>Intensidad (RPE)</span><b>{cargaPost.rpe}/10</b></div>
            <input type="range" min="1" max="10" value={cargaPost.rpe} onChange={(e) => setCargaPost({ ...cargaPost, rpe: e.target.value })} aria-label="RPE" />
            <div className="wl-escala-pie"><span>Muy suave</span><span>Máximo</span></div>
            <small>Carga de la sesión: <b>{(Number(cargaPost.rpe) || 0) * (Number(cargaPost.minutos_actividad) || 0)} UA</b></small>
          </div>
        </>}
      </section>
      <button type="button" className="m-btn m-btn-p wl-guardar" onClick={guardarWellness} disabled={cargando}><Icono nombre="guardar" size={16} />{cargando ? 'Guardando…' : 'Guardar'}</button>
      <span className="ct-ayuda">Se guarda sólo lo que se completó: si cargás el pre, no queda anotada una sesión que no existió.</span>
    </div>
  );
}

export default function WellnessModerno({ v }) {
  const { vistaActiva, setVistaActiva, detalleRegistro } = v;
  return (
    <div className="wl">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Plantel · cómo llegan y cuánto cargan</div>
          <h1 className="m-titulo m-titulo-punto">Wellness</h1>
        </div>
        <div className="m-seg" role="group" aria-label="Sección">
          <button type="button" aria-pressed={vistaActiva === 'reporte'} onClick={() => setVistaActiva('reporte')}><Icono nombre="grafico" size={15} />Reporte</button>
          <button type="button" aria-pressed={vistaActiva === 'carga'} onClick={() => setVistaActiva('carga')}><Icono nombre="nota" size={15} />Cargar a mano</button>
        </div>
      </div>
      {vistaActiva === 'reporte' ? <Reporte v={v} /> : <Carga v={v} />}
      {detalleRegistro && <Detalle v={v} />}
    </div>
  );
}
