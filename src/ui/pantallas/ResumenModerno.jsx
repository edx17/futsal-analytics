import React, { useState } from 'react';
import { Icono } from '../../iconos';
import Expl from '../../components/analisis/Expl';

/* RESUMEN POR PARTIDO · interfaz moderna (en prueba: sólo superusuario)
 *
 * Sólo la vista: los datos, el análisis y los filtros siguen en
 * pages/Resumen.jsx. Acá van la lista de partidos, el encabezado con
 * Express / Avanzada, el marcador, la vista Express entera y la parte de
 * arriba de la Avanzada (filtros, índice de control y los tres índices).
 * El resto de la Avanzada (mapeo, tablas, quintetos, video) se sigue
 * dibujando en Resumen.jsx con la forma nueva de las tarjetas. */

const fechaCorta = (f) => {
  if (!f) return '';
  const [a, m, d] = String(f).slice(0, 10).split('-');
  return d ? `${d}/${m}/${a.slice(2)}` : String(f);
};

const resultado = (gp, gr) => {
  if (gp == null || gr == null) return null;
  if (gp > gr) return { clase: 'oc-g', letra: 'G', texto: 'Ganado' };
  if (gp < gr) return { clase: 'oc-p', letra: 'P', texto: 'Perdido' };
  return { clase: 'oc-e', letra: 'E', texto: 'Empatado' };
};

function Escudo({ url, texto, rival, grande }) {
  const [rota, setRota] = useState(false);
  return (
    <span className={`rpm-escudo${rival ? ' rival' : ''}${grande ? ' grande' : ''}`}>
      {url && !rota ? <img src={url} alt="" onError={() => setRota(true)} /> : (texto || '?').slice(0, 2).toUpperCase()}
    </span>
  );
}

