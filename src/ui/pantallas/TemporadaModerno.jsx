import React from 'react';
import { Icono } from '../../iconos';
import Expl from '../../components/analisis/Expl';

/* RESUMEN TEMPORADA · interfaz moderna (en prueba: sólo superusuario)
 *
 * Sólo la vista de arriba: encabezado, filtros, el balance de la temporada
 * y los seis índices. Los datos, los filtros y el resto de la pantalla
 * (forma, momentum, ADN, eficiencias, tops, quintetos, historial y mapeo)
 * siguen en pages/Temporada.jsx, que se dibuja abajo con la forma nueva. */

const LETRA = { V: ['G', 'oc-g', 'Ganado'], E: ['E', 'oc-e', 'Empatado'], D: ['P', 'oc-p', 'Perdido'] };
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

function Filtros({ v }) {
  const {
    catKiosco, categoriasUnicas, filtroCategoria, setFiltroCategoria, competicionesUnicas, filtroCompeticion, setFiltroCompeticion,
    filtroCondicion, setFiltroCondicion, filtroResultado, setFiltroResultado, rivalesUnicos, filtroRival, setFiltroRival,
    filtroRacha, setFiltroRacha,
  } = v;
  return (
    <section className="m-card rpm-filtros">
      {!catKiosco && (
        <div className="rpm-filtro rpm-filtro-ancho">
          <span className="m-rotulo">Categoría</span>
          <div className="bt-chips">
            {['Todas', ...categoriasUnicas].map((c) => (
              <button key={c} type="button" className="mc-chip" aria-pressed={filtroCategoria === c} onClick={() => setFiltroCategoria(c)}>{c}</button>
            ))}
          </div>
        </div>
      )}
      <label className="rpm-filtro">
        <span className="m-rotulo">Competición</span>
        <select className="m-input" value={filtroCompeticion} onChange={(e) => setFiltroCompeticion(e.target.value)}>
          <option value="Todas">Todas</option>
          {competicionesUnicas.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <label className="rpm-filtro">
        <span className="m-rotulo">Rival</span>
        <select className="m-input" value={filtroRival} onChange={(e) => setFiltroRival(e.target.value)}>
          <option value="Todos">Todos los rivales</option>
          {rivalesUnicos.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </label>
      <div className="rpm-filtro">
        <span className="m-rotulo">Condición</span>
        <div className="m-seg">
          {[['Todas', 'Todas'], ['Local', 'Local'], ['Visitante', 'Visitante'], ['Neutral', 'Neutral']].map(([k, t]) => (
            <button key={k} type="button" aria-pressed={filtroCondicion === k} onClick={() => setFiltroCondicion(k)}>{t}</button>
          ))}
        </div>
      </div>
      <div className="rpm-filtro">
        <span className="m-rotulo">Resultado</span>
        <div className="m-seg">
          {[['Todos', 'Todos'], ['Victoria', 'Ganados'], ['Empate', 'Empatados'], ['Derrota', 'Perdidos']].map(([k, t]) => (
            <button key={k} type="button" aria-pressed={filtroResultado === k} onClick={() => setFiltroResultado(k)}>{t}</button>
          ))}
        </div>
      </div>
      <div className="rpm-filtro">
        <span className="m-rotulo">Tramo</span>
        <div className="m-seg">
          {[['Todos', 'Toda la temporada'], ['ultimos10', 'Últimos 10'], ['ultimos5', 'Últimos 5']].map(([k, t]) => (
            <button key={k} type="button" aria-pressed={filtroRacha === k} onClick={() => setFiltroRacha(k)}>{t}</button>
          ))}
        </div>
      </div>
      <p className="rpm-filtros-nota">Los filtros cambian todo lo de abajo: números, gráficos, tablas, la placa y el informe PDF.</p>
    </section>
  );
}

function Balance({ v }) {
  const { analitica: a, explicar } = v;
  const s = a.statsEquipo;
  const pj = s.victorias + s.empates + s.derrotas;
  const puntos = s.victorias * 3 + s.empates;
  const dif = s.golesFavor - s.golesContra;
  const ultimos = a.historialPartidos.slice(-10);
  return (
    <section className="m-hero tpm-hero">
      <div className="m-hero-arriba">
        <div className="m-hero-datos">
          <span>{pj} {pj === 1 ? 'partido' : 'partidos'}</span>
          {a.partidosSinCaptura > 0 && <span>{pj - a.partidosSinCaptura} con datos cargados</span>}
        </div>
      </div>
      <div className="tpm-balance">
        <div className="tpm-ved">
          <div><span className="m-numero ok">{s.victorias}</span><small>Ganados</small></div>
          <div><span className="m-numero">{s.empates}</span><small>Empatados</small></div>
          <div><span className="m-numero mal">{s.derrotas}</span><small>Perdidos</small></div>
        </div>
        <div className="tpm-cifras">
          <div><span className="m-numero">{pct(puntos, pj * 3)}%</span><small>De los puntos ({puntos} de {pj * 3})</small></div>
          <div><span className="m-numero">{s.golesFavor}<i>-</i>{s.golesContra}</span><small>Goles a favor y en contra</small></div>
          <div><span className={`m-numero ${dif > 0 ? 'ok' : dif < 0 ? 'mal' : ''}`}>{dif > 0 ? '+' : ''}{dif}</span><small>Diferencia de gol</small></div>
        </div>
      </div>
      {ultimos.length > 0 && (
        <div className="tpm-forma">
          <span className="m-rotulo">Últimos {ultimos.length}</span>
          <div className="tn-forma-lista">
            {ultimos.map((h) => {
              const [l, c, t] = LETRA[h.resultado] || LETRA.E;
              return <span key={h.id} className={`tn-res ${c}`} title={`${t} ${h.golesPropio}-${h.golesRival} vs ${h.rival}`}>{l}</span>;
            })}
          </div>
          <small>← más viejo · más reciente →</small>
        </div>
      )}
      <Expl on={explicar}>Puntos: cada partido ganado vale 3 y cada empate 1. El porcentaje dice qué parte de los puntos en juego sacamos. Los cuadritos son los últimos partidos, del más viejo (izquierda) al último (derecha).</Expl>
    </section>
  );
}

function Indices({ v }) {
  const { analitica: a, explicar } = v;
  const s = a.statsEquipo; const ad = a.statsAdicionales;
  const xgDif = Number((s.xgTotal - s.xgRival).toFixed(2));
  const efect = pct(a.golesPropiosTotales, a.rematesPropiosTotales);
  const duelos = pct(s.duelosDefGanados, s.duelosDefTotales);
  const items = [
    ['xG diferencia', `${xgDif > 0 ? '+' : ''}${xgDif}`, `${s.xgTotal.toFixed(1)} a favor · ${s.xgRival.toFixed(1)} en contra`, xgDif > 0 ? 'ok' : 'mal',
      'Goles esperados a favor menos en contra: cuánto peligro creamos comparado con el que nos generaron, más allá de los goles que entraron. Positivo = dominamos las chances.'],
    ['Dominio territorial', `${a.territoryPct}%`, 'Acciones en campo rival', a.territoryPct > 50 ? 'ok' : '',
      'Qué parte de nuestras acciones fueron en campo rival. Más de 50% = jugamos más cerca del arco de ellos.'],
    ['Efectividad en remates', `${efect}%`, `${a.golesPropiosTotales} goles en ${a.rematesPropiosTotales} remates`, efect >= 15 ? 'ok' : '',
      'De cada 100 remates nuestros, cuántos fueron gol. Arriba de 15% es muy bueno.'],
    ['Balance de presión', `${ad.recuperacionesAltas} / ${ad.perdidasPeligrosas}`, 'Robos altos / pérdidas peligrosas', ad.recuperacionesAltas >= ad.perdidasPeligrosas ? 'ok' : 'mal',
      'Robos en campo rival contra pelotas perdidas cerca de nuestro arco. Si el primero es más grande, presionar arriba nos rinde.'],
    ['Duelos defensivos', `${duelos}%`, `${s.duelosDefGanados} ganados de ${s.duelosDefTotales}`, duelos > 50 ? 'ok' : 'mal',
      'De cada 100 mano a mano defendiendo, cuántos ganamos.'],
  ];
  return (
    <div className="tpm-indices">
      {items.map(([t, val, sub, tono, ex]) => (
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

export default function TemporadaModerno({ v, abajo }) {
  const { analitica, explicar, cambiarExplicar, abrirPlaca, hayPlaca, abrirInforme, subtitulo } = v;
  return (
    <div className="rpm">
      <div className="rpm-cab">
        <div>
          <div className="m-rotulo">Análisis</div>
          <h1 className="m-titulo m-titulo-punto rpm-h1">Resumen temporada</h1>
          <p className="rpm-sub">{subtitulo}</p>
        </div>
        <div className="rpm-acciones">
          <button type="button" className="m-btn m-btn-s" aria-pressed={explicar} onClick={cambiarExplicar}><Icono nombre="pregunta" size={16} />{explicar ? 'Ocultar explicaciones' : 'Qué significa cada número'}</button>
          <button type="button" className="m-btn m-btn-s" onClick={abrirPlaca} disabled={!hayPlaca}><Icono nombre="imagen" size={16} />Placa</button>
          <button type="button" className="m-btn m-btn-p" onClick={abrirInforme} disabled={!analitica}><Icono nombre="descargar" size={16} />Informe PDF</button>
        </div>
      </div>
      <Filtros v={v} />
      {!analitica ? <div className="m-card mb-vacio">No hay partidos que coincidan con esos filtros.</div> : (
        <>
          <Balance v={v} />
          <Indices v={v} />
          {abajo}
        </>
      )}
    </div>
  );
}
