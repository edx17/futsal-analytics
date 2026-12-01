import React, { useState } from 'react';
import { Icono } from '../../iconos';
import NotasDe from '../../components/notas/NotasDe';
import FiltrosTareas from '../../components/FiltrosTareas';
import PortadaVideo from '../../components/PortadaVideo';
import { etiquetaFase, etiquetaFormato, colorFase, leerFase } from '../../utils/taxonomiaTareas';

/* MICROCICLO · interfaz moderna (parte 2: ventanas)
 *
 * El detalle y el editor de la sesión, el visor de una tarea, copiar la
 * semana y el tema de la semana. Sólo la vista: lo que se guarda sigue en
 * pages/PlanificadorSemanal.jsx. La carga usa la escala fija de siempre.
 */

const CARGAS = [['Baja', 'Baja'], ['Media-Baja', 'Med-baja'], ['Media', 'Media'], ['Media-Alta', 'Med-alta'], ['Alta', 'Alta']];
const claseCarga = (n) => `mc-c${Math.max(0, CARGAS.findIndex(([k]) => k === (n || 'Media'))) + 1}`;
const ddmm = (str) => (str ? `${String(str).slice(8, 10)}/${String(str).slice(5, 7)}` : '');
const resumenTarea = (t) => String(t.objetivo_principal || t.descripcion || '').replace(/\s+/g, ' ').trim();

