import React from 'react';
import { Icono } from '../../iconos';
import { EscudoClub } from '../ShellModerno';

/* NUEVO PARTIDO · interfaz moderna
 *
 * Sólo la vista. Todo el estado, las validaciones y el guardado siguen en
 * pages/NuevoPartido.jsx, que le pasa lo que necesita en `v`. Mismos datos,
 * mismos límites (14 o 16 convocados, 5 titulares), mismo flujo a la toma
 * de datos.
 */

const fechaLarga = (f) => {
  if (!f) return 'Sin fecha';
  const [y, m, d] = String(f).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
};
const nombreJugador = (j) => `${j.apellido ? `${j.apellido.toUpperCase()} ` : ''}${j.nombre || ''}`.trim();
const iniciales = (j) => `${(j.apellido || '')[0] || ''}${(j.nombre || '')[0] || ''}`.toUpperCase();

function Campo({ rotulo, children, ancho }) {
  return (
    <label className="np-campo" style={ancho ? { gridColumn: ancho } : undefined}>
      <span className="m-rotulo">{rotulo}</span>
      {children}
    </label>
  );
}

function Contador({ n, max, exacto, rotulo }) {
  const ok = exacto ? n === max : n > 0 && n <= max;
  const pasado = n > max;
  const tono = ok ? 'ok' : pasado ? 'alerta' : 'aviso';
  return (
    <div className="np-contador">
      <div className="mb-linea"><span className="m-rotulo">{rotulo}</span>
        <span className={`mb-pastilla ${tono}`}><Icono nombre={ok ? 'ok' : pasado ? 'error' : 'aviso'} size={12} />{ok ? 'Listo' : pasado ? 'De más' : exacto ? `Faltan ${max - n}` : 'Falta'}</span></div>
      <div className="np-contador-num"><span className={`m-numero ${tono}`}>{n}</span><small>/ {max}</small></div>
      <div className="mb-barra"><span className={tono} style={{ flexGrow: Math.min(n, max) }} /><span className="vacio" style={{ flexGrow: Math.max(0, max - n) }} /></div>
    </div>
  );
}

