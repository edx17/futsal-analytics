import React, { useMemo, useState } from 'react';
import { Icono } from '../../iconos';
import {
  ZONAS, TIPOS, LATERALIDADES, MECANISMOS, CONTEXTOS, GRAVEDADES, ESTADOS,
  soloFecha, diasEntre, diasDeBaja, altaVencida, estaAbierta, resumenPlantel,
} from '../../utils/disponibilidad';
import { ejerciciosParaZona } from '../../utils/rehab';

/* ENFERMERÍA · interfaz moderna (cuerpo técnico)
 *
 * Sólo la vista: leer, guardar, el alta, la readaptación, los partes de
 * evolución y el parte al tablón siguen en pages/Enfermeria.jsx. El jugador
 * y el kiosco ven la pantalla de siempre.
 *
 * Lo nuevo: filtro por categoría que filtra TODO (números, lesiones abiertas
 * e historial), la vuelta de cada lesión como una barra de días, y la carga
 * en una ventana. */

const ddmm = (iso) => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}` : '');
const ddmmaa = (iso) => (iso ? `${ddmm(iso)}/${String(iso).slice(2, 4)}` : '');
const CLASE = { activa: 'baja', recaida: 'baja', readaptacion: 'readap', alta: 'alta' };
const TEXTO = { activa: 'De baja', recaida: 'Recaída', readaptacion: 'Readaptación', alta: 'Alta' };

const Campo = ({ rotulo, children, clase = '' }) => <label className={`np-campo ${clase}`}><span className="m-rotulo">{rotulo}</span>{children}</label>;

/* La vuelta: del día de la lesión al alta estimada. */
function Vuelta({ lesion, hoy }) {
  const desde = soloFecha(lesion.fecha_lesion);
  const hasta = soloFecha(lesion.fecha_alta_estimada);
  const dias = diasDeBaja(lesion, hoy);
  if (!hasta) return <div className="en-vuelta"><span className="en-vuelta-txt"><b>{dias}</b> días de baja · sin alta estimada</span></div>;
  const total = Math.max(1, diasEntre(desde, hasta) || 1);
  const faltan = diasEntre(hoy, hasta);
  const vencida = faltan < 0;
  const pct = Math.min(100, Math.max(0, Math.round((dias / total) * 100)));
  return (
    <div className={vencida ? 'en-vuelta vencida' : 'en-vuelta'}>
      <span className="en-vuelta-barra"><i style={{ width: `${pct}%` }} /></span>
      <span className="en-vuelta-txt">
        <span>{vencida ? <>Día <b>{dias}</b> · se estimaban {total}</> : <>Día <b>{dias}</b> de {total}</>}</span>
        <span>{vencida ? <>Alta estimada vencida hace <b>{-faltan}</b> {faltan === -1 ? 'día' : 'días'}</> : faltan === 0 ? <b>Vuelve hoy</b> : <>Vuelve en <b>{faltan}</b> {faltan === 1 ? 'día' : 'días'} · {ddmm(hasta)}</>}</span>
      </span>
    </div>
  );
}

function Lesion({ l, v, abierta }) {
  const { hoy, partidos, puedeEditar, nombreDe, categoriaDe, notaNueva, setNotaNueva, abrirEdicion, pasarAReadaptacion, darDeAlta, agregarNota, verCategoria } = v;
  const [verTodo, setVerTodo] = useState(false);
  const evol = Array.isArray(l.evolucion) ? l.evolucion.slice().reverse() : [];
  const partido = l.partido_id ? partidos.find((p) => p.id === l.partido_id) : null;
  const vencida = altaVencida(l, hoy);
  return (
    <article className={`m-card en-lesion ${CLASE[l.estado] || 'baja'}`}>
      <header className="en-lesion-cab">
        <div>
          <h3>{nombreDe(l.jugador_id)}</h3>
          <div className="en-lesion-sub">{[l.zona, l.lateralidad && l.lateralidad !== 'N/A' ? l.lateralidad : null, l.tipo, l.gravedad].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="en-chips">
          {verCategoria && categoriaDe(l.jugador_id) && <span className="pl-tag">{categoriaDe(l.jugador_id)}</span>}
          {vencida && <span className="dc-estado susp"><Icono nombre="aviso" size={12} />Alta vencida</span>}
          <span className={`en-estado ${CLASE[l.estado] || 'baja'}`}>{TEXTO[l.estado] || l.estado}</span>
        </div>
      </header>

      {abierta ? <Vuelta lesion={l} hoy={hoy} /> : (
        <div className="en-cerrada">
          <span>{ddmmaa(soloFecha(l.fecha_lesion))} → {ddmmaa(soloFecha(l.fecha_alta_real)) || '—'}</span>
          <b>{diasDeBaja(l, hoy)} días</b>
        </div>
      )}

      <div className="en-datos">
        <span><small>Lesión</small>{ddmmaa(soloFecha(l.fecha_lesion))}</span>
        <span><small>Contexto</small>{l.contexto || '—'}</span>
        <span><small>Mecanismo</small>{l.mecanismo || '—'}</span>
        {l.profesional && <span><small>Profesional</small>{l.profesional}</span>}
      </div>
      {partido && <div className="en-nota-linea"><Icono nombre="lesion" size={13} />Se lesionó vs <b>{partido.rival}</b> ({ddmmaa(soloFecha(partido.fecha))})</div>}
      {l.tratamiento && <div className="en-trat"><span className="m-rotulo">Tratamiento</span>{l.tratamiento}</div>}

      {evol.length > 0 && (
        <div className="en-evol">
          <span className="m-rotulo">Evolución · {evol.length}</span>
          <ul>
            {(verTodo ? evol : evol.slice(0, 2)).map((e, i) => <li key={i}><small>{ddmm(e.fecha)}</small><span>{e.nota}</span></li>)}
          </ul>
          {evol.length > 2 && <button type="button" className="en-mas" onClick={() => setVerTodo((x) => !x)}>{verTodo ? 'Ver menos' : `Ver los ${evol.length}`}</button>}
        </div>
      )}

      {puedeEditar && abierta && (
        <>
          <div className="en-parte">
            <input className="m-input" value={notaNueva[l.id] || ''} onChange={(e) => setNotaNueva((n) => ({ ...n, [l.id]: e.target.value }))}
              onKeyDown={(e) => { if (e.key === 'Enter') agregarNota(l); }} placeholder="Agregar un parte de evolución…" aria-label={`Parte de evolución de ${nombreDe(l.jugador_id)}`} />
            <button type="button" className="tn-ico" aria-label="Agregar parte" onClick={() => agregarNota(l)}><Icono nombre="agregar" size={17} /></button>
          </div>
          <div className="en-acciones">
            <button type="button" className="m-btn m-btn-s" onClick={() => abrirEdicion(l)}><Icono nombre="editar" size={15} />Editar</button>
            {l.estado !== 'readaptacion' && <button type="button" className="m-btn m-btn-s en-btn-readap" onClick={() => pasarAReadaptacion(l)}><Icono nombre="fisico" size={15} />Readaptación</button>}
            <button type="button" className="m-btn m-btn-p" onClick={() => darDeAlta(l)}><Icono nombre="ok" size={15} />Dar de alta</button>
          </div>
        </>
      )}
      {puedeEditar && !abierta && <div className="en-acciones"><button type="button" className="m-btn m-btn-s" onClick={() => abrirEdicion(l)}><Icono nombre="editar" size={15} />Editar</button></div>}
    </article>
  );
}

function Formulario({ v }) {
  const { form, setForm, cambiarGravedad, guardar, guardando, cerrarForm, jugadoresFiltro, partidosParaLesion } = v;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const ejercicios = ejerciciosParaZona(form.zona);
  return (
    <div className="tn-modal-fondo" onClick={cerrarForm}>
      <div className="tn-modal" role="dialog" aria-label={form.id ? 'Editar lesión' : 'Nueva lesión'} style={{ maxWidth: 760 }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">Enfermería</div><h2>{form.id ? 'Editar lesión' : 'Nueva lesión'}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={cerrarForm}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">
          <div className="np-campos en-form">
            <Campo rotulo="Jugador" clase="en-ancho2">
              <select className="m-input" value={form.jugador_id} onChange={set('jugador_id')}>
                <option value="">Elegir jugador</option>
                {jugadoresFiltro.map((j) => <option key={j.id} value={j.id}>{j.apellido}, {j.nombre}{j.dorsal ? ` (#${j.dorsal})` : ''}{j.categoria ? ` · ${j.categoria}` : ''}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Fecha de la lesión"><input type="date" className="m-input" value={form.fecha_lesion} onChange={set('fecha_lesion')} /></Campo>
            <Campo rotulo="Estado">
              <select className="m-input" value={form.estado} onChange={set('estado')}>{Object.keys(ESTADOS).map((id) => <option key={id} value={id}>{TEXTO[id] || id}</option>)}</select>
            </Campo>
            <Campo rotulo="Zona"><select className="m-input" value={form.zona} onChange={set('zona')}>{ZONAS.map((z) => <option key={z}>{z}</option>)}</select></Campo>
            <Campo rotulo="Tipo"><select className="m-input" value={form.tipo} onChange={set('tipo')}>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select></Campo>
            <Campo rotulo="Lado"><select className="m-input" value={form.lateralidad} onChange={set('lateralidad')}>{LATERALIDADES.map((l) => <option key={l}>{l}</option>)}</select></Campo>
            <Campo rotulo="Gravedad">
              <select className="m-input" value={form.gravedad} onChange={(e) => cambiarGravedad(e.target.value)}>{GRAVEDADES.map((g) => <option key={g.id} value={g.id}>{g.id} (~{g.dias} días)</option>)}</select>
            </Campo>
            <Campo rotulo="Mecanismo"><select className="m-input" value={form.mecanismo} onChange={set('mecanismo')}>{MECANISMOS.map((m) => <option key={m}>{m}</option>)}</select></Campo>
            <Campo rotulo="Contexto"><select className="m-input" value={form.contexto} onChange={set('contexto')}>{CONTEXTOS.map((c) => <option key={c}>{c}</option>)}</select></Campo>
            {form.contexto === 'Partido' && (
              <Campo rotulo="¿En qué partido?" clase="en-ancho2">
                <select className="m-input" value={form.partido_id} onChange={set('partido_id')}>
                  <option value="">Sin especificar</option>
                  {partidosParaLesion.map((p) => <option key={p.id} value={p.id}>{ddmmaa(soloFecha(p.fecha))} · vs {p.rival}{p.competicion ? ` (${p.competicion})` : ''}{soloFecha(p.fecha) === soloFecha(form.fecha_lesion) ? ' · ese día' : ''}</option>)}
                </select>
                {partidosParaLesion.length === 0 && <small className="ct-ayuda">No hay partidos de su categoría hasta esa fecha.</small>}
              </Campo>
            )}
            <Campo rotulo="Alta estimada"><input type="date" className="m-input" value={form.fecha_alta_estimada || ''} onChange={set('fecha_alta_estimada')} /></Campo>
            {form.estado === 'alta' && <Campo rotulo="Alta real"><input type="date" className="m-input" value={form.fecha_alta_real || ''} onChange={set('fecha_alta_real')} /></Campo>}
            <Campo rotulo="Profesional a cargo"><input className="m-input" value={form.profesional || ''} onChange={set('profesional')} placeholder="Kinesiólogo, médico…" /></Campo>
            <Campo rotulo="Tratamiento e indicaciones (lo ve el jugador)" clase="en-ancho4"><textarea className="m-input" rows={3} value={form.tratamiento || ''} onChange={set('tratamiento')} /></Campo>
            <Campo rotulo="Notas internas" clase="en-ancho4"><textarea className="m-input" rows={2} value={form.descripcion || ''} onChange={set('descripcion')} /></Campo>
          </div>
          {ejercicios.length > 0 && (
            <div className="en-rehab">
              <span className="m-rotulo"><Icono nombre="objetivo" size={13} />Rehab sugerido para {String(form.zona).toLowerCase()}</span>
              <div className="bt-chips">{ejercicios.map((e) => <a key={e.t} className="mc-chip" href={e.v} target="_blank" rel="noreferrer">{e.t}<Icono nombre="siguientePag" size={12} /></a>)}</div>
              <small className="ct-ayuda">Sale de la biblioteca de Fisiología. El jugador los ve en su pantalla.</small>
            </div>
          )}
        </div>
        <div className="tn-modal-pie">
          <button type="button" className="m-btn m-btn-s" onClick={cerrarForm}>Cancelar</button>
          <button type="button" className="m-btn m-btn-p" onClick={guardar} disabled={guardando}><Icono nombre="guardar" size={15} />{guardando ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Registrar lesión'}</button>
        </div>
      </div>
    </div>
  );
}

