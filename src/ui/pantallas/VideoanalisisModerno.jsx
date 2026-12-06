import React, { useState } from 'react';
import { Icono } from '../../iconos';
import NotasDe from '../../components/notas/NotasDe';

/* VIDEOANÁLISIS · interfaz moderna
 *
 * Sólo la vista: el reproductor (YouTube o <video>), la cola de clips, los
 * atajos de teclado y todo lo que se guarda siguen en pages/Videoanalisis.jsx.
 * Tres vistas (mis videos, el explorador de clips y la mesa de trabajo de
 * un video) y las ventanas, que se dibujan en cualquier vista: antes
 * "Compartir con jugadores" se abría desde el explorador pero la ventana
 * vivía en la lista de videos, así que no aparecía. */

const fmtTiempo = (seg) => {
  if (seg == null || Number.isNaN(seg)) return '0:00';
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
const fecha = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '');
const nClips = (v) => v.video_clips?.[0]?.count ?? 0;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const Campo = ({ rotulo, children, clase = '' }) => <label className={`np-campo ${clase}`}><span className="m-rotulo">{rotulo}</span>{children}</label>;

function Ventana({ titulo, sub, onCerrar, ancho = 520, pie, children }) {
  return (
    <div className="tn-modal-fondo encima" onClick={onCerrar}>
      <div className="tn-modal" role="dialog" aria-label={titulo} style={{ maxWidth: ancho }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div>{sub && <div className="m-rotulo">{sub}</div>}<h2>{titulo}</h2></div>
          <button type="button" className="tn-ico" aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={18} /></button>
        </div>
        <div className="tn-modal-cuerpo">{children}</div>
        {pie && <div className="tn-modal-pie">{pie}</div>}
      </div>
    </div>
  );
}

/* Miniatura: la de YouTube si hay; si no carga, el ícono de la fuente. */
function Portada({ v }) {
  const [rota, setRota] = useState(false);
  const yt = v.fuente === 'youtube' && v.video_id && !rota;
  return (
    <span className="va-portada">
      {yt ? <img src={`https://i.ytimg.com/vi/${v.video_id}/mqdefault.jpg`} alt="" loading="lazy" onError={() => setRota(true)} />
        : <Icono nombre={v.fuente === 'upload' ? 'video' : v.fuente === 'drive' ? 'carpeta' : 'reproducir'} size={36} />}
      {v.duracion_total > 0 && <span className="va-dur">{fmtTiempo(v.duracion_total)}</span>}
      <span className="va-fuente">{v.fuente === 'youtube' ? 'YouTube' : v.fuente === 'drive' ? 'Drive' : 'Archivo'}</span>
    </span>
  );
}

// ─────────────────────────────── MIS VIDEOS ───────────────────────────────
function Lista({ v }) {
  const { videos, cargando, abrirVideo, eliminarVideo, abrirExplorador, abrirModalConfig, setModalNuevo } = v;
  const [cat, setCat] = useState('Todas');
  const cats = [...new Set(videos.map((x) => x.categoria).filter(Boolean))];
  const lista = cat === 'Todas' ? videos : videos.filter((x) => x.categoria === cat);
  const totalClips = videos.reduce((a, x) => a + nClips(x), 0);
  return (
    <>
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Planificación · {plural(videos.length, 'video', 'videos')} · {plural(totalClips, 'clip', 'clips')}</div>
          <h1 className="m-titulo m-titulo-punto">Videoanálisis</h1>
        </div>
        <div className="cf-cab-acciones">
          <button type="button" className="m-btn m-btn-s" onClick={abrirExplorador}><Icono nombre="buscar" size={16} />Explorar clips</button>
          <button type="button" className="m-btn m-btn-s" onClick={abrirModalConfig}><Icono nombre="ajustes" size={16} />Botonera</button>
          <button type="button" className="m-btn m-btn-p" onClick={() => setModalNuevo(true)}><Icono nombre="agregar" size={16} />Nuevo análisis</button>
        </div>
      </div>

      {cats.length > 1 && (
        <div className="bt-chips" role="group" aria-label="Categoría">
          <button type="button" className="mc-chip" aria-pressed={cat === 'Todas'} onClick={() => setCat('Todas')}>Todas<small>{videos.length}</small></button>
          {cats.map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}<small>{videos.filter((x) => x.categoria === c).length}</small></button>)}
        </div>
      )}

      {cargando ? <div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Cargando los videos…</div>
        : videos.length === 0 ? (
          <div className="m-card bt-vacio">
            <Icono nombre="videoanalisis" size={36} />
            <b>Todavía no cargaste ningún video</b>
            <span className="mb-mut">Pegá un link de YouTube o Drive, o subí el archivo, y marcá los momentos con la botonera mientras lo mirás.</span>
            <button type="button" className="m-btn m-btn-p" onClick={() => setModalNuevo(true)}><Icono nombre="agregar" size={16} />Nuevo análisis</button>
          </div>
        ) : (
          <div className="va-grilla">
            {lista.map((x) => (
              <div key={x.id} className="va-video">
                <button type="button" className="va-video-btn" onClick={() => abrirVideo(x)}>
                  <Portada v={x} />
                  <span className="va-video-txt">
                    <b>{x.titulo || 'Video sin título'}</b>
                    <small>
                      {nClips(x) ? plural(nClips(x), 'clip', 'clips') : 'Sin clips todavía'}
                      {x.categoria ? ` · ${x.categoria}` : ''} · {fecha(x.created_at)}
                    </small>
                  </span>
                </button>
                <button type="button" className="tn-ico peligro va-borrar" aria-label={`Eliminar ${x.titulo || 'video'}`} onClick={(e) => eliminarVideo(x, e)}><Icono nombre="borrar" size={16} /></button>
              </div>
            ))}
          </div>
        )}
    </>
  );
}

