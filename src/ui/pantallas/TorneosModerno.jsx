import React from 'react';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { Icono } from '../../iconos';
import { EscudoClub } from '../ShellModerno';

/* MIS TORNEOS · interfaz moderna (parte 1: cabecera, resumen y tabla)
 *
 * Sólo la vista. Los datos, la tabla (utils/analisisTorneo), las ruedas, la
 * sincronización, los modales y las demás solapas siguen en
 * pages/Torneos.jsx. Resultados V / E / D: verde, gris y rojo fijos.
 */

const CLASE_RES = { V: 'oc-g', E: 'oc-e', D: 'oc-p' };
const RotuloRes = { V: 'Ganó', E: 'Empató', D: 'Perdió' };
const ESTILO_TOOLTIP = { backgroundColor: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--tx)' };

export function TorneosCabecera({ v }) {
  const {
    categoriasUnicas, filtroCategoria, setFiltroCategoria, torneosFiltrados, torneoActivo, elegirTorneo, hayRuedas, filtroRueda, setFiltroRueda,
    abrirModalRuedas, nuevoTorneo, ptsTotales, stats, eficacia, vallasInvictas, resumenRacha, ventanaRacha, setVentanaRacha, mejorRacha,
    chartDataLocalia, chartDataEvolucion, esCopa, tab, setTab, hayTabla, hayCampana, abrirPlaca, abrirSync, agregarFecha,
  } = v;
  const tabs = [['posiciones', esCopa ? 'Llave' : 'Posiciones'], ['fixture', 'Fixture'], ['reporte', 'Reporte'], ['comparar', 'Comparar'], ['miequipo', 'Mi equipo']];

  return (
    <div className="tn">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Competición · Gestor de competición</div>
          <h1 className="m-titulo m-titulo-punto">Mis torneos</h1>
        </div>
        <button type="button" className="m-btn m-btn-s" onClick={nuevoTorneo}><Icono nombre="agregar" size={16} />Nuevo torneo</button>
      </div>

      <div className="m-card tn-filtros">
        <label className="np-campo"><span className="m-rotulo">Categoría</span>
          <select className="m-input" value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>{categoriasUnicas.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        </label>
        <label className="np-campo tn-torneo"><span className="m-rotulo">Competición</span>
          <select className="m-input" value={torneoActivo?.id || ''} onChange={(e) => elegirTorneo(e.target.value)}>
            {torneosFiltrados.length === 0 && <option value="">No hay torneos registrados…</option>}
            {torneosFiltrados.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          </select>
        </label>
        {torneoActivo && (
          <div className="np-campo">
            <span className="m-rotulo tn-rueda-rot">Rueda <button type="button" className="mb-enlace" onClick={abrirModalRuedas} title="Configurar cuántas fechas tiene la primera rueda"><Icono nombre="ajustes" size={13} />configurar</button></span>
            {hayRuedas ? (
              <div className="m-seg" role="group" aria-label="Rueda">
                {[['Todas', 'Temporada'], [1, '1.ª rueda'], [2, '2.ª rueda']].map(([val, t]) => <button key={t} type="button" aria-pressed={filtroRueda === val} onClick={() => setFiltroRueda(val)}>{t}</button>)}
              </div>
            ) : <button type="button" className="m-btn m-btn-s" onClick={abrirModalRuedas}>Sin configurar</button>}
          </div>
        )}
      </div>

      {torneoActivo && (
        <>
          <div className="tn-kpis">
            <div className="m-card tn-kpi tn-kpi-pts"><span className="m-rotulo">Puntos</span><span className="m-numero">{ptsTotales}</span><small>{stats.pj} jugados</small></div>
            <div className="m-card tn-kpi"><span className="m-rotulo">V · E · D</span>
              <span className="tn-ved"><b className="ok">{stats.pg}</b><b className="tn-gris">{stats.pe}</b><b className="alerta">{stats.pp}</b></span>
              <small>ganados · empatados · perdidos</small></div>
            <div className="m-card tn-kpi"><span className="m-rotulo">Goles</span><span className="m-numero">{stats.gf}:{stats.gc}</span><small className={stats.gf - stats.gc >= 0 ? 'ok' : 'alerta'}>diferencia {stats.gf - stats.gc > 0 ? '+' : ''}{stats.gf - stats.gc}</small></div>
            <div className="m-card tn-kpi"><span className="m-rotulo">Eficacia</span><span className="m-numero">{eficacia}%</span>
              <div className="mb-barra"><span className="ok" style={{ flexGrow: eficacia }} /><span className="vacio" style={{ flexGrow: 100 - eficacia }} /></div></div>
            <div className="m-card tn-kpi"><span className="m-rotulo">Vallas invictas</span><span className="m-numero">{vallasInvictas}</span><small>partidos sin goles en contra</small></div>
          </div>

          <div className="tn-graficos">
            <section className="m-card tn-forma">
              <div className="mb-cab">
                <span className="mb-rotulo"><Icono nombre="evolucion" size={15} />Estado de forma</span>
                <div className="m-seg">{[5, 10].map((n) => <button key={n} type="button" aria-pressed={ventanaRacha === n} onClick={() => setVentanaRacha(n)}>Últ. {n}</button>)}</div>
              </div>
              {resumenRacha.ventana.length === 0 ? <span className="mb-mut">Aún sin partidos finalizados.</span> : (
                <div className="tn-forma-lista">
                  {resumenRacha.ventana.map((h, i) => (
                    <span key={i} className={`tn-res ${CLASE_RES[h.res] || 'oc-e'}`} title={`${h.jornada ? `${h.jornada} · ` : ''}vs ${h.rival} (${h.condicion}) ${h.gf}-${h.gc} · ${RotuloRes[h.res] || ''}`}>{h.res}</span>
                  ))}
                </div>
              )}
              {resumenRacha.pj > 0 && (
                <div className="tn-forma-pie">
                  <span><b className="ok">{resumenRacha.pg}</b>V <b className="tn-gris">{resumenRacha.pe}</b>E <b className="alerta">{resumenRacha.pp}</b>D</span>
                  <span>{resumenRacha.gf}:{resumenRacha.gc}</span>
                  <span>{resumenRacha.pts}/{resumenRacha.ptsPosibles} pts · {resumenRacha.efectividad}%</span>
                </div>
              )}
              <span className="mb-mut">Mejor racha invicta (histórica): <b style={{ color: 'var(--tx)' }}>{mejorRacha} partidos</b></span>
            </section>

            <section className="m-card">
              <span className="mb-rotulo"><Icono nombre="inicio" size={15} />Eficacia de localía</span>
              <ResponsiveContainer width="100%" height={190}>
                <BarChart data={chartDataLocalia} margin={{ top: 14, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--mut)" tick={{ fill: 'var(--mut)', fontSize: 12, fontWeight: 600 }} />
                  <YAxis stroke="var(--mut)" tick={{ fill: 'var(--mut)', fontSize: 11 }} domain={[0, 100]} tickFormatter={(x) => `${x}%`} />
                  <Tooltip cursor={{ fill: 'var(--s2)' }} contentStyle={ESTILO_TOOLTIP} />
                  <Bar dataKey="Eficacia" fill="var(--q)" radius={[8, 8, 0, 0]} barSize={44} name="Eficacia (%)" />
                </BarChart>
              </ResponsiveContainer>
            </section>

            <section className="m-card">
              <span className="mb-rotulo"><Icono nombre="grafico" size={15} />Evolución de goles</span>
              <ResponsiveContainer width="100%" height={190}>
                <LineChart data={chartDataEvolucion} margin={{ top: 14, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--mut)" tick={{ fill: 'var(--mut)', fontSize: 11 }} />
                  <YAxis stroke="var(--mut)" tick={{ fill: 'var(--mut)', fontSize: 11 }} />
                  <Tooltip contentStyle={ESTILO_TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" />
                  <Line type="monotone" dataKey="GF" stroke="var(--ok)" strokeWidth={3} dot={{ r: 3, fill: 'var(--ok)' }} />
                  <Line type="monotone" dataKey="GC" stroke="var(--alerta)" strokeWidth={3} dot={{ r: 3, fill: 'var(--alerta)' }} />
                </LineChart>
              </ResponsiveContainer>
            </section>
          </div>

          <div className="m-card tn-barra">
            <div className="oc-tabs tn-tabs" role="tablist">
              {tabs.map(([id, t]) => <button key={id} type="button" role="tab" aria-pressed={tab === id} onClick={() => setTab(id)}>{t}</button>)}
            </div>
            <div className="tn-acciones">
              {tab === 'posiciones' && !esCopa && hayTabla && <button type="button" className="m-btn m-btn-s" onClick={() => abrirPlaca('tabla')}><Icono nombre="imagen" size={15} />Placa de la tabla</button>}
              {tab === 'miequipo' && hayCampana && <button type="button" className="m-btn m-btn-s" onClick={() => abrirPlaca('campana')}><Icono nombre="imagen" size={15} />Placa de la campaña</button>}
              <button type="button" className="m-btn m-btn-s" onClick={abrirSync} title="Actualiza resultados, fechas y horarios con el archivo de la liga, sin duplicar partidos"><Icono nombre="actualizar" size={15} />Sincronizar con archivo</button>
              <button type="button" className="m-btn m-btn-p" onClick={agregarFecha}><Icono nombre="agregar" size={15} />Agregar fecha</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function TablaPosicionesModerna({ tabla, modo, setModo, miClub }) {
  const valores = (e) => (modo === 'local'
    ? [e.ptsL, e.pjL, e.pgL, e.peL, e.ppL, e.gfL, e.gcL, e.difLocal, e.rachaLocal]
    : modo === 'visitante'
      ? [e.ptsV, e.pjV, e.pgV, e.peV, e.ppV, e.gfV, e.gcV, e.difVisita, e.rachaVisita]
      : [e.pts, e.pj, e.pg, e.pe, e.pp, e.gf, e.gc, e.difGeneral, e.rachaGeneral]);
  return (
    <section className="m-card oc-card">
      <div className="mb-cab">
        <span className="mb-rotulo"><Icono nombre="lista" size={15} />Tabla de posiciones</span>
        <div className="m-seg" role="group" aria-label="Tabla">
          {[['general', 'General'], ['local', 'De local'], ['visitante', 'De visitante']].map(([id, t]) => <button key={id} type="button" aria-pressed={modo === id} onClick={() => setModo(id)}>{t}</button>)}
        </div>
      </div>
      {tabla.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay datos suficientes para armar la tabla. Añadí resultados al fixture.</div> : (
        <div className="oc-tabla-caja">
          <table className="oc-tabla tn-tabla">
            <thead><tr>{['#', 'Equipo', 'PTS', 'PJ', 'G', 'E', 'P', 'GF', 'GC', 'DIF', 'Forma'].map((h) => <th key={h} className={h === 'Equipo' ? 'izq' : ''}>{h}</th>)}</tr></thead>
            <tbody>
              {tabla.map((e, i) => {
                const [pts, pj, pg, pe, pp, gf, gc, dif, racha] = valores(e);
                const mio = e.nombre === miClub;
                return (
                  <tr key={e.nombre} className={mio ? 'mio' : ''}>
                    <td><span className={i < 4 ? 'oc-pos tn-top' : 'oc-pos'}>{i + 1}</span></td>
                    <td className="izq"><span className="tn-equipo"><EscudoClub url={e.escudo} nombre={e.nombre.replace(/\s*\(.*\)\s*/g, ' ').trim()} chico neutro /><span className="oc-nombre">{e.nombre}</span>{mio && <span className="mb-pastilla ok">Tu club</span>}</span></td>
                    <td className="oc-pts">{pts}</td><td className="oc-mut">{pj}</td><td>{pg}</td><td>{pe}</td><td>{pp}</td><td>{gf}</td><td>{gc}</td>
                    <td className={dif > 0 ? 'oc-pos-dg' : dif < 0 ? 'oc-neg-dg' : ''}>{dif > 0 ? `+${dif}` : dif}</td>
                    <td><span className="oc-forma">{(racha || []).slice(-5).map((r, k) => <span key={k} className={CLASE_RES[r] || 'oc-e'} title={RotuloRes[r]}>{r}</span>)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="ct-ayuda">Forma: <span className="oc-forma"><span className="oc-g">V</span></span> ganó · <span className="oc-forma"><span className="oc-e">E</span></span> empató · <span className="oc-forma"><span className="oc-p">D</span></span> perdió (del más viejo al más reciente).</p>
    </section>
  );
}
