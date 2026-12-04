import React, { useState } from 'react';
import { Icono } from '../../iconos';

/* RESUMEN POR JUGADOR · interfaz moderna (en prueba: sólo superusuario)
 *
 * Sólo la vista: el directorio del plantel y la parte de arriba del perfil
 * (filtros, la tarjeta del jugador y las solapas). Los datos y el contenido
 * de cada solapa siguen en pages/JugadorPerfil.jsx, que se dibuja abajo con
 * la forma nueva de las tarjetas. El kiosco no pasa por acá. */

const esArq = (j) => String(j.posicion || '').toLowerCase().includes('arquero');
const iniciales = (j) => `${(j.apellido || '').charAt(0)}${(j.nombre || '').charAt(0)}`.toUpperCase() || '?';

function Foto({ j, grande }) {
  const [rota, setRota] = useState(false);
  return (
    <span className={`jpm-foto${grande ? ' grande' : ''}${esArq(j) ? ' arq' : ''}`}>
      {j.foto && !rota ? <img src={j.foto} alt="" onError={() => setRota(true)} /> : iniciales(j)}
    </span>
  );
}

function Tarjeta({ j, onAbrir }) {
  return (
    <button type="button" className="m-card m-card-tocable jpm-tarjeta" onClick={() => onAbrir(j.id)}>
      <span className="jpm-dorsal" aria-hidden>{j.dorsal}</span>
      <Foto j={j} />
      <span className="jpm-tarjeta-txt">
        <b>{j.apellido || '-'}</b>
        <small>{j.nombre || ''}</small>
        <span className="jpm-chips">
          <span className="pl-tag">{j.posicion || 'Sin posición'}</span>
          {j.dorsal != null && <span className="pl-tag">#{j.dorsal}</span>}
          {j.categoria && <span className="pl-tag">{j.categoria}</span>}
        </span>
      </span>
    </button>
  );
}

export function DirectorioModerno({ v }) {
  const { jugadoresGrid, categoriasUnicas, filtroCategoriaGrid, setFiltroCategoriaGrid, abrirJugador } = v;
  const [busca, setBusca] = useState('');
  const q = busca.trim().toLowerCase();
  const lista = q ? jugadoresGrid.filter((j) => `${j.apellido || ''} ${j.nombre || ''} ${j.dorsal ?? ''}`.toLowerCase().includes(q)) : jugadoresGrid;
  const arqueros = lista.filter(esArq);
  const campo = lista.filter((j) => !esArq(j));
  return (
    <div className="rpm">
      <div className="rpm-cab">
        <div>
          <div className="m-rotulo">Análisis</div>
          <h1 className="m-titulo m-titulo-punto rpm-h1">Resumen por jugador</h1>
          <p className="rpm-sub">Elegí un jugador para ver todo lo que hizo.</p>
        </div>
      </div>
      <section className="m-card rpm-filtros">
        <label className="rpm-filtro rpm-filtro-ancho">
          <span className="m-rotulo">Buscar</span>
          <span className="m-buscar jpm-buscar"><Icono nombre="buscar" size={16} /><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Apellido, nombre o dorsal" /></span>
        </label>
        <div className="rpm-filtro rpm-filtro-ancho">
          <span className="m-rotulo">Categoría</span>
          <div className="bt-chips">
            {['Todas', ...categoriasUnicas].map((c) => (
              <button key={c} type="button" className="mc-chip" aria-pressed={filtroCategoriaGrid === c} onClick={() => setFiltroCategoriaGrid(c)}>{c}</button>
            ))}
          </div>
        </div>
      </section>
      {[['Arqueros', arqueros], ['Jugadores de campo', campo]].map(([t, l]) => l.length > 0 && (
        <section key={t} className="jpm-grupo">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre={t === 'Arqueros' ? 'arco' : 'camiseta'} size={16} />{t}</span><span className="mb-mut">{l.length}</span></div>
          <div className="jpm-grilla">{l.map((j) => <Tarjeta key={j.id} j={j} onAbrir={abrirJugador} />)}</div>
        </section>
      ))}
      {lista.length === 0 && <div className="m-card mb-vacio">No hay jugadores con esa búsqueda.</div>}
    </div>
  );
}

export default function JugadorModerno({ v, abajo }) {
  const {
    jugador: j, perfil, volver, torneoFiltro, setTorneoFiltro, torneosDisponibles, partidoFiltro, setPartidoFiltro, partidosDelTorneo,
    tabActiva, setTabActiva, explicar, cambiarExplicar, abrirPlaca, abrirInforme,
  } = v;
  const hay = perfil && !perfil.vacio;
  const arq = perfil?.esArqueroFijo;
  const rating = perfil && perfil.impacto !== '-' && perfil.impacto != null ? Number(perfil.impacto) : null;
  const pm = perfil?.plusMinus || 0;
  return (
    <div className="rpm">
      <div className="rpm-barra-sup">
        <button type="button" className="m-btn m-btn-s" onClick={volver}><Icono nombre="volver" size={16} />Plantel</button>
        <select className="m-input jpm-sel" value={torneoFiltro} onChange={(e) => setTorneoFiltro(e.target.value)} aria-label="Torneo">
          <option value="Todos">Todos los torneos</option>
          {torneosDisponibles.map((t) => <option key={t.id} value={t.id}>{t.nombre || 'Torneo'}</option>)}
        </select>
        <select className="m-input jpm-sel" value={partidoFiltro} onChange={(e) => setPartidoFiltro(e.target.value)} aria-label="Partido">
          <option value="Todos">Toda la temporada</option>
          {partidosDelTorneo.map((p) => <option key={p.id} value={p.id}>vs {p.rival} · {p.fecha}</option>)}
        </select>
        {hay && (
          <div className="rpm-acciones">
            <button type="button" className="m-btn m-btn-s" aria-pressed={explicar} onClick={cambiarExplicar}><Icono nombre="pregunta" size={16} />{explicar ? 'Ocultar explicaciones' : 'Qué significa cada número'}</button>
            <button type="button" className="m-btn m-btn-s" onClick={() => abrirPlaca('story')}><Icono nombre="celular" size={16} />Historia</button>
            <button type="button" className="m-btn m-btn-s" onClick={() => abrirPlaca('feed')}><Icono nombre="imagen" size={16} />Placa</button>
            <button type="button" className="m-btn m-btn-p" onClick={abrirInforme}><Icono nombre="descargar" size={16} />Informe PDF</button>
          </div>
        )}
      </div>

      <section className={`m-hero jpm-hero${arq ? ' arq' : ''}`}>
        <span className="jpm-hero-dorsal" aria-hidden>{j.dorsal}</span>
        <div className="jpm-hero-id">
          <Foto j={j} grande />
          <div>
            <div className="jpm-hero-nombre"><b>{j.apellido}</b>{perfil?.rol && <span className="jpm-rol">{perfil.rol}</span>}</div>
            <div className="m-hero-datos">
              <span>{j.nombre}</span>
              {j.dorsal != null && <span>#{j.dorsal}</span>}
              {j.posicion && <span>{j.posicion}</span>}
              {j.categoria && <span>{j.categoria}</span>}
            </div>
          </div>
        </div>
        {hay && (
          <div className="jpm-numeros">
            <div><span className="m-numero">{perfil.partidosJugados}</span><small>Partidos</small></div>
            <div><span className="m-numero">{perfil.minutos}'</span><small>Minutos</small></div>
            <div><span className={`m-numero ${rating == null ? '' : rating >= 6.5 ? 'ok' : rating < 5.5 ? 'mal' : ''}`}>{rating == null ? '-' : rating.toFixed(1)}</span><small>Rating</small></div>
            <div><span className={`m-numero ${pm > 0 ? 'ok' : pm < 0 ? 'mal' : ''}`}>{pm > 0 ? `+${pm}` : pm}</span><small>+/- en cancha</small></div>
          </div>
        )}
        {hay && explicar && (
          <p className="jpm-hero-expl">Rating: nota de 1 a 10 por partido (6 = normal), promediada. +/-: goles a favor menos en contra mientras él estuvo en cancha.</p>
        )}
      </section>

      {!hay ? <div className="m-card mb-vacio">Sin datos registrados para este filtro.</div> : (
        <>
          <div className="m-seg jpm-solapas">
            {[['estadisticas', arq ? 'Rendimiento' : 'Estadísticas', arq ? 'arco' : 'pelota'], ['mapas', 'Mapa', 'mapa'], ['quinteto', 'Quinteto', 'usuarios']].map(([id, t, ico]) => (
              <button key={id} type="button" aria-pressed={tabActiva === id} onClick={() => setTabActiva(id)}><Icono nombre={ico} size={16} />{t}</button>
            ))}
          </div>
          {abajo}
        </>
      )}
    </div>
  );
}
