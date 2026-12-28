import React, { useState } from 'react';
import { Icono } from '../../iconos';
import FiltrosTareas from '../../components/FiltrosTareas';
import PortadaVideo from '../../components/PortadaVideo';
import { AreaArquero, MiniArco } from '../../arqueros/Graficos';
import '../../arqueros/arqueros.css';
import { esTareaArquero, etiquetaZona, textoPecheras, rematesTarea, textoQuienes, MATERIALES, MOMENTOS } from '../../arqueros/modelo';
import { NATURALEZAS, FASES, FORMATOS, subfasesDe, etiquetaFase, etiquetaFormato, colorFase, leerFase } from '../../utils/taxonomiaTareas';

/* BANCO DE TAREAS · interfaz moderna
 *
 * Sólo la vista: leer, guardar, subir el video y borrar siguen en
 * pages/BancoTareas.jsx. La naturaleza (Táctico, Técnico…) se elige con los
 * chips de arriba; el resto de los filtros es la barra de siempre. */

const colorNat = (id) => NATURALEZAS.find((n) => n.id === id)?.color || 'var(--mut)';
const carga = (t) => (Number(t.duracion_estimada) || 0) * (Number(t.intensidad_rpe) || 0);

const ORDENES = [
  ['recientes', 'Más recientes', (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))],
  ['az', 'Nombre (A-Z)', (a, b) => String(a.titulo || '').localeCompare(String(b.titulo || ''), 'es')],
  ['carga', 'Más carga', (a, b) => carga(b) - carga(a)],
  ['cortas', 'Más cortas', (a, b) => (Number(a.duracion_estimada) || 0) - (Number(b.duracion_estimada) || 0)],
];

const Campo = ({ rotulo, children, clase = '' }) => <label className={`np-campo ${clase}`}><span className="m-rotulo">{rotulo}</span>{children}</label>;

function Media({ t, getIconoTarea, grande, rutina, animacion }) {
  const RenderRutinaFisica = rutina; const ReproductorLoop = animacion;
  if (esTareaArquero(t) && t.arquero) return grande ? <AreaArquero elementos={t.arquero.elementos || []} trazos={t.arquero.trazos || []} zonas={t.arquero.zonas || []} /> : <MiniArco arquero={t.arquero} ancho="100%" />;
  if (grande) {
    if (t.categoria_ejercicio === 'Físico' && t.editor_data?.tipo === 'rutina_fisica') return <RenderRutinaFisica data={t.editor_data} />;
    if (t.video_mp4_url) return <video src={t.video_mp4_url} autoPlay loop muted playsInline controls />;
    if (t.editor_data?.frames?.length > 0) return <ReproductorLoop editorData={t.editor_data} />;
  } else if (t.video_mp4_url) return <PortadaVideo grafico={t.url_grafico} icono={getIconoTarea(t)} />;
  if (t.url_grafico) return <img src={t.url_grafico} alt={grande ? 'Gráfico de la tarea' : ''} loading="lazy" />;
  return <Icono nombre={getIconoTarea(t)} size={grande ? 56 : 40} />;
}

function Carta({ t, abrir, getIconoTarea }) {
  const fase = leerFase(t).fase;
  return (
    <button type="button" className="bt-carta" style={{ '--nat': colorNat(t.categoria_ejercicio) }} onClick={() => abrir(t)}>
      <span className="bt-media">
        <Media t={t} getIconoTarea={getIconoTarea} />
        {t.formato_tarea && <span className="bt-sello">{etiquetaFormato(t.formato_tarea)}</span>}
        {t.en_libro && t.categoria_ejercicio !== 'Libro Táctico' && <span className="bt-sello bt-sello-libro" title="También está en el Libro Táctico"><Icono nombre="libroTactico" size={12} />Libro</span>}
      </span>
      <span className="bt-cuerpo">
        <span className="bt-nat"><i />{t.categoria_ejercicio || 'Sin naturaleza'}</span>
        <b className="bt-titulo">{t.titulo}</b>
        {etiquetaFase(t) && <span className="bt-fase" style={{ '--fase': colorFase(fase) }}>{etiquetaFase(t)}</span>}
        <span className="bt-datos">
          <span><Icono nombre="reloj" size={13} />{t.duracion_estimada || '–'}'</span>
          <span>RPE {t.intensidad_rpe || '–'}</span>
          <span className="bt-uc">{carga(t)} UC</span>
          {t.jugadores_involucrados && <span className="bt-jug"><Icono nombre="usuarios" size={13} />{t.jugadores_involucrados}</span>}
        </span>
      </span>
    </button>
  );
}

