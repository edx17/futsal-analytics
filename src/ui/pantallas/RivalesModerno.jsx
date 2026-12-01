import React, { useState } from 'react';
import { Icono } from '../../iconos';
import { EscudoClub } from '../ShellModerno';
import NotasDe from '../../components/notas/NotasDe';

/* RIVALES (scouting) · interfaz moderna
 *
 * Sólo la vista. Carga, guardado, subida de escudo, historial (H2H) y el
 * dossier de video siguen en pages/ScoutingRivales.jsx. La ficha del rival,
 * que antes era un modal, acá es un panel al costado.
 */

const SISTEMAS = ['3-1 Clásico', '4-0 Universal', 'Arquero Jugador Frecuente', 'Desconocido'];
const tieneScouting = (d) => !!(d && (d.sistema_tactico || d.jugadores_claves || d.notas || d.video_url));
const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function RivalesModerno({ v }) {
  const {
    TODAS, rivales, categoriasVisibles, catVista, setCategoriaVista, viendoTodas, misCategorias,
    abrirPerfilRival, abrirNuevoRival, abrirVideo,
    mostrarModal, setMostrarModal, formData, setFormData, handleSubirEscudo, subiendoFoto,
    catScouting, setCategoriaScouting, editandoTodas, infoTactivaActiva, handleTacticoChange, handleGuardar, extractYoutubeId,
    historialFiltrado, cargandoHistorial, statsH2H, h2hPorCategoria, navigate,
  } = v;
  const [busqueda, setBusqueda] = useState('');
  const lista = busqueda ? rivales.filter((r) => sinAcentos(r.nombre).includes(sinAcentos(busqueda))) : rivales;
  const ytId = extractYoutubeId(infoTactivaActiva.video_url);

  return (
    <div className="rv">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Competición · Departamento de análisis</div>
          <h1 className="m-titulo m-titulo-punto">Rivales</h1>
        </div>
        <button type="button" className="m-btn m-btn-p" onClick={abrirNuevoRival}><Icono nombre="agregar" size={16} />Nuevo rival</button>
      </div>

      <div className="rv-filtros">
        {categoriasVisibles.length > 1 && (
          <div className="m-seg rv-cats" role="group" aria-label="Categoría">
            {[...categoriasVisibles, TODAS].map((c) => (
              <button key={c} type="button" aria-pressed={catVista === c} onClick={() => setCategoriaVista(c)}>{c === TODAS ? 'Todas' : c}</button>
            ))}
          </div>
        )}
        <label className="rv-buscar">
          <Icono nombre="buscar" size={16} />
          <input className="m-input" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder={`Buscar entre ${rivales.length} rivales…`} aria-label="Buscar rival" />
        </label>
        {misCategorias.length > 0 && <span className="mb-mut">Sólo tus categorías asignadas</span>}
      </div>

      <div className="rv-grilla">
        {lista.map((r) => {
          const d = r.datos_tacticos?.[catVista] || {};
          const conScouting = viendoTodas ? categoriasVisibles.filter((c) => tieneScouting(r.datos_tacticos?.[c])) : [];
          return (
            <article key={r.id} className="m-card rv-card">
              <button type="button" className="rv-card-cab" onClick={() => abrirPerfilRival(r)}>
                <EscudoClub url={r.escudo} nombre={r.nombre} neutro />
                <span className="rv-card-nombre">{r.nombre}</span>
                <Icono nombre="siguientePag" size={16} className="mb-chevron" />
              </button>
              {viendoTodas ? (
                <>
                  <div className="mb-texto">Scouting en <strong className={conScouting.length ? 'ok' : ''}>{conScouting.length} de {categoriasVisibles.length}</strong> categoría{categoriasVisibles.length === 1 ? '' : 's'}</div>
                  {conScouting.length > 0 && (
                    <div className="rv-chips">
                      {conScouting.map((c) => <button key={c} type="button" className="mb-pastilla" onClick={() => abrirPerfilRival(r, c)}>{c}</button>)}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="rv-datos">
                    <span className="mb-pastilla"><Icono nombre="formacion" size={12} />{d.sistema_tactico || 'Sin sistema identificado'}</span>
                    {d.video_url && <span className="mb-pastilla ok"><Icono nombre="video" size={12} />Video</span>}
                    {d.notas && <span className="mb-pastilla"><Icono nombre="nota" size={12} />Notas</span>}
                  </div>
                  {d.jugadores_claves
                    ? <div className="rv-claves"><Icono nombre="objetivo" size={14} /><span><b>Claves</b> {d.jugadores_claves}</span></div>
                    : <div className="mb-mut">Sin jugadores clave cargados en {catVista}.</div>}
                  <div className="rv-acciones">
                    <button type="button" className="m-btn m-btn-s" onClick={() => abrirPerfilRival(r)}><Icono nombre="lista" size={15} />Ficha</button>
                    <button type="button" className="m-btn m-btn-s" onClick={() => abrirVideo(r, catVista)}><Icono nombre="video" size={15} />Video</button>
                  </div>
                </>
              )}
            </article>
          );
        })}
        {lista.length === 0 && (
          <div className="mb-vacio" style={{ gridColumn: '1 / -1' }}>
            <Icono nombre="rivales" size={18} />{rivales.length === 0 ? 'No hay rivales cargados. Agregá uno para empezar a armar tu torneo.' : 'Ningún rival coincide con la búsqueda.'}
          </div>
        )}
      </div>

      {/* FICHA DEL RIVAL (panel lateral) */}
      {mostrarModal && (
        <>
          <div className="m-velo" onClick={() => setMostrarModal(false)} />
          <aside className="m-panel rv-panel" role="dialog" aria-label={formData.id ? `Ficha de ${formData.nombre}` : 'Nuevo rival'}>
            <div className="rv-panel-cab">
              <EscudoClub url={formData.escudo} nombre={formData.nombre || '?'} neutro />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="m-rotulo">{formData.id ? 'Perfil y scouting' : 'Nuevo rival'}</div>
                <div className="rv-panel-nombre">{formData.nombre || 'Sin nombre'}</div>
              </div>
              <button type="button" className="m-icono-btn" aria-label="Cerrar" onClick={() => setMostrarModal(false)}><Icono nombre="cerrar" size={18} /></button>
            </div>

            <div className="m-panel-cuerpo">
              <section className="m-panel-seccion">
                <label className="np-campo"><span className="m-rotulo">Nombre del club</span>
                  <input className="m-input" value={formData.nombre} placeholder="Ej: Boca Juniors" onChange={(e) => setFormData({ ...formData, nombre: e.target.value })} />
                </label>
                <label className="m-btn m-btn-s rv-subir">
                  <Icono nombre="subir" size={16} />{subiendoFoto ? 'Subiendo escudo…' : formData.escudo ? 'Cambiar escudo' : 'Subir escudo'}
                  <input type="file" accept="image/*" onChange={handleSubirEscudo} disabled={subiendoFoto} hidden />
                </label>
              </section>

              <section className="m-panel-seccion">
                <span className="m-rotulo">Scouting por categoría</span>
                <div className="m-seg rv-cats" role="tablist">
                  {[...categoriasVisibles, ...(formData.id && categoriasVisibles.length > 1 ? [TODAS] : [])].map((c) => (
                    <button key={c} type="button" role="tab" aria-pressed={catScouting === c} onClick={() => setCategoriaScouting(c)}>{c === TODAS ? 'Todas' : c}</button>
                  ))}
                </div>

                {editandoTodas ? (
                  <div className="mb-filas">
                    {categoriasVisibles.map((c) => {
                      const d = formData.datos_tacticos?.[c] || {};
                      const algo = tieneScouting(d);
                      return (
                        <button key={c} type="button" className="mb-fila" onClick={() => setCategoriaScouting(c)}>
                          <span className={`mb-fila-ico ${algo ? 'ok' : ''}`}><Icono nombre={algo ? 'ok' : 'agregar'} size={16} /></span>
                          <span className="mb-fila-txt"><strong>{c}</strong><small>{algo ? (d.sistema_tactico || 'Sin sistema identificado') : 'Sin scouting cargado'}{d.video_url ? ' · con video' : ''}</small></span>
                          <span className="mb-enlace">{algo ? 'Ver / editar' : 'Cargar'}</span>
                        </button>
                      );
                    })}
                    <div className="mb-mut">Elegí una categoría para cargar o editar. Abajo, el historial contra este rival en todas las divisiones.</div>
                  </div>
                ) : (
                  <>
                    <div className="np-campo"><span className="m-rotulo">Sistema táctico base · {catScouting}{!infoTactivaActiva.sistema_tactico ? ' · sin sistema identificado' : ''}</span>
                      <div className="rv-sistemas">
                        {SISTEMAS.map((s) => (
                          <button key={s} type="button" aria-pressed={infoTactivaActiva.sistema_tactico === s} onClick={() => handleTacticoChange('sistema_tactico', infoTactivaActiva.sistema_tactico === s ? '' : s)}>{s}</button>
                        ))}
                      </div>
                    </div>
                    <label className="np-campo"><span className="m-rotulo" style={{ color: 'var(--alertat)' }}>Jugadores clave a marcar · {catScouting}</span>
                      <input className="m-input rv-claves-input" value={infoTactivaActiva.jugadores_claves || ''} placeholder="Ej: El 10 (zurdo), el arquero sale jugando" onChange={(e) => handleTacticoChange('jugadores_claves', e.target.value)} />
                    </label>
                    <label className="np-campo"><span className="m-rotulo">Notas del cuerpo técnico · {catScouting}</span>
                      <textarea className="m-input rv-notas" value={infoTactivaActiva.notas || ''} placeholder="Ej: En los córners defienden en zona" onChange={(e) => handleTacticoChange('notas', e.target.value)} />
                    </label>
                    <label className="np-campo"><span className="m-rotulo">Análisis en video (YouTube)</span>
                      <input className="m-input" value={infoTactivaActiva.video_url || ''} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => handleTacticoChange('video_url', e.target.value)} />
                    </label>
                    {ytId && (
                      <div className="rv-video"><iframe src={`https://www.youtube.com/embed/${ytId}`} title="Video del rival" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /></div>
                    )}
                    <button type="button" className="m-btn m-btn-p" onClick={handleGuardar}><Icono nombre="guardar" size={16} />Guardar cambios</button>
                  </>
                )}
              </section>

              {formData.id && <NotasDe tipo="rival" id={formData.id} nombre={formData.nombre} titulo="NOTAS DEL RIVAL" compacto />}

              {formData.id && (
                <section className="m-panel-seccion">
                  <div className="mb-cab">
                    <span className="mb-rotulo"><Icono nombre="versus" size={15} />Historial · {editandoTodas ? 'todas' : catScouting}</span>
                    {!editandoTodas && <button type="button" className="mb-enlace" onClick={() => abrirVideo(formData, catScouting)}>dossier de video<Icono nombre="siguientePag" size={12} /></button>}
                  </div>
                  {cargandoHistorial ? <span className="mb-mut">Cargando historial…</span>
                    : historialFiltrado.length === 0 ? (
                      <div className="mb-vacio"><Icono nombre="info" size={16} />{editandoTodas ? 'No hay registros contra este rival en ninguna categoría.' : `No hay registros contra este rival en ${catScouting}.`}</div>
                    ) : (
                      <>
                        <div className="rv-h2h">
                          {[[statsH2H.pj, 'PJ', ''], [statsH2H.pg, 'Ganados', 'ok'], [statsH2H.pe, 'Empates', 'aviso'], [statsH2H.pp, 'Perdidos', 'alerta'], [`${statsH2H.gf}:${statsH2H.gc}`, 'Goles', '']].map(([n, t, tono]) => (
                            <div key={t}><span className={`m-numero ${tono}`}>{n}</span><small>{t}</small></div>
                          ))}
                        </div>
                        {editandoTodas && h2hPorCategoria.length > 1 && (
                          <div className="rv-desglose">
                            {h2hPorCategoria.map((r) => (
                              <div key={r.cat} className="mb-linea"><strong>{r.cat}</strong><span><b className="ok">{r.pg}</b>-<b className="aviso">{r.pe}</b>-<b className="alerta">{r.pp}</b> <span className="mb-mut">{r.gf}:{r.gc}</span></span></div>
                            ))}
                          </div>
                        )}
                        <div className="mb-filas rv-partidos">
                          {historialFiltrado.map((p) => {
                            const gf = Number(p.goles_propios) || 0; const gc = Number(p.goles_rival) || 0;
                            const res = gf > gc ? ['ok', 'V'] : gf < gc ? ['alerta', 'D'] : ['aviso', 'E'];
                            return (
                              <button key={p.id} type="button" className="mb-fila" onClick={() => navigate(`/resumen/${p.id}`)}>
                                <span className={`mb-fila-ico ${res[0]}`}><b>{res[1]}</b></span>
                                <span className="mb-fila-txt"><strong>{gf} – {gc}</strong><small>{p.fecha ? String(p.fecha).split('-').reverse().join('/') : 'Sin fecha'} · {p.competicion || ''}{editandoTodas && p.categoria ? ` · ${p.categoria}` : ''}</small></span>
                                <span className="mb-enlace">Resumen</span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                </section>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
