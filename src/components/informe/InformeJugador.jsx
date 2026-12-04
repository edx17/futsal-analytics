import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { MARCA } from '../../ui/Marca';
import { porcentaje, lecturaJugador, coincideAccion, esGol } from './informeDatos';
import { VERDE, ROJO, Seccion, Dato, CanchaAccion } from './informePiezas';
import './informe.css';

/* INFORME DEL JUGADOR (PDF)
 *
 * Todo el Resumen por jugador, explicado: cuánto jugó, qué aportó, cómo le
 * fue al equipo con él, sus mapas (una cancha por acción, partida en
 * sectores cuando son muchas), su mejor quinteto y partido por partido.
 * Respeta los filtros de torneo y partido elegidos en pantalla. */

const num = (v) => Number(v) || 0;
const fecha = (f) => { if (!f) return '—'; const [a, m, d] = String(f).slice(0, 10).split('-'); return d ? `${d}/${m}/${a.slice(2)}` : f; };
const RES = { G: VERDE, E: '#64748b', P: ROJO };
const SECTORES_DESDE = 40;

const MAPAS_CAMPO = [
  ['Gol', 'Goles', 'Desde dónde hizo cada gol.'],
  ['Remate - Atajado', 'Remates atajados', 'Tiros al arco que sacó el arquero.'],
  ['Remate - Desviado', 'Remates desviados', 'Tiros que se fueron afuera.'],
  ['Remate - Rebatido', 'Remates rebatidos', 'Tiros que pegaron en un defensor.'],
  ['Pase Clave', 'Pases clave', 'Último pase antes de un remate.'],
  ['Recuperación', 'Recuperaciones', 'Dónde robó la pelota. Cuanto más cerca del arco rival, mejor.'],
  ['Pérdida', 'Pérdidas', 'Dónde perdió la pelota. Cerca de nuestro arco es lo más peligroso.'],
  ['Pase Incompleto', 'Pases incompletos', 'Pases que no llegaron.'],
  ['DUELO_OFE_GAN', 'Duelos ofensivos ganados', 'Mano a mano atacando que ganó.'],
  ['DUELO_OFE_PER', 'Duelos ofensivos perdidos', 'Mano a mano atacando que perdió.'],
  ['DUELO_DEF_GAN', 'Duelos defensivos ganados', 'Mano a mano defendiendo que ganó.'],
  ['DUELO_DEF_PER', 'Duelos defensivos perdidos', 'Mano a mano defendiendo que perdió.'],
  ['Falta', 'Faltas', 'Faltas que cometió.'],
];

