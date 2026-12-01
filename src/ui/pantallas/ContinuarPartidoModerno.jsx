import React from 'react';
import { Icono } from '../../iconos';
import { EscudoClub } from '../ShellModerno';

/* CONTINUAR PARTIDO · interfaz moderna
 * Sólo la vista: la búsqueda (partidos no finalizados con eventos ya
 * cargados), los filtros y el reanudar siguen en pages/ContinuarPartido.jsx. */

const fechaCorta = (f) => {
  if (!f) return 'Sin fecha';
  const [y, m, d] = String(f).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
};

export default function ContinuarPartidoModerno({ v }) {
  const { cargando, partidos, partidosFiltrados, categoriasUnicas, competicionesUnicas, filtroCategoria, setFiltroCategoria,
    filtroCompeticion, setFiltroCompeticion, reanudarPartido, irA } = v;
  const miClub = localStorage.getItem('mi_club') || '';
  const escudo = localStorage.getItem('escudo_url') || '';

  return (
    <div className="cp">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Operaciones · Tracking</div>
          <h1 className="m-titulo m-titulo-punto">Continuar partido</h1>
        </div>
      </div>

      {partidos.length > 0 && (
        <div className="rv-filtros">
          {categoriasUnicas.length > 1 && (
            <div className="m-seg rv-cats" role="group" aria-label="Categoría">
              {['TODOS', ...categoriasUnicas].map((c) => (
                <button key={c} type="button" aria-pressed={filtroCategoria === c} onClick={() => setFiltroCategoria(c)}>{c === 'TODOS' ? 'Todas' : c}</button>
              ))}
            </div>
          )}
          {competicionesUnicas.length > 1 && (
            <select className="m-input cp-select" value={filtroCompeticion} onChange={(e) => setFiltroCompeticion(e.target.value)} aria-label="Competición">
              <option value="TODAS">Todas las competiciones</option>
              {competicionesUnicas.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
      )}

      {cargando ? <div className="mb-vacio"><Icono nombre="cargando" size={18} />Buscando partidos en curso…</div>
        : partidosFiltrados.length === 0 ? (
          <div className="m-card cp-vacio">
            <span className="mb-fila-ico"><Icono nombre="pelota" size={22} /></span>
            <div>
              <strong>No hay partidos en curso.</strong>
              <p>Acá aparecen los partidos que empezaste a cargar y todavía no finalizaste.</p>
            </div>
            <button type="button" className="m-btn m-btn-p" onClick={() => irA('/nuevo-partido')}><Icono nombre="nuevoPartido" size={16} />Nuevo partido</button>
          </div>
        ) : (
          <>
            <div className="mb-rotulo" style={{ marginBottom: 10 }}><Icono nombre="reproducir" size={15} />En juego · {partidosFiltrados.length}</div>
            <div className="cp-lista">
              {partidosFiltrados.map((p) => {
                const eventos = p.eventos?.length || 0;
                return (
                  <article key={p.id} className="m-card cp-partido">
                    <div className="cp-arriba">
                      <span className="mb-pastilla ok"><span className="m-vivo" />En curso</span>
                      <span className="m-rotulo">{[p.competicion, p.jornada, p.categoria].filter(Boolean).join(' · ')}</span>
                    </div>
                    <div className="cp-cruce">
                      <div><EscudoClub url={escudo} nombre={miClub} chico /><span>{miClub}</span></div>
                      <span className="m-hero-vs">vs</span>
                      <div><EscudoClub url={p.escudo_rival} nombre={p.rival || '?'} chico neutro /><span>{p.rival || 'Rival desconocido'}</span></div>
                    </div>
                    <div className="m-hero-datos cp-datos">
                      <span><Icono nombre="calendario" size={14} />{fechaCorta(p.fecha)}{p.horario ? ` · ${p.horario} h` : ''}</span>
                      {p.lugar && <span><Icono nombre="ubicacion" size={14} />{p.lugar}</span>}
                      {p.condicion && <span><Icono nombre="inicio" size={14} />{p.condicion}</span>}
                      <span><Icono nombre="lista" size={14} />{eventos} evento{eventos === 1 ? '' : 's'} cargado{eventos === 1 ? '' : 's'}</span>
                    </div>
                    <button type="button" className="m-btn m-btn-p cp-continuar" onClick={() => reanudarPartido(p)}><Icono nombre="reproducir" size={16} />Continuar la carga</button>
                  </article>
                );
              })}
            </div>
          </>
        )}
    </div>
  );
}
