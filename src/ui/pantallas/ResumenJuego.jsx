import React from 'react';
import { Icono } from '../../iconos';
import Expl from '../../components/analisis/Expl';

/* RESUMEN POR PARTIDO · Avanzada · pestaña "El juego" (interfaz moderna).
 * Las mismas cuentas que las tarjetas de siempre (pages/Resumen.jsx), en
 * tarjetas parejas: nosotros a la izquierda en verde, el rival a la derecha
 * en rojo, y una barra que dice quién sacó ventaja. */

const pct = (g, t) => (t > 0 ? `${Math.round((g / t) * 100)}%` : '–');

function Cara({ t, a, b, fmt = (x) => x }) {
  const na = Number(a) || 0, nb = Number(b) || 0, tot = na + nb;
  return (
    <div className="rj-cara">
      <div className="rj-cara-num"><b className="m-numero nos">{fmt(a)}</b><span>{t}</span><b className="m-numero riv">{fmt(b)}</b></div>
      <div className="rj-barra">{tot > 0 && <><i className="nos" style={{ width: `${(na / tot) * 100}%` }} /><i className="riv" style={{ width: `${(nb / tot) * 100}%` }} /></>}</div>
    </div>
  );
}
const Fila = ({ t, v, tono }) => <div className="rj-fila"><span>{t}</span><b className={tono}>{v}</b></div>;
const Zonas = ({ t, z }) => (
  <div className="rj-zonas"><span className="m-rotulo">{t}</span>
    <div>{[['Z1', 'Salida'], ['Z2', 'Elaboración'], ['Z3', 'Ataque'], ['Z4', 'Definición']].map(([k, n], i) => (
      <span key={k} className={i === 0 ? 'peligro' : ''}><b className="m-numero">{z[k.toLowerCase()] ?? 0}</b><small>{k} · {n}</small></span>
    ))}</div>
  </div>
);
const Tarjeta = ({ ico, t, sub, explicar, ayuda, children }) => (
  <section className="m-card rj-tarjeta">
    <div className="mb-cab"><span className="mb-rotulo"><Icono nombre={ico} size={15} />{t}</span></div>
    {sub && <p className="rj-sub">{sub}</p>}
    {ayuda && <Expl on={explicar}>{ayuda}</Expl>}
    {children}
  </section>
);
const Origen = ({ datos, vacio }) => (datos?.length
  ? <div className="rj-origen">{datos.map((d) => <Fila key={d.name} t={d.name} v={d.value} />)}</div>
  : <p className="rj-sub">{vacio}</p>);