export default function NuevoPartidoModerno({ v }) {
  const {
    formData, setFormData, torneosBD, rivalesBD, partidosPendientes, partidosTorneo, ocultosPorFiltro, verTodosPendientes, setVerTodosPendientes,
    handleSeleccionarTorneo, handleSeleccionarPartidoProgramado, handleSeleccionarRival, rivalSeleccionado, isFixtureMatch,
    convocadosLesionados, citadosPrecargados, estadoFisico, totalConvocados, totalTitulares, limiteConvocados,
    categoriasDisponibles, filtroVerCategoria, setFiltroVerCategoria, ordenCriterio, ordenDireccion, handleSort,
    vistaJugadores, setVistaJugadores, jugadoresProcesados, seleccion, manejarTilde, handleIniciarPartido, isSubmitting,
    miClub, escudoClub, jugadoresBD,
  } = v;

  const torneo = torneosBD.find((t) => t.id === formData.torneo_id);
  const listo = totalConvocados > 0 && totalConvocados <= limiteConvocados && totalTitulares === 5 && formData.torneo_id && formData.rival_id;
  const falta = !formData.torneo_id ? 'Elegí el torneo' : !formData.rival_id ? 'Elegí el rival'
    : totalConvocados === 0 ? 'Convocá jugadores' : totalConvocados > limiteConvocados ? `Sobran ${totalConvocados - limiteConvocados} convocados`
      : totalTitulares !== 5 ? `Marcá ${5 - totalTitulares > 0 ? `${5 - totalTitulares} titular${5 - totalTitulares > 1 ? 'es' : ''} más` : `${totalTitulares - 5} titular${totalTitulares - 5 > 1 ? 'es' : ''} menos`}` : null;
  const titulares = jugadoresBD.filter((j) => seleccion[j.id]?.titular);
  const claves = rivalSeleccionado?.jugadores_claves || rivalSeleccionado?.datos_tacticos?.[formData.categoria]?.jugadores_claves;
  const elegirPartido = (id) => handleSeleccionarPartidoProgramado({ target: { value: id } });

  return (
    <div className="np">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Operaciones</div>
          <h1 className="m-titulo m-titulo-punto">Nuevo partido</h1>
        </div>
      </div>

      <div className="np-grilla">
        <div className="np-principal">
          {/* 1 · EL PARTIDO */}
          <section className="m-card np-seccion">
            <div className="np-paso"><span>1</span><h2>El partido</h2></div>

            <Campo rotulo="¿A qué torneo pertenece?">
              <select className="m-input" value={formData.torneo_id} onChange={handleSeleccionarTorneo}>
                <option value="">Elegí el torneo o competición…</option>
                {torneosBD.map((t) => <option key={t.id} value={t.id}>{t.nombre} · {t.categoria} · {t.tipo || 'Oficial'}</option>)}
              </select>
            </Campo>

            {formData.torneo_id && partidosPendientes.length === 0 && (
              <div className="m-aviso"><Icono nombre="info" size={16} />Este torneo no tiene partidos pendientes en el fixture. Podés crear uno suelto acá abajo.</div>
            )}

            {partidosTorneo.length > 0 && (
              <div className="np-fixture">
                <span className="m-rotulo">Partidos programados en el fixture</span>
                <div className="np-fixture-lista">
                  {partidosTorneo.map((p) => {
                    const riv = rivalesBD.find((r) => r.id === p.rival_id);
                    const sel = formData.id === p.id;
                    return (
                      <button key={p.id} type="button" className={sel ? 'np-partido elegido' : 'np-partido'} aria-pressed={sel} onClick={() => elegirPartido(p.id)}>
                        <EscudoClub url={riv?.escudo} nombre={riv?.nombre || p.rival} chico neutro />
                        <span className="np-partido-txt">
                          <small>{p.jornada || 'Sin fecha de torneo'}</small>
                          <strong>vs {(riv?.nombre || p.rival || 'Desconocido').toUpperCase()}</strong>
                          <small>{fechaLarga(p.fecha)}{p.horario ? ` · ${p.horario} h` : ''}</small>
                        </span>
                        <span className="mb-pastilla">{p.condicion}</span>
                        {sel && <Icono nombre="ok" size={18} className="ok" />}
                      </button>
                    );
                  })}
                  <button type="button" className={!formData.id ? 'np-partido elegido suelto' : 'np-partido suelto'} aria-pressed={!formData.id} onClick={() => elegirPartido('')}>
                    <span className="np-mas"><Icono nombre="agregar" size={18} /></span>
                    <span className="np-partido-txt"><strong>Partido suelto</strong><small>No está en la lista</small></span>
                  </button>
                </div>
                {ocultosPorFiltro > 0 && (
                  <label className="np-check">
                    <input type="checkbox" checked={verTodosPendientes} onChange={(e) => setVerTodosPendientes(e.target.checked)} />
                    ¿No encontrás tu partido? Mostrar también los {ocultosPorFiltro} cruces de otros equipos
                  </label>
                )}
              </div>
            )}

            <div className="np-campos">
              <Campo rotulo="Jornada / fase">
                <input className="m-input" value={formData.jornada} disabled={isFixtureMatch} placeholder="Ej: Fecha 5" onChange={(e) => setFormData({ ...formData, jornada: e.target.value })} />
              </Campo>
              <Campo rotulo="Categoría">
                <input className="m-input" value={formData.categoria} readOnly disabled placeholder="Se llena sola" />
              </Campo>
              <Campo rotulo="Fecha">
                <input className="m-input" type="date" value={formData.fecha} disabled={isFixtureMatch} onChange={(e) => setFormData({ ...formData, fecha: e.target.value })} />
              </Campo>
              <Campo rotulo="Condición">
                <div className="m-seg np-seg">
                  {['Local', 'Visitante', 'Neutral'].map((c) => (
                    <button key={c} type="button" aria-pressed={formData.condicion === c} disabled={isFixtureMatch} onClick={() => setFormData({ ...formData, condicion: c })}>{c}</button>
                  ))}
                </div>
              </Campo>
              <Campo rotulo="Horario definitivo">
                <input className="m-input np-destacado" type="time" value={formData.horario} onChange={(e) => setFormData({ ...formData, horario: e.target.value })} />
              </Campo>
              <Campo rotulo="Lugar / estadio">
                <input className="m-input np-destacado" value={formData.lugar} placeholder="Ej: Microestadio…" onChange={(e) => setFormData({ ...formData, lugar: e.target.value })} />
              </Campo>
            </div>

            <Campo rotulo="Rival">
              <select className="m-input" value={formData.rival_id} disabled={isFixtureMatch} onChange={handleSeleccionarRival}>
                <option value="">Elegí de la libreta de scouting…</option>
                {rivalesBD.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              </select>
            </Campo>

            {rivalSeleccionado && (
              <div className="np-rival">
                <EscudoClub url={rivalSeleccionado.escudo} nombre={rivalSeleccionado.nombre} neutro />
                <div className="np-rival-txt">
                  <span className="m-rotulo">Reporte rápido</span>
                  <strong>{rivalSeleccionado.nombre}</strong>
                  <span>Sistema frecuente: <b>{rivalSeleccionado.sistema_tactico || rivalSeleccionado.datos_tacticos?.[formData.categoria]?.sistema_tactico || 'sin sistema identificado'}</b></span>
                  {claves && <span>Claves: <b className="alerta">{claves}</b></span>}
                  {rivalSeleccionado.notas && <em>“{rivalSeleccionado.notas}”</em>}
                </div>
              </div>
            )}
          </section>

          {/* 2 · CONVOCATORIA */}
          <section className="m-card np-seccion">
            <div className="np-paso"><span>2</span><h2>Convocatoria y quinteto inicial</h2></div>

            {convocadosLesionados.length > 0 && (
              <div className="m-aviso np-aviso alerta"><Icono nombre="botiquin" size={16} />
                <span><strong>Estás convocando a {convocadosLesionados.length} jugador{convocadosLesionados.length === 1 ? '' : 'es'} de baja:</strong>{' '}
                  {convocadosLesionados.map((j) => `${j.apellido || j.nombre} (${estadoFisico[String(j.id)]?.detalle || 'lesionado'})`).join(' · ')}. Es un aviso, no un bloqueo: si está para jugar, seguí.</span>
              </div>
            )}
            {citadosPrecargados > 0 && (
              <div className="m-aviso"><Icono nombre="novedades" size={16} />
                <span><strong>{citadosPrecargados} citados precargados desde la Citación.</strong> Confirmá la lista o ajustala si hubo alguna baja. Los titulares se marcan acá.</span>
              </div>
            )}

            <div className="np-herramientas">
              <select className="m-input" value={filtroVerCategoria} onChange={(e) => setFiltroVerCategoria(e.target.value)} aria-label="Categoría">
                {categoriasDisponibles.map((c) => <option key={c} value={c}>{c === 'TODOS' ? 'Todas las categorías' : c}</option>)}
              </select>
              <div className="m-seg" aria-label="Ordenar">
                {[['dorsal', '#'], ['nombre', 'Nombre'], ['posicion', 'Posición']].map(([k, t]) => (
                  <button key={k} type="button" aria-pressed={ordenCriterio === k} onClick={() => handleSort(k)}>
                    {t}{ordenCriterio === k && <Icono nombre={ordenDireccion === 'asc' ? 'contraer' : 'expandir'} size={12} />}
                  </button>
                ))}
              </div>
              <div className="m-seg" aria-label="Vista">
                <button type="button" aria-pressed={vistaJugadores === 'lista'} onClick={() => setVistaJugadores('lista')}><Icono nombre="lista" size={14} />Lista</button>
                <button type="button" aria-pressed={vistaJugadores === 'grilla'} onClick={() => setVistaJugadores('grilla')}><Icono nombre="capas" size={14} />Fichas</button>
              </div>
            </div>

            {vistaJugadores === 'lista' ? (
              <div className="np-lista">
                {jugadoresProcesados.map((j) => {
                  const e = seleccion[j.id] || {};
                  const fis = estadoFisico[String(j.id)];
                  return (
                    <div key={j.id} className={`np-jug${e.convocado ? ' conv' : ''}${e.titular ? ' tit' : ''}`}>
                      <span className="np-dorsal m-numero">{j.dorsal ?? '–'}</span>
                      <span className="np-jug-txt">
                        <strong>{nombreJugador(j)}</strong>
                        <small>{j.posicion || 'Sin posición'}{fis && <span className={`mb-pastilla ${fis.nivel === 'baja' ? 'alerta' : 'aviso'}`} title={fis.detalle}><Icono nombre="botiquin" size={11} />{fis.etiqueta}</span>}</small>
                      </span>
                      <button type="button" className="np-toggle" aria-pressed={!!e.convocado} onClick={() => manejarTilde(j.id, 'convocado')}>
                        <Icono nombre={e.convocado ? 'listo' : 'agregar'} size={14} />{e.convocado ? 'Convocado' : 'Convocar'}
                      </button>
                      <button type="button" className="np-toggle tit" aria-pressed={!!e.titular} disabled={!e.convocado} onClick={() => manejarTilde(j.id, 'titular')} aria-label={`Titular: ${nombreJugador(j)}`}>
                        <Icono nombre="estrella" size={14} relleno={e.titular ? 'propio' : undefined} /><span>Titular</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="np-fichas">
                {jugadoresProcesados.map((j) => {
                  const e = seleccion[j.id] || {};
                  const fis = estadoFisico[String(j.id)];
                  return (
                    <div key={j.id} className={`np-ficha${e.convocado ? ' conv' : ''}${e.titular ? ' tit' : ''}`}>
                      <div className="np-ficha-arriba"><span className="m-numero">{j.dorsal ?? '–'}</span><small>{j.posicion ? j.posicion.slice(0, 3).toUpperCase() : '—'}</small></div>
                      <div className="np-foto">{j.foto ? <img src={j.foto} alt="" /> : iniciales(j)}</div>
                      <strong>{(j.apellido || j.nombre || '').toUpperCase()}</strong>
                      <small>{j.apellido ? j.nombre : ''}</small>
                      {fis && <span className={`mb-pastilla ${fis.nivel === 'baja' ? 'alerta' : 'aviso'}`} title={fis.detalle}><Icono nombre="botiquin" size={11} />{fis.etiqueta}</span>}
                      <div className="np-ficha-botones">
                        <button type="button" className="np-toggle" aria-pressed={!!e.convocado} onClick={() => manejarTilde(j.id, 'convocado')}>{e.convocado ? 'Convocado' : 'Convocar'}</button>
                        <button type="button" className="np-toggle tit" aria-pressed={!!e.titular} disabled={!e.convocado} onClick={() => manejarTilde(j.id, 'titular')}>Titular</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RESUMEN (al costado en escritorio, abajo en el celular) */}
        <aside className="np-resumen m-card">
          <span className="m-rotulo">Resumen</span>
          <div className="np-cruce">
            <div><EscudoClub url={escudoClub} nombre={miClub} /><small>{miClub || 'Mi club'}</small></div>
            <span className="m-hero-vs">vs</span>
            <div><EscudoClub url={rivalSeleccionado?.escudo} nombre={rivalSeleccionado?.nombre || '?'} neutro /><small>{rivalSeleccionado?.nombre || 'Rival'}</small></div>
          </div>
          <div className="np-datos">
            <span><Icono nombre="trofeo" size={14} />{torneo ? `${torneo.nombre}${formData.jornada ? ` · ${formData.jornada}` : ''}` : 'Sin torneo'}</span>
            <span><Icono nombre="calendario" size={14} />{fechaLarga(formData.fecha)}{formData.horario ? ` · ${formData.horario} h` : ''}</span>
            <span><Icono nombre="ubicacion" size={14} />{formData.lugar || 'Lugar a definir'} · {formData.condicion}</span>
          </div>
          <Contador n={totalConvocados} max={limiteConvocados} rotulo={`Convocados${formData.competicion ? ` · ${formData.competicion}` : ''}`} />
          <Contador n={totalTitulares} max={5} exacto rotulo="Titulares" />
          {titulares.length > 0 && <div className="np-titulares">{titulares.map((j) => <span key={j.id}><b>{j.dorsal ?? '–'}</b>{j.apellido || j.nombre}</span>)}</div>}
          <button type="button" className="m-btn m-btn-p np-iniciar" disabled={isSubmitting} aria-disabled={!listo} onClick={handleIniciarPartido}>
            <Icono nombre="rayo" size={18} relleno="propio" />{isSubmitting ? 'Generando entorno…' : 'Iniciar partido y toma de datos'}
          </button>
          {falta && <span className="np-falta"><Icono nombre="aviso" size={14} />{falta}</span>}
        </aside>
      </div>
    </div>
  );
}
