import React, { useEffect, useState } from 'react';
import { Icono } from '../../iconos';
import { PERIODOS, MARCAS_PARTIDO, MARCAS_DIA, DIAS, infoPeriodo, contarEntrenos, errorPeriodo, siguientePeriodo } from '../../microciclo/temporada';
import { leerTemporada, guardarTemporada } from '../../microciclo/useTemporada';
import { feriadosDe, findesLargos, DECISIONES, decisionDe, decidir } from '../../microciclo/feriados';
import { paisPorId } from '../../club/configClub';

/* MICROCICLO · ventana «Temporada»
 * Los períodos de una categoría con su patrón de entrenamiento, los partidos
 * sin rival (posible partido, inicio de temporada) y los días sueltos que
 * corrigen el patrón. Se guarda todo junto al tocar «Guardar». */

const hoyStr = () => new Date().toISOString().slice(0, 10);
const ddmm = (f) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(2, 4)}` : '');

export default function MicrocicloTemporada({ categorias, categoriaInicial, pais = 'AR', onCerrar, onGuardado }) {
  const [categoria, setCategoria] = useState(categoriaInicial && categoriaInicial !== 'Todas' ? categoriaInicial : categorias[0] || '');
  const [cargadoDe, setCargadoDe] = useState(null);
  const [antes, setAntes] = useState({ periodos: [], marcas: [] });
  const [b, setB] = useState({ periodos: [], marcas: [] });
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [nuevaMarca, setNuevaMarca] = useState({ fecha: '', tipo: 'posible_partido', nota: '' });
  const cargando = cargadoDe !== categoria;

  useEffect(() => {
    if (!categoria) return undefined;
    let vigente = true;
    leerTemporada(categoria).then((d) => { if (vigente) { setAntes(d); setB(d); setError(''); setCargadoDe(categoria); } })
      .catch((e) => { if (vigente) { setError(/relation|does not exist|schema cache/i.test(e.message || '') ? 'Falta aplicar la migración del calendario de la temporada.' : e.message); setCargadoDe(categoria); } });
    return () => { vigente = false; };
  }, [categoria]);

  const setPeriodo = (i, cambios) => setB((x) => ({ ...x, periodos: x.periodos.map((p, k) => (k === i ? { ...p, ...cambios } : p)) }));
  const alternarDia = (i, d) => setPeriodo(i, { dias: b.periodos[i].dias.includes(d) ? b.periodos[i].dias.filter((x) => x !== d) : [...b.periodos[i].dias, d].sort() });
  const agregarPeriodo = () => setB((x) => ({ ...x, periodos: [...x.periodos, siguientePeriodo(x.periodos, hoyStr())] }));
  const quitarPeriodo = (i) => setB((x) => ({ ...x, periodos: x.periodos.filter((_, k) => k !== i) }));
  const agregarMarca = () => {
    if (!nuevaMarca.fecha) return;
    setB((x) => ({ ...x, marcas: [...x.marcas.filter((m) => !(m.fecha === nuevaMarca.fecha && m.tipo === nuevaMarca.tipo)), { ...nuevaMarca, nota: nuevaMarca.nota.trim() || null }].sort((p, q) => p.fecha.localeCompare(q.fecha)) }));
    setNuevaMarca((m) => ({ ...m, fecha: '', nota: '' }));
  };
  const quitarMarca = (m) => setB((x) => ({ ...x, marcas: x.marcas.filter((y) => y !== m) }));

  const problema = b.periodos.map(errorPeriodo).find(Boolean);
  const guardar = async () => {
    if (problema) { setError(problema); return; }
    setGuardando(true); setError('');
    try { await guardarTemporada(categoria, antes, b); onGuardado?.(); onCerrar(); } catch (e) { setError(e.message || 'No se pudo guardar'); } finally { setGuardando(false); }
  };

  /* Feriados de los años de los períodos (o este y el que viene), desde hoy. */
  const hoy = hoyStr();
  const anios = b.periodos.length ? b.periodos.flatMap((p) => [p.desde, p.hasta]).filter(Boolean).map((x) => Number(x.slice(0, 4))) : [Number(hoy.slice(0, 4)), Number(hoy.slice(0, 4)) + 1];
  const todosFeriados = feriadosDe(pais, anios);
  const findes = findesLargos(todosFeriados);
  const feriados = todosFeriados.filter((x) => x.fecha >= hoy);
  const esFeriado = new Set(todosFeriados.map((x) => x.fecha));
  const decididos = new Set(DECISIONES.map((d) => d.marca).filter(Boolean));
  const setDecision = (fecha, id, nota) => setB((x) => ({ ...x, marcas: decidir(x.marcas, fecha, id, nota) }));

  const partidos = b.marcas.filter((m) => MARCAS_PARTIDO.some((x) => x.id === m.tipo) && !(esFeriado.has(m.fecha) && decididos.has(m.tipo)));
  const sueltos = b.marcas.filter((m) => MARCAS_DIA.some((x) => x.id === m.tipo) && !esFeriado.has(m.fecha));
  const etiqueta = (t) => [...MARCAS_PARTIDO, ...MARCAS_DIA].find((x) => x.id === t)?.label || t;

  return (
    <div className="tn-modal-fondo" onClick={onCerrar}>
      <div className="tn-modal mct" role="dialog" aria-label="Temporada" style={{ maxWidth: 760 }} onClick={(e) => e.stopPropagation()}>
        <div className="tn-modal-cab">
          <div><div className="m-rotulo">Microciclo · Calendario</div><h2>Temporada</h2></div>
          <div className="mcm-cab-acciones"><button type="button" className="tn-ico" aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={18} /></button></div>
        </div>
        <div className="tn-modal-cuerpo">
          <label className="mct-cat"><span className="m-rotulo">Categoría</span>
            <select className="m-input" value={categoria} onChange={(e) => setCategoria(e.target.value)}>{categorias.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </label>
          {cargando ? <p className="mct-ayuda"><Icono nombre="cargando" size={14} girar /> Cargando…</p> : (
            <>
              <section className="mct-sec">
                <h3>Períodos</h3>
                <p className="mct-ayuda">Elegí los días que se entrena: quedan marcados en el mes aunque todavía no tengan sesión.</p>
                {b.periodos.length === 0 && <p className="mct-vacio">Todavía no hay períodos para {categoria}.</p>}
                {b.periodos.map((p, i) => {
                  const info = infoPeriodo(p.tipo);
                  return (
                    <div key={p.id || `n${i}`} className="mct-per" style={{ '--per': info.color }}>
                      <select className="m-input" aria-label="Tipo de período" value={p.tipo} onChange={(e) => setPeriodo(i, { tipo: e.target.value })}>
                        {PERIODOS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                      </select>
                      <label><span>Desde</span><input className="m-input" type="date" value={p.desde} onChange={(e) => setPeriodo(i, { desde: e.target.value })} /></label>
                      <label><span>Hasta</span><input className="m-input" type="date" value={p.hasta} onChange={(e) => setPeriodo(i, { hasta: e.target.value })} /></label>
                      <div className="mct-dias" role="group" aria-label="Días de entrenamiento">
                        {DIAS.map(([d, l]) => <button key={d} type="button" aria-pressed={p.dias.includes(d)} onClick={() => alternarDia(i, d)}>{l}</button>)}
                      </div>
                      <small className="mct-cuenta">{errorPeriodo(p) || `${contarEntrenos(p, b.marcas)} entrenamientos`}</small>
                      <button type="button" className="tn-ico" aria-label="Quitar período" onClick={() => quitarPeriodo(i)}><Icono nombre="borrar" size={16} /></button>
                    </div>
                  );
                })}
                <button type="button" className="m-btn m-btn-s" onClick={agregarPeriodo}><Icono nombre="agregar" size={14} />Agregar período</button>
              </section>

              <section className="mct-sec">
                <h3>Feriados {paisPorId(pais)?.nombre ? `· ${paisPorId(pais).nombre}` : ''}</h3>
                {feriados.length === 0 ? <p className="mct-vacio">No hay feriados cargados para este país. Se elige en Configuración del club; por ahora están Argentina y Uruguay.</p> : (
                  <>
                    <p className="mct-ayuda">Los nacionales, calculados solos. Elegí qué hace {categoria} cada feriado. Los días no laborables con fines turísticos que decreta el Gobierno se anotan abajo como «Sin entreno».</p>
                    <div className="mct-feriados">
                      {feriados.map((fe) => {
                        const d = decisionDe(fe.fecha, b.marcas);
                        const marca = b.marcas.find((m) => m.fecha === fe.fecha && m.tipo === d.marca);
                        return (
                          <div key={fe.fecha + fe.nombre} className={`mct-fer${d.id ? ' decidido' : ''}`}>
                            <b>{ddmm(fe.fecha)}</b>
                            <span>{fe.nombre}{fe.noLaborable && <small> · no laborable</small>}{findes.has(fe.fecha) && <small className="mct-fl"> · finde largo</small>}</span>
                            <select className="m-input" aria-label={`Qué se hace el ${ddmm(fe.fecha)}`} value={d.id} onChange={(e) => setDecision(fe.fecha, e.target.value)}>
                              {DECISIONES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                            </select>
                            {d.id && <input className="m-input" placeholder={d.id === 'horario' ? 'Horario (ej: 10 h)' : 'Nota'} aria-label="Nota" value={marca?.nota || ''} onChange={(e) => setDecision(fe.fecha, d.id, e.target.value)} />}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>

              <section className="mct-sec">
                <h3>Partidos sin rival y días sueltos</h3>
                <p className="mct-ayuda">Un posible partido o el inicio de la temporada sin rival todavía. Cuando cargues el partido real ese día, la marca deja de verse. También podés sacar un entreno (feriado) o sumar uno extra.</p>
                <div className="mct-nueva">
                  <input className="m-input" type="date" aria-label="Fecha" value={nuevaMarca.fecha} onChange={(e) => setNuevaMarca((m) => ({ ...m, fecha: e.target.value }))} />
                  <select className="m-input" aria-label="Qué marcar" value={nuevaMarca.tipo} onChange={(e) => setNuevaMarca((m) => ({ ...m, tipo: e.target.value }))}>
                    {[...MARCAS_PARTIDO, ...MARCAS_DIA].map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                  </select>
                  <input className="m-input" placeholder="Nota (opcional)" value={nuevaMarca.nota} onChange={(e) => setNuevaMarca((m) => ({ ...m, nota: e.target.value }))} />
                  <button type="button" className="m-btn m-btn-s" disabled={!nuevaMarca.fecha} onClick={agregarMarca}><Icono nombre="agregar" size={14} />Marcar</button>
                </div>
                {[...partidos, ...sueltos].map((m) => (
                  <div key={`${m.fecha}-${m.tipo}`} className={`mct-marca ${m.tipo}`}>
                    <b>{ddmm(m.fecha)}</b><span>{etiqueta(m.tipo)}</span>{m.nota && <em>{m.nota}</em>}
                    <button type="button" className="tn-ico" aria-label="Quitar marca" onClick={() => quitarMarca(m)}><Icono nombre="cerrar" size={14} /></button>
                  </div>
                ))}
              </section>
            </>
          )}
          {error && <p className="mct-error">{error}</p>}
        </div>
        <div className="tn-modal-pie">
          <button type="button" className="m-btn" onClick={onCerrar}>Cancelar</button>
          <button type="button" className="m-btn m-btn-p" disabled={cargando || guardando || !categoria} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  );
}
