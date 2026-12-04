import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { MARCA } from '../../ui/Marca';
import { getColorAccion } from '../../utils/helpers';
import { ACCIONES_MAPA, porcentaje, lecturaTemporada, coincideAccion } from './informeDatos';
import { VERDE, ROJO, Cancha, Puntos, Seccion, Dato, Comparar, CanchaAccion } from './informePiezas';
import './informe.css';

/* INFORME DE LA TEMPORADA (PDF)
 *
 * Todo lo del Resumen temporada, explicado para que lo entienda cualquiera:
 * el balance, partido por partido, cómo atacamos y defendimos, de dónde
 * salieron los goles, los jugadores, los quintetos y una cancha por acción.
 * Igual que el informe del partido: hojas A4 claras, "Guardar como PDF"
 * desde el diálogo de impresión. Respeta los filtros elegidos en pantalla. */

const RES = { V: ['G', 'Ganado', VERDE], E: ['E', 'Empatado', '#64748b'], D: ['P', 'Perdido', ROJO] };
const num = (v) => Number(v) || 0;
const nombreJ = (j) => `${j.dorsal != null ? `${j.dorsal} · ` : ''}${(j.apellido || j.nombre || '').toUpperCase()}`;
const fecha = (f) => { if (!f) return '—'; const [a, m, d] = String(f).slice(0, 10).split('-'); return d ? `${d}/${m}/${a.slice(2)}` : f; };

function Top({ titulo, lista, campo, unidad, formato = (v) => v }) {
  const filas = lista.filter((j) => num(j[campo]) > 0).slice(0, 5);
  return (
    <div>
      <h3>{titulo}</h3>
      {filas.length ? (
        <ol className="inf-lista inf-top">{filas.map((j) => <li key={j.id}><span>{nombreJ(j)}</span><b>{formato(j[campo])} {typeof unidad === 'function' ? unidad(num(j[campo])) : unidad}</b></li>)}</ol>
      ) : <p className="inf-vacio">Sin datos.</p>}
    </div>
  );
}