export default function ResumenJuego({ a, explicar }) {
  const p = a.stats.propio, r = a.stats.rival, d = a.duelos, m = a.modificadoresRemate || {};
  const golesTL = a.dataOrigenGol?.find((x) => x.name === 'Tiro Libre')?.value || 0;
  return (
    <div className="rj-grilla">
      <Tarjeta ico="objetivo" t="Remates" sub="Nosotros a la izquierda, el rival a la derecha." explicar={explicar}
        ayuda="xG = goles esperados: cuántos goles valían las chances según desde dónde se remató.">
        <Cara t="Remates" a={p.remates} b={r.remates} />
        <Cara t="Al arco" a={p.goles + p.atajados} b={r.goles + r.atajados} />
        <Cara t="Goles" a={p.goles} b={r.goles} />
        <Cara t="xG" a={a.xgPropio} b={a.xgRival} fmt={(x) => Number(x).toFixed(2)} />
        <Cara t="Atajados" a={p.atajados} b={r.atajados} />
        <Cara t="Afuera" a={p.desviados} b={r.desviados} />
      </Tarjeta>

      <Tarjeta ico="origenGoles" t="De dónde salieron los goles" sub="El tipo de jugada de cada gol." explicar={explicar}
        ayuda="Ataque posicional, contraataque, pelota parada… para los nuestros y para los que nos hicieron.">
        <div className="rj-dos">
          <div><span className="m-rotulo nos">Nuestros · {p.goles}</span><Origen datos={a.dataOrigenGol} vacio="Sin goles." /></div>
          <div><span className="m-rotulo riv">Del rival · {r.goles}</span><Origen datos={a.dataOrigenGolRival} vacio="No nos hicieron goles." /></div>
        </div>
      </Tarjeta>

      <Tarjeta ico="rayo" t="Eficiencia ofensiva" sub="Qué tan bien aprovechamos lo que generamos." explicar={explicar}
        ayuda="xG por remate = calidad promedio de cada tiro (más de 0,15 es bueno). Goles vs xG: positivo = definimos mejor de lo esperado. Duelos ofensivos = mano a mano atacando.">
        <Fila t="xG por remate" v={a.xgPorRemate} tono={a.xgPorRemate > 0.15 ? 'ok' : ''} />
        <Fila t="Goles vs xG" v={`${a.golesVsXg > 0 ? '+' : ''}${a.golesVsXg}`} tono={a.golesVsXg > 0 ? 'ok' : 'mal'} />
        <Fila t="Efectividad de tiro" v={`${a.eficaciaTiro}%`} />
        <Fila t="Duelos ofensivos ganados" v={`${d.ofensivos.ganados} de ${d.ofensivos.total} · ${pct(d.ofensivos.ganados, d.ofensivos.total)}`} />
        <Fila t="Duelos sin pelota ganados" v={`${d.ofensivosInd.ganados} de ${d.ofensivosInd.total} · ${pct(d.ofensivosInd.ganados, d.ofensivosInd.total)}`} />
      </Tarjeta>

      <Tarjeta ico="escudo" t="Eficiencia defensiva" sub="Lo que recuperamos y dónde perdimos la pelota." explicar={explicar}
        ayuda="Recuperaciones altas = robos en campo rival. Pérdidas peligrosas = pelotas perdidas cerca de nuestro arco. Abajo, dónde perdimos la pelota: Z1 (salida) es la más peligrosa.">
        <Fila t="Duelos defensivos ganados" v={`${d.defensivos.ganados} de ${d.defensivos.total} · ${pct(d.defensivos.ganados, d.defensivos.total)}`} />
        <Fila t="Duelos sin pelota ganados" v={`${d.defensivosInd.ganados} de ${d.defensivosInd.total} · ${pct(d.defensivosInd.ganados, d.defensivosInd.total)}`} />
        <Fila t="Recuperaciones" v={p.rec} />
        <Fila t="Recuperaciones altas" v={p.recAltas} tono="ok" />
        <Fila t="Pérdidas peligrosas" v={p.perdidasPeligrosas} tono={p.perdidasPeligrosas > 3 ? 'mal' : 'ok'} />
        <Zonas t="Pérdidas por zona" z={p.zonasPerdidas} />
      </Tarjeta>

      <Tarjeta ico="bandera" t="Pelota parada" sub="A favor y en contra; remates en los 10 s siguientes." explicar={explicar}
        ayuda="ABP = pelota parada. El detalle por zona está en la pestaña En la cancha → Pelota parada.">
        <Cara t="Córners" a={a.abp.corners.favor} b={a.abp.corners.contra} />
        <Cara t="Laterales" a={a.abp.laterales.favor} b={a.abp.laterales.contra} />
        <Fila t="Córners que terminaron en remate" v={`${a.abp.corners.rematesGenerados} de ${a.abp.corners.favor} · ${pct(a.abp.corners.rematesGenerados, a.abp.corners.favor)}`} />
        <Fila t="Laterales que terminaron en remate" v={`${a.abp.laterales.rematesGenerados} de ${a.abp.laterales.favor} · ${pct(a.abp.laterales.rematesGenerados, a.abp.laterales.favor)}`} />
        <Fila t="Goles de tiro libre" v={`${golesTL} de ${p.tirosLibres}`} />
      </Tarjeta>

      <Tarjeta ico="mira" t="Perfil de remate" sub="Desde dónde rematamos." explicar={explicar}
        ayuda="Por el centro o por las bandas, de cerca o de lejos. Los del centro y de cerca valen más.">
        <div className="rj-cuadros">
          {[['Por el centro', a.perfilRemate.centro], ['Por banda', a.perfilRemate.banda], ['De cerca', a.perfilRemate.cerca], ['De lejos', a.perfilRemate.lejos]].map(([t, n]) => (
            <span key={t}><b className="m-numero">{n}</b><small>{t}</small></span>
          ))}
        </div>
        <span className="m-rotulo">Situación del remate</span>
        <Fila t="Al segundo palo" v={m['2do Palo'] || 0} /><Fila t="Mano a mano" v={m['Mano a Mano'] || 0} />
        <Fila t="De punteo" v={m['Punteo'] || 0} /><Fila t="Bajo presión" v={m['Bajo Presión'] || 0} /><Fila t="De espaldas" v={m['De Espaldas'] || 0} />
      </Tarjeta>

      <Tarjeta ico="tarjetas" t="Disciplina" sub="Desde la 6ª falta de un tiempo, cada falta es doble penal." explicar={explicar}>
        <Cara t="Faltas" a={p.faltas} b={r.faltas} /><Cara t="Amarillas" a={p.amarillas} b={r.amarillas} /><Cara t="Rojas" a={p.rojas} b={r.rojas} />
      </Tarjeta>

      <Tarjeta ico="enviar" t="Distribución" sub="Pases que no llegaron y ocasiones que no terminaron en remate." explicar={explicar}
        ayuda="Abajo, en qué franja erramos los pases: Z1 (salida) es la más peligrosa.">
        <Fila t="Pases incompletos" v={p.pasesIncompletos} />
        <Fila t="Ocasiones falladas" v={p.ocasionesFalladas} />
        <Zonas t="Pases errados por zona" z={p.zonasPasesInc} />
      </Tarjeta>
    </div>
  );
}
