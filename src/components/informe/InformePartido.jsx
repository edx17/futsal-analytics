import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { MARCA } from '../../ui/Marca';
import { getColorAccion } from '../../utils/helpers';
import {
  ACCIONES_MAPA, zonaDe, ladoDe, resumenZonas, lecturaRapida, porcentaje, nombreDe, ordenarCronologico, esGol,
} from './informeDatos';
import './informe.css';

/* INFORME DEL PARTIDO (PDF)
 *
 * Todo lo que muestra el Resumen por partido, explicado para que lo entienda
 * cualquiera: qué mide cada número y qué quiere decir en este partido. Se
 * arma como hojas A4 en fondo claro y se guarda con el diálogo de impresión
 * del navegador ("Guardar como PDF"): el texto queda nítido y seleccionable.
 *
 * El Mapeo táctico abre una cancha por cada acción del filtro (y por equipo),
 * en lugar de un solo mapa que cambia con el selector.
 *
 * Respeta los filtros elegidos en la pantalla (tiempo, estado del partido,
 * asimetría): si hay alguno, la portada lo dice. */

const VERDE = '#15803d';
const ROJO = '#dc2626';

/* ── Piezas ─────────────────────────────────────────────────────────────── */

function Cancha({ children, alto }) {
  /* 40 x 20 m → 200 x 100. Áreas de 6 m (30 u), círculo central de 3 m. */
  return (
    <svg className="inf-cancha" viewBox="0 0 200 100" style={alto ? { height: alto } : undefined} role="img">
      <rect x="0" y="0" width="200" height="100" fill="#f3f7f4" />
      <g fill="none" stroke="#9bb0a3" strokeWidth="0.7">
        <rect x="0.5" y="0.5" width="199" height="99" />
        <line x1="100" y1="0.5" x2="100" y2="99.5" />
        <circle cx="100" cy="50" r="15" />
        <path d="M0.5 20 A30 30 0 0 1 30 42 L30 58 A30 30 0 0 1 0.5 80" />
        <path d="M199.5 20 A30 30 0 0 0 170 42 L170 58 A30 30 0 0 0 199.5 80" />
        <line x1="50" y1="0.5" x2="50" y2="99.5" strokeDasharray="1.5 2" stroke="#c9d6cd" />
        <line x1="150" y1="0.5" x2="150" y2="99.5" strokeDasharray="1.5 2" stroke="#c9d6cd" />
      </g>
      <circle cx="100" cy="50" r="0.9" fill="#9bb0a3" />
      <circle cx="30" cy="50" r="0.9" fill="#9bb0a3" />
      <circle cx="170" cy="50" r="0.9" fill="#9bb0a3" />
      <rect x="0" y="42.5" width="2" height="15" fill="#64748b" />
      <rect x="198" y="42.5" width="2" height="15" fill="#64748b" />
      {children}
    </svg>
  );
}

const xy = (ev) => {
  const x = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
  const y = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
  return x == null || y == null ? null : [x * 2, y];
};

function Puntos({ eventos, color, porAccion }) {
  return eventos.map((ev, i) => {
    const p = xy(ev);
    if (!p) return null;
    const c = porAccion ? (getColorAccion(ev.accion) === '#ffffff' ? '#64748b' : getColorAccion(ev.accion)) : color;
    return <circle key={ev.id || i} cx={p[0]} cy={p[1]} r={2.3} fill={c} fillOpacity="0.85" stroke="#0f172a" strokeWidth="0.35" />;
  });
}

function Flecha({ ataca }) {
  return (
    <div className={`inf-flecha ${ataca === 'der' ? '' : 'izq'}`}>
      {ataca === 'der' ? <>Defiende este arco · <b>ataca hacia acá →</b></> : <><b>← ataca hacia acá</b> · defiende este arco</>}
    </div>
  );
}

function Seccion({ n, titulo, que, children, nueva }) {
  return (
    <section className={nueva ? 'inf-sec inf-nueva' : 'inf-sec'}>
      <h2><span className="inf-n">{n}</span>{titulo}</h2>
      {que && <p className="inf-que">{que}</p>}
      {children}
    </section>
  );
}

