import React from 'react';
import { Icono } from '../../iconos';

/* OTRAS COMPETENCIAS (Liga AFA) · interfaz moderna
 *
 * Sólo la vista de tabla, fixture, goleadores y reportes. Los datos, los
 * cálculos (analytics/liga.js), las etapas (playoff, triangulares…) y la
 * actualización desde AFA Futsal siguen en pages/OtrasCompetencias.jsx.
 * El kiosco no pasa por acá.
 *
 * La forma G / E / P va SIEMPRE en verde, gris y rojo: no cambia con los
 * colores del club.
 */

const RES = { G: ['oc-g', 'Ganó'], E: ['oc-e', 'Empató'], P: ['oc-p', 'Perdió'] };
export const Forma = ({ lista }) => (
  <span className="oc-forma">{lista.map((r, i) => <span key={i} className={RES[r]?.[0]} title={RES[r]?.[1]}>{r}</span>)}</span>
);

function Partido({ p, esMio, conGoleadores, esFinalizado, fechaCorta, parsearGoleadores, textoPenales }) {
  const fin = esFinalizado(p);
  const mio = esMio(p.local) || esMio(p.visitante);
  const enJuego = /jugand/i.test(p.estado || '');
  const raro = !fin && !enJuego && p.estado && !/pendiente/i.test(p.estado);
  const gl = conGoleadores ? parsearGoleadores(p.goleadores_local) : [];
  const gv = conGoleadores ? parsearGoleadores(p.goleadores_visitante) : [];
  const resumir = (l) => { const n = new Map(); l.forEach((x) => n.set(x, (n.get(x) || 0) + 1)); return [...n.entries()].map(([x, k]) => (k > 1 ? `${x} ×${k}` : x)).join(', '); };
  const ganaL = fin && p.goles_local > p.goles_visitante;
  const ganaV = fin && p.goles_visitante > p.goles_local;
  return (
    <div className={mio ? 'oc-partido mio' : 'oc-partido'}>
      <div className="oc-partido-fila">
        <span className={`oc-eq der${esMio(p.local) ? ' mio' : ''}${ganaV ? ' perdio' : ''}`}>{p.local}</span>
        <span className={`oc-marcador${enJuego ? ' vivo' : ''}`}>
          {fin || (enJuego && p.goles_local !== null)
            ? <span className="m-numero">{p.goles_local ?? '-'} – {p.goles_visitante ?? '-'}</span>
            : <small>{fechaCorta(p.fecha)}{p.hora ? ` · ${p.hora}` : ''}</small>}
        </span>
        <span className={`oc-eq${esMio(p.visitante) ? ' mio' : ''}${ganaL ? ' perdio' : ''}`}>{p.visitante}</span>
      </div>
      {(gl.length > 0 || gv.length > 0) && (
        <div className="oc-partido-fila oc-goles"><span className="oc-eq der">{resumir(gl)}</span><span className="oc-marcador"><Icono nombre="pelota" size={11} /></span><span className="oc-eq">{resumir(gv)}</span></div>
      )}
      <div className="oc-partido-pie">
        {[textoPenales(p) ? textoPenales(p).replace(/[()]/g, '') : null, fin && p.fecha ? fechaCorta(p.fecha) : null, p.estadio, enJuego ? 'En juego' : null, raro ? p.estado : null].filter(Boolean).join(' · ')}
      </div>
    </div>
  );
}