function Ventana({ titulo, sub, onCerrar, ancho = 520, pie, children, encima, fijo, acciones, clase = '' }) {
  return (
    <div className={encima ? 'tn-modal-fondo encima' : 'tn-modal-fondo'} onClick={fijo ? undefined : onCerrar}>
      <div className={`tn-modal ${clase}`} role="dialog" aria-label={titulo} style={{ maxWidth: ancho }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">{sub}</div><h2>{titulo}</h2></div>
          <div className="mcm-cab-acciones">
            {acciones}
            <button type="button" className="tn-ico" aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={18} /></button>
          </div>
        </div>
        <div className="tn-modal-cuerpo">{children}</div>
        {pie && <div className="tn-modal-pie">{pie}</div>}
      </div>
    </div>
  );
}

const Campo = ({ rotulo, children, clase = '' }) => <label className={`np-campo ${clase}`}><span className="m-rotulo">{rotulo}</span>{children}</label>;

function Miniatura({ t, getIconoTarea }) {
  return (
    <span className="mcm-mini">
      {t.video_mp4_url ? <PortadaVideo grafico={t.url_grafico} icono={getIconoTarea(t)} chico />
        : t.url_grafico ? <img src={t.url_grafico} alt="" />
          : <Icono nombre={getIconoTarea(t)} size={18} />}
    </span>
  );
}

function Cifras({ tareas, minutos }) {
  return (
    <div className="mcm-cifras">
      <div><span className="m-numero">{tareas}</span><small>{tareas === 1 ? 'tarea' : 'tareas'}</small></div>
      <div><span className="m-numero">{minutos}'</span><small>tiempo total</small></div>
    </div>
  );
}

/* El bloque físico en lectura (plegado o con cada ejercicio). */
function FisicoLectura({ s, abierto, alternar, resumen }) {
  const ResumenFisico = resumen;
  return (
    <section className="mcm-fisico">
      <button type="button" className="mcm-fisico-cab" onClick={alternar} aria-expanded={abierto}>
        <span><Icono nombre="fisico" size={16} />Preparación física</span>
        <Icono nombre={abierto ? 'contraer' : 'expandir'} size={14} />
      </button>
      {!abierto ? <ResumenFisico sesion={s} /> : (
        <>
          <div className="mcm-renglones">
            <div><span>Enfoque</span><b>{s.enfoque_fisico}</b></div>
            <div><span>Duración</span><b>{s.duracion_fisico} min</b></div>
          </div>
          {(s.detalle_fisico || []).map((it, i) => (
            <div key={it.id || i} className="mcm-ejercicio">
              <div className="mcm-ejercicio-tit"><span className="mcm-num">{i + 1}</span><b>{it.ejercicio || 'Ejercicio'}</b></div>
              <div className="mc-sesion-datos">
                {it.tipo && <span className="mc-dato">{it.tipo}</span>}
                {it.series && <span className="mc-dato">{it.series} series</span>}
                {it.reps && <span className="mc-dato">{it.reps}</span>}
                {it.peso && <span className="mc-dato">{it.peso}</span>}
                {it.pausa && <span className="mc-dato">Pausa {it.pausa}</span>}
              </div>
              {it.notas && <small className="mb-mut">{it.notas}</small>}
            </div>
          ))}
        </>
      )}
    </section>
  );
}

function SesionVer({ v }) {
  const { nuevaSesion: s, diaSeleccionado, setModoModal, setMostrarModal, tareasOrdenadas, tiempoTotalSesion, setTareaSeleccionadaDetalle,
    fisicoAbierto, alternarFisico, getIconoTarea, ResumenFisico } = v;
  return (
    <Ventana titulo={s.objetivo || 'Sesión sin objetivo'} sub={`${diaSeleccionado?.diaNombre || ''} ${diaSeleccionado?.numero || ''} · ${s.categoria_equipo} · ${s.tipo_sesion}`}
      ancho={960} onCerrar={() => setMostrarModal(false)}
      acciones={<button type="button" className="m-btn m-btn-s tn-btn-chico" onClick={() => setModoModal('editar')}><Icono nombre="editar" size={14} />Editar</button>}>
      <div className="mcm-dos">
        <div className="mcm-col">
          <div className="mcm-cabsesion">
            <span className={`mc-carga ${claseCarga(s.nivel_carga)}`}><i />Carga {s.nivel_carga || 'Media'}</span>
            <Cifras tareas={s.tareas_ids?.length || 0} minutos={tiempoTotalSesion} />
          </div>
          {s.bloque_fisico && <FisicoLectura s={s} abierto={fisicoAbierto} alternar={alternarFisico} resumen={ResumenFisico} />}
          {s.comentarios && (
            <section className="mcm-caja"><span className="m-rotulo">Comentarios / novedades</span><p className="mcm-texto">{s.comentarios}</p></section>
          )}
          {s.id && <NotasDe tipo="sesion" id={s.id} titulo="NOTAS DE ESTA SESIÓN" compacto nombre={`${ddmm(s.fecha)}${s.objetivo ? ` · ${s.objetivo}` : ''}`} />}
        </div>
        <div className="mcm-col">
          <span className="m-rotulo">Tareas de la sesión</span>
          {tareasOrdenadas.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay tareas asignadas.</div> : (
            <div className="mcm-lista">
              {tareasOrdenadas.map((t, i) => (
                <button key={t.id} type="button" className="mcm-tarea" onClick={() => setTareaSeleccionadaDetalle(t)}>
                  <span className="mcm-num">{i + 1}</span>
                  <Miniatura t={t} getIconoTarea={getIconoTarea} />
                  <span className="mcm-tarea-txt"><b>{t.titulo}</b><small>{[t.categoria_ejercicio, etiquetaFase(t), t.duracion_estimada && `${t.duracion_estimada}'`].filter(Boolean).join(' · ')}</small></span>
                  <Icono nombre="ver" size={16} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </Ventana>
  );
}

function SesionEditar({ v }) {
  const {
    nuevaSesion: s, setNuevaSesion, diaSeleccionado, setMostrarModal, eliminarSesion, categoriasMostrar, fisicoAbierto, alternarFisico, ENFOQUES_FISICOS,
    agregarItemFisico, actualizarItemFisico, eliminarItemFisico, tareasOrdenadas, tiempoTotalSesion, tareaArrastrada, setTareaArrastrada, soltarSobreTarea,
    cambiarPosicionTarea, moverTarea, toggleTarea, irACreadorYGuardarBorrador, filtrosTarea, setFiltrosTarea, soloRecomendadas, setSoloRecomendadas,
    tareasFiltradas, setTareaSeleccionadaDetalle, guardarSesion, getIconoTarea, ResumenFisico, esMovil,
    rutinasFisicas = [], ejerciciosUsados = [], cargarRutinaEnSesion, guardarBloqueComoRutina,
  } = v;
  const set = (k, val) => setNuevaSesion({ ...s, [k]: val });
  const [panelRutina, setPanelRutina] = useState(null); // 'cargar' | 'guardar' | null
  const [nombreRutina, setNombreRutina] = useState('');
  const conNombre = (s.detalle_fisico || []).filter((it) => String(it.ejercicio || '').trim()).length;
  return (
    <Ventana fijo titulo={s.id ? 'Editar sesión' : 'Nueva sesión'} sub={`${diaSeleccionado?.diaNombre || ''} ${diaSeleccionado?.numero || ''} · Microciclo`} ancho={1100} clase="mcm-editor"
      onCerrar={() => setMostrarModal(false)}
      acciones={s.id && <button type="button" className="m-btn m-btn-s tn-btn-chico mcm-borrar" onClick={(e) => eliminarSesion(s.id, e)}><Icono nombre="borrar" size={14} />Eliminar</button>}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setMostrarModal(false)}>Cancelar</button><button type="button" className="m-btn m-btn-p" onClick={guardarSesion}><Icono nombre="guardar" size={15} />{s.id ? 'Guardar cambios' : 'Planificar sesión'}</button></>}>
      <div className="mcm-dos">
        <div className="mcm-col">
          <div className="mcm-campos3">
            <Campo rotulo="Fecha"><input type="date" className="m-input" value={s.fecha || ''} onChange={(e) => set('fecha', e.target.value)} /></Campo>
            <Campo rotulo="Categoría">
              <select className="m-input" value={s.categoria_equipo} onChange={(e) => set('categoria_equipo', e.target.value)}>
                {categoriasMostrar.length === 0 && <option value="Primera">Primera</option>}
                {categoriasMostrar.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Tipo de sesión">
              <select className="m-input" value={s.tipo_sesion} onChange={(e) => set('tipo_sesion', e.target.value)}>
                <option value="Entrenamiento">Entrenamiento</option><option value="Gimnasio">Gimnasio</option>
                <option value="Amistoso">Amistoso (no oficial)</option><option value="Descanso">Sesión especial</option>
              </select>
            </Campo>
          </div>
          <Campo rotulo="Objetivo principal táctico / técnico">
            <input type="text" className="m-input" value={s.objetivo} onChange={(e) => set('objetivo', e.target.value)} placeholder="Ej: Transiciones ofensivas y superioridad 3v2" />
          </Campo>
          <div className="np-campo">
            <span className="m-rotulo">Carga subjetiva esperada (RPE)</span>
            <div className="mcm-cargas" role="group" aria-label="Carga">
              {CARGAS.map(([k, t], i) => <button key={k} type="button" className={`mc-c${i + 1}`} aria-pressed={s.nivel_carga === k} onClick={() => set('nivel_carga', k)}><i />{t}</button>)}
            </div>
          </div>

          <section className="mcm-fisico">
            <div className="mcm-fisico-fila">
              <button type="button" className="mcm-fisico-cab" onClick={s.bloque_fisico ? alternarFisico : undefined} aria-expanded={s.bloque_fisico ? fisicoAbierto : undefined}>
                <span><Icono nombre="fisico" size={16} />Bloque físico</span>
                {s.bloque_fisico && <Icono nombre={fisicoAbierto ? 'contraer' : 'expandir'} size={14} />}
              </button>
              <button type="button" role="switch" aria-checked={!!s.bloque_fisico} aria-label="Incluir bloque físico" className="m-switch"
                onClick={() => { setNuevaSesion({ ...s, bloque_fisico: !s.bloque_fisico }); if (!s.bloque_fisico && !fisicoAbierto) alternarFisico(); }}><span /></button>
            </div>
            {s.bloque_fisico && !fisicoAbierto && <ResumenFisico sesion={s} />}
            {s.bloque_fisico && fisicoAbierto && (
              <>
                <div className="mcm-campos2">
                  <Campo rotulo="Enfoque general">
                    <select className="m-input" value={s.enfoque_fisico} onChange={(e) => set('enfoque_fisico', e.target.value)}>
                      <option value="Activación / Core / Prevención">Activación / Prevención</option>
                      <option value="Fuerza Máxima / Estructural">Fuerza máxima / estructural</option>
                      <option value="Potencia / Pliometría">Potencia / pliometría</option>
                      <option value="RSA (Repeated Sprint Ability)">RSA (sprints repetidos)</option>
                      <option value="Velocidad y Agilidad (COD)">Velocidad / agilidad / COD</option>
                      <option value="Resistencia Intermitente">Resistencia intermitente</option>
                      <option value="Recuperación Activa">Recuperación activa</option>
                    </select>
                  </Campo>
                  <Campo rotulo="Duración total (min)"><input type="number" className="m-input" placeholder="Ej: 20" value={s.duracion_fisico} onChange={(e) => set('duracion_fisico', e.target.value)} /></Campo>
                </div>
                <div className="mcm-rutinas">
                  <button type="button" className="m-btn m-btn-s tn-btn-chico" aria-pressed={panelRutina === 'cargar'} onClick={() => setPanelRutina(panelRutina === 'cargar' ? null : 'cargar')}><Icono nombre="descargar" size={14} />Cargar rutina guardada ({rutinasFisicas.length})</button>
                  <button type="button" className="m-btn m-btn-s tn-btn-chico" disabled={!conNombre} aria-pressed={panelRutina === 'guardar'} onClick={() => { setNombreRutina(s.objetivo ? `Físico · ${s.objetivo}` : ''); setPanelRutina(panelRutina === 'guardar' ? null : 'guardar'); }}><Icono nombre="guardar" size={14} />Guardar como rutina</button>
                </div>
                {panelRutina === 'cargar' && (
                  <div className="mcm-caja">
                    {rutinasFisicas.length === 0 ? <span className="ct-ayuda">Todavía no hay rutinas guardadas. Armalas en el Creador físico o guardá este bloque como rutina.</span> : (
                      <div className="mcm-rutina-lista">
                        {rutinasFisicas.map((t) => (
                          <button key={t.id} type="button" className="mcm-rutina" onClick={() => { cargarRutinaEnSesion(t); setPanelRutina(null); }}>
                            <Icono nombre={t.editor_data?.sub_modo === 'cancha' ? 'fisico' : 'pesas'} size={16} />
                            <span className="mcm-tarea-txt"><b>{t.titulo}</b><small>{[(t.editor_data?.bloques || []).length + ' ' + (t.editor_data?.sub_modo === 'cancha' ? 'bloques' : 'ejercicios'), t.duracion_estimada && `${t.duracion_estimada}'`, t.categoria_recomendada !== 'Todas' && t.categoria_recomendada].filter(Boolean).join(' · ')}</small></span>
                            <Icono nombre="agregar" size={15} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {panelRutina === 'guardar' && (
                  <div className="mcm-caja">
                    <Campo rotulo={`Nombre de la rutina · ${conNombre} ejercicios`}><input type="text" className="m-input" autoFocus value={nombreRutina} onChange={(e) => setNombreRutina(e.target.value)} placeholder="Ej: Activación + core (prevención)" /></Campo>
                    <div className="mcm-rutinas">
                      <button type="button" className="m-btn m-btn-s" onClick={() => setPanelRutina(null)}>Cancelar</button>
                      <button type="button" className="m-btn m-btn-p" disabled={!nombreRutina.trim()} onClick={async () => { if (await guardarBloqueComoRutina(nombreRutina.trim())) setPanelRutina(null); }}><Icono nombre="guardar" size={15} />Guardar en el Banco</button>
                    </div>
                  </div>
                )}
                <datalist id="mc-ejercicios">{ejerciciosUsados.slice(0, 300).map((n) => <option key={n} value={n} />)}</datalist>
                {(s.detalle_fisico || []).length === 0 && <p className="ct-ayuda">Agregá los ejercicios del bloque (tipo, series, reps, peso, pausa…) o cargá una rutina guardada.</p>}
                {(s.detalle_fisico || []).map((it, i) => (
                  <div key={it.id} className="mcm-ejercicio">
                    <div className="mcm-ejercicio-tit">
                      <span className="mcm-num">{i + 1}</span>
                      <input type="text" list="mc-ejercicios" className="m-input" aria-label={`Ejercicio ${i + 1}`} placeholder="Ejercicio (sentadilla, sprint 20 m, plancha…)" value={it.ejercicio} onChange={(e) => actualizarItemFisico(it.id, 'ejercicio', e.target.value)} />
                      <button type="button" className="tn-ico peligro" aria-label={`Quitar ejercicio ${i + 1}`} onClick={() => eliminarItemFisico(it.id)}><Icono nombre="borrar" size={15} /></button>
                    </div>
                    <div className="mcm-ejercicio-datos">
                      <Campo rotulo="Tipo"><select className="m-input" value={it.tipo} onChange={(e) => actualizarItemFisico(it.id, 'tipo', e.target.value)}>{ENFOQUES_FISICOS.map((op) => <option key={op} value={op}>{op}</option>)}</select></Campo>
                      <Campo rotulo="Series"><input type="text" className="m-input" placeholder="4" value={it.series} onChange={(e) => actualizarItemFisico(it.id, 'series', e.target.value)} /></Campo>
                      <Campo rotulo="Reps / tiempo"><input type="text" className="m-input" placeholder="8 / 20 s" value={it.reps} onChange={(e) => actualizarItemFisico(it.id, 'reps', e.target.value)} /></Campo>
                      <Campo rotulo="Peso / carga"><input type="text" className="m-input" placeholder="60 kg / 80 %" value={it.peso} onChange={(e) => actualizarItemFisico(it.id, 'peso', e.target.value)} /></Campo>
                      <Campo rotulo="Pausa"><input type="text" className="m-input" placeholder="90 s" value={it.pausa} onChange={(e) => actualizarItemFisico(it.id, 'pausa', e.target.value)} /></Campo>
                    </div>
                    <input type="text" className="m-input" aria-label="Notas del ejercicio" placeholder="Notas / técnica (opcional)" value={it.notas} onChange={(e) => actualizarItemFisico(it.id, 'notas', e.target.value)} />
                  </div>
                ))}
                <button type="button" className="m-btn tn-btn-guiones" onClick={agregarItemFisico}><Icono nombre="agregar" size={15} />Agregar ejercicio físico</button>
              </>
            )}
          </section>

          <Campo rotulo="Comentarios / novedades">
            <textarea className="m-input mcm-area" value={s.comentarios} onChange={(e) => set('comentarios', e.target.value)} placeholder="Ej: Faltó Martínez. Rodríguez entrenó diferenciado." />
          </Campo>
        </div>

        <div className="mcm-col">
          <div className="mcm-cabsesion"><span className="m-rotulo">Tareas en cancha</span><Cifras tareas={s.tareas_ids?.length || 0} minutos={tiempoTotalSesion} /></div>
          {tareasOrdenadas.length > 0 && (
            <div className="mcm-orden">
              <span className="ct-ayuda">Orden de la sesión · {esMovil ? 'usá las flechas o escribí el número' : 'arrastrá, usá las flechas o escribí el número'}</span>
              {tareasOrdenadas.map((t, i) => (
                <div key={t.id} className={tareaArrastrada === t.id ? 'mcm-orden-fila arrastrando' : 'mcm-orden-fila'} draggable={!esMovil}
                  onDragStart={() => setTareaArrastrada(t.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => soltarSobreTarea(t.id)} onDragEnd={() => setTareaArrastrada(null)}>
                  <input type="number" min="1" max={tareasOrdenadas.length} className="m-input mcm-pos" aria-label={`Posición de ${t.titulo}`} value={i + 1} onChange={(e) => cambiarPosicionTarea(t.id, e.target.value)} />
                  <span className="mcm-tarea-txt"><b>{t.titulo}</b><small>{[t.duracion_estimada && `${t.duracion_estimada}'`, t.fase_juego].filter(Boolean).join(' · ')}</small></span>
                  <span className="m-moverse">
                    <button type="button" className="m-mover" aria-label={`Subir ${t.titulo}`} disabled={i === 0} onClick={() => moverTarea(t.id, -1)}><Icono nombre="contraer" size={12} /></button>
                    <button type="button" className="m-mover" aria-label={`Bajar ${t.titulo}`} disabled={i === tareasOrdenadas.length - 1} onClick={() => moverTarea(t.id, 1)}><Icono nombre="expandir" size={12} /></button>
                  </span>
                  <button type="button" className="tn-ico peligro" aria-label={`Quitar ${t.titulo}`} onClick={() => toggleTarea(t.id)}><Icono nombre="cerrar" size={15} /></button>
                </div>
              ))}
            </div>
          )}
          <button type="button" className="m-btn tn-btn-guiones" onClick={irACreadorYGuardarBorrador}><Icono nombre="agregar" size={15} />Crear tarea nueva y volver</button>
          <div className="mcm-filtros">
            <FiltrosTareas valores={filtrosTarea} onCambiar={setFiltrosTarea} compacto={esMovil} />
            <label className="mcm-check"><input type="checkbox" checked={soloRecomendadas} onChange={(e) => setSoloRecomendadas(e.target.checked)} />Sólo las recomendadas para <b>{s.categoria_equipo}</b></label>
          </div>
          <span className="ct-ayuda">Tocá una tarea para ver de qué se trata · con + la sumás a la sesión.</span>
          <div className="mcm-lista mcm-banco">
            {tareasFiltradas.length === 0 && <div className="mb-vacio"><Icono nombre="info" size={16} />No se encontraron tareas.</div>}
            {tareasFiltradas.map((t) => {
              const sel = s.tareas_ids?.includes(t.id);
              const recomendada = t.categoria_recomendada && t.categoria_recomendada !== 'Todas' && t.categoria_recomendada === s.categoria_equipo;
              return (
                <div key={t.id} role="button" tabIndex={0} className={sel ? 'mcm-tarea sel' : 'mcm-tarea'} onClick={() => setTareaSeleccionadaDetalle(t)}
                  onKeyDown={(e) => { if (e.key === 'Enter') setTareaSeleccionadaDetalle(t); }}>
                  <Miniatura t={t} getIconoTarea={getIconoTarea} />
                  <span className="mcm-tarea-txt">
                    <b>{t.titulo}</b>
                    {resumenTarea(t) && <small className="mcm-resumen">{resumenTarea(t)}</small>}
                    <span className="mc-sesion-datos">
                      {etiquetaFase(t) && <span className="mc-dato mcm-fase" style={{ '--fase': colorFase(leerFase(t).fase) }}><i />{etiquetaFase(t)}</span>}
                      {t.formato_tarea && <span className="mc-dato">{etiquetaFormato(t.formato_tarea)}</span>}
                      {t.duracion_estimada && <span className="mc-dato"><Icono nombre="reloj" size={11} />{t.duracion_estimada}'</span>}
                      {t.intensidad_rpe && <span className="mc-dato"><Icono nombre="rayo" size={11} />{t.intensidad_rpe}/10</span>}
                      {recomendada && <span className="mb-pastilla aviso">Para {t.categoria_recomendada}</span>}
                    </span>
                  </span>
                  <button type="button" className={sel ? 'mcm-sumar sel' : 'mcm-sumar'} onClick={(e) => { e.stopPropagation(); toggleTarea(t.id); }}
                    aria-label={sel ? `Sacar "${t.titulo}" de la sesión` : `Agregar "${t.titulo}" a la sesión`}><Icono nombre={sel ? 'listo' : 'agregar'} size={16} /></button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Ventana>
  );
}

function VisorTarea({ v }) {
  const { tareaSeleccionadaDetalle: t, setTareaSeleccionadaDetalle, mostrarModal, modoModal, nuevaSesion, toggleTarea, getIconoTarea, RenderRutinaFisica, ReproductorLoop } = v;
  const desdeEditor = mostrarModal && modoModal !== 'ver';
  const enSesion = nuevaSesion.tareas_ids?.includes(t.id);
  const cerrar = () => setTareaSeleccionadaDetalle(null);
  return (
    <Ventana encima titulo={t.titulo} sub={[t.categoria_ejercicio, etiquetaFase(t), t.formato_tarea && etiquetaFormato(t.formato_tarea)].filter(Boolean).join(' · ')} ancho={960} onCerrar={cerrar}
      pie={desdeEditor && <><button type="button" className="m-btn m-btn-s" onClick={cerrar}>Volver</button>
        <button type="button" className={enSesion ? 'm-btn m-btn-s mcm-borrar' : 'm-btn m-btn-p'} onClick={() => { toggleTarea(t.id); cerrar(); }}>
          <Icono nombre={enSesion ? 'borrar' : 'agregar'} size={15} />{enSesion ? 'Sacar de la sesión' : 'Agregar a la sesión'}</button></>}>
      {t.objetivo_principal && <p className="mcm-objetivo">{t.objetivo_principal}</p>}
      <div className="mcm-dos">
        <div className="mcm-col">
          <div className="mcm-media">
            {t.categoria_ejercicio === 'Físico' && t.editor_data?.tipo === 'rutina_fisica' ? <RenderRutinaFisica data={t.editor_data} />
              : t.video_mp4_url ? <video src={t.video_mp4_url} autoPlay loop muted playsInline controls />
                : t.editor_data?.frames?.length > 0 ? <ReproductorLoop editorData={t.editor_data} />
                  : t.url_grafico ? <img src={t.url_grafico} alt="Gráfico de la tarea" />
                    : <Icono nombre={getIconoTarea(t)} size={56} />}
          </div>
          {t.video_url && <a className="m-btn m-btn-s" href={t.video_url} target="_blank" rel="noreferrer"><Icono nombre="reproducir" size={15} />Ver video de referencia</a>}
        </div>
        <div className="mcm-col">
          <div className="mcm-stats">
            <div><small>Duración</small><b>{t.duracion_estimada || '–'}'</b></div>
            <div><small>RPE (intensidad)</small><b>{t.intensidad_rpe || '–'}/10</b></div>
            <div><small>Carga (UC)</small><b>{(t.duracion_estimada || 0) * (t.intensidad_rpe || 0)}</b></div>
            <div><small>Jugadores</small><b>{t.jugadores_involucrados || '–'}</b></div>
          </div>
          <span className="m-rotulo">Reglas y desarrollo</span>
          <p className="mcm-texto mcm-caja">{t.descripcion || 'Sin descripción detallada.'}</p>
        </div>
      </div>
    </Ventana>
  );
}

function CopiarSemana({ v }) {
  const { diasCalendario, sesiones, setMostrarModalCopiar, copiaDestino, setCopiaDestino, sumarDiasStr, lunesDe, copiaIncluirTareas, setCopiaIncluirTareas,
    copiaIncluirFisico, setCopiaIncluirFisico, copiaIncluirTema, setCopiaIncluirTema, copiaModo, setCopiaModo, copiarSemana, copiando } = v;
  const lunes = diasCalendario[0].fechaStr;
  return (
    <Ventana titulo="Copiar semana" sub={`${sesiones.length} sesión/es · semana del ${ddmm(lunes)}`} ancho={520} onCerrar={() => setMostrarModalCopiar(false)}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={() => setMostrarModalCopiar(false)}>Cancelar</button>
        <button type="button" className="m-btn m-btn-p" onClick={copiarSemana} disabled={copiando}><Icono nombre="copiar" size={15} />{copiando ? 'Copiando…' : 'Copiar planificación'}</button></>}>
      <div className="np-campo">
        <span className="m-rotulo">Semana destino</span>
        <div className="m-seg" role="group" aria-label="Semanas adelante">
          {[1, 2, 3, 4].map((n) => { const d = sumarDiasStr(lunes, n * 7); return <button key={n} type="button" aria-pressed={!!copiaDestino && lunesDe(copiaDestino) === d} onClick={() => setCopiaDestino(d)}>+{n} sem</button>; })}
        </div>
        <input type="date" className="m-input" aria-label="Fecha destino" value={copiaDestino} onChange={(e) => setCopiaDestino(e.target.value)} />
        {copiaDestino && <span className="ct-ayuda">Se copia a la semana del {ddmm(lunesDe(copiaDestino))} al {ddmm(sumarDiasStr(lunesDe(copiaDestino), 6))}.</span>}
      </div>
      <div className="mcm-caja mcm-checks">
        {[['Copiar también las tareas de cada sesión', copiaIncluirTareas, setCopiaIncluirTareas], ['Copiar el bloque físico', copiaIncluirFisico, setCopiaIncluirFisico], ['Copiar el tema de la semana', copiaIncluirTema, setCopiaIncluirTema]].map(([t, val, fn]) => (
          <div key={t} className="mcm-switch-fila"><span>{t}</span><button type="button" role="switch" aria-checked={val} aria-label={t} className="m-switch" onClick={() => fn(!val)}><span /></button></div>
        ))}
        <span className="ct-ayuda">Los comentarios y novedades no se copian: son de ese día puntual.</span>
      </div>
      <div className="np-campo">
        <span className="m-rotulo">Si la semana destino ya tiene sesiones</span>
        <div className="m-seg" role="group" aria-label="Qué hacer con lo que ya hay">
          <button type="button" aria-pressed={copiaModo === 'agregar'} onClick={() => setCopiaModo('agregar')}>Agregar a lo que hay</button>
          <button type="button" aria-pressed={copiaModo === 'reemplazar'} className="mcm-peligro" onClick={() => setCopiaModo('reemplazar')}>Reemplazar la semana</button>
        </div>
      </div>
    </Ventana>
  );
}

function TemaSemana({ v }) {
  const { modalTema: m, setModalTema, categoriasMostrar, cambiarCategoriaTema, COLORES_TEMA, guardarTema, eliminarTema } = v;
  return (
    <Ventana titulo="Tema de la semana" sub={`${m.categoria_equipo} · semana del ${ddmm(m.fecha_inicio)}`} ancho={480} onCerrar={() => setModalTema(null)}
      pie={<>{m.id ? <button type="button" className="m-btn m-btn-s mcm-borrar" onClick={eliminarTema}><Icono nombre="borrar" size={15} />Eliminar</button> : <button type="button" className="m-btn m-btn-s" onClick={() => setModalTema(null)}>Cancelar</button>}
        <button type="button" className="m-btn m-btn-p" onClick={guardarTema}><Icono nombre="guardar" size={15} />Guardar tema</button></>}>
      <div className="mcm-tema-prev" style={{ '--tema': m.color || 'var(--pt)' }}><Icono nombre="objetivo" size={18} /><b>{m.titulo || 'Patrón o temática de la semana'}</b></div>
      {categoriasMostrar.length > 1 && (
        <Campo rotulo="Categoría"><select className="m-input" value={m.categoria_equipo} onChange={(e) => cambiarCategoriaTema(e.target.value)}>{categoriasMostrar.map((c) => <option key={c} value={c}>{c}</option>)}</select></Campo>
      )}
      <Campo rotulo="Patrón / temática"><input type="text" className="m-input" value={m.titulo} onChange={(e) => setModalTema({ ...m, titulo: e.target.value })} placeholder="Ej: Presión alta tras pérdida" /></Campo>
      <Campo rotulo="Detalle (opcional)"><textarea className="m-input mcm-area" value={m.detalle || ''} onChange={(e) => setModalTema({ ...m, detalle: e.target.value })} placeholder="Qué se busca, contra qué rival, qué se mide…" /></Campo>
      <div className="np-campo">
        <span className="m-rotulo">Color del hilo</span>
        <div className="mcm-colores">{COLORES_TEMA.map((c) => <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={m.color === c} style={{ background: c }} onClick={() => setModalTema({ ...m, color: c })} />)}</div>
      </div>
    </Ventana>
  );
}

export default function MicrocicloModales({ v }) {
  return (
    <>
      {v.mostrarModalCopiar && v.diasCalendario.length > 0 && <CopiarSemana v={v} />}
      {v.modalTema && <TemaSemana v={v} />}
      {v.mostrarModal && (v.modoModal === 'ver' ? <SesionVer v={v} /> : <SesionEditar v={v} />)}
      {v.tareaSeleccionadaDetalle && <VisorTarea v={v} />}
    </>
  );
}