// ─────────────────────────────── EXPLORADOR ───────────────────────────────
function Explorador({ v, colorDe }) {
  const {
    setVista, etiquetasDisponiblesExplor, filtroEtiquetasExplor, toggleEtiquetaExplor, conteoPorEtiquetaExplor,
    filtroVideoExplor, setFiltroVideoExplor, videosDisponiblesExplor, filtroCategoriaExplor, setFiltroCategoriaExplor, categoriasExplor,
    filtroPartidoExplor, setFiltroPartidoExplor, partidosDisponiblesExplor, clipsExplorFiltrados, cargandoExplorador, todosLosClips,
    seleccionExplor, toggleSeleccionExplor, abrirVideo, itemsSeleccionExplor, setSeleccionExplor, moverSeleccionExplor,
    reproducirColaExplorador, nombreNuevaPlaylist, setNombreNuevaPlaylist, guardarPlaylist, guardandoPlaylist, ordenarSeleccionExplor, ordenesPlaylist,
    playlistsGuardadas, cargarPlaylist, abrirModalCompartir, eliminarPlaylist,
  } = v;
  const todosVisibles = clipsExplorFiltrados.length > 0 && clipsExplorFiltrados.every((c) => seleccionExplor.includes(c.id));
  const sumarTodos = () => setSeleccionExplor((prev) => (todosVisibles
    ? prev.filter((id) => !clipsExplorFiltrados.some((c) => c.id === id))
    : [...prev, ...clipsExplorFiltrados.map((c) => c.id).filter((id) => !prev.includes(id))]));
  return (
    <>
      <div className="m-centro-tit">
        <div>
          <button type="button" className="m-btn m-btn-s va-volver" onClick={() => setVista('lista')}><Icono nombre="volver" size={15} />Mis videos</button>
          <div className="m-rotulo">Videoanálisis · todos tus videos</div>
          <h1 className="m-titulo m-titulo-punto">Explorar clips</h1>
        </div>
      </div>

      <div className="va-dos">
        <div className="va-col">
          <section className="m-card va-filtros">
            {etiquetasDisponiblesExplor.length > 0 && (
              <div className="bt-chips va-chips-envolver" role="group" aria-label="Etiquetas">
                {etiquetasDisponiblesExplor.map((et) => (
                  <button key={et} type="button" className="mc-chip" aria-pressed={filtroEtiquetasExplor.has(et)} style={{ '--tema': colorDe(et) }} onClick={() => toggleEtiquetaExplor(et)}>
                    <i />{et}<small>{conteoPorEtiquetaExplor.get(et) || 0}</small>
                  </button>
                ))}
              </div>
            )}
            <div className="va-selects">
              <select className="m-input" aria-label="Video" value={filtroVideoExplor} onChange={(e) => setFiltroVideoExplor(e.target.value)}>
                <option value="">Todos los videos</option>
                {videosDisponiblesExplor.map((x) => <option key={x.id} value={x.id}>{x.titulo || 'Video sin título'}</option>)}
              </select>
              <select className="m-input" aria-label="Categoría" value={filtroCategoriaExplor} onChange={(e) => setFiltroCategoriaExplor(e.target.value)}>
                <option value="">Todas las categorías</option>
                {categoriasExplor.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              {partidosDisponiblesExplor.length > 0 && (
                <select className="m-input" aria-label="Partido" value={filtroPartidoExplor} onChange={(e) => setFiltroPartidoExplor(e.target.value)}>
                  <option value="">Todos los partidos</option>
                  {partidosDisponiblesExplor.map(([id, p]) => <option key={id} value={id}>vs {p.rival} · {p.fecha}</option>)}
                </select>
              )}
            </div>
          </section>

          <section className="m-card va-resultados">
            <div className="mb-cab">
              <span className="mb-rotulo">{plural(clipsExplorFiltrados.length, 'clip', 'clips')}</span>
              {clipsExplorFiltrados.length > 0 && <button type="button" className="tn-btn-chico" onClick={sumarTodos}>{todosVisibles ? 'Sacar todos' : 'Sumar todos a la playlist'}</button>}
            </div>
            {cargandoExplorador ? <div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Cargando los clips…</div>
              : clipsExplorFiltrados.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />{todosLosClips.length === 0 ? 'Todavía no marcaste ningún clip.' : 'Nada coincide con estos filtros.'}</div>
                : (
                  <ul className="va-clips">
                    {clipsExplorFiltrados.map((c) => {
                      const sel = seleccionExplor.includes(c.id);
                      return (
                        <li key={c.id} className={sel ? 'va-clip sel' : 'va-clip'} style={{ '--et': colorDe(c.etiqueta) }}>
                          <button type="button" role="checkbox" aria-checked={sel} className="ap-check" aria-label={`Sumar ${c.etiqueta} a la playlist`} onClick={() => toggleSeleccionExplor(c.id)}>{sel && <Icono nombre="listo" size={13} />}</button>
                          <span className="va-clip-txt">
                            <b><i />{c.etiqueta}</b>
                            <small>{c.video?.titulo || 'Video'} · {fmtTiempo(c.inicio)} · {Math.round(c.fin - c.inicio)}s</small>
                            {c.notas && <span className="va-nota">{c.notas}</span>}
                          </span>
                          <button type="button" className="tn-ico" aria-label="Abrir en su video" title="Abrir en su video" onClick={() => abrirVideo(c.video)}><Icono nombre="editar" size={15} /></button>
                        </li>
                      );
                    })}
                  </ul>
                )}
          </section>
        </div>

        <div className="va-col">
          <section className="m-card va-playlist">
            <div className="mb-cab">
              <span className="mb-rotulo"><Icono nombre="lista" size={15} />Tu playlist</span>
              {itemsSeleccionExplor.length > 0 ? <button type="button" className="tn-btn-chico" onClick={() => setSeleccionExplor([])}>Vaciar</button> : <span className="mb-mut">0</span>}
            </div>
            {itemsSeleccionExplor.length > 1 && (
              <div className="va-ordenar">
                <span className="m-rotulo">Ordenar</span>
                {ordenesPlaylist.map(([k, t]) => <button key={k} type="button" className="tn-btn-chico" onClick={() => ordenarSeleccionExplor(k)}>{t}</button>)}
              </div>
            )}
            {itemsSeleccionExplor.length === 0 ? <span className="ct-ayuda">Tildá clips de la lista para armarla. Los podés ordenar y guardar con un nombre.</span> : (
              <ol className="va-cola">
                {itemsSeleccionExplor.map((c, i) => (
                  <li key={c.id} style={{ '--et': colorDe(c.etiqueta) }}>
                    <span className="mcm-num">{i + 1}</span>
                    <span className="va-cola-txt"><b>{c.etiqueta}</b><small>{c.video?.titulo || 'Video'} · {fmtTiempo(c.inicio)}</small></span>
                    <span className="m-moverse">
                      <button type="button" className="m-mover" aria-label="Subir" disabled={i === 0} onClick={() => moverSeleccionExplor(c.id, -1)}><Icono nombre="contraer" size={12} /></button>
                      <button type="button" className="m-mover" aria-label="Bajar" disabled={i === itemsSeleccionExplor.length - 1} onClick={() => moverSeleccionExplor(c.id, 1)}><Icono nombre="expandir" size={12} /></button>
                    </span>
                    <button type="button" className="tn-ico" aria-label="Quitar" onClick={() => toggleSeleccionExplor(c.id)}><Icono nombre="cerrar" size={14} /></button>
                  </li>
                ))}
              </ol>
            )}
            <button type="button" className="m-btn m-btn-p" onClick={reproducirColaExplorador} disabled={!itemsSeleccionExplor.length}><Icono nombre="reproducir" size={15} />Reproducir {itemsSeleccionExplor.length ? `(${itemsSeleccionExplor.length})` : ''}</button>
            <form className="ap-rapido" onSubmit={(e) => { e.preventDefault(); guardarPlaylist(); }}>
              <input className="m-input" value={nombreNuevaPlaylist} onChange={(e) => setNombreNuevaPlaylist(e.target.value)} placeholder="Nombre para guardarla…" aria-label="Nombre de la playlist" />
              <button type="submit" className="tn-ico" aria-label="Guardar playlist" disabled={guardandoPlaylist || !nombreNuevaPlaylist.trim() || !itemsSeleccionExplor.length}><Icono nombre="guardar" size={17} /></button>
            </form>
          </section>

          {playlistsGuardadas.length > 0 && (
            <section className="m-card va-playlists">
              <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="carpeta" size={15} />Playlists guardadas</span><span className="mb-mut">{playlistsGuardadas.length}</span></div>
              <ul>
                {playlistsGuardadas.map((pl) => {
                  const cats = (pl.compartida_categorias || []).length; const jugs = (pl.compartida_jugadores || []).length;
                  const compartida = cats > 0 || jugs > 0;
                  return (
                    <li key={pl.id}>
                      <button type="button" className="va-pl-txt" onClick={() => cargarPlaylist(pl)} title="Cargarla en tu playlist">
                        <b>{pl.nombre}</b>
                        <small>{plural((pl.clip_ids || []).length, 'clip', 'clips')}{compartida ? ` · la ven ${[cats && (pl.compartida_categorias || []).join(', '), jugs && plural(jugs, 'jugador', 'jugadores')].filter(Boolean).join(' + ')}` : ' · sólo el staff'}</small>
                      </button>
                      <button type="button" className={compartida ? 'tn-ico activo' : 'tn-ico'} aria-label="Compartir con jugadores" title="Elegir quién la ve en el kiosco" onClick={(e) => abrirModalCompartir(pl, e)}><Icono nombre="usuarios" size={16} /></button>
                      <button type="button" className="tn-ico peligro" aria-label={`Eliminar ${pl.nombre}`} onClick={(e) => eliminarPlaylist(pl, e)}><Icono nombre="borrar" size={15} /></button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

// ─────────────────────────────── MESA DE TRABAJO ───────────────────────────────
function Trabajo({ v }) {
  const {
    videoActivo, volverALista, modoCine, setModoCine, videoWrapRef, videoElRef, srcActual, alCargarVideo, setErrorReproduccion,
    errorReproduccion, listoActual, clipActivo, enPantallaCompleta, togglePantallaCompleta, tiempoActual, preroll, setPreroll,
    presets, presetActivoId, cambiarPreset, etiquetas, conteoPorEtiqueta, marcarClip, clips, clipsFiltrados, seleccionados,
    reproducirSeleccion, categorias, filtroCategoria, setFiltroCategoria, reproduciendoClipId, toggleSeleccion, editarEtiqueta,
    eliminarClip, ajustarClip, cambiarNotaLocal, editarNota, reproducirCola, moverClip, tiempoVideo, irAMinuto, colorDe,
    navClip, repetirClip, saltarClip,
  } = v;
  return (
    <>
      <div className="m-centro-tit va-trabajo-tit">
        <div>
          <button type="button" className="m-btn m-btn-s va-volver" onClick={volverALista}><Icono nombre="volver" size={15} />Mis videos</button>
          <div className="m-rotulo">{[videoActivo?.categoria, plural(clips.length, 'clip', 'clips')].filter(Boolean).join(' · ')}</div>
          <h1 className="m-titulo va-titulo">{videoActivo?.titulo || 'Video'}</h1>
        </div>
      </div>

      <div className={modoCine ? 'va-mesa cine' : 'va-mesa'}>
        <div className="va-col">
          <div ref={videoWrapRef} className={enPantallaCompleta ? 'va-player completa' : 'va-player'}>
            {videoActivo?.fuente === 'youtube' ? <div id="yt-player-video-analisis" />
              : srcActual && <video ref={videoElRef} src={srcActual} controls playsInline onLoadedMetadata={alCargarVideo} onError={() => setErrorReproduccion(true)} />}
            {videoActivo?.fuente === 'drive' && errorReproduccion && <div className="va-player-aviso">Drive no dejó reproducir este archivo directamente (pasa con videos grandes). Probá con YouTube.</div>}
            {!listoActual && !errorReproduccion && <div className="va-player-cargando">Cargando el video…</div>}
            {clipActivo && (
              <div className="va-sobre" style={{ '--et': colorDe(clipActivo.etiqueta) }}>
                <b>{clipActivo.etiqueta}</b>{clipActivo.notas && <span>{clipActivo.notas}</span>}
              </div>
            )}
            <div className="va-player-botones">
              {navClip && (
                <span className="va-nav">
                  <button type="button" onClick={() => saltarClip(-1)} disabled={navClip.i <= 0} aria-label="Clip anterior" title="Clip anterior"><Icono nombre="anterior" size={16} /></button>
                  <button type="button" onClick={repetirClip} aria-label="Volver a ver el clip" title="Volver a ver el clip"><Icono nombre="deshacer" size={16} /></button>
                  <button type="button" onClick={() => saltarClip(1)} disabled={navClip.i >= navClip.n - 1} aria-label="Clip siguiente" title="Clip siguiente"><Icono nombre="siguiente" size={16} /></button>
                  {navClip.n > 1 && <small>{navClip.i + 1}/{navClip.n}</small>}
                </span>
              )}
              <button type="button" className={modoCine ? 'va-cine activo' : 'va-cine'} onClick={() => setModoCine(!modoCine)} aria-pressed={modoCine} title={modoCine ? 'Volver a ver los clips al costado' : 'Modo cine: el video a todo el ancho'}>Cine</button>
              <button type="button" onClick={togglePantallaCompleta} aria-label={enPantallaCompleta ? 'Salir de pantalla completa' : 'Pantalla completa'} title="Pantalla grande, para mostrarle a los jugadores"><Icono nombre={enPantallaCompleta ? 'cerrar' : 'pantallaCompleta'} size={16} /></button>
            </div>
          </div>

          <section className="m-card va-botonera">
            <div className="mb-cab va-botonera-cab">
              <span className="mb-rotulo"><Icono nombre="video" size={15} />Marcar momento</span>
              <span className="va-reloj">
                <span className="va-tiempo"><Icono nombre="reloj" size={13} />{fmtTiempo(tiempoActual)}</span>
                <span className="va-colchon" title="Segundos hacia atrás que se guardan al marcar">
                  colchón
                  <button type="button" className="m-mover" aria-label="Menos colchón" onClick={() => setPreroll((p) => Math.max(2, p - 2))}>−</button>
                  <b>{preroll}s</b>
                  <button type="button" className="m-mover" aria-label="Más colchón" onClick={() => setPreroll((p) => Math.min(30, p + 2))}>+</button>
                </span>
              </span>
            </div>
            {presets.length > 1 && (
              <div className="m-seg va-presets" role="group" aria-label="Botonera">
                {presets.map((pr) => <button key={pr.id} type="button" aria-pressed={pr.id === presetActivoId} onClick={() => cambiarPreset(pr.id)}>{pr.nombre}</button>)}
              </div>
            )}
            <div className="va-botones">
              {etiquetas.map((et, i) => {
                const n = conteoPorEtiqueta.get(et.t) || 0;
                const atajo = i < 9 ? i + 1 : i === 9 ? 0 : null;
                return (
                  <button key={et.t} type="button" className="va-marcar" style={{ '--et': et.c }} onClick={() => marcarClip(et.t)} disabled={!listoActual}>
                    {atajo !== null && <kbd>{atajo}</kbd>}
                    <span>{et.t}</span>
                    {n > 0 && <small>{n}</small>}
                  </button>
                );
              })}
            </div>
            <span className="ct-ayuda">Tocá el botón (o el número del teclado) cuando pasa la jugada: se guarda desde {preroll} segundos antes.</span>
          </section>
        </div>

        <section className="m-card va-lado">
          <div className="mb-cab">
            <span className="mb-rotulo"><Icono nombre="lista" size={15} />Clips</span>
            {seleccionados.size > 0 ? <button type="button" className="m-btn m-btn-p va-ver-sel" onClick={reproducirSeleccion}><Icono nombre="reproducir" size={14} />Ver {seleccionados.size}</button>
              : <span className="mb-mut">{clipsFiltrados.length}</span>}
          </div>
          {categorias.length > 2 && (
            <select className="m-input" aria-label="Filtrar por etiqueta" value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
              {categorias.map((c) => <option key={c} value={c}>{c === 'TODAS' ? `Todas las etiquetas (${clips.length})` : `${c} (${conteoPorEtiqueta.get(c) || 0})`}</option>)}
            </select>
          )}
          {clipsFiltrados.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />Sin clips todavía. Usá la botonera mientras mirás el video.</div> : (
            <ul className="va-clips va-clips-trabajo">
              {clipsFiltrados.map((c, i) => {
                const activo = reproduciendoClipId === c.id;
                const reordenar = filtroCategoria === 'TODAS';
                return (
                  <li key={c.id} className={activo ? 'va-clip activo' : 'va-clip'} style={{ '--et': colorDe(c.etiqueta) }}>
                    <div className="va-clip-fila">
                      <button type="button" role="checkbox" aria-checked={seleccionados.has(c.id)} className="ap-check" aria-label={`Elegir ${c.etiqueta}`} onClick={() => toggleSeleccion(c.id)}>{seleccionados.has(c.id) && <Icono nombre="listo" size={13} />}</button>
                      <button type="button" className={activo ? 'va-play activo' : 'va-play'} aria-label={`Ver ${c.etiqueta}`} onClick={() => reproducirCola([{ clip: c, video: videoActivo }])}><Icono nombre={activo ? 'pausa' : 'reproducir'} size={14} /></button>
                      <input className="va-clip-et" value={c.etiqueta} onChange={(e) => editarEtiqueta(c, e.target.value)} aria-label="Etiqueta" />
                      <span className="m-moverse">
                        <button type="button" className="m-mover" aria-label="Subir" disabled={i === 0 || !reordenar} onClick={() => moverClip(c, -1)}><Icono nombre="contraer" size={12} /></button>
                        <button type="button" className="m-mover" aria-label="Bajar" disabled={i === clipsFiltrados.length - 1 || !reordenar} onClick={() => moverClip(c, 1)}><Icono nombre="expandir" size={12} /></button>
                      </span>
                      <button type="button" className="tn-ico peligro" aria-label="Eliminar clip" onClick={() => eliminarClip(c)}><Icono nombre="borrar" size={14} /></button>
                    </div>
                    <div className="va-ajuste">
                      <span><button type="button" className="tn-btn-chico" onClick={() => ajustarClip(c, 'inicio', -2)}>−2</button><b>{fmtTiempo(c.inicio)}</b><button type="button" className="tn-btn-chico" onClick={() => ajustarClip(c, 'inicio', 2)}>+2</button></span>
                      <small className="va-a">a</small>
                      <span><button type="button" className="tn-btn-chico" onClick={() => ajustarClip(c, 'fin', -2)}>−2</button><b>{fmtTiempo(c.fin)}</b><button type="button" className="tn-btn-chico" onClick={() => ajustarClip(c, 'fin', 2)}>+2</button></span>
                      <small>{Math.round(c.fin - c.inicio)}s</small>
                    </div>
                    <input className="m-input va-clip-nota" value={c.notas || ''} onChange={(e) => cambiarNotaLocal(c, e.target.value)} onBlur={(e) => editarNota(c, e.target.value)} placeholder="Subtítulo o nota (opcional)…" aria-label="Nota del clip" />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <NotasDe tipo="video" id={videoActivo?.id} nombre={videoActivo?.titulo || 'Video'} titulo="NOTAS DE ESTE VIDEO" tiempo={tiempoVideo} onIrA={irAMinuto} compacto />
    </>
  );
}

// ─────────────────────────────── VENTANAS ───────────────────────────────
function NuevoAnalisis({ v }) {
  const {
    cerrarModalNuevo, tabFuente, setTabFuente, setErrorForm, formUrl, setFormUrl, setArchivoElegido, archivoElegido, fmtMB,
    formTitulo, setFormTitulo, formPartido, setFormPartido, partidos, formCategoria, setFormCategoria, categoriasPartidos,
    partidoConVideo, usarVideoDelPartido, errorForm, guardandoVideo, crearVideoYoutube, crearVideoSubido, crearVideoDrive,
  } = v;
  const crear = tabFuente === 'youtube' ? crearVideoYoutube : tabFuente === 'upload' ? crearVideoSubido : crearVideoDrive;
  return (
    <Ventana titulo="Nuevo análisis" sub="Videoanálisis" onCerrar={cerrarModalNuevo}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={cerrarModalNuevo}>Cancelar</button>
        <button type="button" className="m-btn m-btn-p" onClick={crear} disabled={guardandoVideo}><Icono nombre="reproducir" size={15} />{guardandoVideo ? (tabFuente === 'upload' ? 'Subiendo…' : 'Guardando…') : 'Empezar a analizar'}</button></>}>
      <div className="m-seg va-fuentes" role="group" aria-label="De dónde sale el video">
        {[['youtube', 'YouTube', 'reproducir'], ['drive', 'Drive', 'carpeta']]   /* sin subir archivo: los videos pesados no van a Supabase */.map(([id, txt, ico]) => (
          <button key={id} type="button" aria-pressed={tabFuente === id} onClick={() => { setTabFuente(id); setErrorForm(''); }}><Icono nombre={ico} size={15} />{txt}</button>
        ))}
      </div>
      {tabFuente === 'youtube' && <Campo rotulo="Link de YouTube"><input className="m-input" value={formUrl} onChange={(e) => setFormUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" /></Campo>}
      {tabFuente === 'upload' && (
        <>
          <label className={archivoElegido ? 'bt-camino sel' : 'bt-camino'}>
            <Icono nombre="video" size={22} /><b>{archivoElegido ? archivoElegido.name : 'Elegir el archivo'}</b>
            <small>{archivoElegido ? `${fmtMB(archivoElegido.size)} MB` : 'Cualquier formato de video.'}</small>
            <input type="file" accept="video/*" hidden onChange={(e) => { setArchivoElegido(e.target.files[0] || null); setErrorForm(''); }} />
          </label>
          <div className="m-aviso"><Icono nombre="aviso" size={15} />Un partido completo puede tardar bastante en subir según tu conexión. Los clips cortos van rápido.</div>
        </>
      )}
      {tabFuente === 'drive' && (
        <>
          <Campo rotulo="Link de Google Drive"><input className="m-input" value={formUrl} onChange={(e) => setFormUrl(e.target.value)} placeholder="https://drive.google.com/file/d/…" /></Campo>
          <div className="m-aviso"><Icono nombre="aviso" size={15} />Compartilo como "Cualquiera con el enlace". Con partidos completos Drive a veces bloquea la reproducción: si falla, subilo o usá YouTube.</div>
        </>
      )}
      <Campo rotulo="Título (opcional)"><input className="m-input" value={formTitulo} onChange={(e) => setFormTitulo(e.target.value)} placeholder="Ej: vs Racing · vuelta" /></Campo>
      <Campo rotulo="Partido (opcional)">
        <select className="m-input" value={formPartido} onChange={(e) => setFormPartido(e.target.value)}>
          <option value="">Sin asociar</option>
          {partidos.map((p) => <option key={p.id} value={p.id}>{p.esAjeno ? `[Scouting] ${p.nombre_propio} vs ${p.rival}` : `vs ${p.rival}`} · {p.fecha} · {p.categoria}{p.video_url ? ' · tiene video' : ''}</option>)}
        </select>
      </Campo>
      {partidoConVideo && (
        <div className="va-usar"><span><Icono nombre="video" size={15} />Este partido ya tiene un video cargado.</span><button type="button" className="m-btn m-btn-s" onClick={usarVideoDelPartido}>Usar ese</button></div>
      )}
      {!formPartido && (
        <Campo rotulo="Categoría">
          <select className="m-input" value={formCategoria} onChange={(e) => setFormCategoria(e.target.value)}>
            <option value="">Sin categoría</option>
            {categoriasPartidos.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <span className="ct-ayuda">Sin categoría el video se ve en todas y se mezcla con el material de las otras divisiones.</span>
        </Campo>
      )}
      {errorForm && <div className="m-aviso alerta"><Icono nombre="aviso" size={15} />{errorForm}</div>}
    </Ventana>
  );
}

function Botonera({ v }) {
  const {
    setModalConfig, agregarPreset, presetsEdit, presetIdEdit, setPresetIdEdit, eliminarPresetEdit, presetEnEdicion, renombrarPresetEdit,
    actualizarEtiquetaEdit, eliminarEtiquetaEdit, agregarEtiquetaEdit, prerollEdit, setPrerollEdit, guardarConfig, guardandoConfig,
  } = v;
  const cerrar = () => setModalConfig(false);
  return (
    <Ventana titulo="Botonera" sub="Videoanálisis · tus etiquetas" onCerrar={cerrar} ancho={560}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={cerrar}>Cancelar</button>
        <button type="button" className="m-btn m-btn-p" onClick={guardarConfig} disabled={guardandoConfig}><Icono nombre="guardar" size={15} />{guardandoConfig ? 'Guardando…' : 'Guardar'}</button></>}>
      <div className="np-campo">
        <span className="m-rotulo">Botoneras guardadas</span>
        <div className="bt-chips va-chips-envolver">
          {presetsEdit.map((pr) => (
            <span key={pr.id} className="va-preset">
              <button type="button" className="mc-chip" aria-pressed={pr.id === presetIdEdit} onClick={() => setPresetIdEdit(pr.id)}>{pr.nombre}<small>{pr.etiquetas.length}</small></button>
              {presetsEdit.length > 1 && <button type="button" className="tn-ico" aria-label={`Eliminar ${pr.nombre}`} onClick={() => eliminarPresetEdit(pr.id)}><Icono nombre="cerrar" size={13} /></button>}
            </span>
          ))}
          <button type="button" className="mc-chip mc-chip-nuevo" onClick={agregarPreset}><Icono nombre="agregar" size={13} />Nueva</button>
        </div>
      </div>
      {presetEnEdicion && (
        <>
          <Campo rotulo="Nombre de esta botonera"><input className="m-input" value={presetEnEdicion.nombre} onChange={(e) => renombrarPresetEdit(e.target.value)} /></Campo>
          <div className="np-campo">
            <span className="m-rotulo">Etiquetas · el orden es el número del teclado</span>
            <ul className="va-etiquetas">
              {presetEnEdicion.etiquetas.map((et, i) => (
                <li key={i}>
                  <kbd>{i < 9 ? i + 1 : i === 9 ? 0 : '–'}</kbd>
                  <input type="color" className="va-color" value={et.c.length === 4 ? `#${et.c[1]}${et.c[1]}${et.c[2]}${et.c[2]}${et.c[3]}${et.c[3]}` : et.c} onChange={(e) => actualizarEtiquetaEdit(i, 'c', e.target.value)} aria-label="Color" />
                  <input className="m-input" value={et.t} onChange={(e) => actualizarEtiquetaEdit(i, 't', e.target.value)} placeholder="Nombre de la etiqueta" aria-label="Nombre" />
                  <button type="button" className="tn-ico peligro" aria-label="Eliminar etiqueta" onClick={() => eliminarEtiquetaEdit(i)}><Icono nombre="borrar" size={14} /></button>
                </li>
              ))}
            </ul>
            <button type="button" className="tn-btn-guiones" onClick={agregarEtiquetaEdit}><Icono nombre="agregar" size={14} />Agregar etiqueta</button>
          </div>
        </>
      )}
      <div className="mcm-switch-fila">
        <span>Colchón por defecto<small className="ap-sub">Segundos hacia atrás que se guardan al marcar.</small></span>
        <span className="va-colchon grande">
          <button type="button" className="m-mover" aria-label="Menos" onClick={() => setPrerollEdit((p) => Math.max(2, p - 2))}>−</button>
          <b>{prerollEdit}s</b>
          <button type="button" className="m-mover" aria-label="Más" onClick={() => setPrerollEdit((p) => Math.min(30, p + 2))}>+</button>
        </span>
      </div>
    </Ventana>
  );
}

function Compartir({ v }) {
  const {
    modalCompartir, setModalCompartir, categoriasClub, catsCompartirEdit, toggleCatCompartir, busquedaJugCompartir, setBusquedaJugCompartir,
    jugadoresFiltradosCompartir, toggleJugCompartir, jugsCompartirEdit, jugadoresClub, guardarCompartir, guardandoCompartir,
  } = v;
  const cerrar = () => setModalCompartir(null);
  return (
    <Ventana titulo="Compartir con jugadores" sub={`Playlist · ${modalCompartir.nombre}`} onCerrar={cerrar}
      pie={<><button type="button" className="m-btn m-btn-s" onClick={cerrar}>Cancelar</button>
        <button type="button" className="m-btn m-btn-p" onClick={guardarCompartir} disabled={guardandoCompartir}><Icono nombre="guardar" size={15} />{guardandoCompartir ? 'Guardando…' : 'Guardar'}</button></>}>
      <span className="ct-ayuda">La ven en el kiosco. Podés combinar categorías enteras con jugadores puntuales (para un análisis individual).</span>
      <div className="np-campo">
        <span className="m-rotulo">Categorías completas</span>
        {categoriasClub.length === 0 ? <span className="mb-mut">No hay categorías cargadas en el plantel.</span> : (
          <div className="bt-chips va-chips-envolver">
            {categoriasClub.map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={catsCompartirEdit.includes(c)} onClick={() => toggleCatCompartir(c)}>{catsCompartirEdit.includes(c) && <Icono nombre="listo" size={13} />}{c}</button>)}
          </div>
        )}
      </div>
      <div className="np-campo">
        <span className="m-rotulo">Jugadores puntuales ({jugsCompartirEdit.length})</span>
        <input className="m-input" value={busquedaJugCompartir} onChange={(e) => setBusquedaJugCompartir(e.target.value)} placeholder="Buscar por apellido o nombre…" aria-label="Buscar jugador" />
        {jugadoresFiltradosCompartir.length > 0 && (
          <ul className="va-busqueda">
            {jugadoresFiltradosCompartir.map((j) => <li key={j.id}><button type="button" onClick={() => { toggleJugCompartir(j.id); setBusquedaJugCompartir(''); }}><b>{j.apellido}, {j.nombre}</b><small>{j.categoria}</small></button></li>)}
          </ul>
        )}
        {jugsCompartirEdit.length > 0 && (
          <div className="bt-chips va-chips-envolver">
            {jugsCompartirEdit.map((id) => {
              const j = jugadoresClub.find((x) => x.id === id);
              return <button key={id} type="button" className="mc-chip" aria-pressed onClick={() => toggleJugCompartir(id)} aria-label="Quitar">{j ? `${j.apellido}, ${j.nombre}` : `#${id}`}<Icono nombre="cerrar" size={12} /></button>;
            })}
          </div>
        )}
      </div>
    </Ventana>
  );
}

export default function VideoanalisisModerno({ v }) {
  const { vista, presets, modalNuevo, modalConfig, modalCompartir } = v;
  /* El color de cada etiqueta sale de las botoneras del club; las que ya no
     están en ninguna van en gris. */
  const colores = new Map();
  (presets || []).forEach((pr) => (pr.etiquetas || []).forEach((et) => { if (!colores.has(et.t)) colores.set(et.t, et.c); }));
  const colorDe = (t) => colores.get(t) || 'var(--mut)';
  const vv = { ...v, colorDe };
  return (
    <div className={`va va-${vista}`}>
      {vista === 'lista' && <Lista v={vv} />}
      {vista === 'explorador' && <Explorador v={vv} colorDe={colorDe} />}
      {vista === 'trabajo' && <Trabajo v={vv} />}
      {modalNuevo && <NuevoAnalisis v={vv} />}
      {modalConfig && <Botonera v={vv} />}
      {modalCompartir && <Compartir v={vv} />}
    </div>
  );
}