export default function EnfermeriaModerno({ v }) {
  const { perfil, puedeEditar, cargando, jugadores, lesiones, hoy, categorias, abrirNueva, publicarParte, editando } = v;
  const [categoria, setCategoria] = useState('Todas');
  const [verHistorial, setVerHistorial] = useState(false);

  /* El filtro de categoría vale para todo lo que se ve. */
  const catDe = useMemo(() => new Map(jugadores.map((j) => [String(j.id), j.categoria])), [jugadores]);
  const categoriaDe = (id) => catDe.get(String(id)) || '';
  const cats = useMemo(() => {
    const conJug = new Set(jugadores.map((j) => j.categoria).filter(Boolean));
    const orden = (categorias || []).filter((c) => conJug.has(c));
    return ['Todas', ...orden, ...[...conJug].filter((c) => !orden.includes(c))];
  }, [jugadores, categorias]);
  const jugadoresFiltro = categoria === 'Todas' ? jugadores : jugadores.filter((j) => j.categoria === categoria);
  const ids = new Set(jugadoresFiltro.map((j) => String(j.id)));
  const lesionesFiltro = lesiones.filter((l) => ids.has(String(l.jugador_id)));
  const resumen = resumenPlantel(lesionesFiltro, jugadoresFiltro, hoy);
  const abiertas = lesionesFiltro.filter(estaAbierta)
    .sort((a, b) => (ESTADOS[a.estado]?.orden ?? 9) - (ESTADOS[b.estado]?.orden ?? 9) || String(b.fecha_lesion).localeCompare(String(a.fecha_lesion)));
  const cerradas = lesionesFiltro.filter((l) => !estaAbierta(l)).sort((a, b) => String(b.fecha_lesion).localeCompare(String(a.fecha_lesion)));
  const cuenta = (c) => (c === 'Todas' ? lesiones : lesiones.filter((l) => categoriaDe(l.jugador_id) === c)).filter(estaAbierta).length;
  const w = { ...v, categoriaDe, verCategoria: categoria === 'Todas', jugadoresFiltro };

  return (
    <div className="en">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Plantel · quién está, quién no y hasta cuándo</div>
          <h1 className="m-titulo m-titulo-punto">Enfermería</h1>
        </div>
        {puedeEditar && (
          <div className="cf-cab-acciones">
            <button type="button" className="m-btn m-btn-s" onClick={publicarParte} disabled={!abiertas.length}><Icono nombre="fijado" size={15} />Parte al tablón</button>
            <button type="button" className="m-btn m-btn-p" onClick={abrirNueva}><Icono nombre="agregar" size={16} />Nueva lesión</button>
          </div>
        )}
      </div>

      {!puedeEditar && (
        <div className="m-card en-solo-lectura"><Icono nombre="candado" size={16} />
          <span><b>Entrás como {String(perfil?.rol || 'sin rol').toUpperCase()}: la Enfermería es de sólo lectura.</b><small>Cargan lesiones el CT y el superusuario.</small></span>
        </div>
      )}

      {cats.length > 2 && (
        <div className="bt-chips" role="group" aria-label="Categoría">
          {cats.map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={categoria === c} onClick={() => setCategoria(c)}>{c}{cuenta(c) > 0 && <small>{cuenta(c)}</small>}</button>)}
        </div>
      )}

      <div className="en-kpis">
        <div className="m-card"><small>Disponibles</small><b className="ok">{resumen.disponibles}<span> de {resumen.plantel}</span></b></div>
        <div className="m-card"><small>De baja</small><b className={resumen.deBaja ? 'alerta' : ''}>{resumen.deBaja}</b></div>
        <div className="m-card"><small>Readaptación</small><b className={resumen.enReadaptacion ? 'aviso' : ''}>{resumen.enReadaptacion}</b></div>
        <div className="m-card"><small>Altas vencidas</small><b className={resumen.vencidas ? 'alerta' : ''}>{resumen.vencidas}</b></div>
      </div>

      {cargando ? <div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Cargando…</div>
        : abiertas.length === 0 ? (
          <div className="m-card en-vacio">
            <Icono nombre="ok" size={28} />
            <b>{lesionesFiltro.length === 0 ? 'Todavía no hay lesiones cargadas' : 'Plantel completo'}</b>
            <span>{lesionesFiltro.length === 0 ? 'Cuando cargues una, la Citación, el Presentismo y el Microciclo lo saben solos.' : 'Todas las lesiones tienen el alta.'}</span>
            {puedeEditar && <button type="button" className="m-btn m-btn-p" onClick={abrirNueva}><Icono nombre="agregar" size={16} />Registrar una lesión</button>}
          </div>
        ) : (
          <section>
            <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="enfermeria" size={15} />Lesiones abiertas · {abiertas.length}</span></div>
            <div className="en-grilla">{abiertas.map((l) => <Lesion key={l.id} l={l} v={w} abierta />)}</div>
          </section>
        )}

      {!cargando && cerradas.length > 0 && (
        <section>
          <button type="button" className="en-historial-btn" aria-expanded={verHistorial} onClick={() => setVerHistorial((x) => !x)}>
            <span className="mb-rotulo"><Icono nombre="reloj" size={15} />Historial · {cerradas.length} con alta</span>
            <Icono nombre={verHistorial ? 'contraer' : 'expandir'} size={16} />
          </button>
          {verHistorial && <div className="en-grilla">{cerradas.map((l) => <Lesion key={l.id} l={l} v={w} />)}</div>}
        </section>
      )}

      {editando && puedeEditar && <Formulario v={w} />}
    </div>
  );
}
