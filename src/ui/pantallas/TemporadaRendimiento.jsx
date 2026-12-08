import React from 'react';
import { Cara, Fila, Zonas, Tarjeta } from './tarjetasAnalisis';

/* RESUMEN DE TEMPORADA · pestaña "Rendimiento" (interfaz moderna).
 * Las mismas cuentas que las tarjetas de siempre de pages/Temporada.jsx
 * (eficiencia ofensiva y defensiva, pelota parada, perfil de remate), en
 * tarjetas parejas como las del Resumen por partido. */

const pct = (g, t) => (t > 0 ? `${Math.round((g / t) * 100)}%` : '–');

export default function TemporadaRendimiento({ a, explicar }) {
  const dp = a.desgloseRemates.propio, dr = a.desgloseRemates.rival, s = a.statsAdicionales, e = a.statsEquipo;
  const rematesRival = dr.goles + dr.atajados + dr.desviados + dr.rebatidos;
  const xgRemate = a.rematesPropiosTotales > 0 ? e.xgTotal / a.rematesPropiosTotales : 0;
  const golesVsXg = a.golesPropiosTotales - e.xgTotal;
  const golesTL = a.dataOrigenGol?.find((x) => x.name === 'Tiro Libre')?.value || 0;
  return (
    <div className="rj-grilla">
      <Tarjeta ico="objetivo" t="Remates de la temporada" sub="Nosotros a la izquierda, los rivales a la derecha." explicar={explicar}
        ayuda="xG = goles esperados: cuántos goles valían las chances según desde dónde se remató.">
        <Cara t="Remates" a={a.rematesPropiosTotales} b={rematesRival} />
        <Cara t="Goles" a={dp.goles} b={dr.goles} />
        <Cara t="xG" a={e.xgTotal} b={e.xgRival} fmt={(x) => Number(x || 0).toFixed(2)} />
        <Cara t="Atajados" a={dp.atajados} b={dr.atajados} />
        <Cara t="Afuera" a={dp.desviados} b={dr.desviados} />
        <Cara t="Rebatidos" a={dp.rebatidos} b={dr.rebatidos} />
      </Tarjeta>

      <Tarjeta ico="rayo" t="Eficiencia ofensiva" sub="Qué tan bien aprovechamos lo que generamos." explicar={explicar}
        ayuda="xG por remate = calidad promedio de cada tiro (más de 0,15 es bueno). Goles vs xG: positivo = definimos mejor de lo esperado.">
        <Fila t="xG por remate" v={xgRemate.toFixed(2)} tono={xgRemate > 0.15 ? 'ok' : ''} />
        <Fila t="Goles vs xG" v={`${golesVsXg > 0 ? '+' : ''}${golesVsXg.toFixed(2)}`} tono={golesVsXg > 0 ? 'ok' : golesVsXg < 0 ? 'mal' : ''} />
        <Fila t="Efectividad de tiro" v={pct(a.golesPropiosTotales, a.rematesPropiosTotales)} />
        <Fila t="Duelos ofensivos ganados" v={`${s.duelosOfeGanados} de ${s.duelosOfeTotales} · ${pct(s.duelosOfeGanados, s.duelosOfeTotales)}`} />
      </Tarjeta>

      <Tarjeta ico="escudo" t="Defensa" sub="Lo que recuperamos y lo que perdimos cerca del arco." explicar={explicar}
        ayuda="Recuperaciones altas = robos en campo rival. Pérdidas peligrosas = pelotas perdidas cerca de nuestro arco (más de 3 por partido es mucho).">
        <Fila t="Duelos defensivos ganados" v={`${s.duelosDefGanados} de ${s.duelosDefTotales} · ${pct(s.duelosDefGanados, s.duelosDefTotales)}`} />
        <Fila t="Recuperaciones" v={s.recuperaciones} />
        <Fila t="Recuperaciones altas" v={s.recuperacionesAltas} tono="ok" />
        <Fila t="Pérdidas peligrosas" v={s.perdidasPeligrosas} tono={s.perdidasPeligrosas > e.partidosJugados * 3 ? 'mal' : 'ok'} />
      </Tarjeta>

      <Tarjeta ico="bandera" t="Pelota parada" sub="A favor y en contra; remates en los 10 s siguientes." explicar={explicar}
        ayuda="ABP = pelota parada, con la misma regla que el Resumen por partido. Abajo, desde qué franja sacamos los laterales (Z4 = cerca del arco rival).">
        <Cara t="Córners" a={a.abp.corners.favor} b={a.abp.corners.contra} />
        <Cara t="Laterales" a={a.abp.laterales.favor} b={a.abp.laterales.contra} />
        <Fila t="Córners que terminaron en remate" v={`${a.abp.corners.rematesGenerados} de ${a.abp.corners.favor} · ${pct(a.abp.corners.rematesGenerados, a.abp.corners.favor)}`} />
        <Fila t="Laterales que terminaron en remate" v={`${a.abp.laterales.rematesGenerados} de ${a.abp.laterales.favor} · ${pct(a.abp.laterales.rematesGenerados, a.abp.laterales.favor)}`} />
        <Fila t="Goles de tiro libre" v={golesTL} />
        <Zonas t="Laterales a favor por zona" z={a.abp.zonasLatFavor} peligro={false} />
      </Tarjeta>

      <Tarjeta ico="mira" t="Perfil de remate" sub="Desde dónde rematamos en la temporada." explicar={explicar}
        ayuda="Por el centro o por las bandas, de cerca o de lejos. Los del centro y de cerca valen más.">
        <div className="rj-cuadros">
          {[['Por el centro', a.perfilRemate.centro], ['Por banda', a.perfilRemate.banda], ['De cerca', a.perfilRemate.cerca], ['De lejos', a.perfilRemate.lejos]].map(([t, n]) => (
            <span key={t}><b className="m-numero">{n}</b><small>{t}</small></span>
          ))}
        </div>
      </Tarjeta>
    </div>
  );
}
