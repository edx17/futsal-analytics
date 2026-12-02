import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Icono } from '../../iconos';
import CalendarioAsistencia from '../../components/CalendarioAsistencia';

/* PRESENTISMO · interfaz moderna
 *
 * Sólo la vista: leer y guardar la lista siguen en pages/Presentismo.jsx.
 * Pasar lista con un toque por jugador (antes era un desplegable), con el
 * resumen del día arriba y "todos presentes" para arrancar. */

const ESTADOS = [
  ['presente', 'Presente', 'P'], ['ausente', 'Ausente', 'A'], ['tarde', 'Tarde', 'T'],
  ['justificado', 'Justificado', 'J'], ['lesionado', 'Lesionado', 'L'],
];
const ddmmaaaa = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

function Tomar({ v }) {
  const { jugadores, asistenciasHoy, setAsistenciasHoy, notasHoy, setNotasHoy, guardarAsistencia, cargando, fecha, fisicoDe } = v;
  const estado = (j) => asistenciasHoy[j.id] || 'presente';
  const cuenta = (e) => jugadores.filter((j) => estado(j) === e).length;
  const todos = () => setAsistenciasHoy(Object.fromEntries(jugadores.map((j) => [j.id, fisicoDe(j).lesion ? 'lesionado' : 'presente'])));
  return (
    <>
      <div className="pr-resumen">
        {ESTADOS.map(([k, t]) => <span key={k} className={`pr-cuenta ${k}`}><b>{cuenta(k)}</b>{t}</span>)}
        <button type="button" className="m-btn m-btn-s pr-todos" onClick={todos}><Icono nombre="listo" size={15} />Todos presentes</button>
      </div>
      {jugadores.length === 0 ? <div className="mb-vacio"><Icono nombre="info" size={16} />No hay jugadores en esta categoría.</div> : (
        <ul className="pr-lista">
          {jugadores.map((j) => {
            const e = estado(j); const fis = fisicoDe(j);
            return (
              <li key={j.id} className={`pr-fila ${e}`}>
                <span className="pr-jug"><b>{j.apellido}, {j.nombre}</b>{fis.lesion && <small><Icono nombre="enfermeria" size={12} />{fis.etiqueta}{fis.detalle ? ` · ${fis.detalle}` : ''}</small>}</span>
                <span className="pr-estados" role="radiogroup" aria-label={`Asistencia de ${j.apellido}`}>
                  {ESTADOS.map(([k, t, l]) => <button key={k} type="button" role="radio" aria-checked={e === k} title={t} className={k} onClick={() => setAsistenciasHoy({ ...asistenciasHoy, [j.id]: k })}><span className="pr-letra">{l}</span><span className="pr-txt">{t}</span></button>)}
                </span>
                {e !== 'presente' && <input className="m-input pr-nota" value={notasHoy[j.id] || ''} onChange={(ev) => setNotasHoy({ ...notasHoy, [j.id]: ev.target.value })} placeholder="Motivo (opcional)" aria-label={`Motivo de ${j.apellido}`} />}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="m-btn m-btn-p pr-guardar" onClick={guardarAsistencia} disabled={cargando || !jugadores.length}><Icono nombre="guardar" size={16} />Guardar la lista del {ddmmaaaa(fecha)}</button>
    </>
  );
}

function Mes({ v }) {
  const { stats, resumenMes, claveMes, fecha, setFecha, esMovil } = v;
  return (
    <div className="pr-mes">
      <CalendarioAsistencia resumen={resumenMes} mesISO={claveMes(fecha)} fechaActiva={fecha} onElegirDia={setFecha} onCambiarMes={setFecha} esMovil={esMovil} />
      {stats && (
        <section className="m-card pr-ranking">
          <div className="mb-cab"><span className="mb-rotulo"><Icono nombre="usuarios" size={15} />Jugador por jugador · {fecha.slice(5, 7)}/{fecha.slice(0, 4)}</span><span className="mb-mut">promedio {stats.mes.promedio}% · {stats.mes.diasCargados} días</span></div>
          <ul>
            {stats.mes.ranking.map((j) => {
              const nivel = j.total === 0 ? 'vacio' : j.porc >= 85 ? 'ok' : j.porc >= 70 ? 'aviso' : 'alerta';
              return (
                <li key={j.id}>
                  <span className="pr-r-nombre">{j.nombre}</span>
                  <span className="pr-barra"><i className={nivel} style={{ width: `${j.total ? j.porc : 0}%` }} /></span>
                  <b className={`pr-r-porc ${nivel}`}>{j.total ? `${j.porc}%` : '–'}</b>
                  <small>{j.presentes}/{j.total}{j.diasLesionado ? ` · ${j.diasLesionado} lesionado` : ''}</small>
                  {j.estadoGral === 'desertor' ? <span className="dc-estado susp">3 faltas seguidas</span> : j.porc === 100 && j.total > 0 ? <span className="dc-estado ok">Perfecto</span> : <span />}
                </li>
              );
            })}
          </ul>
          <span className="ct-ayuda">Los días lesionado no cuentan como falta. Verde 85% o más, amarillo desde 70%, rojo por debajo.</span>
        </section>
      )}
    </div>
  );
}

function Anio({ v }) {
  const { stats, fecha } = v;
  if (!stats) return <div className="mb-vacio"><Icono nombre="info" size={16} />Todavía no hay listas cargadas.</div>;
  return (
    <div className="pr-anio">
      <div className="m-card pr-anio-kpi"><small>Presentismo {fecha.slice(0, 4)}</small><b>{stats.año.promedio}%</b></div>
      <section className="m-card pr-graf">
        <span className="mb-rotulo">Mes a mes</span>
        <div style={{ height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={stats.año.dataMeses} margin={{ left: -20, right: 10, top: 10 }}>
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="name" stroke="var(--mut)" fontSize={11} tickLine={false} />
              <YAxis domain={[0, 100]} stroke="var(--mut)" fontSize={11} tickLine={false} />
              <Tooltip contentStyle={{ background: 'var(--s1)', border: '1px solid var(--line)', borderRadius: 12 }} formatter={(x) => [`${x}%`, 'Presentismo']} />
              <Line type="monotone" dataKey="porcentaje" stroke="var(--pt)" strokeWidth={3} dot={{ r: 4, fill: 'var(--pt)' }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="m-card pr-ranking">
        <span className="mb-rotulo">Los 10 más presentes del año</span>
        <ul>
          {stats.año.top10.map((j, i) => (
            <li key={j.nombre}><span className="mcm-num">{i + 1}</span><span className="pr-r-nombre">{j.nombre}</span><span className="pr-barra"><i className="ok" style={{ width: `${j.porc}%` }} /></span><b className="pr-r-porc ok">{j.porc}%</b></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function PresentismoModerno({ v }) {
  const { categoria, setCategoria, categoriasMostrar, fecha, setFecha, vista, setVista, cargando, jugadores } = v;
  return (
    <div className="pr">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Plantel · {jugadores.length} jugadores</div>
          <h1 className="m-titulo m-titulo-punto">Presentismo</h1>
        </div>
      </div>
      <div className="m-card pr-barra-sup">
        <select className="m-input" aria-label="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)}>{categoriasMostrar.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <input type="date" className="m-input" aria-label="Fecha" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        <div className="m-seg" role="group" aria-label="Vista">
          {[['tomar', 'Pasar lista'], ['mensual', 'Mes'], ['anual', 'Año']].map(([k, t]) => <button key={k} type="button" aria-pressed={vista === k} onClick={() => setVista(k)}>{t}</button>)}
        </div>
      </div>
      {cargando ? <div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Cargando…</div>
        : vista === 'tomar' ? <Tomar v={v} /> : vista === 'mensual' ? <Mes v={v} /> : <Anio v={v} />}
    </div>
  );
}