export default function InformeJugador({ datos, onCerrar }) {
  const { jugador: j, perfil, jugadores, historial = [], torneo, partido } = datos;
  const s = perfil.stats; const r = perfil.record || {};
  const arq = perfil.esArqueroFijo;
  const nombre = `${j.apellido || ''}${j.nombre ? `, ${j.nombre}` : ''}`.toUpperCase();
  const lectura = useMemo(() => lecturaJugador(perfil), [perfil]);
  const propias = perfil.accionesDirectas || [];
  const rivalRecibidos = (perfil.eventosRivalEnCancha || []).filter((e) => /remate|gol/i.test(e.accion || ''));
  const rating = perfil.impacto !== '-' && perfil.impacto != null ? Number(perfil.impacto) : null;
  const filtro = partido ? `Sólo el partido vs ${partido.rival} (${fecha(partido.fecha)})` : torneo ? `Sólo ${torneo}` : 'Toda la temporada';
  const archivo = `Informe ${j.apellido || 'jugador'} ${partido ? `vs ${partido.rival}` : torneo || 'temporada'}`.replace(/[\\/:*?"<>|]/g, '-');
  const q = perfil.mejorQuinteto;
  const ape = (id) => { const x = jugadores.find((y) => String(y.id) === String(id)); return x ? (x.apellido || x.nombre || '').toUpperCase() : '?'; };
  const cr = perfil.contextoRecuperaciones || {};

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

  const orden = ['lectura', 'equipo', arq ? 'arco' : 'ataque', 'defensa', 'mapa', 'quinteto', 'partidos', 'glosario'];
  const N = (k) => orden.indexOf(k) + 1;

  return createPortal(
    <div className="inf-capa" id="informe-pdf">
      <div className="inf-barra">
        <div><b>Informe del jugador</b><span>Vista previa · así queda el PDF</span></div>
        <button type="button" className="inf-btn" onClick={onCerrar}>Cerrar</button>
        <button type="button" className="inf-btn inf-btn-p" onClick={descargar}>Descargar PDF</button>
      </div>
      <p className="inf-ayuda-barra">Al tocar <b>Descargar PDF</b> se abre la ventana de impresión: elegí <b>"Guardar como PDF"</b> como impresora.</p>

      <article className="inf-doc">
        <header className="inf-portada">
          <div className="inf-marca">
            <img src={MARCA.icono} alt="" />
            <span style={{ fontFamily: MARCA.fuente, color: MARCA.oscuroSobreClaro }}>VIRTUAL<span style={{ color: MARCA.verde }}>.CLUB</span></span>
            <small>Informe del jugador</small>
          </div>
          <div className="inf-temp-club">
            {j.foto ? <img src={j.foto} alt="" style={{ borderRadius: '50%', objectFit: 'cover' }} /> : <span className="inf-escudo">{(j.apellido || '?').slice(0, 2)}</span>}
            <div><b>{nombre}</b><span>{[j.dorsal != null && `#${j.dorsal}`, j.posicion, perfil.rol, j.categoria].filter(Boolean).join(' · ')} — {filtro}</span></div>
          </div>
          <div className="inf-temp-balance">
            <div><b>{perfil.partidosJugados}</b><small>Partidos</small></div>
            <div><b>{perfil.minutos}'</b><small>Minutos</small></div>
            <div><b style={{ color: rating == null ? undefined : rating >= 6 ? VERDE : ROJO }}>{rating == null ? '-' : rating.toFixed(1)}</b><small>Rating</small></div>
            <div><b style={{ color: perfil.plusMinus > 0 ? VERDE : perfil.plusMinus < 0 ? ROJO : undefined }}>{perfil.plusMinus > 0 ? '+' : ''}{perfil.plusMinus}</b><small>+/- en cancha</small></div>
            {arq ? <div><b>{num(perfil.pctAtajadas)}%</b><small>Atajadas</small></div> : <div><b>{num(s.goles)}+{num(s.asistencias)}</b><small>Goles + asistencias</small></div>}
          </div>
        </header>

        <Seccion n={N('lectura')} titulo="El jugador en pocas palabras" que="Lo más importante, para leer en un minuto.">
          <ul className="inf-claves">{lectura.puntos.map((p) => <li key={p}>{p}</li>)}</ul>
          {perfil.playstyles?.length > 0 && (
            <>
              <h3>Su estilo de juego</h3>
              <ul className="inf-lista">{perfil.playstyles.map((ps) => <li key={ps.id}><span><b>{ps.label}</b> · {ps.req}</span><b>{ps.detalle}</b></li>)}</ul>
            </>
          )}
        </Seccion>

        <Seccion n={N('equipo')} titulo="El equipo con él en cancha" que="Cuánto jugó y cómo le fue al equipo en esos partidos.">
          <div className="inf-datos">
            <Dato rotulo="Resultados" valor={`${num(r.pg)}-${num(r.pe)}-${num(r.pp)}`} expl={`Ganados, empatados y perdidos de los ${num(r.pj)} partidos que jugó.`} />
            <Dato rotulo="Goles del equipo" valor={`${num(r.gf)}-${num(r.gc)}`} expl="A favor y en contra en esos partidos." />
            <Dato rotulo="Puntos por partido" valor={Number(r.ptsPorPartido || 0).toFixed(2)} expl="3 por ganar, 1 por empatar. Más de 2 es muy bueno." />
            <Dato rotulo="Titular / suplente" valor={`${num(s.titularidades)} / ${num(s.ingresos)}`} expl={`Partidos que empezó y en los que entró desde el banco (citado ${num(s.citados)}).`} />
            <Dato rotulo="Participación" valor={`${Math.round(num(perfil.participacionPromedio))}%`} expl="Parte del juego del equipo en la que intervino, en promedio." />
            <Dato rotulo="Minutos jugados" valor={`${Math.round(num(s.pctMin))}%`} expl="De los minutos que pudo jugar, cuántos jugó." />
          </div>
        </Seccion>

        {arq ? (
          <Seccion n={N('arco')} titulo="En el arco" que="Lo que hizo con los tiros que le llegaron.">
            <div className="inf-datos">
              <Dato rotulo="Atajadas" valor={perfil.totalAtajadas} expl={`${num(perfil.pctAtajadas)}% de los tiros al arco.`} />
              <Dato rotulo="Goles recibidos" valor={perfil.totalGolesRecibidos} tono="mal" />
              <Dato rotulo="Goles evitados" valor={perfil.golesPrevenidos} tono={Number(perfil.golesPrevenidos) >= 0 ? 'ok' : 'mal'} expl={`Lo que valían los tiros recibidos (xG ${Number(perfil.xgEnContra || 0).toFixed(2)}) menos los goles que le hicieron. Positivo = sacó más de lo esperado.`} />
            </div>
            <h3>Qué pasó con los tiros del rival</h3>
            <ul className="inf-lista">{Object.entries(perfil.rivalStats || {}).map(([k, v]) => <li key={k}><span>{k === 'Gol' ? 'Goles' : k === 'Atajado' ? 'Atajados' : `${k}s`}</span><b>{v}</b></li>)}</ul>
          </Seccion>
        ) : (
          <Seccion n={N('ataque')} titulo="Cómo atacó" que="Remates, goles, pases y peligro creado.">
            <div className="inf-datos">
              <Dato rotulo="Goles" valor={num(s.goles)} expl={`${Number(s.gPorPJ || 0).toFixed(2)} por partido.`} />
              <Dato rotulo="Asistencias" valor={num(s.asistencias)} expl={`${Number(s.aPorPJ || 0).toFixed(2)} por partido.`} />
              <Dato rotulo="Remates" valor={num(s.remates)} expl={`${Math.round(num(s.pctArco))}% al arco · ${perfil.eficacia}% terminaron en gol.`} />
              <Dato rotulo="xG" valor={Number(s.xG || 0).toFixed(2)} expl={`Goles que valían sus remates. ${Number(s.xgPorRemate || 0).toFixed(2)} por remate (más de 0,15 es bueno).`} />
              <Dato rotulo="Pases clave" valor={num(s.pasesClave)} expl="Último pase antes de un remate." />
              <Dato rotulo="xG buildup" valor={Number(perfil.xgBuildup || 0).toFixed(2)} expl="Peligro que ayudó a construir con sus pases." />
            </div>
            <div className="inf-dos">
              <div><h3>Desde dónde remató</h3><ul className="inf-lista">
                <li><span>Por el centro</span><b>{num(perfil.perfilRemate?.centro)}</b></li><li><span>Por las bandas</span><b>{num(perfil.perfilRemate?.banda)}</b></li>
                <li><span>De cerca</span><b>{num(perfil.perfilRemate?.cerca)}</b></li><li><span>De lejos</span><b>{num(perfil.perfilRemate?.lejos)}</b></li>
              </ul></div>
              <div><h3>Con quién se asoció</h3>{perfil.topSocios?.length ? <ul className="inf-lista">{perfil.topSocios.map((x) => <li key={x.id}><span>{(x.apellido || x.nombre || '').toUpperCase()}</span><b>{x.conexiones} {x.conexiones === 1 ? 'conexión' : 'conexiones'}</b></li>)}</ul> : <p className="inf-vacio">Sin conexiones cargadas.</p>}
                <p className="inf-expl">Conexión = un pase suyo que terminó en gol o remate de ese compañero, o al revés. Participó en {num(perfil.transicionesInvolucrado)} transiciones (contragolpes).</p></div>
            </div>
          </Seccion>
        )}

        <Seccion n={N('defensa')} titulo="Cómo defendió" que="Duelos, recuperaciones, pérdidas y disciplina.">
          <div className="inf-datos">
            <Dato rotulo="Duelos defensivos" valor={porcentaje(s.duelosDefGanados, s.duelosDefTotales)} expl={`${num(s.duelosDefGanados)} ganados de ${num(s.duelosDefTotales)}.`} />
            <Dato rotulo="Duelos ofensivos" valor={porcentaje(s.duelosOfeGanados, s.duelosOfeTotales)} expl={`${num(s.duelosOfeGanados)} ganados de ${num(s.duelosOfeTotales)}.`} />
            <Dato rotulo="Recuperaciones" valor={num(s.recuperaciones)} expl={`${num(cr.alta)} en campo rival, ${num(cr.media)} en el medio y ${num(cr.baja)} cerca de nuestro arco.`} />
            <Dato rotulo="Pérdidas" valor={num(s.perdidas)} tono={num(s.perdidasPeligrosas) > 2 ? 'mal' : ''} expl={`${num(s.perdidasPeligrosas)} peligrosas (cerca de nuestro arco).`} />
            <Dato rotulo="Faltas" valor={`${num(s.faltasCometidas)} / ${num(s.faltasRecibidas)}`} expl="Cometidas / recibidas." />
            <Dato rotulo="Tarjetas" valor={`${num(s.amarillas)} / ${num(s.rojas)}`} expl={`Amarillas / rojas.${num(s.sancPend) ? ` ${s.sancPend} fecha(s) de sanción pendiente.` : ''}`} />
          </div>
        </Seccion>

        <Seccion n={N('mapa')} titulo="Dónde jugó" que={`Una cancha por acción. Atacamos hacia la derecha. Cuando son más de ${SECTORES_DESDE} acciones, la cancha se parte en 12 sectores con cuántas hubo en cada uno.`} nueva>
          <div className="inf-grilla-canchas">
            {arq && (
              <>
                <CanchaAccion titulo="Tiros que le hicieron gol" eventos={rivalRecibidos.filter((e) => esGol(e.accion))} equipo="Rival" color={ROJO} nombreEquipo="Rival" sectoresDesde={SECTORES_DESDE} />
                <CanchaAccion titulo="Tiros que atajó" eventos={rivalRecibidos.filter((e) => /atajad/i.test(e.accion || ''))} equipo="Rival" color={VERDE} nombreEquipo="Rival" sectoresDesde={SECTORES_DESDE} />
              </>
            )}
            {MAPAS_CAMPO.map(([clave, titulo]) => {
              const evs = propias.filter((e) => (clave === 'Gol' ? esGol(e.accion) : coincideAccion(e.accion, clave)));
              if (!evs.length) return null;
              return <CanchaAccion key={clave} titulo={titulo} eventos={evs} equipo="Propio" color={VERDE} nombreEquipo={j.apellido || 'Jugador'} sectoresDesde={SECTORES_DESDE} />;
            })}
          </div>
          <p className="inf-expl">Sólo aparecen las acciones que tiene cargadas. {MAPAS_CAMPO.map(([, t, e]) => `${t}: ${e}`).join(' ')}</p>
        </Seccion>

        <Seccion n={N('quinteto')} titulo="Su mejor quinteto" que="La combinación de cinco, con él adentro, que mejor rindió.">
          {q ? (
            <table className="inf-tabla inf-chica">
              <thead><tr><th>Rating</th><th>Quinteto</th><th>Goles F-C</th><th>Remates F-C</th><th>Rec-Perd</th></tr></thead>
              <tbody><tr>
                <td className="inf-num mas">{Number(q.rating).toFixed(1)}</td><td className="inf-izq">{q.ids.map(ape).join(' · ')}</td>
                <td>{num(q.golesFavor)} - {num(q.golesContra)}</td><td>{num(q.rematesFavor)} - {num(q.rematesContra)}</td><td>{num(q.recuperaciones)} - {num(q.perdidas)}</td>
              </tr></tbody>
            </table>
          ) : <p className="inf-vacio">Sin datos de rotaciones suficientes.</p>}
          <p className="inf-expl">El rating del quinteto parte de 6 y sube o baja según goles, remates y pelotas ganadas y perdidas mientras estuvieron juntos.</p>
        </Seccion>

        <Seccion n={N('partidos')} titulo="Partido por partido" que="Cada partido en el que fue citado, del más reciente al más viejo.">
          <table className="inf-tabla inf-chica">
            <thead><tr><th>Fecha</th><th>Rival</th><th>Resultado</th><th>Jugó</th><th>Goles</th><th>Asist.</th><th>Tarj. A/R</th><th>Particip.</th></tr></thead>
            <tbody>{historial.map((h) => (
              <tr key={h.partido.id}>
                <td>{fecha(h.partido.fecha)}</td><td className="inf-izq">{h.partido.rival}</td>
                <td>{h.resultado ? <><b>{h.gf} - {h.gc}</b> <span className="inf-chip" style={{ background: RES[h.resultado] }}>{h.resultado}</span></> : '—'}</td>
                <td>{h.jugo ? (h.titular ? 'Titular' : 'Entró') : h.lesionado ? 'Lesionado' : 'No entró'}</td>
                <td>{num(h.goles) || '—'}</td><td>{num(h.asistencias) || '—'}</td><td>{num(h.amarillas)}/{num(h.rojas)}</td>
                <td>{h.conDatos && h.jugo ? `${Math.round(num(h.pctParticipacion))}%` : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </Seccion>

        <Seccion n={N('glosario')} titulo="Glosario" que="Todos los términos del informe, en criollo." nueva>
          <dl className="inf-glosa inf-glosa-larga">
            <dt>Rating</dt><dd>Nota de 1 a 10 de cada partido (6 = normal), según todo lo que hizo en sus minutos. Acá, el promedio.</dd>
            <dt>+/-</dt><dd>Goles a favor menos en contra del equipo mientras él estaba en cancha.</dd>
            <dt>xG (goles esperados)</dt><dd>Probabilidad de gol de cada remate según desde dónde se tiró.</dd>
            <dt>xG buildup</dt><dd>Peligro que ayudó a construir con sus pases.</dd>
            <dt>Pase clave</dt><dd>Último pase antes de un remate.</dd>
            <dt>Duelo ofensivo / defensivo</dt><dd>Mano a mano atacando o defendiendo.</dd>
            <dt>Recuperación alta</dt><dd>Robar la pelota en campo rival.</dd>
            <dt>Pérdida peligrosa</dt><dd>Perder la pelota cerca de nuestro arco.</dd>
            <dt>Participación</dt><dd>Parte de las acciones del equipo en las que intervino mientras jugaba.</dd>
            <dt>Goles evitados</dt><dd>Para el arquero: lo que valían los tiros que recibió menos los goles que le hicieron.</dd>
            <dt>Z1, Z2, Z3, Z4</dt><dd>Las cuatro franjas de la cancha desde nuestro arco: salida, elaboración, ataque y finalización.</dd>
          </dl>
          <p className="inf-pie">Informe generado con Virtual.Club el {new Date().toLocaleDateString('es-AR')}. Los datos salen de los partidos y las acciones cargadas.</p>
        </Seccion>
      </article>
    </div>,
    document.body,
  );
}