export default function OtrasCompetenciasModerno({ v }) {
  const {
    titulo, actualizado, puedeActualizar, abrirSync, DIVISIONES, CATEGORIAS_LIGA, division, miDivision, elegirDivision, categoria, elegirCategoria,
    anio, anios, anioHoy, elegirAnio, hayCompetencia,
    zonas, zonaActiva, elegirZona, esMiEquipo, miClub, tabs, tab, setTab, estado, partidos, ambito, setAmbito, tabla, equipoAbierto, setEquipoAbierto,
    partidosDeEquipo, etiquetaCorta, fixture, fechaVista, idxFecha, jornadaHoy, setJornadaVista, etapaVista, renderEtapa, conGoleadores,
    goleadores, filtroGol, setFiltroGol, reportes, esMio, utilidades, modalSync,
  } = v;
  const { esFinalizado, fechaCorta } = utilidades;
  const vacio = (txt) => <div className="mb-vacio" style={{ marginTop: 4 }}><Icono nombre="info" size={16} />{txt}</div>;

  return (
    <div className="oc">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo"><Icono nombre="trofeo" size={13} /> Liga AFA · Futsal</div>
          <h1 className="m-titulo m-titulo-punto">{titulo}</h1>
          <p className="ag-bajada">Datos de AFA Futsal · {anio === anioHoy ? `temporada ${anio}` : `archivo ${anio}`} · actualizado {actualizado}</p>
        </div>
        {puedeActualizar && <button type="button" className="m-btn m-btn-s" onClick={abrirSync}><Icono nombre="actualizar" size={16} />Actualizar datos de AFA Futsal</button>}
      </div>

      <div className="m-card ag-controles">
        <div className="oc-selectores">
          {anios.length > 1 && (
            <div className="m-seg oc-seg" role="group" aria-label="Temporada">
              {anios.map((a) => <button key={a} type="button" aria-pressed={anio === a} onClick={() => elegirAnio(a)}>{a === anioHoy ? `${a}` : <>{a}<small className="oc-archivo">archivo</small></>}</button>)}
            </div>
          )}
          <div className="m-seg oc-seg" role="group" aria-label="División">
            {DIVISIONES.map((d) => (
              <button key={d} type="button" aria-pressed={division === d} onClick={() => elegirDivision(d)}>Primera {d}{miDivision === d && <span className="oc-mia" title="Tu división" />}</button>
            ))}
          </div>
          <div className="m-seg oc-seg" role="group" aria-label="Categoría">
            {CATEGORIAS_LIGA.map((c) => <button key={c} type="button" aria-pressed={categoria === c} onClick={() => elegirCategoria(c)}>{c}</button>)}
          </div>
          {zonas.length > 1 && (
            <div className="m-seg oc-seg" role="group" aria-label="Zona">
              {zonas.map((z) => {
                const mia = [...z.equipos].some((e) => esMiEquipo(e, miClub));
                return <button key={z.zona} type="button" aria-pressed={zonaActiva?.zona === z.zona} onClick={() => elegirZona(z.zona)}>{z.zona} · {z.equipos.size} equipos{mia && <span className="oc-mia" title="Tu zona" />}</button>;
              })}
            </div>
          )}
        </div>
        <div className="oc-tabs" role="tablist">
          {tabs.map(([id, txt]) => <button key={id} type="button" role="tab" aria-pressed={tab === id} onClick={() => setTab(id)}>{txt}</button>)}
        </div>
      </div>

      {estado === 'cargando' && vacio('Cargando…')}
      {estado === 'error' && vacio('No se pudieron cargar los datos de la liga.')}
      {estado === 'ok' && !partidos.length && anio === anioHoy && !hayCompetencia && anios.includes(anioHoy - 1) ? (
        <div className="mb-vacio oc-anio-nuevo" style={{ marginTop: 4 }}>
          <Icono nombre="calendario" size={16} />
          <span>Arrancó {anioHoy}: la liga todavía no publicó Primera {division} · {categoria} de este año. Apenas lo publique, aparece acá{puedeActualizar ? ' (tocá "Actualizar datos de AFA Futsal")' : ''}. Lo de {anioHoy - 1} quedó en el archivo.</span>
          <button type="button" className="m-btn m-btn-s" onClick={() => elegirAnio(anioHoy - 1)}>Ver {anioHoy - 1}</button>
        </div>
      ) : estado === 'ok' && !partidos.length && vacio(`Todavía no hay partidos de Primera ${division} · ${categoria}.${puedeActualizar ? ' Tocá "Actualizar datos de AFA Futsal" para bajarlos.' : ''}`)}

      {estado === 'ok' && partidos.length > 0 && tab === 'tabla' && (
        <section className="m-card oc-card">
          <div className="mb-cab">
            <span className="mb-rotulo"><Icono nombre="lista" size={15} />Posiciones</span>
            <div className="m-seg" role="group" aria-label="Ámbito">
              {[['general', 'General'], ['local', 'Local'], ['visitante', 'Visitante']].map(([id, t]) => <button key={id} type="button" aria-pressed={ambito === id} onClick={() => setAmbito(id)}>{t}</button>)}
            </div>
          </div>
          <div className="oc-tabla-caja">
            <table className="oc-tabla">
              <thead><tr>{['#', 'Equipo', 'PJ', 'G', 'E', 'P', 'GF', 'GC', 'DG', 'PTS', 'Forma'].map((h) => <th key={h} className={h === 'Equipo' ? 'izq' : ''}>{h}</th>)}</tr></thead>
              <tbody>
                {tabla.map((t) => {
                  const mio = esMio(t.equipo);
                  const abierto = equipoAbierto === t.equipo;
                  return (
                    <React.Fragment key={t.equipo}>
                      <tr className={`${mio ? 'mio' : ''}${abierto ? ' abierto' : ''}`} onClick={() => setEquipoAbierto(abierto ? null : t.equipo)}>
                        <td><span className="oc-pos">{t.pos}</span></td>
                        <td className="izq oc-nombre">{t.equipo}</td>
                        <td>{t.pj}</td><td>{t.pg}</td><td>{t.pe}</td><td>{t.pp}</td><td>{t.gf}</td><td>{t.gc}</td>
                        <td className={t.dg > 0 ? 'oc-pos-dg' : t.dg < 0 ? 'oc-neg-dg' : ''}>{t.dg > 0 ? `+${t.dg}` : t.dg}</td>
                        <td className="oc-pts">{t.pts}</td>
                        <td><Forma lista={t.forma} /></td>
                      </tr>
                      {abierto && (
                        <tr className="oc-detalle"><td colSpan={11}>
                          <div className="oc-detalle-lista">
                            {partidosDeEquipo(partidos, t.equipo).map((p) => {
                              const local = p.local === t.equipo;
                              const fin = esFinalizado(p);
                              const gf = local ? p.goles_local : p.goles_visitante; const gc = local ? p.goles_visitante : p.goles_local;
                              const r = fin ? (gf > gc ? 'G' : gf === gc ? 'E' : 'P') : null;
                              return (
                                <div key={p.id_externo} className="oc-detalle-fila">
                                  <small>{etiquetaCorta(p)}</small><span className="mb-pastilla">{local ? 'L' : 'V'}</span>
                                  <span className="oc-detalle-rival">{local ? p.visitante : p.local}</span>
                                  <strong>{fin ? `${gf}-${gc}` : fechaCorta(p.fecha)}</strong>
                                  {r ? <Forma lista={[r]} /> : <span style={{ width: 22 }} />}
                                </div>
                              );
                            })}
                          </div>
                        </td></tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="ct-ayuda">Tocá un equipo para ver sus partidos. Forma: <Forma lista={['G']} /> ganó · <Forma lista={['E']} /> empató · <Forma lista={['P']} /> perdió (del más viejo al más reciente).</p>
        </section>
      )}

      {estado === 'ok' && partidos.length > 0 && tab === 'fixture' && fechaVista && (
        <section className="m-card oc-card">
          <div className="oc-fecha-nav">
            <button type="button" className="m-icono-btn" disabled={idxFecha <= 0} aria-label="Fecha anterior" onClick={() => setJornadaVista(fixture[idxFecha - 1].jornada)}><Icono nombre="anteriorPag" size={16} /></button>
            <div><strong>Fecha {fechaVista.jornada}</strong><small>{fechaVista.jugados}/{fechaVista.partidos.length} jugados{fechaVista.jornada === jornadaHoy ? ' · fecha actual' : ''}</small></div>
            <button type="button" className="m-icono-btn" disabled={idxFecha >= fixture.length - 1} aria-label="Fecha siguiente" onClick={() => setJornadaVista(fixture[idxFecha + 1].jornada)}><Icono nombre="siguientePag" size={16} /></button>
          </div>
          <div className="oc-partidos">
            {fechaVista.partidos.map((p) => <Partido key={p.id_externo} p={p} esMio={esMio} conGoleadores={conGoleadores} {...utilidades} />)}
          </div>
        </section>
      )}

      {estado === 'ok' && partidos.length > 0 && tab.startsWith('etapa:') && (
        etapaVista ? <section className="m-card oc-card">{renderEtapa(etapaVista)}</section> : vacio(`Esa etapa no está en Primera ${division} · ${categoria}.`)
      )}

      {estado === 'ok' && partidos.length > 0 && tab === 'goleadores' && (
        !conGoleadores ? vacio('AFA Futsal no publica los goleadores de inferiores. Están sólo en 1ra.') : (
          <section className="m-card oc-card">
            <label className="rv-buscar" style={{ maxWidth: 'none' }}>
              <Icono nombre="buscar" size={16} />
              <input className="m-input" value={filtroGol} onChange={(e) => setFiltroGol(e.target.value)} placeholder="Buscar jugador o equipo…" aria-label="Buscar goleador" />
            </label>
            <div className="oc-tabla-caja">
              <table className="oc-tabla">
                <thead><tr><th>#</th><th className="izq">Jugador</th><th className="izq">Equipo</th><th>PJ c/gol</th><th>Goles</th></tr></thead>
                <tbody>
                  {goleadores.filter((g) => !filtroGol || `${g.nombre} ${g.equipo}`.toLowerCase().includes(filtroGol.toLowerCase())).slice(0, 60).map((g) => (
                    <tr key={`${g.nombre}|${g.equipo}`} className={esMio(g.equipo) ? 'mio' : ''}>
                      <td><span className="oc-pos">{g.pos ?? ''}</span></td><td className="izq oc-nombre">{g.nombre}</td><td className="izq oc-mut">{g.equipo}</td><td>{g.partidos}</td><td className="oc-pts">{g.goles}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ct-ayuda">Según lo que carga la liga en cada planilla: algunos partidos vienen sin goleadores o incompletos.</p>
          </section>
        )
      )}

      {estado === 'ok' && partidos.length > 0 && tab === 'reportes' && <Reportes r={reportes} esMio={esMio} />}

      {modalSync}
    </div>
  );
}

function Dato({ titulo, valor, pie, chico, icono }) {
  return (
    <div className="m-card oc-dato">
      <span className="mb-rotulo"><Icono nombre={icono} size={14} />{titulo}</span>
      <span className={chico ? 'oc-dato-chico' : 'm-numero oc-dato-num'}>{valor}</span>
      <small>{pie}</small>
    </div>
  );
}

function Reportes({ r, esMio }) {
  const pct = r.total ? Math.round((r.jugados / r.total) * 100) : 0;
  const equipos = (m) => (m ? m.equipos.map((e) => (esMio(e) ? `${e} ★` : e)).join(', ') : '—');
  const marcador = (p) => (p ? `${p.local} ${p.goles_local}-${p.goles_visitante} ${p.visitante}` : '—');
  return (
    <div className="oc-reportes">
      <div className="oc-datos">
        <Dato icono="calendario" titulo="Partidos jugados" valor={`${r.jugados}/${r.total}`} pie={`${pct}% del torneo`} />
        <Dato icono="pelota" titulo="Goles" valor={r.goles} pie={`${r.promedioGoles.toFixed(2)} por partido`} />
        <Dato icono="rayo" titulo="Mejor ataque" valor={r.mejorAtaque?.valor ?? '—'} pie={`goles a favor · ${equipos(r.mejorAtaque)}`} />
        <Dato icono="escudo" titulo="Valla menos vencida" valor={r.mejorDefensa?.valor ?? '—'} pie={`goles en contra · ${equipos(r.mejorDefensa)}`} />
      </div>
      <div className="m-card oc-card">
        <span className="mb-rotulo"><Icono nombre="grafico" size={14} />Cómo terminan los partidos</span>
        <div className="oc-reparto">
          {[['Local', r.resultados.pctLocal, 'l'], ['Empate', r.resultados.pctEmpate, 'e'], ['Visitante', r.resultados.pctVisita, 'v']].filter(([, x]) => x > 0)
            .map(([t, x, k]) => <span key={t} className={`oc-reparto-${k}`} style={{ flexGrow: x }}>{x}%</span>)}
        </div>
        <div className="mb-linea mb-mut"><span>Gana el local ({r.resultados.local})</span><span>Empate ({r.resultados.empates})</span><span>Gana la visita ({r.resultados.visita})</span></div>
      </div>
      <div className="oc-datos">
        <Dato icono="fuego" titulo="Goleada más grande" valor={marcador(r.goleada)} pie={r.goleada ? `Fecha ${r.goleada.jornada}` : ''} chico />
        <Dato icono="destello" titulo="Partido con más goles" valor={marcador(r.masGoles)} pie={r.masGoles ? `${r.masGoles.goles_local + r.masGoles.goles_visitante} goles · Fecha ${r.masGoles.jornada}` : ''} chico />
        <Dato icono="error" titulo="Valla más vencida" valor={r.peorDefensa?.valor ?? '—'} pie={`goles en contra · ${equipos(r.peorDefensa)}`} />
      </div>
      <div className="m-card oc-card">
        <span className="mb-rotulo"><Icono nombre="evolucion" size={14} />Rachas vigentes</span>
        {[['Invicto', r.rachaInvicto, 'partidos sin perder', 'G'], ['Ganando', r.rachaGanadas, 'triunfos seguidos', 'G'], ['Sin ganar', r.rachaSinGanar, 'partidos sin ganar', 'P']].map(([t, m, txt, res]) => (
          <div key={t} className="oc-racha">
            <Forma lista={[res]} /><span className="oc-racha-t">{t}</span>
            <span className="oc-racha-v">{m ? <><b>{equipos(m)}</b> · {m.valor} {txt}</> : '—'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