function Quintetos({ titulo, lista, jugadores }) {
  if (!lista.length) return null;
  const ape = (id) => { const j = jugadores.find((x) => String(x.id) === String(id)); return j ? (j.apellido || j.nombre || '').toUpperCase() : '?'; };
  return (
    <>
      <h3>{titulo}</h3>
      <table className="inf-tabla inf-chica">
        <thead><tr><th>Rating</th><th>Quinteto</th><th>Goles F-C</th><th>Remates F-C</th><th>Rec-Perd</th><th>Faltas R-C</th><th>Tarj. A/R</th></tr></thead>
        <tbody>{lista.map((q) => (
          <tr key={q.ids.join('-')}>
            <td className={`inf-num ${q.balanceRating >= 6 ? 'mas' : ''}`}>{q.balanceRating.toFixed(1)}</td>
            <td className="inf-izq">{q.ids.map(ape).join(' · ')}</td>
            <td>{num(q.golesFavor)} - {num(q.golesContra)}</td><td>{num(q.rematesFavor)} - {num(q.rematesContra)}</td>
            <td>{num(q.recuperaciones)} - {num(q.perdidas)}</td><td>{num(q.faltasRecibidas)} - {num(q.faltasCometidas)}</td><td>{num(q.amarillas)}/{num(q.rojas)}</td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}

export default function InformeTemporada({ datos, onCerrar }) {
  const { a, partidos, jugadores, mejoresQuintetos, peoresQuintetos, rachas, club, filtros } = datos;
  const s = a.statsEquipo; const ad = a.statsAdicionales;
  const pj = num(s.victorias) + num(s.empates) + num(s.derrotas);
  const pts = num(s.victorias) * 3 + num(s.empates);
  const nombreClub = club?.nombre || 'Nuestro equipo';
  const lectura = useMemo(() => lecturaTemporada(a, rachas), [a, rachas]);
  const ev = useMemo(() => a.evFiltrados || [], [a.evFiltrados]);
  const propios = ev.filter((e) => e.equipo === 'Propio');
  const rivales = ev.filter((e) => e.equipo !== 'Propio');
  const conCaptura = pj - num(a.partidosSinCaptura);
  const porId = useMemo(() => new Map(partidos.map((p) => [p.id, p])), [partidos]);
  const filtrosActivos = [
    filtros.categoria !== 'Todas' && `Categoría ${filtros.categoria}`,
    filtros.competicion !== 'Todas' && filtros.competicion,
    filtros.condicion !== 'Todas' && `Sólo de ${filtros.condicion.toLowerCase()}`,
    filtros.resultado !== 'Todos' && `Sólo ${({ Victoria: 'victorias', Empate: 'empates', Derrota: 'derrotas' })[filtros.resultado]}`,
    filtros.rival !== 'Todos' && `Sólo contra ${filtros.rival}`,
    filtros.tramo !== 'Todos' && (filtros.tramo === 'ultimos5' ? 'Últimos 5 partidos' : 'Últimos 10 partidos'),
  ].filter(Boolean);
  const archivo = `Informe temporada ${nombreClub} ${filtrosActivos.join(' ')}`.trim().replace(/[\\/:*?"<>|]/g, '-');
  const origen = (lista) => [...lista].sort((x, y) => y.value - x.value);
  const golesTot = (lista) => lista.reduce((t, x) => t + x.value, 0);
  const dr = a.desgloseRemates;

  const descargar = () => {
    const antes = document.title;
    document.title = archivo;
    document.body.classList.add('inf-imprimiendo');
    const volver = () => { document.title = antes; document.body.classList.remove('inf-imprimiendo'); window.removeEventListener('afterprint', volver); };
    window.addEventListener('afterprint', volver);
    setTimeout(() => window.print(), 50);
  };

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', esc);
    document.body.classList.add('inf-abierto');
    return () => { window.removeEventListener('keydown', esc); document.body.classList.remove('inf-abierto'); };
  }, [onCerrar]);

  const orden = ['lectura', 'indices', 'partidos', 'goles', 'ataque', 'defensa', 'jugadores', 'quintetos', 'mapa', 'glosario'];
  const N = (k) => orden.indexOf(k) + 1;

  return createPortal(
    <div className="inf-capa" id="informe-pdf">
      <div className="inf-barra">
        <div><b>Informe de la temporada</b><span>Vista previa · así queda el PDF</span></div>
        <button type="button" className="inf-btn" onClick={onCerrar}>Cerrar</button>
        <button type="button" className="inf-btn inf-btn-p" onClick={descargar}>Descargar PDF</button>
      </div>
      <p className="inf-ayuda-barra">Al tocar <b>Descargar PDF</b> se abre la ventana de impresión: elegí <b>"Guardar como PDF"</b> como impresora.</p>

      <article className="inf-doc">
        {/* ── PORTADA ── */}
        <header className="inf-portada">
          <div className="inf-marca">
            <img src={MARCA.icono} alt="" />
            <span style={{ fontFamily: MARCA.fuente, color: MARCA.oscuroSobreClaro }}>VIRTUAL<span style={{ color: MARCA.verde }}>.CLUB</span></span>
            <small>Informe de la temporada</small>
          </div>
          <div className="inf-temp-club">
            {club?.escudo ? <img src={club.escudo} alt="" /> : <span className="inf-escudo">{nombreClub.slice(0, 2)}</span>}
            <div><b>{nombreClub}</b><span>{filtrosActivos.length ? filtrosActivos.join(' · ') : 'Todas las categorías y competencias'}</span></div>
          </div>
          <div className="inf-temp-balance">
            <div><b style={{ color: VERDE }}>{num(s.victorias)}</b><small>Ganados</small></div>
            <div><b style={{ color: '#64748b' }}>{num(s.empates)}</b><small>Empatados</small></div>
            <div><b style={{ color: ROJO }}>{num(s.derrotas)}</b><small>Perdidos</small></div>
            <div><b>{porcentaje(pts, pj * 3)}</b><small>{pts} de {pj * 3} puntos</small></div>
            <div><b>{num(s.golesFavor)}-{num(s.golesContra)}</b><small>Goles a favor y en contra</small></div>
          </div>
          {a.partidosSinCaptura > 0 && <p className="inf-aviso">{a.partidosSinCaptura} de los {pj} partidos no tienen acciones cargadas: cuentan para el resultado y los goles, pero no para remates, xG, duelos, quintetos ni mapas (que salen de {conCaptura} {conCaptura === 1 ? 'partido' : 'partidos'}).</p>}
        </header>

        {/* ── LECTURA RÁPIDA ── */}
        <Seccion n={N('lectura')} titulo="La temporada en pocas palabras" que="Lo más importante, para leer en un minuto.">
          <ul className="inf-claves">{lectura.puntos.map((p) => <li key={p}>{p}</li>)}</ul>
          <h3>Cómo leer este informe</h3>
          <ul className="inf-como">
            <li><b style={{ color: VERDE }}>Verde</b> = nosotros o algo bueno. <b style={{ color: ROJO }}>Rojo</b> = el rival o algo a mejorar.</li>
            <li>Cada sección dice arriba qué mide. Al final hay un glosario con todos los términos.</li>
            <li>En las canchas, <b>nosotros atacamos hacia la derecha</b>. Z1 a Z4 son las franjas desde nuestro arco (Z1 salida, Z4 finalización).</li>
          </ul>
        </Seccion>

        {/* ── ÍNDICES ── */}
        <Seccion n={N('indices')} titulo="Los números de la temporada" que="Los índices generales del equipo, con qué quiere decir cada uno.">
          <div className="inf-datos">
            <Dato rotulo="xG diferencia" valor={`${s.xgTotal - s.xgRival > 0 ? '+' : ''}${(s.xgTotal - s.xgRival).toFixed(2)}`} tono={s.xgTotal >= s.xgRival ? 'ok' : 'mal'}
              expl={`Goles esperados: ${s.xgTotal.toFixed(1)} a favor y ${s.xgRival.toFixed(1)} en contra. Positivo = creamos más peligro del que nos crearon.`} />
            <Dato rotulo="Dominio territorial" valor={`${a.territoryPct}%`} tono={a.territoryPct > 50 ? 'ok' : ''} expl="Parte de nuestras acciones en campo rival. Más de 50% = jugamos más cerca de su arco." />
            <Dato rotulo="Efectividad en remates" valor={porcentaje(a.golesPropiosTotales, a.rematesPropiosTotales)} expl={`${a.golesPropiosTotales} goles en ${a.rematesPropiosTotales} remates. Arriba de 15% es muy bueno.`} />
            <Dato rotulo="Balance de presión" valor={`${ad.recuperacionesAltas} / ${ad.perdidasPeligrosas}`} tono={ad.recuperacionesAltas >= ad.perdidasPeligrosas ? 'ok' : 'mal'} expl="Robos en campo rival contra pérdidas cerca de nuestro arco." />
            <Dato rotulo="Duelos defensivos" valor={porcentaje(s.duelosDefGanados, s.duelosDefTotales)} expl={`${s.duelosDefGanados} ganados de ${s.duelosDefTotales} mano a mano defendiendo.`} />
            <Dato rotulo="Goles por partido" valor={`${(num(s.golesFavor) / Math.max(1, pj)).toFixed(1)} - ${(num(s.golesContra) / Math.max(1, pj)).toFixed(1)}`} expl="Promedio de goles a favor y en contra." />
          </div>
          {rachas && (
            <div className="inf-dos">
              <div><h3>Rachas</h3><ul className="inf-lista">
                <li><span>Más partidos seguidos ganando</span><b>{rachas.mejorGanando}</b></li>
                <li><span>Más partidos seguidos sin perder</span><b>{rachas.mejorInvicto}</b></li>
                <li><span>Más partidos seguidos sin ganar</span><b>{rachas.peorSinGanar}</b></li>
                <li><span>Más partidos seguidos perdiendo</span><b>{rachas.peorPerdiendo}</b></li>
              </ul></div>
              <div><h3>Goles por tiempo</h3><ul className="inf-lista">
                <li><span>Primer tiempo</span><b>{num(s.golesFavorPT)} a favor · {num(s.golesContraPT)} en contra</b></li>
                <li><span>Segundo tiempo</span><b>{num(s.golesFavorST)} a favor · {num(s.golesContraST)} en contra</b></li>
              </ul><p className="inf-expl">Sale de los goles cargados como acción, así que sólo cuenta los partidos con datos.</p></div>
            </div>
          )}
        </Seccion>

        {/* ── PARTIDO POR PARTIDO ── */}
        <Seccion n={N('partidos')} titulo="Partido por partido" que={`Los ${pj} partidos del filtro, del más viejo al más reciente. xG = peligro que creamos en ese partido.`}>
          <div className="inf-temp-forma">{a.historialPartidos.map((h) => { const [l, t, c] = RES[h.resultado] || RES.E; return <span key={h.id} title={t} style={{ background: c }}>{l}</span>; })}</div>
          <table className="inf-tabla inf-chica">
            <thead><tr><th>Fecha</th><th>Rival</th><th>Competición</th><th>Cond.</th><th>Resultado</th><th></th><th>xG</th><th>Datos</th></tr></thead>
            <tbody>{a.historialPartidos.map((h) => {
              const p = porId.get(h.id) || {}; const [l, , c] = RES[h.resultado] || RES.E;
              return (
                <tr key={h.id}>
                  <td>{fecha(h.fechaCorta)}</td><td className="inf-izq">{h.rival}</td><td className="inf-izq">{h.competicion || '—'}</td><td>{p.condicion || '—'}</td>
                  <td className="inf-num">{h.golesPropio} - {h.golesRival}</td>
                  <td><span className="inf-chip" style={{ background: c }}>{l}</span></td>
                  <td>{h.capturado ? Number(h.xg || 0).toFixed(2) : '—'}</td><td>{h.capturado ? 'Sí' : 'Sólo resultado'}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </Seccion>

        {/* ── GOLES ── */}
        <Seccion n={N('goles')} titulo="De dónde salieron los goles" que="El tipo de jugada de cada gol, nuestro y del rival, según lo que se cargó en cada gol.">
          <div className="inf-dos">
            {[['Nuestros goles', a.dataOrigenGol], ['Goles del rival', a.dataOrigenGolRival]].map(([t, lista]) => (
              <div key={t}><h3>{t} · {golesTot(lista)}</h3>
                {lista.length ? <ul className="inf-lista">{origen(lista).map((x) => <li key={x.name}><span>{x.name}</span><b>{x.value} ({porcentaje(x.value, golesTot(lista))})</b></li>)}</ul> : <p className="inf-vacio">Sin goles cargados.</p>}
              </div>
            ))}
          </div>
          <p className="inf-expl">"No especificado" = goles cargados sin decir de qué jugada salieron.</p>
        </Seccion>

        {/* ── ATAQUE ── */}
        <Seccion n={N('ataque')} titulo="Cómo atacamos" que="Qué pasó con nuestros remates y los del rival, desde dónde rematamos y la pelota parada.">
          <Comparar filas={[
            ['Remates', dr.propio.goles + dr.propio.atajados + dr.propio.desviados + dr.propio.rebatidos, dr.rival.goles + dr.rival.atajados + dr.rival.desviados + dr.rival.rebatidos, 'Todos los tiros cargados.'],
            ['Goles', dr.propio.goles, dr.rival.goles, 'Remates que terminaron en gol (de los partidos con datos).'],
            ['Atajados', dr.propio.atajados, dr.rival.atajados, 'Tiros al arco que sacó el arquero.'],
            ['Desviados', dr.propio.desviados, dr.rival.desviados, 'Tiros que se fueron afuera.'],
            ['Rebatidos', dr.propio.rebatidos, dr.rival.rebatidos, 'Tiros que pegaron en un defensor antes de llegar al arco.'],
            ['xG', s.xgTotal.toFixed(2), s.xgRival.toFixed(2), 'Goles que "valían" las chances creadas.'],
          ]} />
          <div className="inf-dos">
            <div><h3>Desde dónde rematamos</h3><ul className="inf-lista">
              <li><span>Por el centro</span><b>{a.perfilRemate.centro}</b></li><li><span>Por las bandas</span><b>{a.perfilRemate.banda}</b></li>
              <li><span>De cerca (menos de 8 m)</span><b>{a.perfilRemate.cerca}</b></li><li><span>De lejos</span><b>{a.perfilRemate.lejos}</b></li>
            </ul><p className="inf-expl">Los remates del centro y de cerca valen más.</p></div>
            <div><h3>Pelota parada (ABP)</h3><ul className="inf-lista">
              <li><span>Córners a favor que terminaron en remate</span><b>{a.abp.corners.rematesGenerados} de {a.abp.corners.favor} ({porcentaje(a.abp.corners.rematesGenerados, a.abp.corners.favor)})</b></li>
              <li><span>Laterales a favor que terminaron en remate</span><b>{a.abp.laterales.rematesGenerados} de {a.abp.laterales.favor} ({porcentaje(a.abp.laterales.rematesGenerados, a.abp.laterales.favor)})</b></li>
              <li><span>Córners en contra</span><b>{a.abp.corners.contra}</b></li><li><span>Laterales en contra</span><b>{a.abp.laterales.contra}</b></li>
            </ul></div>
          </div>
        </Seccion>

        {/* ── DEFENSA ── */}
        <Seccion n={N('defensa')} titulo="Cómo defendimos" que="Duelos, recuperaciones y pérdidas.">
          <div className="inf-datos">
            <Dato rotulo="Duelos defensivos" valor={porcentaje(ad.duelosDefGanados, ad.duelosDefTotales)} expl={`${ad.duelosDefGanados} de ${ad.duelosDefTotales} mano a mano defendiendo.`} />
            <Dato rotulo="Duelos ofensivos" valor={porcentaje(ad.duelosOfeGanados, ad.duelosOfeTotales)} expl={`${ad.duelosOfeGanados} de ${ad.duelosOfeTotales} mano a mano atacando.`} />
            <Dato rotulo="Recuperaciones" valor={ad.recuperaciones} expl={`${ad.recuperacionesAltas} de ellas en campo rival (robos altos).`} />
            <Dato rotulo="Pérdidas peligrosas" valor={ad.perdidasPeligrosas} tono={ad.perdidasPeligrosas > ad.recuperacionesAltas ? 'mal' : ''} expl="Pelotas perdidas cerca de nuestro arco." />
          </div>
        </Seccion>

        {/* ── JUGADORES ── */}
        <Seccion n={N('jugadores')} titulo="Los jugadores" que="Los cinco mejores de cada rubro en los partidos con datos." nueva>
          <div className="inf-dos">
            <Top titulo="Goleadores" lista={a.topGoleadores} campo="goles" unidad={(n) => (n === 1 ? 'gol' : 'goles')} />
            <Top titulo="Asistidores" lista={a.topAsistidores} campo="asistencias" unidad={(n) => (n === 1 ? 'asistencia' : 'asistencias')} />
            <Top titulo="Creadores (xG buildup)" lista={a.topCreadores} campo="xgBuildup" unidad="xG" formato={(v) => Number(v).toFixed(2)} />
            <Top titulo="Duelos defensivos" lista={a.topMuros} campo="eficaciaDefensiva" unidad="% ganados" formato={(v) => Math.round(v)} />
          </div>
          <p className="inf-expl">xG buildup = peligro que el jugador ayudó a construir con sus pases. En duelos sólo entran los que jugaron 5 o más.</p>
        </Seccion>

        {/* ── QUINTETOS ── */}
        <Seccion n={N('quintetos')} titulo="Los quintetos" que="Las combinaciones de cinco que mejor y peor rindieron juntas en cancha.">
          <Quintetos titulo="Los que mejor rindieron" lista={mejoresQuintetos} jugadores={jugadores} />
          <Quintetos titulo="Los que peor rindieron" lista={peoresQuintetos} jugadores={jugadores} />
          <p className="inf-expl">F = a favor, C = en contra, R = recibidas. El rating parte de 6 y sube o baja según goles, remates y pelotas ganadas y perdidas, en proporción a lo que jugó junto.</p>
        </Seccion>

        {/* ── MAPA ── */}
        <Seccion n={N('mapa')} titulo="Dónde pasó todo" que={`Una cancha por acción, nosotros y los rivales lado a lado, sumando los ${conCaptura} partidos con datos. Cada punto es una acción.`} nueva>
          <div className="inf-par">
            <div className="inf-grilla-canchas">
              <figure className="inf-fig"><figcaption><b>Todas las acciones</b><span style={{ color: VERDE }}>{nombreClub} · {propios.length}</span></figcaption><Cancha><Puntos eventos={propios} porAccion /></Cancha></figure>
              <figure className="inf-fig"><figcaption><b>Todas las acciones</b><span style={{ color: ROJO }}>Rivales · {rivales.length}</span></figcaption><Cancha><Puntos eventos={rivales} porAccion /></Cancha></figure>
            </div>
            <div className="inf-leyenda">
              {[['Gol', 'Remate - Gol'], ['Atajado', 'Remate - Atajado'], ['Desviado', 'Remate - Desviado'], ['Recuperación', 'Recuperación'], ['Pérdida', 'Pérdida'], ['Pase incompleto', 'Pase Incompleto'], ['Duelo ganado', 'Duelo DEF Ganado'], ['Falta', 'Falta cometida']].map(([t, acc]) => (
                <span key={t}><i style={{ background: getColorAccion(acc) === '#ffffff' ? '#64748b' : getColorAccion(acc) }} />{t}</span>
              ))}
            </div>
          </div>
          {ACCIONES_MAPA.map(([clave, titulo, expl]) => (
            <div key={clave} className="inf-par">
              <h3>{titulo}</h3><p className="inf-expl">{expl}</p>
              <div className="inf-grilla-canchas">
                <CanchaAccion titulo={titulo} eventos={propios.filter((e) => coincideAccion(e.accion, clave))} equipo="Propio" color={VERDE} nombreEquipo={nombreClub} />
                <CanchaAccion titulo={titulo} eventos={rivales.filter((e) => coincideAccion(e.accion, clave))} equipo="Rival" color={ROJO} nombreEquipo="Rivales" />
              </div>
            </div>
          ))}
        </Seccion>

        {/* ── GLOSARIO ── */}
        <Seccion n={N('glosario')} titulo="Glosario" que="Todos los términos del informe, en criollo." nueva>
          <dl className="inf-glosa inf-glosa-larga">
            <dt>Puntos</dt><dd>Ganar vale 3, empatar 1, perder 0. El porcentaje es la parte de los puntos en juego que sacamos.</dd>
            <dt>xG (goles esperados)</dt><dd>Probabilidad de gol de cada remate según desde dónde se tiró. Sumados, dicen cuántos goles "merecía" cada equipo.</dd>
            <dt>Dominio territorial</dt><dd>Porcentaje de nuestras acciones en campo rival.</dd>
            <dt>Efectividad</dt><dd>Goles sobre remates: de cada 100 tiros, cuántos entraron.</dd>
            <dt>Recuperación alta</dt><dd>Robar la pelota en campo rival, cerca de su arco.</dd>
            <dt>Pérdida peligrosa</dt><dd>Perder la pelota cerca de nuestro arco.</dd>
            <dt>Duelo ofensivo / defensivo</dt><dd>Mano a mano atacando o defendiendo.</dd>
            <dt>ABP</dt><dd>Acción a balón parado: córner, lateral, tiro libre, penal.</dd>
            <dt>xG buildup</dt><dd>Peligro que un jugador ayudó a construir con sus pases.</dd>
            <dt>Quinteto</dt><dd>Los cinco jugadores que estaban juntos en cancha.</dd>
            <dt>Z1, Z2, Z3, Z4</dt><dd>Las cuatro franjas de la cancha desde el arco propio: salida, elaboración, ataque y finalización.</dd>
            <dt>Partido sin datos</dt><dd>Partido con el resultado cargado pero sin las acciones: suma para el balance y los goles, no para el resto.</dd>
          </dl>
          <p className="inf-pie">Informe generado con Virtual.Club el {new Date().toLocaleDateString('es-AR')}. Los datos salen de los partidos y las acciones cargadas.</p>
        </Seccion>
      </article>
    </div>,
    document.body,
  );
}