// ─────────────────────────────── LISTA ───────────────────────────────
function Lista({ v }) {
  const {
    partidosGrid, partidosConDatos, soloAnalizados, setSoloAnalizados, categoriasUnicas, misCategorias,
    filtroCategoriaGrid, setFiltroCategoriaGrid, competicionesUnicas, filtroCompeticionGrid, setFiltroCompeticionGrid,
    cargarPartido, miClubGlobal, miEscudoGlobal,
  } = v;
  const cats = misCategorias.length > 0 ? categoriasUnicas : ['Todas', ...categoriasUnicas];
  const jugados = partidosGrid.map((p) => resultado(p.goles_propios, p.goles_rival)).filter(Boolean);
  const cuenta = (l) => jugados.filter((r) => r.letra === l).length;
  return (
    <div className="rpm">
      <div className="rpm-cab">
        <div>
          <div className="m-rotulo">Análisis</div>
          <h1 className="m-titulo m-titulo-punto rpm-h1">Resumen por partido</h1>
          <p className="rpm-sub">Elegí un partido para ver el análisis completo.</p>
        </div>
        {jugados.length > 0 && (
          <div className="rpm-balance" aria-label="Balance de los partidos de la lista">
            <span><b className="tn-res oc-g">{cuenta('G')}</b>Ganados</span>
            <span><b className="tn-res oc-e">{cuenta('E')}</b>Empatados</span>
            <span><b className="tn-res oc-p">{cuenta('P')}</b>Perdidos</span>
          </div>
        )}
      </div>

      <div className="m-card rpm-filtros">
        <div className="rpm-filtro">
          <span className="m-rotulo">Mostrar</span>
          <div className="m-seg">
            <button type="button" aria-pressed={!soloAnalizados} onClick={() => setSoloAnalizados(false)}>Todos</button>
            <button type="button" aria-pressed={soloAnalizados} onClick={() => setSoloAnalizados(true)}><Icono nombre="listo" size={15} />Analizados</button>
          </div>
        </div>
        <div className="rpm-filtro rpm-filtro-ancho">
          <span className="m-rotulo">Categoría</span>
          <div className="bt-chips">
            {cats.map((c) => (
              <button key={c} type="button" className="mc-chip" aria-pressed={filtroCategoriaGrid === c} onClick={() => setFiltroCategoriaGrid(c)}>
                {c === 'Todas' ? 'Todas' : c}
              </button>
            ))}
          </div>
        </div>
        <label className="rpm-filtro">
          <span className="m-rotulo">Competición</span>
          <select className="m-input" value={filtroCompeticionGrid} onChange={(e) => setFiltroCompeticionGrid(e.target.value)}>
            <option value="Todas">Todas</option>
            {competicionesUnicas.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>

      <div className="rpm-grilla">
        {partidosGrid.map((p) => {
          const r = resultado(p.goles_propios, p.goles_rival);
          const analizado = partidosConDatos.includes(p.id);
          return (
            <button key={p.id} type="button" className="m-card m-card-tocable rpm-partido" onClick={() => cargarPartido(p.id)}>
              <div className="rpm-partido-arriba">
                <span>{fechaCorta(p.fecha)}{p.jornada ? ` · ${p.jornada}` : ''}</span>
                <span className="pl-tag">{p.categoria}</span>
              </div>
              <div className="rpm-partido-cruce">
                <div className="rpm-equipo"><Escudo url={p.escudo_propio || miEscudoGlobal} texto={p.nombre_propio || miClubGlobal} /><span>{p.nombre_propio || miClubGlobal}</span></div>
                <div className="rpm-partido-score">
                  {r ? <><b className="m-numero">{p.goles_propios}<i>-</i>{p.goles_rival}</b><span className={`tn-res ${r.clase}`} title={r.texto}>{r.letra}</span></>
                    : <span className="rpm-vs">vs</span>}
                </div>
                <div className="rpm-equipo rival"><Escudo url={p.escudo_rival} texto={p.rival} rival /><span>{p.rival || 'Rival'}</span></div>
              </div>
              <div className="rpm-partido-pie">
                <span>{p.competicion || 'Sin competición'}</span>
                {analizado ? <span className="dc-estado ok"><Icono nombre="listo" size={12} />Analizado</span> : <span className="rpm-sin">Sin datos cargados</span>}
              </div>
            </button>
          );
        })}
        {partidosGrid.length === 0 && <div className="m-card mb-vacio rpm-vacio">No hay partidos con esos filtros.</div>}
      </div>
    </div>
  );
}

// ─────────────────────────────── MARCADOR ───────────────────────────────
function Marcador({ v, avanzada }) {
  const { partido: p, analitica: a, incidencias, IconoIncidencia, miClubGlobal, miEscudoGlobal, filtros, explicar } = v;
  const completo = filtros.periodo === 'Todos' && filtros.estado === 'Todos' && filtros.asimetria === 'Todos';
  const r = completo ? resultado(a.marcadorReal.propio, a.marcadorReal.rival) : null;
  const contexto = [
    filtros.periodo !== 'Todos' && (filtros.periodo === 'PT' ? 'Primer tiempo' : 'Segundo tiempo'),
    filtros.estado !== 'Todos' && `Estando ${filtros.estado.toLowerCase()}`,
    filtros.asimetria !== 'Todos' && filtros.asimetria,
  ].filter(Boolean);
  return (
    <section className="m-hero rpm-hero">
      <div className="m-hero-arriba">
        <div className="m-hero-datos">
          <span>{p.competicion || 'Partido'}</span>
          {p.jornada && <span>{p.jornada}</span>}
          <span>{p.categoria}</span>
          <span><Icono nombre="calendario" size={15} />{fechaCorta(p.fecha)}</span>
        </div>
        {r && <span className={`rpm-res ${r.clase}`}>{r.texto}</span>}
      </div>
      <div className="rpm-hero-cruce">
        <div className="rpm-hero-eq">
          <Escudo url={p.escudo_propio || miEscudoGlobal} texto={p.nombre_propio || miClubGlobal} grande />
          <b>{p.nombre_propio || miClubGlobal}</b>
        </div>
        <div className="rpm-hero-score">
          <span className="m-numero">{a.marcadorReal.propio}<i>-</i>{a.marcadorReal.rival}</span>
          <small>{filtros.periodo === 'Todos' ? 'Final' : filtros.periodo === 'PT' ? 'Primer tiempo' : 'Segundo tiempo'}</small>
        </div>
        <div className="rpm-hero-eq rival">
          <Escudo url={p.escudo_rival} texto={p.rival} rival grande />
          <b>{p.rival || 'Rival'}</b>
        </div>
      </div>
      {contexto.length > 0 && (
        <div className="rpm-contexto">
          <Icono nombre="ajustes" size={14} />Mirando sólo: {contexto.join(' · ')}
          {filtros.estado !== 'Todos' && <> — goles a favor {a.stats.propio.goles}, en contra {a.stats.rival.goles}</>}
        </div>
      )}
      {(incidencias.propio.length > 0 || incidencias.rival.length > 0) && (
        <div className="rpm-incidencias">
          <ul>{incidencias.propio.map((x, i) => <li key={i}><IconoIncidencia tipo={x.tipo} />{x.texto}</li>)}</ul>
          <ul className="rival">{incidencias.rival.map((x, i) => <li key={i}>{x.texto}<IconoIncidencia tipo={x.tipo} /></li>)}</ul>
        </div>
      )}
      {avanzada && (
        <div className="rpm-control">
          <div className="rpm-control-cab">
            <span className="m-rotulo">Índice de control</span>
            <b>{a.matchControl}% nosotros</b>
          </div>
          <div className="rpm-control-barra"><i style={{ width: `${a.matchControl}%` }} /></div>
          <Expl on={explicar}>Quién manejó el partido: mezcla el peligro creado (xG, vale 40%), el tiempo jugado en campo rival (30%) y los duelos ganados (30%). Más de 50% = el partido fue más nuestro.</Expl>
        </div>
      )}
    </section>
  );
}

// ─────────────────────────────── EXPRESS ───────────────────────────────
function Barra({ rotulo, nos, riv, pct, colorNos, colorRiv }) {
  const a = Number(nos) || 0; const b = Number(riv) || 0; const t = a + b;
  const pa = t === 0 ? 50 : (a / t) * 100;
  const verA = pct ? `${Math.round(pa)}%` : a;
  const verB = pct ? `${Math.round(100 - pa)}%` : b;
  return (
    <div className="rpm-barra">
      <div className="rpm-barra-fila">
        <b className={t > 0 && a >= b ? 'gana' : ''}>{verA}</b>
        <span>{rotulo}</span>
        <b className={t > 0 && b >= a ? 'gana' : ''}>{verB}</b>
      </div>
      <div className={`rpm-barra-pista${t === 0 ? ' vacia' : ''}`}>
        <i style={{ width: `${pa}%`, background: colorNos }} />
        <i style={{ width: `${100 - pa}%`, background: colorRiv }} />
      </div>
    </div>
  );
}

function Figura({ rotulo, nombre, valor, unidad, foto }) {
  return (
    <div className="m-card rpm-figura">
      <div className="rpm-figura-texto">
        <span className="m-rotulo">{rotulo}</span>
        <b>{nombre}</b>
        <div><span className="m-numero">{valor}</span><small>{unidad}</small></div>
      </div>
      <span className="rpm-figura-foto">{foto ? <img src={foto} alt="" /> : <Icono nombre="jugador" size={44} />}</span>
    </div>
  );
}

function Express({ v }) {
  const { analitica: a, top, explicar, momentum } = v;
  const s = a.stats;
  const grupos = [
    ['Juego y remates', [
      ['Posesión', s.propio.totalAcciones, s.rival.totalAcciones, true],
      ['Remates totales', s.propio.remates, s.rival.remates],
      ['Remates al arco', s.propio.goles + s.propio.atajados, s.rival.goles + s.rival.atajados],
      ['Desviados / bloqueados', s.propio.desviados + s.propio.rebatidos, s.rival.desviados + s.rival.rebatidos],
    ]],
    ['La pelota', [
      ['Córners', a.abp.corners.favor, a.abp.corners.contra],
      ['Pérdidas', s.propio.perdidas, s.rival.perdidas],
    ]],
    ['Disciplina', [
      ['Faltas', s.propio.faltas, s.rival.faltas, false, 'var(--aviso)', 'var(--aviso)'],
      ['Amarillas', s.propio.amarillas, s.rival.amarillas, false, '#fbbf24', '#fbbf24'],
      ['Rojas', s.propio.rojas, s.rival.rojas, false, 'var(--alerta)', 'var(--alerta)'],
    ]],
  ];
  return (
    <>
      <section className="m-card rpm-cara">
        <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="versus" size={16} />Cara a cara</span>
          <span className="rpm-leyenda"><i className="nos" />Nosotros <i className="riv" />Rival</span></div>
        <Expl on={explicar}>Verde = nosotros, rojo = el rival. "Posesión" acá es el volumen de acciones cargadas de cada equipo: quién tuvo más la pelota y más intervenciones. Al arco = goles + atajados.</Expl>
        <div className="rpm-grupos">
          {grupos.map(([titulo, filas]) => (
            <div key={titulo} className="rpm-grupo">
              <div className="m-rotulo">{titulo}</div>
              {filas.map(([r, n, rv, pct, cn, cr]) => (
                <Barra key={r} rotulo={r} nos={n} riv={rv} pct={pct} colorNos={cn || 'var(--accent)'} colorRiv={cr || 'var(--alerta)'} />
              ))}
            </div>
          ))}
        </div>
        <div className="rpm-recup"><Icono nombre="escudo" size={15} />Recuperaciones nuestras: <b>{s.propio.rec}</b><small>(sólo se cargan las nuestras)</small></div>
      </section>

      <div className="rpm-momentum">{momentum}</div>

      {(top.mvp || top.goleador || top.asistidor) && (
        <section className="rpm-figuras">
          {top.mvp && <Figura rotulo={top.mvp.diferenciaGol < 0 ? top.mvp.etiqueta : 'Figura (MVP)'} nombre={top.mvp.nombre} valor={Number(top.mvp.impacto).toFixed(1)} unidad="rating" foto={top.mvp.foto_url} />}
          {top.goleador && <Figura rotulo="Goleador" nombre={top.goleador.nombre} valor={top.goleador.goles} unidad={top.goleador.goles === 1 ? 'gol' : 'goles'} foto={top.goleador.foto_url} />}
          {top.asistidor && <Figura rotulo="Asistidor" nombre={top.asistidor.nombre} valor={top.asistidor.asistencias} unidad={top.asistidor.asistencias === 1 ? 'asistencia' : 'asistencias'} foto={top.asistidor.foto_url} />}
        </section>
      )}
    </>
  );
}

// ─────────────────────────── AVANZADA (arriba) ───────────────────────────
function FiltrosAvanzada({ v }) {
  const { filtros, setFiltroPeriodo, setFiltroEstado, setFiltroAsimetria } = v;
  return (
    <section className="m-card rpm-filtros rpm-filtros-av">
      <div className="rpm-filtro">
        <span className="m-rotulo">Tiempo</span>
        <div className="m-seg">
          {[['Todos', 'Completo'], ['PT', '1er tiempo'], ['ST', '2do tiempo']].map(([k, t]) => (
            <button key={k} type="button" aria-pressed={filtros.periodo === k} onClick={() => setFiltroPeriodo(k)}>{t}</button>
          ))}
        </div>
      </div>
      <div className="rpm-filtro">
        <span className="m-rotulo">Estado del partido</span>
        <div className="m-seg">
          {[['Todos', 'Todo'], ['Ganando', 'Ganando'], ['Empatando', 'Empatando'], ['Perdiendo', 'Perdiendo']].map(([k, t]) => (
            <button key={k} type="button" aria-pressed={filtros.estado === k} onClick={() => setFiltroEstado(k)}>{t}</button>
          ))}
        </div>
      </div>
      <label className="rpm-filtro">
        <span className="m-rotulo">Jugadores en cancha</span>
        <select className="m-input" value={filtros.asimetria} onChange={(e) => setFiltroAsimetria(e.target.value)}>
          <option value="Todos">Todas las situaciones</option>
          {['5v5', '5v4', '4v5', '4v3', '3v4'].map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      </label>
      <p className="rpm-filtros-nota">Los filtros cambian todo lo de abajo: números, canchas, tablas y el informe PDF.</p>
    </section>
  );
}

function Indices({ v }) {
  const { analitica: a, explicar } = v;
  const items = [
    ['Calidad de posesión', <>{a.goalRate}%<small> gol · </small>{a.shotRate}%<small> remate</small></>, 'Goles y remates por ataque',
      'De cada 100 ataques nuestros, en cuántos hicimos gol (primer número) y en cuántos rematamos (segundo). Un ataque termina con un remate o cuando perdemos la pelota.', a.goalRate > 5 ? 'ok' : ''],
    ['Dominio territorial', `${a.territoryPct}%`, 'Acciones en campo rival',
      'Qué parte de nuestras acciones fueron en campo rival. Más de 50% = jugamos más cerca del arco de ellos.', a.territoryPct > 50 ? 'ok' : ''],
    ['Índice de caos', a.chaosIndex, a.chaosIndex > 1.5 ? 'Partido roto, de ida y vuelta' : 'Partido ordenado',
      'Pérdidas, duelos y contragolpes por cada ataque. Más de 1,5 = partido de ida y vuelta, "roto"; menos = partido ordenado.', a.chaosIndex > 1.5 ? 'aviso' : 'ok'],
  ];
  return (
    <div className="rpm-indices">
      {items.map(([t, val, sub, ex, tono]) => (
        <div key={t} className="m-card rpm-indice">
          <span className="m-rotulo">{t}</span>
          <span className={`m-numero ${tono}`}>{val}</span>
          <small>{sub}</small>
          <Expl on={explicar}>{ex}</Expl>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────── PARTIDO ───────────────────────────────
function Partido({ v, avanzadaAbajo }) {
  const { vistaActiva, setVistaActiva, cerrarPartido, explicar, cambiarExplicar, abrirInforme, abrirPlaca, abrirFigura, hayFigura, exportarCSV, modalFigura } = v;
  const avanzada = vistaActiva === 'avanzada';
  return (
    <div className="rpm">
      <div className="rpm-barra-sup">
        <button type="button" className="m-btn m-btn-s" onClick={cerrarPartido}><Icono nombre="volver" size={16} />Partidos</button>
        <div className="m-seg rpm-vistas">
          <button type="button" aria-pressed={!avanzada} onClick={() => setVistaActiva('express')}>Express</button>
          <button type="button" aria-pressed={avanzada} onClick={() => setVistaActiva('avanzada')}>Avanzada</button>
        </div>
        <div className="rpm-acciones">
          <button type="button" className="m-btn m-btn-s" aria-pressed={explicar} onClick={cambiarExplicar}><Icono nombre="pregunta" size={16} />{explicar ? 'Ocultar explicaciones' : 'Qué significa cada número'}</button>
          {avanzada && <button type="button" className="m-btn m-btn-s" onClick={exportarCSV}><Icono nombre="video" size={16} />CSV video</button>}
          {!avanzada && hayFigura && <button type="button" className="m-btn m-btn-s" onClick={abrirFigura}><Icono nombre="estrella" size={16} />Placa figura</button>}
          <button type="button" className="m-btn m-btn-s" onClick={abrirPlaca}><Icono nombre="imagen" size={16} />Placa</button>
          <button type="button" className="m-btn m-btn-p" onClick={abrirInforme}><Icono nombre="descargar" size={16} />Informe PDF</button>
        </div>
      </div>

      {avanzada && <FiltrosAvanzada v={v} />}
      <Marcador v={v} avanzada={avanzada} />
      {avanzada ? <><Indices v={v} />{avanzadaAbajo}</> : <Express v={v} />}
      {modalFigura}
    </div>
  );
}

export default function ResumenModerno({ v, avanzadaAbajo }) {
  if (!v.partido) return <Lista v={v} />;
  if (!v.analitica) return <div className="m-card mb-vacio">Este partido todavía no tiene acciones cargadas.</div>;
  return <Partido v={v} avanzadaAbajo={avanzadaAbajo} />;
}