/* Lo propio de una tarea de arqueros: a qué zonas, con qué y cuánto. */
function FichaArquero({ a }) {
  const mat = MATERIALES.filter((m) => a.materiales?.[m.id]).map((m) => `${m.label}: ${a.materiales[m.id]}${m.id === 'vallas' ? ` (${a.valla_cm} cm)` : ''}`);
  const filas = [
    ['Contenido', (a.temas || []).join(' · ')], ['Situación', (a.situaciones || []).join(' · ')],
    ['Momento', MOMENTOS.find((m) => m.id === (a.momento === 'situacional' ? 'analitico' : a.momento))?.label], ['Quiénes', textoQuienes(a)],
    ['Zonas del arco', (a.zonas || []).map(etiquetaZona).join(' · ')], ['Tipo de pelota', (a.tipos_pelota || []).join(' · ')],
    ['Volumen', a.series && a.reps ? `${a.series} × ${a.reps} = ${rematesTarea(a)} remates · ${a.pausa_s}″ de pausa` : ''],
    ['Materiales', mat.join(' · ')], ['Parada buena', a.criterio], ['Progresión', a.progresion],
  ].filter(([, x]) => x);
  return (
    <>
      <dl className="bt-ficha">{filas.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>
      {a.pecheras?.length > 0 && <p className="mcm-texto mcm-caja">{textoPecheras(a.pecheras)}</p>}
    </>
  );
}

function Detalle({ v }) {
  const { tareaSeleccionada: t, setTareaSeleccionada, eliminarTarea, editarTarea, getIconoTarea, RenderRutinaFisica, ReproductorLoop, alternarLibro } = v;
  const cerrar = () => setTareaSeleccionada(null);
  const fisica = t.categoria_ejercicio === 'Físico';
  const arq = esTareaArquero(t) ? t.arquero : null;
  const ficha = arq ? [] : [
    ['Situación', t.subfase_juego], ['Formato', t.formato_tarea && etiquetaFormato(t.formato_tarea)],
    ['Espacio', t.espacio && String(t.espacio).replace('_', ' ')], ['Recomendada para', t.categoria_recomendada && t.categoria_recomendada !== 'Todas' ? t.categoria_recomendada : 'Todas las categorías'],
  ].filter(([, x]) => x);
  return (
    <div className="tn-modal-fondo" onClick={cerrar}>
      <div className="tn-modal bt-detalle" role="dialog" aria-label={t.titulo} style={{ maxWidth: 960, '--nat': colorNat(t.categoria_ejercicio) }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo bt-detalle-rot"><i />{[t.categoria_ejercicio, etiquetaFase(t)].filter(Boolean).join(' · ')}</div><h2>{t.titulo}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={cerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">
          {t.objetivo_principal && <p className="mcm-objetivo">{t.objetivo_principal}</p>}
          <div className="mcm-dos">
            <div className="mcm-col">
              <div className="mcm-media"><Media grande t={t} getIconoTarea={getIconoTarea} rutina={RenderRutinaFisica} animacion={ReproductorLoop} /></div>
              {t.video_url && <a className="m-btn m-btn-s" href={t.video_url} target="_blank" rel="noreferrer"><Icono nombre="reproducir" size={15} />Ver video de referencia</a>}
            </div>
            <div className="mcm-col">
              <div className="mcm-stats">
                <div><small>Duración</small><b>{t.duracion_estimada || '–'}'</b></div>
                <div><small>RPE (intensidad)</small><b>{t.intensidad_rpe || '–'}/10</b></div>
                <div><small>Carga (UC)</small><b>{carga(t)}</b></div>
                <div><small>Jugadores</small><b>{t.jugadores_involucrados || '–'}</b></div>
              </div>
              {arq && <FichaArquero a={arq} />}
              {ficha.length > 0 && <dl className="bt-ficha">{ficha.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>}
              <span className="m-rotulo">Reglas y desarrollo</span>
              <p className="mcm-texto mcm-caja">{t.descripcion || 'Sin descripción detallada.'}</p>
            </div>
          </div>
        </div>
        <div className="tn-modal-pie">
          <button type="button" className="m-btn m-btn-s mcm-borrar" onClick={() => eliminarTarea(t.id)}><Icono nombre="borrar" size={15} />Borrar</button>
          {alternarLibro && !fisica && !arq && t.categoria_ejercicio !== 'Libro Táctico' && (
            <button type="button" className={`m-btn m-btn-s bt-libro${t.en_libro ? ' activo' : ''}`} aria-pressed={!!t.en_libro} onClick={() => alternarLibro(t)}
              title={t.en_libro ? 'Sacarla del Libro Táctico (sigue en el banco)' : 'Sumarla al Libro Táctico sin cambiar su naturaleza'}>
              <Icono nombre="libroTactico" size={15} />{t.en_libro ? 'En el Libro Táctico' : 'Sumar al Libro Táctico'}
            </button>
          )}
          <button type="button" className="m-btn m-btn-p" onClick={() => editarTarea(t)}><Icono nombre="editar" size={15} />{fisica ? 'Editar la rutina' : arq ? 'Editar la ficha' : 'Editar en la pizarra'}</button>
        </div>
      </div>
    </div>
  );
}

function Crear({ v }) {
  const { nuevaTarea: n, setNuevaTarea, cerrarCrear, irA, handleVideoChange, videoFile, videoPreview, guardarNuevaTarea, isUploading, categoriasDisponibles } = v;
  const set = (k) => (e) => setNuevaTarea({ ...n, [k]: e.target.value, ...(k === 'fase_juego' ? { subfase_juego: '' } : {}) });
  return (
    <div className="tn-modal-fondo">
      <div className="tn-modal" role="dialog" aria-label="Nueva tarea" style={{ maxWidth: 760 }}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">Banco de tareas</div><h2>Nueva tarea</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={cerrarCrear}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">
          <div className="bt-caminos">
            <button type="button" className="bt-camino" onClick={() => irA('/creador-tareas')}>
              <Icono nombre="creadorTactico" size={22} /><b>Pizarra táctica</b><small>Dibujala con jugadores, flechas y animación.</small>
            </button>
            <button type="button" className="bt-camino" onClick={() => irA('/creador-fisico')}>
              <Icono nombre="fisico" size={22} /><b>Rutina física</b><small>Gimnasio o bloques de carrera en cancha.</small>
            </button>
            <button type="button" className="bt-camino" onClick={() => irA('/creador-arquero')}>
              <Icono nombre="arquero" size={22} /><b>Tarea de arqueros</b><small>Área, zonas del arco, pecheras y materiales.</small>
            </button>
            <label className={videoFile ? 'bt-camino sel' : 'bt-camino'}>
              <Icono nombre="video" size={22} /><b>{videoFile ? 'Cambiar el video' : 'Subir un video'}</b><small>{videoFile ? videoFile.name : 'MP4 o WebM corto, hasta 20 MB.'}</small>
              <input type="file" accept="video/mp4,video/webm" hidden onChange={handleVideoChange} />
            </label>
          </div>
          {videoPreview && <div className="mcm-media"><video src={videoPreview} controls /></div>}

          <div className="bt-separador"><span>o cargala rápido acá</span></div>

          <Campo rotulo="Nombre de la tarea"><input className="m-input" value={n.titulo} onChange={set('titulo')} placeholder="Ej: Rondo 4v2 con finalización" /></Campo>
          <div className="np-campos bt-campos-chicos">
            <Campo rotulo="Naturaleza"><select className="m-input" value={n.categoria_ejercicio} onChange={set('categoria_ejercicio')}>{NATURALEZAS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Campo>
            <Campo rotulo="Fase del juego"><select className="m-input" value={n.fase_juego} onChange={set('fase_juego')}>{FASES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Campo>
            <Campo rotulo="Situación"><select className="m-input" value={n.subfase_juego} onChange={set('subfase_juego')}><option value="">Sin especificar</option>{subfasesDe(n.fase_juego).map((x) => <option key={x}>{x}</option>)}</select></Campo>
            <Campo rotulo="Formato"><select className="m-input" value={n.formato_tarea} onChange={set('formato_tarea')}>{FORMATOS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Campo>
          </div>
          <div className="np-campos bt-campos-chicos">
            <Campo rotulo="Duración (min)"><input type="number" min="1" className="m-input" value={n.duracion_estimada} onChange={set('duracion_estimada')} /></Campo>
            <Campo rotulo="RPE (1 a 10)"><input type="number" min="1" max="10" className="m-input" value={n.intensidad_rpe} onChange={set('intensidad_rpe')} /></Campo>
            <Campo rotulo="Jugadores"><input className="m-input" value={n.jugadores_involucrados} onChange={set('jugadores_involucrados')} placeholder="Ej: 4v4 + arq" /></Campo>
            <Campo rotulo="Recomendada para"><select className="m-input" value={n.categoria_recomendada} onChange={set('categoria_recomendada')}><option value="Todas">Todas las categorías</option>{categoriasDisponibles.map((c) => <option key={c} value={c}>{c}</option>)}</select></Campo>
          </div>
          <Campo rotulo="Objetivo principal"><input className="m-input" value={n.objetivo_principal} onChange={set('objetivo_principal')} placeholder="Ej: Toma de decisión en salida de presión" /></Campo>
          <Campo rotulo="Reglas y desarrollo"><textarea className="m-input mcm-area" value={n.descripcion} onChange={set('descripcion')} placeholder="Espacio, reglas, variantes…" /></Campo>
          <Campo rotulo="Link de video de referencia (opcional)"><input type="url" className="m-input" value={n.video_url} onChange={set('video_url')} placeholder="https://…" /></Campo>
        </div>
        <div className="tn-modal-pie">
          <button type="button" className="m-btn m-btn-s" onClick={cerrarCrear}>Cancelar</button>
          <button type="button" className="m-btn m-btn-p" onClick={guardarNuevaTarea} disabled={isUploading}>
            <Icono nombre={isUploading ? 'cargando' : 'guardar'} size={15} girar={isUploading} />{isUploading ? (videoFile ? 'Subiendo el video…' : 'Guardando…') : 'Guardar en el banco'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BancoTareasModerno({ v }) {
  const { tareas, tareasFiltradas, filtros, setFiltros, cargando, setTareaSeleccionada, tareaSeleccionada, abrirCrear, showCrearModal, getIconoTarea, esMovil } = v;
  const [orden, setOrden] = useState('recientes');
  const lista = [...tareasFiltradas].sort(ORDENES.find(([id]) => id === orden)[2]);
  const nat = filtros.naturaleza || 'Todas';
  const cuenta = (id) => tareas.filter((t) => t.categoria_ejercicio === id).length;
  const naturalezas = NATURALEZAS.filter((x) => cuenta(x.id) > 0 || nat === x.id || x.id === 'Arqueros');

  return (
    <div className="bt">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Planificación · {tareas.length} {tareas.length === 1 ? 'tarea' : 'tareas'}</div>
          <h1 className="m-titulo m-titulo-punto">Banco de tareas</h1>
        </div>
        <button type="button" className="m-btn m-btn-p" onClick={abrirCrear}><Icono nombre="agregar" size={16} />Nueva tarea</button>
      </div>

      <div className="m-card bt-barra">
        <div className="bt-chips" role="group" aria-label="Naturaleza">
          <button type="button" className="mc-chip" aria-pressed={nat === 'Todas'} onClick={() => setFiltros({ ...filtros, naturaleza: 'Todas' })}>Todas<small>{tareas.length}</small></button>
          {naturalezas.map((x) => (
            <button key={x.id} type="button" className="mc-chip" aria-pressed={nat === x.id} style={{ '--tema': x.color }} onClick={() => setFiltros({ ...filtros, naturaleza: nat === x.id ? 'Todas' : x.id })}>
              <i />{x.label}<small>{cuenta(x.id)}</small>
            </button>
          ))}
        </div>
        <FiltrosTareas clase="ft-moderno" valores={{ ...filtros, naturaleza: 'Todas' }} onCambiar={(f) => setFiltros({ ...f, naturaleza: nat })} mostrarNaturaleza={false} compacto={esMovil}>
          <select className="m-input bt-orden" aria-label="Ordenar" value={orden} onChange={(e) => setOrden(e.target.value)}>
            {ORDENES.map(([id, txt]) => <option key={id} value={id}>{txt}</option>)}
          </select>
        </FiltrosTareas>
      </div>

      {cargando ? <div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Cargando las tareas…</div>
        : tareas.length === 0 ? (
          <div className="m-card bt-vacio">
            <Icono nombre="bancoTareas" size={36} />
            <b>Todavía no hay tareas</b>
            <span className="mb-mut">Armá la primera en la pizarra, cargá una rutina física o subí un video.</span>
            <button type="button" className="m-btn m-btn-p" onClick={abrirCrear}><Icono nombre="agregar" size={16} />Nueva tarea</button>
          </div>
        ) : lista.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />Ninguna tarea cumple los filtros.</div>
          : (
            <>
              {lista.length !== tareas.length && <span className="ct-ayuda">Mostrando {lista.length} de {tareas.length}.</span>}
              <div className="bt-grilla">
                {lista.map((t) => <Carta key={t.id} t={t} abrir={setTareaSeleccionada} getIconoTarea={getIconoTarea} />)}
              </div>
            </>
          )}

      {tareaSeleccionada && <Detalle v={v} />}
      {showCrearModal && <Crear v={v} />}
    </div>
  );
}