function Comparar({ filas, cols = ['Nosotros', 'Rival'], resaltar = true }) {
  return (
    <table className="inf-tabla inf-comparar">
      <thead><tr><th>Dato</th><th className={resaltar ? 'inf-num nos' : 'inf-num'}>{cols[0]}</th><th className={resaltar ? 'inf-num riv' : 'inf-num'}>{cols[1]}</th><th>Qué significa</th></tr></thead>
      <tbody>
        {filas.map(([dato, a, b, expl]) => {
          const na = Number(String(a).replace('%', '')); const nb = Number(String(b).replace('%', ''));
          return (
            <tr key={dato}>
              <td><b>{dato}</b></td>
              <td className={`inf-num ${resaltar && !Number.isNaN(na) && na > nb ? 'mas' : ''}`}>{a}</td>
              <td className={`inf-num ${resaltar && !Number.isNaN(nb) && nb > na ? 'mas' : ''}`}>{b}</td>
              <td className="inf-expl">{expl}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Dato({ rotulo, valor, expl, tono }) {
  return (
    <div className="inf-dato">
      <small>{rotulo}</small>
      <b className={tono || ''}>{valor}</b>
      {expl && <span>{expl}</span>}
    </div>
  );
}

/* Una cancha por acción y por equipo, con lo que se ve explicado abajo. */
function CanchaAccion({ titulo, eventos, equipo, color, porAccion, nombreEquipo }) {
  const z = resumenZonas(eventos, equipo);
  return (
    <figure className="inf-fig">
      <figcaption><b>{titulo}</b><span style={{ color }}>{nombreEquipo} · {eventos.length}</span></figcaption>
      <Cancha><Puntos eventos={eventos} color={color} porAccion={porAccion} /></Cancha>
      <Flecha ataca={equipo === 'Propio' ? 'der' : 'izq'} />
      <p className="inf-lee">{z.texto}</p>
    </figure>
  );
}

/* ── El informe ────────────────────────────────────────────────────────── */

export default function InformePartido({ datos, onCerrar }) {
  const {
    partido, nombrePropio, nombreRival, escudoPropio, escudoRival, a, jugadores, rematesDetalle, filtros,
    ratingQuinteto, coincideAccion, wellness,
  } = datos;
  const s = a.stats;
  const nombre = (id) => nombreDe(jugadores, id);
  const ev = useMemo(() => a.evFiltrados || [], [a.evFiltrados]);
  const propios = ev.filter((e) => e.equipo === 'Propio');
  const rivales = ev.filter((e) => e.equipo !== 'Propio');
  const lectura = useMemo(() => lecturaRapida(a, nombreRival), [a, nombreRival]);
  const goles = useMemo(() => ordenarCronologico(ev.filter((e) => esGol(e.accion))), [ev]);
  const cronologia = useMemo(() => ordenarCronologico(ev), [ev]);
  const campo = a.ranking.filter((j) => j.rol !== 'ARQUERO');
  const arqueros = a.ranking.filter((j) => j.rol === 'ARQUERO');
  /* Por minutos juntos: arriba los quintetos que más jugaron (los de segundos no dicen mucho). */
  const quintetos = [...(a.quintetos || [])].sort((x, y) => (Number(y.minutos) || 0) - (Number(x.minutos) || 0));
  const filtrosActivos = [
    filtros.periodo !== 'Todos' && (filtros.periodo === 'PT' ? 'Sólo el primer tiempo' : 'Sólo el segundo tiempo'),
    filtros.estado !== 'Todos' && `Sólo las jugadas estando ${filtros.estado.toLowerCase()}`,
    filtros.asimetria !== 'Todos' && `Sólo las jugadas en ${filtros.asimetria}`,
  ].filter(Boolean);
  const alArco = (t) => (s[t].goles || 0) + (s[t].atajados || 0);
  const pctDuelo = (d) => porcentaje(d.ganados, d.total);
  const archivo = `Informe ${nombrePropio} vs ${nombreRival} ${partido.fecha || ''}`.replace(/[\\/:*?"<>|]/g, '-');

  /* El nombre del PDF sale del título de la página mientras se imprime. */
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

  const orden = ['lectura', 'indices', 'cara', 'goles', 'ataque', 'defensa', 'abp', ...(wellness ? ['wellness'] : []), 'mapa', 'jugadores', 'quintetos', 'remates', 'cronologia', 'glosario'];
  const N = (k) => orden.indexOf(k) + 1;

  return createPortal(
    <div className="inf-capa" id="informe-pdf">
      <div className="inf-barra">
        <div><b>Informe del partido</b><span>Vista previa · así queda el PDF</span></div>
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
            <small>Informe del partido</small>
          </div>
          <div className="inf-marcador">
            <div className="inf-equipo">{escudoPropio ? <img src={escudoPropio} alt="" /> : <span className="inf-escudo">{nombrePropio.slice(0, 2)}</span>}<b>{nombrePropio}</b></div>
            <div className="inf-resultado"><b>{a.marcadorReal.propio} - {a.marcadorReal.rival}</b><span>{lectura.resultado}</span></div>
            <div className="inf-equipo">{escudoRival ? <img src={escudoRival} alt="" /> : <span className="inf-escudo">{nombreRival.slice(0, 2)}</span>}<b>{nombreRival}</b></div>
          </div>
          <div className="inf-meta">
            {[partido.fecha, partido.categoria, partido.torneo_nombre || partido.competicion, partido.condicion].filter(Boolean).join(' · ')}
          </div>
          {filtrosActivos.length > 0 && <div className="inf-aviso">Este informe usa los filtros elegidos en la pantalla: {filtrosActivos.join(' · ')}. Los números no son del partido completo.</div>}
        </header>

        <section className="inf-sec">
          <h2><span className="inf-n">i</span>Cómo leer este informe</h2>
          <ul className="inf-como">
            <li><b style={{ color: VERDE }}>Verde = nosotros</b> ({nombrePropio}) · <b style={{ color: ROJO }}>rojo = el rival</b> ({nombreRival}).</li>
            <li>En las canchas, <b>nosotros atacamos siempre hacia la derecha</b> y el rival hacia la izquierda (aunque en el segundo tiempo se cambie de arco, se acomoda solo).</li>
            <li>La cancha se divide en 4 franjas, contadas desde el arco propio de cada equipo: <b>Z1 salida</b> (cerca del arco propio), <b>Z2 elaboración</b>, <b>Z3 ataque</b> y <b>Z4 finalización</b> (cerca del arco rival).</li>
            <li><b>xG (goles esperados)</b>: cuántos goles "valían" las situaciones creadas, según la distancia y el ángulo de cada remate. Un xG de 2,5 quiere decir que con esas chances lo normal era hacer entre 2 y 3 goles.</li>
            <li>Al final hay un <b>glosario</b> con todos los términos.</li>
          </ul>
        </section>

        {/* ── 1. LECTURA RÁPIDA ── */}
        <Seccion n={N('lectura')} titulo="El partido en 30 segundos" que="Lo más importante, en palabras. Sale de los números de las páginas que siguen.">
          <ul className="inf-claves">{lectura.puntos.map((t) => <li key={t}>{t}</li>)}</ul>
        </Seccion>

        {/* ── 2. ÍNDICES ── */}
        <Seccion n={N('indices')} titulo="Quién controló el partido" que="Cuatro índices que resumen cómo se jugó, más allá del resultado.">
          <div className="inf-control">
            <div className="inf-control-cab"><span>Índice de control</span><b>{a.matchControl}% nosotros · {100 - a.matchControl}% rival</b></div>
            <div className="inf-barra-ctrl"><i style={{ width: `${a.matchControl}%` }} /></div>
            <p className="inf-expl">Mezcla quién creó más peligro (xG, vale 40%), quién jugó más en campo contrario (30%) y quién ganó más duelos (30%). Más de 50% = el partido fue más nuestro.</p>
          </div>
          <div className="inf-datos">
            <Dato rotulo="Calidad de posesión" valor={`${a.goalRate}% · ${a.shotRate}%`} expl={`De cada 100 ataques, en ${a.shotRate} terminamos rematando y en ${a.goalRate} hicimos gol (sobre ${a.posesiones?.length || 0} ataques).`} />
            <Dato rotulo="Dominio territorial" valor={`${a.territoryPct}%`} expl={`El ${a.territoryPct}% de nuestras acciones fueron en campo rival. Más de 50% = jugamos más cerca del arco de ellos.`} />
            <Dato rotulo="Índice de caos" valor={a.chaosIndex} tono={a.chaosIndex > 1.5 ? 'aviso' : ''} expl={`Pérdidas, duelos y contragolpes por cada ataque. Más de 1,5 = partido "roto", de ida y vuelta; menos = partido ordenado.`} />
          </div>
        </Seccion>

        {/* ── 3. CARA A CARA ── */}
        <Seccion n={N('cara')} titulo="Cara a cara: nosotros contra el rival" que="El número más alto de cada fila va resaltado.">
          <Comparar filas={[
            ['Goles', s.propio.goles, s.rival.goles, 'Goles convertidos.'],
            ['Goles esperados (xG)', a.xgPropio.toFixed(2), a.xgRival.toFixed(2), 'Cuántos goles valían las chances creadas.'],
            ['Remates', s.propio.remates, s.rival.remates, 'Todos los tiros, vayan o no al arco.'],
            ['Remates al arco', alArco('propio'), alArco('rival'), 'Tiros que fueron gol o los atajó el arquero.'],
            ['Atajados', s.propio.atajados, s.rival.atajados, 'Tiros al arco que sacó el arquero contrario.'],
            ['Desviados', s.propio.desviados, s.rival.desviados, 'Tiros que se fueron afuera.'],
            ['Rebatidos', s.propio.rebatidos || 0, s.rival.rebatidos || 0, 'Tiros que pegaron en un defensor.'],
            ['Pérdidas', s.propio.perdidas, s.rival.perdidas, 'Pelotas que se perdieron con la posesión.'],
            ['Pases incompletos', s.propio.pasesIncompletos, s.rival.pasesIncompletos, 'Pases que no llegaron al compañero.'],
            ['Ocasiones falladas', s.propio.ocasionesFalladas, s.rival.ocasionesFalladas, 'Situaciones claras que no terminaron en remate.'],
            ['Faltas cometidas', s.propio.faltas, s.rival.faltas, 'Ojo: desde la 6ª falta de un tiempo, el rival patea un doble penal.'],
            ['Amarillas', s.propio.amarillas, s.rival.amarillas, 'Tarjetas amarillas.'],
            ['Rojas', s.propio.rojas, s.rival.rojas, 'Expulsiones: el equipo queda con uno menos 2 minutos o hasta que le hagan un gol.'],
          ]} />
        </Seccion>

        {/* ── 4. GOLES ── */}
        <Seccion n={N('goles')} titulo="Los goles, uno por uno" que="En orden. El origen dice de qué tipo de jugada salió cada gol.">
          {goles.length === 0 ? <p className="inf-vacio">No hubo goles registrados.</p> : (
            <table className="inf-tabla">
              <thead><tr><th>Tiempo</th><th>Min</th><th>Equipo</th><th>Autor</th><th>Asistencia</th><th>Origen de la jugada</th></tr></thead>
              <tbody>{goles.map((g, i) => (
                <tr key={g.id || i}>
                  <td>{g.periodo === 'ST' ? '2º' : '1º'}</td><td>{g.minuto ?? '—'}'</td>
                  <td><span className={g.equipo === 'Propio' ? 'inf-chip nos' : 'inf-chip riv'}>{g.equipo === 'Propio' ? nombrePropio : nombreRival}</span></td>
                  <td>{g.equipo === 'Propio' ? nombre(g.id_jugador) : 'Rival'}</td>
                  <td>{g.id_asistencia ? nombre(g.id_asistencia) : '—'}</td>
                  <td>{(g.origen_gol || 'No especificado').split('|')[0].trim()}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          <div className="inf-dos">
            <div><h3>Cómo hicimos los goles</h3>{a.dataOrigenGol?.length ? <ul className="inf-lista">{a.dataOrigenGol.map((o) => <li key={o.name}><span>{o.name}</span><b>{o.value}</b></li>)}</ul> : <p className="inf-vacio">Sin goles a favor.</p>}</div>
            <div><h3>Cómo nos hicieron los goles</h3>{a.dataOrigenGolRival?.length ? <ul className="inf-lista">{a.dataOrigenGolRival.map((o) => <li key={o.name}><span>{o.name}</span><b>{o.value}</b></li>)}</ul> : <p className="inf-vacio">No nos hicieron goles.</p>}</div>
          </div>
        </Seccion>

        {/* ── 5. ATAQUE ── */}
        <Seccion n={N('ataque')} titulo="Nuestro ataque" que="Qué tan bien aprovechamos lo que generamos.">
          <div className="inf-datos">
            <Dato rotulo="xG por remate" valor={a.xgPorRemate} expl="Calidad promedio de cada tiro. Más de 0,15 = tiramos desde buenas posiciones; menos de 0,10 = muchos tiros de lejos." />
            <Dato rotulo="Goles vs. xG" valor={`${a.golesVsXg > 0 ? '+' : ''}${a.golesVsXg}`} tono={a.golesVsXg > 0 ? 'ok' : 'mal'} expl={a.golesVsXg > 0 ? 'Hicimos más goles de los que valían las chances: estuvimos finos para definir.' : 'Hicimos menos goles de los que valían las chances: faltó puntería o apareció el arquero.'} />
            <Dato rotulo="Efectividad de tiro" valor={`${a.eficaciaTiro}%`} expl={`De cada 10 remates, ${Math.round(a.eficaciaTiro / 10)} fueron gol.`} />
          </div>
          <div className="inf-dos">
            <div>
              <h3>Desde dónde rematamos</h3>
              <ul className="inf-lista">
                <li><span>Por el centro</span><b>{a.perfilRemate.centro}</b></li>
                <li><span>Desde las bandas</span><b>{a.perfilRemate.banda}</b></li>
                <li><span>De cerca</span><b>{a.perfilRemate.cerca}</b></li>
                <li><span>De lejos</span><b>{a.perfilRemate.lejos}</b></li>
              </ul>
              <p className="inf-expl">Los tiros del centro y de cerca valen más. Muchos tiros de lejos o de costado suelen dar poco gol.</p>
            </div>
            <div>
              <h3>Tipo de remate</h3>
              <ul className="inf-lista">
                <li><span>Al segundo palo</span><b>{a.modificadoresRemate['2do Palo']}</b></li>
                <li><span>Mano a mano con el arquero</span><b>{a.modificadoresRemate['Mano a Mano']}</b></li>
                <li><span>De punteo</span><b>{a.modificadoresRemate.Punteo}</b></li>
                <li><span>Con el arquero adelantado</span><b>{a.modificadoresRemate['Arq. Adelantado'] || 0}</b></li>
                <li><span>De espaldas al arco</span><b>{a.modificadoresRemate['De Espaldas']}</b></li>
                <li><span>Bajo presión de un rival</span><b>{a.modificadoresRemate['Bajo Presión']}</b></li>
              </ul>
            </div>
          </div>
          <div className="inf-dos">
            <div><h3>Duelos ofensivos</h3><p className="inf-grande">{a.duelos.ofensivos.ganados} de {a.duelos.ofensivos.total} <small>({pctDuelo(a.duelos.ofensivos)})</small></p><p className="inf-expl">Mano a mano con la pelota contra un defensor: gambetas, protecciones, encares.</p></div>
            <div><h3>Duelos ofensivos sin pelota</h3><p className="inf-grande">{a.duelos.ofensivosInd.ganados} de {a.duelos.ofensivosInd.total} <small>({pctDuelo(a.duelos.ofensivosInd)})</small></p><p className="inf-expl">Desmarques y bloqueos para ganarle la posición al marcador.</p></div>
          </div>
        </Seccion>

        {/* ── 6. DEFENSA ── */}
        <Seccion n={N('defensa')} titulo="Nuestra defensa y la pelota" que="Cómo recuperamos la pelota y dónde la perdimos.">
          <div className="inf-datos">
            <Dato rotulo="Recuperaciones" valor={s.propio.rec} expl={`${s.propio.recAltas} altas (en campo rival), ${s.propio.recMedias} en el medio y ${s.propio.recBajas} cerca de nuestro arco. Las altas son las mejores: quedan cerca del gol.`} />
            <Dato rotulo="Pérdidas peligrosas" valor={s.propio.perdidasPeligrosas} tono={s.propio.perdidasPeligrosas > 3 ? 'mal' : 'ok'} expl="Pelotas perdidas cerca de nuestro arco, que dejan al rival en situación de gol. Más de 3 es mucho." />
            <Dato rotulo="Duelos defensivos" valor={`${a.duelos.defensivos.ganados}/${a.duelos.defensivos.total}`} expl={`Ganamos el ${pctDuelo(a.duelos.defensivos)} de los mano a mano defendiendo. Sin pelota: ${a.duelos.defensivosInd.ganados}/${a.duelos.defensivosInd.total} (${pctDuelo(a.duelos.defensivosInd)}).`} />
          </div>
          <div className="inf-dos">
            <div>
              <h3>Dónde perdimos la pelota</h3>
              <div className="inf-zonas">{['z1', 'z2', 'z3', 'z4'].map((k, i) => <div key={k} className={i === 0 ? 'peligro' : ''}><small>{['Z1 salida', 'Z2 elaboración', 'Z3 ataque', 'Z4 finalización'][i]}</small><b>{s.propio.zonasPerdidas[k]}</b></div>)}</div>
              <p className="inf-expl">Perder en Z1 es lo más grave (queda el arco expuesto). Perder en Z4 es parte de intentar.</p>
            </div>
            <div>
              <h3>Dónde erramos pases</h3>
              <div className="inf-zonas">{['z1', 'z2', 'z3', 'z4'].map((k, i) => <div key={k} className={i === 0 ? 'peligro' : ''}><small>{['Z1 salida', 'Z2 elaboración', 'Z3 ataque', 'Z4 finalización'][i]}</small><b>{s.propio.zonasPasesInc[k]}</b></div>)}</div>
              <p className="inf-expl">Pases incompletos en total: {s.propio.pasesIncompletos}. Ocasiones falladas: {s.propio.ocasionesFalladas}.</p>
            </div>
          </div>
        </Seccion>

        {/* ── 7. PELOTA PARADA ── */}
        <Seccion n={N('abp')} titulo="Pelota parada (ABP)" que="Córners, laterales y tiros libres: jugadas preparadas que en el futsal deciden muchos partidos.">
          <Comparar filas={[
            ['Córners', a.abp.corners.favor, a.abp.corners.contra, 'Córners a favor y en contra.'],
            ['Laterales', a.abp.laterales.favor, a.abp.laterales.contra, 'Laterales a favor y en contra.'],
          ]} />
          <div className="inf-datos">
            <Dato rotulo="Córners que terminaron en tiro" valor={`${a.abp.corners.rematesGenerados}/${a.abp.corners.favor}`} expl={`${porcentaje(a.abp.corners.rematesGenerados, a.abp.corners.favor)} de nuestros córners terminaron en remate.`} />
            <Dato rotulo="Laterales que terminaron en tiro" valor={`${a.abp.laterales.rematesGenerados}/${a.abp.laterales.favor}`} expl={`${porcentaje(a.abp.laterales.rematesGenerados, a.abp.laterales.favor)} de nuestros laterales terminaron en remate.`} />
            <Dato rotulo="Goles de tiro libre" valor={`${a.dataOrigenGol?.find((d) => d.name === 'Tiro Libre')?.value || 0}/${s.propio.tirosLibres}`} expl="Goles de tiro libre sobre los tiros libres que pateamos." />
          </div>
        </Seccion>

        {wellness && (
          <Seccion n={N('wellness')} titulo="Cómo llegó y cómo salió el plantel" que="Promedios del wellness que cargan los jugadores (escala de 1 a 10).">
            <Comparar cols={['Semana previa', 'Recuperación']} resaltar={false} filas={[
              ['Esfuerzo percibido (RPE)', wellness.pre.rpe, wellness.post.rpe, 'Qué tan duro sintieron el entrenamiento o el partido.'],
              ['Fatiga', wellness.pre.fatiga, wellness.post.fatiga, 'Cansancio general.'],
              ['Calidad de sueño', wellness.pre.sueno, wellness.post.sueno, 'Cómo durmieron.'],
              ['Registros cargados', wellness.pre.registros, wellness.post.registros, 'Cuántas cargas hay: con pocas, el promedio dice poco.'],
            ]} />
            <p className="inf-expl">Semana previa: del {wellness.debug.inicio} al {wellness.debug.partido}. Recuperación: hasta el {wellness.debug.post}.</p>
          </Seccion>
        )}

        {/* ── MAPEO TÁCTICO ── */}
        <Seccion n={N('mapa')} titulo="Mapeo táctico: dónde pasó cada cosa" nueva
          que="Una cancha por cada tipo de acción, para nosotros y para el rival. Cada punto es una acción en el lugar exacto donde se cargó. Debajo de cada cancha, dónde se concentraron.">
          <div className="inf-grilla-canchas">
            <CanchaAccion titulo="Todas las acciones" eventos={propios} equipo="Propio" porAccion nombreEquipo={nombrePropio} color={VERDE} />
            <CanchaAccion titulo="Todas las acciones" eventos={rivales} equipo="Rival" porAccion nombreEquipo={nombreRival} color={ROJO} />
          </div>
          <div className="inf-leyenda">
            {[['Gol', 'Remate - Gol'], ['Atajado', 'Remate - Atajado'], ['Desviado', 'Remate - Desviado'], ['Rebatido', 'Remate - Rebatido'], ['Recuperación', 'Recuperación'], ['Pérdida', 'Pérdida'], ['Pase incompleto', 'Pase Incompleto'], ['Duelo of. ganado', 'Duelo OFE Ganado'], ['Duelo of. perdido', 'Duelo OFE Perdido'], ['Duelo def. ganado', 'Duelo DEF Ganado'], ['Duelo def. perdido', 'Duelo DEF Perdido'], ['Falta', 'Falta cometida'], ['Lateral', 'Lateral'], ['Córner', 'Córner']].map(([t, acc]) => (
              <span key={t}><i style={{ background: getColorAccion(acc) }} />{t}</span>
            ))}
          </div>
          {ACCIONES_MAPA.map(([clave, titulo, expl]) => {
            const filtrar = (lista) => lista.filter((e) => coincideAccion(e.accion, clave));
            const nos = filtrar(propios); const riv = filtrar(rivales);
            return (
              <div key={clave} className="inf-par">
                <h3>{titulo}</h3>
                <p className="inf-expl">{expl}</p>
                <div className="inf-grilla-canchas">
                  <CanchaAccion titulo={titulo} eventos={nos} equipo="Propio" nombreEquipo={nombrePropio} color={VERDE} />
                  <CanchaAccion titulo={titulo} eventos={riv} equipo="Rival" nombreEquipo={nombreRival} color={ROJO} />
                </div>
              </div>
            );
          })}

          <div className="inf-par">
            <h3>Mapa de tiros (xG)</h3>
            <p className="inf-expl">Cada tiro, con su tamaño según cuánto valía: más grande = más chance de gol. Cuadrado = gol, círculo azul = atajado, gris = afuera.</p>
            <div className="inf-grilla-canchas">
              {[['Propio', nombrePropio, VERDE], ['Rival', nombreRival, ROJO]].map(([eq, nom, col]) => {
                const tiros = rematesDetalle.filter((r) => (eq === 'Propio' ? r.equipo === 'Propio' : r.equipo !== 'Propio'));
                const xg = tiros.reduce((t, r) => t + Number(r.xgCalculado || 0), 0);
                return (
                  <figure key={eq} className="inf-fig">
                    <figcaption><b>Tiros</b><span style={{ color: col }}>{nom} · {tiros.length} tiros · xG {xg.toFixed(2)}</span></figcaption>
                    <Cancha>
                      {tiros.map((r, i) => {
                        const p = xy(r); if (!p) return null;
                        const tam = 1.6 + Math.min(4.5, Number(r.xgCalculado || 0) * 9);
                        if (esGol(r.accion)) return <rect key={r.id || i} x={p[0] - tam} y={p[1] - tam} width={tam * 2} height={tam * 2} fill={VERDE} stroke="#0f172a" strokeWidth="0.4" />;
                        return <circle key={r.id || i} cx={p[0]} cy={p[1]} r={tam} fill={r.accion === 'Remate - Atajado' ? '#3b82f6' : '#94a3b8'} fillOpacity="0.85" stroke="#0f172a" strokeWidth="0.35" />;
                      })}
                    </Cancha>
                    <Flecha ataca={eq === 'Propio' ? 'der' : 'izq'} />
                  </figure>
                );
              })}
            </div>
          </div>

          <div className="inf-par">
            <h3>Transiciones: de recuperar a rematar</h3>
            <p className="inf-expl">Cada flecha es una jugada nuestra que empezó con una recuperación (punto verde) y terminó en remate (punto blanco). Muestra cuánto y desde dónde lastimamos de contra.</p>
            <figure className="inf-fig inf-fig-sola">
              <figcaption><b>Transiciones</b><span style={{ color: VERDE }}>{nombrePropio} · {(a.transiciones || []).filter((t) => t.remate).length}</span></figcaption>
              <Cancha>
                <defs><marker id="inf-punta" markerWidth="6" markerHeight="5" refX="5" refY="2.5" orient="auto"><polygon points="0 0, 6 2.5, 0 5" fill={VERDE} /></marker></defs>
                {(a.transiciones || []).filter((t) => t.remate).map((t, i) => {
                  const r = xy(t.recuperacion); const f = xy(t.remate); if (!r || !f) return null;
                  return <g key={i}><line x1={r[0]} y1={r[1]} x2={f[0]} y2={f[1]} stroke={VERDE} strokeWidth="0.8" strokeDasharray="2 1.5" markerEnd="url(#inf-punta)" /><circle cx={r[0]} cy={r[1]} r="1.8" fill={VERDE} /><circle cx={f[0]} cy={f[1]} r="2" fill="#fff" stroke="#0f172a" strokeWidth="0.5" /></g>;
                })}
              </Cancha>
              <Flecha ataca="der" />
            </figure>
          </div>

          <div className="inf-par">
            <h3>Pelota parada por zona</h3>
            <p className="inf-expl">La cancha dividida en 12 sectores. En cada uno: cuántas pelotas paradas a favor sacamos desde ahí y cuántas terminaron en remate (remates / jugadas). Más verde = más efectivo.</p>
            <figure className="inf-fig inf-fig-sola">
              <Cancha>
                {['Z1', 'Z2', 'Z3', 'Z4'].map((zx, ci) => ['I', 'C', 'D'].map((zy, ri) => {
                  const d = (a.abpMicroZonas || {})[`${zx}-${zy}`];
                  const ef = d && d.favor > 0 ? d.rematesGenerados / d.favor : 0;
                  return <g key={`${zx}${zy}`}><rect x={ci * 50} y={ri * 33.33} width="50" height="33.33" fill={`rgba(21,128,61,${ef * 0.6})`} stroke="#c9d6cd" strokeWidth="0.3" />{d && d.favor > 0 && <text x={ci * 50 + 25} y={ri * 33.33 + 19} fontSize="7" textAnchor="middle" fontWeight="700" fill="#0f172a">{d.rematesGenerados}/{d.favor}</text>}</g>;
                }))}
              </Cancha>
              <Flecha ataca="der" />
            </figure>
          </div>

          <div className="inf-par">
            <h3>Volumen de juego por zona</h3>
            <p className="inf-expl">Cuántas acciones hizo cada equipo en cada uno de los 12 sectores. Más oscuro = más acciones ahí: muestra por dónde pasó el juego de cada uno.</p>
            <div className="inf-grilla-canchas">
              {[['Propio', nombrePropio, '21,128,61', propios], ['Rival', nombreRival, '220,38,38', rivales]].map(([eq, nom, rgb, lista]) => {
                const cuenta = {}; lista.forEach((e) => { const p = xy(e); if (!p) return; const k = `${Math.min(3, Math.floor(p[0] / 50))}-${Math.min(2, Math.floor(p[1] / 33.34))}`; cuenta[k] = (cuenta[k] || 0) + 1; });
                const max = Math.max(1, ...Object.values(cuenta));
                return (
                  <figure key={eq} className="inf-fig">
                    <figcaption><b>Acciones por zona</b><span style={{ color: `rgb(${rgb})` }}>{nom} · {lista.length}</span></figcaption>
                    <Cancha>
                      {[0, 1, 2, 3].map((c) => [0, 1, 2].map((r) => {
                        const v = cuenta[`${c}-${r}`] || 0;
                        return <g key={`${c}${r}`}><rect x={c * 50} y={r * 33.33} width="50" height="33.33" fill={`rgba(${rgb},${(v / max) * 0.55})`} stroke="#c9d6cd" strokeWidth="0.3" />{v > 0 && <text x={c * 50 + 25} y={r * 33.33 + 20} fontSize="8" textAnchor="middle" fontWeight="700" fill="#0f172a">{v}</text>}</g>;
                      }))}
                    </Cancha>
                    <Flecha ataca={eq === 'Propio' ? 'der' : 'izq'} />
                  </figure>
                );
              })}
            </div>
          </div>
        </Seccion>

        {/* ── JUGADORES ── */}
        <Seccion n={N('jugadores')} titulo="Rendimiento de cada jugador" nueva
          que="Ordenados por rating. El rating va de 1 a 10 (6 es un partido normal) y mezcla todo lo que hizo cada uno en el tiempo que jugó.">
          <table className="inf-tabla inf-chica inf-jug">
            <thead><tr><th>Jugador</th><th>Rol</th><th>Min</th><th>Rating</th><th>+/-</th><th>Rem (G)</th><th>Pases clave</th><th>xG build.</th><th>Oc. fall.</th><th>Duelos of.</th><th>Duelos def.</th><th>Of. s/p</th><th>Def. s/p</th><th>Rec</th><th>Pérd</th><th>Pases inc.</th><th>Faltas</th><th>Tarj.</th></tr></thead>
            <tbody>{campo.map((j) => (
              <tr key={j.id}>
                <td><b>{(j.apellido || j.nombre || '').toUpperCase()}</b>{j.dorsal != null ? <small> {j.dorsal}</small> : ''}</td>
                <td>{String(j.rol || '').replace('MURO DEFENSIVO', 'MURO DEF.')}</td><td>{j.minutos}'</td>
                <td className={`inf-num ${j.impacto !== '-' && j.impacto >= 7 ? 'mas' : ''}`}>{j.impacto === '-' ? '-' : Number(j.impacto).toFixed(1)}</td>
                <td>{j.plusMinus > 0 ? '+' : ''}{j.plusMinus}</td>
                <td>{j.remates} ({j.goles})</td><td>{j.pasesClave}</td><td>{Number(j.xgBuildup || 0).toFixed(2)}</td><td>{j.ocasionesFalladas}</td>
                <td>{j.duelosOfeGan}/{j.duelosOfeTot}</td><td>{j.duelosDefGan}/{j.duelosDefTot}</td><td>{j.duelosOfeIndGan}/{j.duelosOfeIndTot}</td><td>{j.duelosDefIndGan}/{j.duelosDefIndTot}</td>
                <td>{j.rec}</td><td>{j.perdidas}</td><td>{j.pasesIncompletos}</td>
                <td>{j.faltas || 0}/{(j.eventos || []).filter((e) => e.accion === 'Falta recibida' || e.accion === 'Penal a favor').length}</td>
                <td>{j.amarillas || 0}/{j.rojas || 0}</td>
              </tr>
            ))}</tbody>
          </table>
          <dl className="inf-glosa">
            <dt>Rol</dt><dd>Lo que más hizo en el partido: <i>Finalizador</i> (remató mucho), <i>Generador</i> (armó jugadas de gol), <i>Muro defensivo</i> (recuperó mucho) o <i>Mixto</i>.</dd>
            <dt>+/-</dt><dd>Goles a favor menos goles en contra mientras estuvo en cancha.</dd>
            <dt>Rem (G)</dt><dd>Remates y, entre paréntesis, goles.</dd>
            <dt>Pases clave</dt><dd>Pases que dejaron a un compañero en situación de remate.</dd>
            <dt>xG build.</dt><dd>Cuánto peligro (en xG) ayudó a construir con sus pases, aunque no haya rematado.</dd>
            <dt>Duelos</dt><dd>Ganados / disputados. "s/p" = sin pelota (desmarques y marcas).</dd>
            <dt>Faltas</dt><dd>Cometidas / recibidas.</dd>
            <dt>Tarj.</dt><dd>Amarillas / rojas.</dd>
          </dl>

          {arqueros.length > 0 && (
            <>
              <h3>Arqueros</h3>
              <table className="inf-tabla inf-chica">
                <thead><tr><th>Arquero</th><th>Min</th><th>Rating</th><th>+/-</th><th>Goles recibidos</th><th>Atajadas</th><th>% atajadas</th><th>Tiros recibidos</th><th>xG inicio</th><th>Pases inc.</th><th>Faltas</th><th>Tarj.</th></tr></thead>
                <tbody>{arqueros.map((j) => (
                  <tr key={j.id}>
                    <td><b>{j.dorsal != null ? `${j.dorsal} · ` : ''}{(j.apellido || j.nombre || '').toUpperCase()}</b></td>
                    <td>{j.minutos}'</td><td>{j.impacto === '-' ? '-' : Number(j.impacto).toFixed(1)}</td><td>{j.plusMinus > 0 ? '+' : ''}{j.plusMinus}</td>
                    <td>{j.golesRecibidos ?? 0}</td><td>{j.atajadas ?? 0}</td><td>{porcentaje(j.atajadas || 0, j.tirosRecibidos || 0)}</td><td>{j.tirosRecibidos ?? 0}</td>
                    <td>{Number(j.xgBuildup || 0).toFixed(2)}</td><td>{j.pasesIncompletos}</td><td>{j.faltas || 0}</td><td>{j.amarillas || 0}/{j.rojas || 0}</td>
                  </tr>
                ))}</tbody>
              </table>
              <p className="inf-expl">% atajadas = de los tiros que fueron al arco, cuántos sacó. xG inicio = peligro que generó con sus saques y pases.</p>
            </>
          )}
        </Seccion>

        {/* ── QUINTETOS ── */}
        <Seccion n={N('quintetos')} titulo="Rendimiento por quinteto" que="Cómo le fue al equipo con cada combinación de 5 jugadores en cancha, de la que más jugó a la que menos. Sirve para ver qué formaciones funcionaron mejor.">
          {quintetos.length === 0 ? <p className="inf-vacio">No hay suficientes datos de cambios para armar los quintetos.</p> : (
            <table className="inf-tabla inf-chica">
              <thead><tr><th>Rating</th><th>Quinteto</th><th>Min</th><th>Goles (F-C)</th><th>Remates (F-C)</th><th>Rec - Pérd</th><th>Faltas (R-C)</th><th>Tarj.</th><th>+/-</th></tr></thead>
              <tbody>{quintetos.map((q, i) => {
                const r = ratingQuinteto(q); const dif = (q.golesFavor || 0) - (q.golesContra || 0);
                return (
                  <tr key={i}>
                    <td className={`inf-num ${r !== '-' && Number(r) >= 6 ? 'mas' : ''}`}>{r === '-' ? '-' : Number(r).toFixed(1)}</td>
                    <td className="inf-izq">{(q.ids || []).map((id) => { const j = jugadores.find((x) => String(x.id) === String(id)); return j ? (j.apellido || j.nombre || '').toUpperCase() : '?'; }).join(' · ')}</td>
                    <td>{Number(q.minutos || 0).toFixed(1)}'</td><td>{q.golesFavor || 0} - {q.golesContra || 0}</td><td>{q.rematesFavor || 0} - {q.rematesContra || 0}</td>
                    <td>{q.recuperaciones || 0} - {q.perdidas || 0}</td><td>{q.faltasRecibidas || 0} - {q.faltasCometidas || 0}</td><td>{q.amarillas || 0}/{q.rojas || 0}</td><td>{dif > 0 ? '+' : ''}{dif}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          )}
          <p className="inf-expl">F = a favor, C = en contra, R = recibidas. El rating del quinteto parte de 6 y sube o baja según goles, remates y contragolpes, en proporción a los minutos que estuvo junto.</p>
        </Seccion>

        {/* ── REMATES ── */}
        <Seccion n={N('remates')} titulo="Todos los remates" que="Cada tiro del partido, en orden, con la distancia al arco y lo que valía (xG)." nueva>
          {['PT', 'ST'].map((p) => {
            const lista = ordenarCronologico(rematesDetalle.filter((r) => (r.periodo === 'ST' ? 'ST' : 'PT') === p));
            if (!lista.length) return null;
            return (
              <div key={p}>
                <h3>{p === 'PT' ? 'Primer tiempo' : 'Segundo tiempo'} · {lista.length} remates</h3>
                <table className="inf-tabla inf-chica">
                  <thead><tr><th>Min</th><th>Equipo</th><th>Jugador</th><th>Resultado</th><th>Distancia</th><th>xG</th></tr></thead>
                  <tbody>{lista.map((r, i) => (
                    <tr key={r.id || i} className={esGol(r.accion) ? 'inf-fila-gol' : ''}>
                      <td>{r.minuto}'</td><td><span className={r.equipo === 'Propio' ? 'inf-chip nos' : 'inf-chip riv'}>{r.equipo === 'Propio' ? 'Nosotros' : 'Rival'}</span></td>
                      <td>{r.equipo === 'Propio' ? (r.jugadorNombre || '').toUpperCase() : 'Rival'}</td>
                      <td>{String(r.accion || '').replace('Remate - ', '')}</td><td>{r.distanciaMetros} m</td><td>{r.xgCalculado}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            );
          })}
        </Seccion>

        {/* ── CRONOLOGÍA ── */}
        <Seccion n={N('cronologia')} titulo="Cronología completa" que={`Todas las acciones cargadas (${cronologia.length}), minuto a minuto.`} nueva>
          <table className="inf-tabla inf-mini">
            <thead><tr><th>T</th><th>Min</th><th>Equipo</th><th>Acción</th><th>Jugador</th><th>Zona</th></tr></thead>
            <tbody>{cronologia.map((e, i) => {
              const z = zonaDe(e, e.equipo === 'Propio' ? 'Propio' : 'Rival');
              return (
                <tr key={e.id || i} className={esGol(e.accion) ? 'inf-fila-gol' : ''}>
                  <td>{e.periodo === 'ST' ? '2º' : '1º'}</td>
                  <td>{e.minuto ?? '—'}'{e.segundos ? String(e.segundos).padStart(2, '0') : ''}</td>
                  <td><span className={e.equipo === 'Propio' ? 'inf-chip nos' : 'inf-chip riv'}>{e.equipo === 'Propio' ? 'Nos.' : 'Rival'}</span></td>
                  <td>{e.accion}</td>
                  <td>{e.equipo === 'Propio' ? nombre(e.id_jugador) : '—'}</td>
                  <td>{z ? `${z.zona}${ladoDe(e, e.equipo === 'Propio' ? 'Propio' : 'Rival') ? ` · ${ladoDe(e, e.equipo === 'Propio' ? 'Propio' : 'Rival')}` : ''}` : '—'}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </Seccion>

        {/* ── GLOSARIO ── */}
        <Seccion n={N('glosario')} titulo="Glosario" que="Todos los términos del informe, en criollo." nueva>
          <dl className="inf-glosa inf-glosa-larga">
            <dt>xG (goles esperados)</dt><dd>Probabilidad de gol de cada remate según desde dónde se tiró. Sumados, dicen cuántos goles "merecía" cada equipo.</dd>
            <dt>Índice de control</dt><dd>Quién manejó el partido: 40% peligro creado (xG), 30% territorio y 30% duelos ganados.</dd>
            <dt>Calidad de posesión</dt><dd>De cada 100 ataques, cuántos terminaron en remate y cuántos en gol.</dd>
            <dt>Dominio territorial</dt><dd>Porcentaje de nuestras acciones en campo rival.</dd>
            <dt>Índice de caos</dt><dd>Pérdidas, duelos y contragolpes por ataque. Alto = partido de ida y vuelta.</dd>
            <dt>Z1, Z2, Z3, Z4</dt><dd>Las cuatro franjas de la cancha desde el arco propio: salida, elaboración, ataque y finalización.</dd>
            <dt>Recuperación alta</dt><dd>Robar la pelota en campo rival, cerca de su arco.</dd>
            <dt>Pérdida peligrosa</dt><dd>Perder la pelota cerca de nuestro arco, dejando al rival en situación de gol.</dd>
            <dt>Duelo ofensivo / defensivo</dt><dd>Mano a mano con pelota (atacando) o contra quien la tiene (defendiendo).</dd>
            <dt>Duelo sin pelota</dt><dd>Pelea por la posición sin la pelota: desmarques, bloqueos, marcas.</dd>
            <dt>Transición</dt><dd>Pasar de defender a atacar rápido después de recuperar (contragolpe).</dd>
            <dt>ABP</dt><dd>Acción a balón parado: córner, lateral, tiro libre, penal.</dd>
            <dt>Ocasión fallada</dt><dd>Situación clara de gol que no llegó a ser remate.</dd>
            <dt>Pase clave</dt><dd>Último pase antes de un remate.</dd>
            <dt>xG buildup</dt><dd>Peligro que un jugador ayudó a construir con sus pases.</dd>
            <dt>Rating</dt><dd>Nota de 1 a 10 del partido de cada jugador (6 = normal), según todo lo que hizo en sus minutos.</dd>
            <dt>+/-</dt><dd>Goles a favor menos en contra con el jugador (o el quinteto) en cancha.</dd>
            <dt>Asimetría (5v4, 4v5…)</dt><dd>Momentos con distinta cantidad de jugadores: arquero jugador, expulsiones.</dd>
          </dl>
          <p className="inf-pie">Informe generado con Virtual.Club el {new Date().toLocaleDateString('es-AR')}. Los datos salen de las acciones cargadas en el partido.</p>
        </Seccion>
      </article>
    </div>,
    document.body,
  );
}
