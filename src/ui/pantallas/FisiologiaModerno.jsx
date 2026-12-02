import React, { useMemo, useState } from 'react';
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer, Tooltip, Legend,
  LineChart, Line, XAxis, YAxis, CartesianGrid,
} from 'recharts';
import { Icono } from '../../iconos';
import CargaYRiesgo from '../../components/CargaYRiesgo';
import { REHAB_LIB } from '../../utils/rehab';

/* FISIOLOGÍA · interfaz moderna (cuerpo técnico)
 *
 * Sólo la vista: leer y cargar tomas sigue en pages/Rendimiento.jsx. El
 * jugador y el kiosco ven la pantalla de siempre.
 *
 * Las seis solapas de antes (Resumen, Físico, Kine, Nutri, Equipo, VS)
 * repetían datos; quedan en tres: Jugador (su ficha entera), Plantel
 * (ranking, alertas, posiciones, kinesiología y evolución) y Comparar. El
 * filtro de categoría vale para todo, también para los promedios del equipo. */

const ELITE = { musc: 48.5, adip: 9.0, sum6: 45.0, cmj: 55, abk: 62, broad: 2.60, yoyo: 21.0, visc: 4, imc: 23.0, ed_met: 20 };

const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const fmt = (v, d = 1) => (num(v) == null ? '—' : num(v).toFixed(d).replace('.', ','));
const yoyoDe = (r) => num(r?.y26) ?? num(r?.y25);
const ddmmaa = (iso) => (iso ? `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}/${String(iso).slice(2, 4)}` : '—');
const nombre = (r) => `${r?.jugadores?.apellido || ''}${r?.jugadores?.nombre ? `, ${r.jugadores.nombre}` : ''}`;
const iniciales = (r) => `${(r?.jugadores?.nombre || ' ')[0]}${(r?.jugadores?.apellido || ' ')[0]}`.toUpperCase();
const altura = (v) => (num(v) == null ? '—' : num(v) < 3 ? `${fmt(v, 2)} m` : `${fmt(v, 0)} cm`);
const vo2 = (yy) => (yy == null ? null : yy * 0.84 + 36.4);
const media = (filas, f) => { const v = filas.map(f).filter((x) => x != null && x !== 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const nivelAsim = (a) => { const x = Math.abs(num(a) ?? 0); return num(a) == null ? '' : x > 15 ? 'alerta' : x > 10 ? 'aviso' : 'ok'; };

/* Métricas: cómo se leen y hacia dónde es mejor. */
const M = {
  cmj: { t: 'CMJ', u: 'cm', d: 1, mas: true, f: (r) => num(r.cmj), e: ELITE.cmj },
  abk: { t: 'ABK', u: 'cm', d: 1, mas: true, f: (r) => num(r.abk), e: ELITE.abk },
  broad: { t: 'Broad jump', u: 'm', d: 2, mas: true, f: (r) => num(r.broad), e: ELITE.broad },
  yoyo: { t: 'Yo-Yo', u: '', d: 1, mas: true, f: yoyoDe, e: ELITE.yoyo },
  musc: { t: 'Músculo', u: '%', d: 1, mas: true, f: (r) => num(r.musc), e: ELITE.musc },
  adip: { t: 'Adiposidad', u: '%', d: 1, mas: false, f: (r) => num(r.adip), e: ELITE.adip },
  sum6: { t: 'Σ 6 pliegues', u: 'mm', d: 0, mas: false, f: (r) => num(r.sum6), e: ELITE.sum6 },
  imc: { t: 'IMC', u: '', d: 1, mas: false, f: (r) => num(r.imc), e: ELITE.imc },
  visc: { t: 'Grasa visceral', u: '', d: 0, mas: false, f: (r) => num(r.visc), e: ELITE.visc },
  ed_met: { t: 'Edad metabólica', u: 'años', d: 0, mas: false, f: (r) => num(r.ed_met), e: ELITE.ed_met },
};
const puesto = (filas, k, r) => {
  const m = M[k]; const v = m.f(r); if (v == null) return null;
  const vals = filas.map(m.f).filter((x) => x != null);
  return { n: 1 + vals.filter((x) => (m.mas ? x > v : x < v)).length, de: vals.length };
};

const KINE = [['kin_t', 'Tobillo / pie'], ['kin_c', 'Cadera (Jurdan)'], ['kin_u', 'Zona media'], ['kin_s', 'Sentadilla']];
const kineOk = (v) => !!v && /optim|sin obs|\+90|buena/i.test(v);
const PLIEGUES = [['pl_tri', 'Tríceps'], ['pl_sub', 'Subescapular'], ['pl_bic', 'Bíceps'], ['pl_cre', 'Cresta ilíaca'], ['pl_sup', 'Supraespinal'], ['pl_abd', 'Abdominal'], ['pl_mus', 'Muslo'], ['pl_pan', 'Pantorrilla']];
const PERIMETROS = [['per_bra_r', 'Brazo relajado'], ['per_bra_f', 'Brazo flexionado'], ['per_cin', 'Cintura'], ['per_cad', 'Cadera'], ['per_pan', 'Pantorrilla']];

function rehabPara(r) {
  const obs = KINE.map(([k]) => r[k] || '').join(' ').toLowerCase();
  const v = [];
  if (obs.includes('isquio')) v.push(...REHAB_LIB.isquiosural);
  if (obs.includes('movilidad')) v.push(...REHAB_LIB.movilidad);
  if (obs.includes('tobillo')) v.push(...REHAB_LIB.tobillo);
  if (obs.includes('pelvi') || obs.includes('estabilidad')) v.push(...REHAB_LIB.pelvica);
  if (obs.includes('cader')) v.push(...REHAB_LIB.cadera);
  if (obs.includes('escapul')) v.push(...REHAB_LIB.escapular);
  if (!v.length) v.push(...REHAB_LIB.pelvica);
  return [...new Map(v.map((x) => [x.t, x])).values()].slice(0, 4);
}

/* El plan nutricional se guarda como HTML. Se lee como texto (títulos e
   ítems) en vez de inyectarlo: así se ve con el diseño de la app y un HTML
   cargado no puede ejecutar nada. */
function leerPlan(html) {
  if (!html) return [];
  try {
    const doc = new DOMParser().parseFromString(String(html), 'text/html');
    const bloques = [];
    let actual = null;
    doc.body.querySelectorAll('h1,h2,h3,h4,li,p').forEach((el) => {
      const txt = el.textContent.replace(/\s+/g, ' ').trim();
      if (!txt) return;
      if (/^H\d$/.test(el.tagName)) { actual = { t: txt, items: [] }; bloques.push(actual); }
      else { if (!actual) { actual = { t: '', items: [] }; bloques.push(actual); } actual.items.push(txt); }
    });
    if (!bloques.length) { const t = doc.body.textContent.trim(); return t ? [{ t: '', items: [t] }] : []; }
    return bloques;
  } catch { return []; }
}

// ─────────────────────────────── JUGADOR ───────────────────────────────
function BarraElite({ k, r, filas }) {
  const m = M[k]; const v = m.f(r); const eq = media(filas, m.f);
  const tope = Math.max(m.e * 1.3, v ?? 0, eq ?? 0) || 1;
  const pct = (x) => `${Math.min(100, (x / tope) * 100)}%`;
  const bien = v == null ? null : m.mas ? v >= m.e : v <= m.e;
  const dif = v == null ? null : v - m.e;
  return (
    <div className="fs-barra">
      <div className="fs-barra-cab"><span>{m.t}</span><b className={bien == null ? '' : bien ? 'ok' : ''}>{fmt(v, m.d)}<small>{m.u}</small></b></div>
      <div className="fs-barra-pista">
        {v != null && <i className={m.mas ? 'mas' : 'menos'} style={{ width: pct(v) }} />}
        {eq != null && <span className="fs-marca eq" style={{ left: pct(eq) }} title={`Equipo ${fmt(eq, m.d)}`} />}
        <span className="fs-marca elite" style={{ left: pct(m.e) }} title={`Élite ${fmt(m.e, m.d)}`} />
      </div>
      <div className="fs-barra-pie"><span>Equipo {fmt(eq, m.d)}{m.u}</span><span>{dif == null ? '' : bien ? 'En nivel élite' : `${fmt(Math.abs(dif), m.d)}${m.u} ${m.mas ? 'debajo' : 'arriba'} de élite (${fmt(m.e, m.d)})`}</span></div>
    </div>
  );
}

function Jugador({ r, filas }) {
  const [verPerim, setVerPerim] = useState(false);
  if (!r) return <div className="mb-vacio"><Icono nombre="info" size={16} />No hay tomas cargadas en esta categoría.</div>;
  const yy = yoyoDe(r);
  const plan = leerPlan(r.plan_nutricional);
  const rehab = rehabPara(r);
  const perims = PERIMETROS.filter(([k]) => num(r[k]) != null);
  const pliegues = PLIEGUES.filter(([k]) => num(r[k]) != null || media(filas, (x) => num(x[k])) != null);
  const maxPl = Math.max(1, ...pliegues.flatMap(([k]) => [num(r[k]) ?? 0, media(filas, (x) => num(x[k])) ?? 0]));
  return (
    <div className="fs-jug">
      <section className="m-card fs-heroe">
        <span className="pl-avatar grande">{iniciales(r)}</span>
        <div className="fs-heroe-nom">
          <h2>{nombre(r)}</h2>
          <div className="m-rotulo">{[r.jugadores?.posicion, r.jugadores?.categoria, r.jugadores?.dorsal != null ? `#${r.jugadores.dorsal}` : null].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="fs-heroe-datos">
          <span><small>Toma</small>{ddmmaa(r.fecha_medicion)}</span>
          <span><small>Peso</small>{num(r.peso) != null ? `${fmt(r.peso)} kg` : '—'}</span>
          <span><small>Altura</small>{altura(r.altura)}</span>
          <span><small>Pierna</small>{r.pierna || '—'}</span>
        </div>
      </section>

      <div className="fs-col2">
        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="rayo" size={15} />Perfil atlético vs élite</span></div>
          {['cmj', 'abk', 'broad', 'yoyo', 'musc', 'adip'].map((k) => <BarraElite key={k} k={k} r={r} filas={filas} />)}
          <span className="ct-ayuda"><i className="fs-ley eq" /> promedio del equipo · <i className="fs-ley elite" /> nivel élite</span>
        </section>

        <div className="fs-pila">
          <section className="m-card fs-sec">
            <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="comparar" size={15} />Potencia y asimetrías</span></div>
            <div className="fs-scroll"><table className="fs-tabla">
              <thead><tr><th /><th>Total</th><th>Der</th><th>Izq</th><th>Asim.</th><th>Equipo</th></tr></thead>
              <tbody>
                {[['CMJ', 'cm', r.cmj, r.cmj_de, r.cmj_iz, r.asym_cmj, media(filas, M.cmj.f), 1], ['Broad', 'm', r.broad, r.broad_de, r.broad_iz, r.asym_br, media(filas, M.broad.f), 2], ['ABK', 'cm', r.abk, null, null, null, media(filas, M.abk.f), 1]].map(([t, u, tot, de, iz, as, eq, d]) => (
                  <tr key={t}><th>{t} <small>{u}</small></th><td><b>{fmt(tot, d)}</b></td><td>{fmt(de, d)}</td><td>{fmt(iz, d)}</td><td>{as == null ? '—' : <span className={`fs-asim ${nivelAsim(as)}`}>{fmt(Math.abs(num(as)), 1)}%</span>}</td><td className="mut">{fmt(eq, d)}</td></tr>
                ))}
              </tbody>
            </table></div>
            <span className="ct-ayuda">Asimetría: hasta 10% bien, de 10 a 15% a vigilar, más de 15% a trabajar.</span>
          </section>

          <section className="m-card fs-sec">
            <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="fisico" size={15} />Resistencia · Yo-Yo</span></div>
            <div className="fs-cajas">
              <span><small>2025</small>{fmt(r.y25)}</span>
              <span className="fuerte"><small>2026</small>{fmt(r.y26)}</span>
              <span><small>Equipo</small>{fmt(media(filas, yoyoDe))}</span>
              <span><small>Élite</small>{fmt(ELITE.yoyo)}</span>
            </div>
            <span className="ct-ayuda">VO₂ máx. estimado: <b>{yy == null ? '—' : `${fmt(vo2(yy))} ml/kg/min`}</b>{puesto(filas, 'yoyo', r) && ` · ${puesto(filas, 'yoyo', r).n}º de ${puesto(filas, 'yoyo', r).de} en el plantel`}</span>
          </section>
        </div>
      </div>

      <div className="fs-col2">
        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="adn" size={15} />Composición corporal</span></div>
          <div className="fs-scroll"><table className="fs-tabla">
            <thead><tr><th /><th>Jugador</th><th>Equipo</th><th>Élite</th><th>Puesto</th></tr></thead>
            <tbody>
              {['musc', 'adip', 'sum6', 'imc', 'visc', 'ed_met'].map((k) => {
                const m = M[k]; const v = m.f(r); const p = puesto(filas, k, r);
                const bien = v == null ? null : m.mas ? v >= m.e : v <= m.e;
                return <tr key={k}><th>{m.t} <small>{m.u}</small></th><td><b className={bien ? 'ok' : ''}>{fmt(v, m.d)}</b></td><td className="mut">{fmt(media(filas, m.f), m.d)}</td><td className="mut">{fmt(m.e, m.d)}</td><td>{p ? `${p.n}º de ${p.de}` : '—'}</td></tr>;
              })}
            </tbody>
          </table></div>
        </section>

        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="regla" size={15} />Pliegues (mm) vs equipo</span>{perims.length > 0 && <button type="button" className="en-mas" onClick={() => setVerPerim((x) => !x)}>{verPerim ? 'Ver pliegues' : 'Ver perímetros'}</button>}</div>
          {verPerim ? (
            <div className="fs-cajas">{perims.map(([k, t]) => <span key={k}><small>{t}</small>{fmt(r[k])}<em>cm</em></span>)}</div>
          ) : pliegues.length === 0 ? <span className="mb-mut">Sin pliegues cargados.</span> : (
            <ul className="fs-pliegues">
              {pliegues.map(([k, t]) => {
                const v = num(r[k]); const eq = media(filas, (x) => num(x[k]));
                return (
                  <li key={k}>
                    <span>{t}</span>
                    <span className="fs-pl-barra"><i className={v != null && eq != null && v > eq * 1.15 ? 'alto' : ''} style={{ width: `${((v ?? 0) / maxPl) * 100}%` }} />{eq != null && <em style={{ left: `${(eq / maxPl) * 100}%` }} />}</span>
                    <b>{fmt(v)}</b>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="fs-col2">
        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="medico" size={15} />Kinesiología</span></div>
          <div className="fs-kine">
            {KINE.map(([k, t]) => <span key={k} className={!r[k] ? 'vacio' : kineOk(r[k]) ? 'ok' : 'aviso'}><small>{t}</small>{r[k] || 'Sin evaluar'}</span>)}
          </div>
          <span className="m-rotulo">Trabajo sugerido</span>
          <div className="bt-chips fs-rehab">{rehab.map((e) => <a key={e.t} className="mc-chip" href={e.v} target="_blank" rel="noreferrer">{e.t}<Icono nombre="siguientePag" size={12} /></a>)}</div>
        </section>

        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="comida" size={15} />Plan nutricional</span></div>
          {plan.length === 0 ? <span className="mb-mut">Sin plan cargado.</span> : (
            <div className="fs-plan">
              {plan.map((b, i) => (
                <div key={i}>
                  {b.t && <b>{b.t}</b>}
                  <ul>{b.items.map((x, j) => <li key={j}>{x}</li>)}</ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ─────────────────────────────── PLANTEL ───────────────────────────────
const COLUMNAS = [['cmj', 'CMJ'], ['abk', 'ABK'], ['broad', 'Broad'], ['yoyo', 'Yo-Yo'], ['musc', 'Músc %'], ['adip', 'Adip %']];

function Plantel({ filas, historial, jugadores, verJugador }) {
  const [orden, setOrden] = useState('cmj');
  const ordenadas = [...filas].sort((a, b) => {
    const m = M[orden]; const va = m.f(a); const vb = m.f(b);
    if (va == null) return 1; if (vb == null) return -1;
    return m.mas ? vb - va : va - vb;
  });
  const conToma = new Set(filas.map((r) => String(r.id_jugador)));
  const sinToma = jugadores.filter((j) => !conToma.has(String(j.id)));
  const asim = filas.filter((r) => nivelAsim(r.asym_cmj) === 'alerta' || nivelAsim(r.asym_br) === 'alerta')
    .sort((a, b) => Math.max(Math.abs(num(b.asym_cmj) || 0), Math.abs(num(b.asym_br) || 0)) - Math.max(Math.abs(num(a.asym_cmj) || 0), Math.abs(num(a.asym_br) || 0)));
  const posiciones = [...new Set(filas.map((r) => r.jugadores?.posicion).filter(Boolean))];
  const ids = new Set(filas.map((r) => r.id_jugador));
  const evol = [...new Set(historial.filter((r) => ids.has(r.id_jugador)).map((r) => r.fecha_medicion?.slice(0, 7)).filter(Boolean))].sort()
    .map((f) => { const de = historial.filter((r) => ids.has(r.id_jugador) && r.fecha_medicion?.startsWith(f)); return { f, yoyo: media(de, yoyoDe), cmj: media(de, M.cmj.f) }; });

  return (
    <div className="fs-plantel">
      <div className="en-kpis fs-kpis">
        <div className="m-card"><small>Con toma</small><b>{filas.length}<span> de {jugadores.length}</span></b></div>
        <div className="m-card"><small>CMJ promedio</small><b>{fmt(media(filas, M.cmj.f))}<span> cm</span></b></div>
        <div className="m-card"><small>Yo-Yo promedio</small><b>{fmt(media(filas, yoyoDe))}</b></div>
        <div className="m-card"><small>Músculo / adiposidad</small><b>{fmt(media(filas, M.musc.f))}<span>% · {fmt(media(filas, M.adip.f))}%</span></b></div>
      </div>

      {(asim.length > 0 || sinToma.length > 0) && (
        <div className="fs-col2">
          {asim.length > 0 && (
            <section className="m-card fs-sec">
              <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="aviso" size={15} />Asimetría para trabajar (más de 15%) · {asim.length}</span></div>
              <ul className="fs-lista">{asim.map((r) => <li key={r.id}><button type="button" onClick={() => verJugador(r.id_jugador)}>{nombre(r)}</button><span>{nivelAsim(r.asym_cmj) === 'alerta' && <span className="fs-asim alerta">CMJ {fmt(Math.abs(num(r.asym_cmj)), 1)}%</span>}{nivelAsim(r.asym_br) === 'alerta' && <span className="fs-asim alerta">Broad {fmt(Math.abs(num(r.asym_br)), 1)}%</span>}</span></li>)}</ul>
            </section>
          )}
          {sinToma.length > 0 && (
            <section className="m-card fs-sec">
              <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="reloj" size={15} />Sin ninguna toma · {sinToma.length}</span></div>
              <div className="bt-chips fs-rehab">{sinToma.map((j) => <span key={j.id} className="pl-tag">{j.apellido}{j.nombre ? `, ${j.nombre}` : ''}</span>)}</div>
            </section>
          )}
        </div>
      )}

      <section className="m-card fs-sec">
        <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="trofeo" size={15} />Ranking del plantel</span><span className="mb-mut">Tocá una columna para ordenar, un jugador para ver su ficha.</span></div>
        <div className="fs-scroll">
          <table className="fs-tabla fs-ranking">
            <thead><tr><th>#</th><th className="izq">Jugador</th><th className="izq">Pos.</th>{COLUMNAS.map(([k, t]) => <th key={k}><button type="button" aria-pressed={orden === k} onClick={() => setOrden(k)}>{t}{orden === k && <Icono nombre="expandir" size={11} />}</button></th>)}<th>Asim. CMJ</th></tr></thead>
            <tbody>
              {ordenadas.map((r, i) => (
                <tr key={r.id} onClick={() => verJugador(r.id_jugador)}>
                  <td className="mut">{i + 1}</td>
                  <td className="izq"><b>{nombre(r)}</b></td>
                  <td className="izq mut">{r.jugadores?.posicion || '—'}</td>
                  {COLUMNAS.map(([k]) => { const m = M[k]; const v = m.f(r); const top = v != null && (m.mas ? v >= m.e : v <= m.e); return <td key={k} className={orden === k ? 'activa' : ''}><span className={top ? 'fs-top' : ''}>{fmt(v, m.d)}</span></td>; })}
                  <td>{r.asym_cmj == null ? '—' : <span className={`fs-asim ${nivelAsim(r.asym_cmj)}`}>{fmt(Math.abs(num(r.asym_cmj)), 1)}%</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span className="ct-ayuda">En verde, los valores en nivel élite.</span>
      </section>

      <div className="fs-col2">
        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="ubicacion" size={15} />Promedios por posición</span></div>
          <table className="fs-tabla">
            <thead><tr><th className="izq">Posición</th><th>n</th><th>CMJ</th><th>Yo-Yo</th><th>Músc %</th><th>Adip %</th></tr></thead>
            <tbody>{posiciones.map((p) => { const de = filas.filter((r) => r.jugadores?.posicion === p); return <tr key={p}><th className="izq">{p}</th><td className="mut">{de.length}</td><td>{fmt(media(de, M.cmj.f))}</td><td>{fmt(media(de, yoyoDe))}</td><td>{fmt(media(de, M.musc.f))}</td><td>{fmt(media(de, M.adip.f))}</td></tr>; })}</tbody>
          </table>
        </section>

        <section className="m-card fs-sec">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="evolucion" size={15} />Evolución del equipo</span></div>
          {evol.length < 2 ? (
            <span className="mb-mut">Hace falta una segunda toma para ver la evolución. Hoy hay una sola ({evol[0] ? `${evol[0].f.slice(5, 7)}/${evol[0].f.slice(0, 4)}` : '—'}: Yo-Yo {fmt(evol[0]?.yoyo)}, CMJ {fmt(evol[0]?.cmj)}).</span>
          ) : (
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={evol} margin={{ left: -20, right: 10, top: 10 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="f" stroke="var(--mut)" fontSize={11} tickLine={false} />
                  <YAxis stroke="var(--mut)" fontSize={11} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 12 }} />
                  <Legend />
                  <Line type="monotone" dataKey="yoyo" name="Yo-Yo" stroke="var(--pt)" strokeWidth={3} />
                  <Line type="monotone" dataKey="cmj" name="CMJ" stroke="var(--aviso)" strokeWidth={3} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      <section className="m-card fs-sec">
        <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="medico" size={15} />Gabinete kinésico</span></div>
        <div className="fs-scroll">
          <table className="fs-tabla fs-kine-tabla">
            <thead><tr><th className="izq">Jugador</th>{KINE.map(([k, t]) => <th key={k} className="izq">{t}</th>)}</tr></thead>
            <tbody>{[...filas].sort((a, b) => nombre(a).localeCompare(nombre(b))).map((r) => (
              <tr key={r.id} onClick={() => verJugador(r.id_jugador)}><td className="izq"><b>{nombre(r)}</b></td>{KINE.map(([k]) => <td key={k} className="izq"><span className={!r[k] ? 'mut' : kineOk(r[k]) ? 'fs-k ok' : 'fs-k aviso'}>{r[k] || '—'}</span></td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ─────────────────────────────── COMPARAR ───────────────────────────────
const SERIES = ['#22c55e', '#f59e0b', '#3b82f6', '#a855f7'];

function Comparar({ filas, selId }) {
  const ini = [selId || filas[0]?.id_jugador || null, filas.find((r) => r.id_jugador !== selId)?.id_jugador || null, null, null];
  const [elegidos, setElegidos] = useState(ini);
  const de = (id) => filas.find((r) => r.id_jugador === id);
  const activos = elegidos.map((id, i) => ({ r: de(id), i })).filter((x) => x.r);
  const ejes = ['cmj', 'abk', 'broad', 'yoyo', 'musc'];
  const radar = ejes.map((k) => ({ m: M[k].t, Élite: 100, ...Object.fromEntries(activos.map(({ r, i }) => [`j${i}`, M[k].f(r) == null ? 0 : Math.round((M[k].f(r) / M[k].e) * 100)])) }));
  const filasTabla = ['cmj', 'abk', 'broad', 'yoyo', 'musc', 'adip', 'sum6', 'imc'];
  return (
    <div className="fs-comparar">
      <div className="fs-elegir">
        {elegidos.map((id, i) => (
          <label key={i} className="np-campo" style={{ '--c': SERIES[i] }}>
            <span className="m-rotulo"><i className="fs-punto" />Jugador {i + 1}</span>
            <select className="m-input" value={id || ''} onChange={(e) => setElegidos((x) => x.map((v, j) => (j === i ? (e.target.value ? Number(e.target.value) : null) : v)))}>
              <option value="">{i < 2 ? 'Elegir' : 'Ninguno'}</option>
              {filas.map((r) => <option key={r.id} value={r.id_jugador}>{nombre(r)}</option>)}
            </select>
          </label>
        ))}
      </div>
      {activos.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />Elegí al menos un jugador.</div> : (
        <div className="fs-col2">
          <section className="m-card fs-sec">
            <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="comparar" size={15} />Perfil vs élite (100% = élite)</span></div>
            <div style={{ height: 320 }}>
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radar} outerRadius="70%">
                  <PolarGrid stroke="var(--line)" />
                  <PolarAngleAxis dataKey="m" tick={{ fill: 'var(--mut)', fontSize: 12 }} />
                  <PolarRadiusAxis domain={[0, 120]} tick={false} axisLine={false} />
                  <Radar name="Élite" dataKey="Élite" stroke="var(--mut)" strokeDasharray="4 4" fill="none" />
                  {activos.map(({ r, i }) => <Radar key={i} name={r.jugadores?.apellido} dataKey={`j${i}`} stroke={SERIES[i]} fill={SERIES[i]} fillOpacity={0.12} strokeWidth={2} />)}
                  <Tooltip contentStyle={{ background: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 12 }} formatter={(v) => `${v}%`} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="m-card fs-sec">
            <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="lista" size={15} />Uno al lado del otro</span></div>
            <div className="fs-scroll">
              <table className="fs-tabla">
                <thead><tr><th className="izq" />{activos.map(({ r, i }) => <th key={i} style={{ color: SERIES[i] }}>{r.jugadores?.apellido}</th>)}<th>Élite</th></tr></thead>
                <tbody>{filasTabla.map((k) => {
                  const m = M[k]; const vals = activos.map(({ r }) => m.f(r)).filter((v) => v != null);
                  const mejor = vals.length > 1 ? (m.mas ? Math.max(...vals) : Math.min(...vals)) : null;
                  return <tr key={k}><th className="izq">{m.t} <small>{m.u}</small></th>{activos.map(({ r, i }) => { const v = m.f(r); return <td key={i}><span className={v != null && v === mejor ? 'fs-top' : ''}>{fmt(v, m.d)}</span></td>; })}<td className="mut">{fmt(m.e, m.d)}</td></tr>;
                })}</tbody>
              </table>
            </div>
            <span className="ct-ayuda">En verde, el mejor de los elegidos en cada métrica.</span>
          </section>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────── PANTALLA ───────────────────────────────
export default function FisiologiaModerno({ v }) {
  const { jugadores, ultimosDatos, historial, wellness, abrirNueva, categorias, esMovil } = v;
  const [vista, setVista] = useState('jugador');
  const [categoria, setCategoria] = useState('Todas');
  const [selId, setSelId] = useState(null);
  const [verCarga, setVerCarga] = useState(false);

  /* El filtro de categoría vale para todo, también para los promedios. */
  const cats = useMemo(() => {
    const con = new Set(jugadores.map((j) => j.categoria).filter(Boolean));
    const orden = (categorias || []).filter((c) => con.has(c));
    return ['Todas', ...orden, ...[...con].filter((c) => !orden.includes(c))];
  }, [jugadores, categorias]);
  const jugFiltro = categoria === 'Todas' ? jugadores : jugadores.filter((j) => j.categoria === categoria);
  const ids = new Set(jugFiltro.map((j) => String(j.id)));
  const filas = ultimosDatos.filter((r) => ids.has(String(r.id_jugador)))
    .sort((a, b) => nombre(a).localeCompare(nombre(b)));
  const elegido = filas.find((r) => r.id_jugador === selId) || filas[0] || null;
  const wellFiltro = wellness.filter((w) => ids.has(String(w.jugador_id)));
  const cuenta = (c) => (c === 'Todas' ? ultimosDatos.length : ultimosDatos.filter((r) => (jugadores.find((j) => j.id === r.id_jugador)?.categoria) === c).length);
  const verJugador = (id) => { setSelId(id); setVista('jugador'); };

  return (
    <div className="fs">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Plantel · rendimiento, biomecánica, composición y nutrición</div>
          <h1 className="m-titulo m-titulo-punto">Fisiología</h1>
        </div>
        <div className="cf-cab-acciones"><button type="button" className="m-btn m-btn-p" onClick={abrirNueva}><Icono nombre="agregar" size={16} />Nueva toma</button></div>
      </div>

      <div className="m-card fs-barra">
        {cats.length > 2 && (
          <div className="bt-chips" role="group" aria-label="Categoría">
            {cats.map((c) => <button key={c} type="button" className="mc-chip" aria-pressed={categoria === c} onClick={() => setCategoria(c)}>{c}<small>{cuenta(c)}</small></button>)}
          </div>
        )}
        <div className="fs-barra-fila">
          <div className="m-seg" role="group" aria-label="Vista">
            {[['jugador', 'Jugador', 'usuarios'], ['plantel', 'Plantel', 'lista'], ['comparar', 'Comparar', 'comparar']].map(([k, t, ico]) => <button key={k} type="button" aria-pressed={vista === k} onClick={() => setVista(k)}><Icono nombre={ico} size={15} />{t}</button>)}
          </div>
          {vista === 'jugador' && filas.length > 0 && (
            <select className="m-input fs-sel" aria-label="Jugador" value={elegido?.id_jugador || ''} onChange={(e) => setSelId(Number(e.target.value))}>
              {filas.map((r) => <option key={r.id} value={r.id_jugador}>{nombre(r)}{r.jugadores?.dorsal != null ? ` · #${r.jugadores.dorsal}` : ''}</option>)}
            </select>
          )}
        </div>
      </div>

      {vista === 'plantel' && (
        <section>
          <button type="button" className="en-historial-btn" aria-expanded={verCarga} onClick={() => setVerCarga((x) => !x)}>
            <span className="mb-rotulo"><Icono nombre="bateria" size={15} />Carga y riesgo (ACWR) · últimos 28 días de wellness</span>
            <Icono nombre={verCarga ? 'contraer' : 'expandir'} size={16} />
          </button>
          {verCarga && <div className="fs-carga"><CargaYRiesgo wellness={wellFiltro} jugadores={jugFiltro} esMovil={esMovil} /></div>}
        </section>
      )}

      {filas.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay tomas cargadas {categoria === 'Todas' ? 'todavía' : `en ${categoria}`}. Con "Nueva toma" se carga la primera.</div>
        : vista === 'jugador' ? <Jugador r={elegido} filas={filas} />
          : vista === 'plantel' ? <Plantel filas={filas} historial={historial} jugadores={jugFiltro} verJugador={verJugador} />
            : <Comparar key={categoria} filas={filas} selId={elegido?.id_jugador} />}
    </div>
  );
}
