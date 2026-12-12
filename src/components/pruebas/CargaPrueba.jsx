import React, { useEffect, useMemo, useState } from 'react';
import { bloquesDeEtapa, esArquero } from '../../pruebas/rubrica';
import { asignadoDelPuesto } from '../../pruebas/configDefault';
import { edadRelativa } from '../../pruebas/edadRelativa';
import { crearSesion, guardarCandidato, guardarEntrega, borrarEntrega, cerrarCarga, MENSAJE_SIN_ENTREGAS } from '../../pruebas/datos';
import { minimoEvaluadores } from '../../pruebas/evaluacionPrueba';
import { useColaPruebas, claveDePuntaje } from '../../pruebas/useColaPruebas';
import { MONO, ACENTO, dim, rotulo, input, boton, botonSec, chip, campo } from './estilos';

/* PRUEBAS · CARGA (mobile first)
 *
 * Elegís la sesión (o creás una), el candidato y vas bloque por bloque:
 * tap de 1 a 5 con el descriptor a la vista, dato objetivo cuando el criterio
 * lo tiene (goles / intentos) y comentario opcional. Cada tap se guarda en el
 * teléfono y se sube solo (cola offline, como en la toma de datos).
 * Cada evaluador ve sólo sus puntajes hasta que se cierra la carga.
 */

const hoy = () => new Date().toISOString().slice(0, 10);
const DESCRIPTOR_INTERMEDIO = { 2: 'Entre 1 y 3.', 4: 'Entre 3 y 5.' };
/* Dónde quedó cada uno (sesión, candidatos, bloque, modo), por club y categoría: si sale de la
   pantalla sin querer, al volver sigue en el mismo lugar. Los puntajes ya se guardan en cada toque. */
const claveLugar = (clubId, categoria) => `vc_pruebas_lugar_${clubId}_${categoria}`;
const leerLugar = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } };

export default function CargaPrueba({ clubId, categoria, yo, esSuper = false, sesiones, candidatos, evaluaciones, cierres, entregas = null, config = null,
  staff = [], esMovil = false, recargar, puedeCargar, avisar, irAlCierre }) {
  const cola = useColaPruebas(yo);
  const kLugar = claveLugar(clubId, categoria);
  const [lugar] = useState(() => leerLugar(kLugar));
  const [sesionId, setSesionId] = useState(() => (sesiones.some((s) => s.id === lugar.sesionId) ? lugar.sesionId : sesiones[0]?.id || ''));
  const [modo, setModo] = useState(lugar.modo || 'uno'); // 'uno' | 'cuarteto' (sólo en la compu) | 'planilla' (rápida: una nota por bloque)
  const [seleccion, setSeleccion] = useState(Array.isArray(lugar.seleccion) ? lugar.seleccion : []); // ids: uno en modo 'uno', hasta 4 en 'cuarteto'
  const [nBloque, setNBloque] = useState(Number(lugar.nBloque) || 0);
  useEffect(() => {
    try { localStorage.setItem(kLugar, JSON.stringify({ sesionId, modo, seleccion, nBloque })); } catch { /* sin espacio */ }
  }, [kLugar, sesionId, modo, seleccion, nBloque]);
  const [nueva, setNueva] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  // Lo que marqué en esta pantalla (ya subido o en la cola): se ve al instante sin volver a leer la base.
  const [locales, setLocales] = useState(() => new Map());

  const cuarteto = modo === 'cuarteto' && !esMovil;
  const planilla = modo === 'planilla';
  const sesion = sesiones.find((s) => s.id === sesionId) || null;
  const etapa = sesion?.etapa || 1;
  const nombreDe = (id) => staff.find((p) => p.id === id)?.nombre_completo || 'otra persona del cuerpo técnico';

  // Quién se puede evaluar en esta sesión.
  const decididos1 = useMemo(() => new Map(cierres.filter((c) => c.etapa === 1 && c.estado === 'decidido').map((c) => [c.candidato_id, c.decision])), [cierres]);
  const cerrados = useMemo(() => new Set(cierres.map((c) => `${c.candidato_id}|${c.etapa}`)), [cierres]);
  const evaluables = candidatos.filter((c) => !['incorporado', 'descartado'].includes(c.estado))
    .filter((c) => (etapa === 2 ? decididos1.has(c.id) && decididos1.get(c.id) !== 'no_incorporar' : true));
  const elegidos = seleccion.map((id) => evaluables.find((c) => c.id === id)).filter(Boolean);
  // Los bloques dependen del puesto (el arquero tiene los suyos). En un cuarteto van todos del mismo tipo.
  const bloques = bloquesDeEtapa(etapa, elegidos[0]?.puesto_principal);
  const bloque = bloques[Math.min(nBloque, bloques.length - 1)];

  // Evaluación guardada (entrega): la mía y cuántos la guardaron.
  const miEntrega = (cid) => (entregas || []).find((e) => e.candidato_id === cid && e.etapa === etapa && e.evaluador_id === yo) || null;
  const guardaron = (cid) => (entregas || []).filter((e) => e.candidato_id === cid && e.etapa === etapa).length;
  const asignado = (c) => asignadoDelPuesto(config, c?.puesto_principal);
  const bloqueado = (c) => { const a = asignado(c); return !!a && a !== yo && !esSuper; };
  const cerrada = (c) => cerrados.has(`${c.id}|${etapa}`);
  const editable = (c) => !cerrada(c) && !miEntrega(c.id) && !bloqueado(c);

  // Mis puntajes: los de la base más los que están en la cola (la cola manda).
  const mios = useMemo(() => {
    const m = new Map();
    evaluaciones.filter((e) => e.evaluador_id === yo).forEach((e) => m.set(claveDePuntaje(e), e));
    locales.forEach((f, k) => m.set(k, f));
    cola.enCola().forEach((f, k) => m.set(k, f));
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evaluaciones, yo, locales, cola.pendientes]);
  const clave = (cid, b, crit) => claveDePuntaje({ sesion_id: sesionId, candidato_id: cid, evaluador_id: yo, bloque: b, criterio: crit });
  const puntajeDe = (cid, b, crit) => mios.get(clave(cid, b, crit)) || null;
  const completos = (cid, b) => b.criterios.every((c) => mios.has(clave(cid, b.id, c.id)));
  const faltan = (c) => bloquesDeEtapa(etapa, c.puesto_principal).filter((b) => !completos(c.id, b));
  // Cuántos criterios tiene cargados y cuántos son en total (para el avance en la lista y abajo).
  const avance = (c) => {
    const bs = bloquesDeEtapa(etapa, c.puesto_principal);
    const total = bs.reduce((n, b) => n + b.criterios.length, 0);
    const hechos = bs.reduce((n, b) => n + b.criterios.filter((cr) => mios.has(clave(c.id, b.id, cr.id))).length, 0);
    return { hechos, total };
  };

  const marcar = (cid, criterio, cambios) => {
    const actual = puntajeDe(cid, bloque.id, criterio.id) || {};
    const puntaje = cambios.puntaje ?? actual.puntaje;
    if (!puntaje) return;
    const fila = {
      club_id: clubId, categoria, sesion_id: sesionId, candidato_id: cid, bloque: bloque.id, criterio: criterio.id,
      puntaje, dato_objetivo: 'dato_objetivo' in cambios ? cambios.dato_objetivo : actual.dato_objetivo ?? null,
      comentario: 'comentario' in cambios ? cambios.comentario : actual.comentario ?? null,
    };
    cola.agregar(fila);
    setLocales((m) => new Map(m).set(claveDePuntaje({ ...fila, evaluador_id: yo }), { ...fila, evaluador_id: yo }));
  };

  /* GUARDAR EVALUACIÓN: con todo completo y subido, queda guardada y no se vuelve a cargar
     (en ninguna sesión de esta etapa) salvo que la corrija antes del cierre. */
  const guardar = async (c) => {
    const f = faltan(c);
    if (f.length) { avisar?.(`Falta completar: ${f.map((b) => b.nombre).join(', ')}.`, true); return; }
    setOcupado(true);
    try {
      await cola.reintentar();
      const sinSubir = [...cola.enCola().values()].some((x) => x.candidato_id === c.id);
      if (sinSubir) throw new Error('Hay puntajes sin subir (sin señal). Cuando vuelva la conexión, guardá de nuevo.');
      await guardarEntrega({ candidatoId: c.id, etapa, sesionId });
      /* Si con esta ya alcanzan los evaluadores (de fábrica, uno), se ofrece ver el resultado y
         decidir ahí mismo, sin buscar la pestaña Cierre. */
      const a = asignado(c);
      const listos = guardaron(c.id) + 1;
      const alcanza = listos >= minimoEvaluadores(config, c.puesto_principal) && (!a || a === yo || (entregas || []).some((e) => e.candidato_id === c.id && e.etapa === etapa && e.evaluador_id === a));
      if (alcanza && window.confirm(`Evaluación de ${c.apellido || c.nombre} guardada.\n\n¿Ver el resultado y decidir ahora? Después ya no se pueden corregir los puntajes de esta etapa.`)) {
        await cerrarCarga({ clubId, categoria, candidatoId: c.id, etapa });
        await recargar();
        irAlCierre?.(c.id);
        return;
      }
      await recargar();
      avisar?.(`Evaluación de ${c.apellido || c.nombre} guardada.${alcanza ? ' El resultado queda en Cierre.' : ''}`);
    } catch (err) { avisar?.(err?.message || 'No se pudo guardar.', true); } finally { setOcupado(false); }
  };
  const corregir = async (c) => {
    const e = miEntrega(c.id);
    if (!e || !window.confirm(`¿Corregir tu evaluación de ${c.apellido || c.nombre}? Vuelve a quedar abierta hasta que la guardes de nuevo.`)) return;
    setOcupado(true);
    try { await borrarEntrega(e.id); await recargar(); } catch (err) { avisar?.(err?.message || 'No se pudo.', true); } finally { setOcupado(false); }
  };

  const elegir = (c) => {
    setNBloque(0);
    if (!cuarteto) { setSeleccion([c.id]); return; }
    if (seleccion.includes(c.id)) { setSeleccion(seleccion.filter((x) => x !== c.id)); return; }
    if (seleccion.length >= 4) { avisar?.('En un cuarteto van hasta 4 candidatos.', true); return; }
    if (elegidos.length && esArquero(elegidos[0].puesto_principal) !== esArquero(c.puesto_principal)) {
      avisar?.('En un cuarteto van todos arqueros o todos de campo (tienen bloques distintos).', true); return;
    }
    setSeleccion([...seleccion, c.id]);
  };
  const cambiarModo = (m) => { setModo(m); setSeleccion((s) => (m === 'uno' ? s.slice(0, 1) : s)); setNBloque(0); };

  /* PLANILLA RÁPIDA: una nota por bloque. Se guarda en todos los criterios del bloque, así el
     resultado, el cierre y el informe se calculan igual que con la carga completa. */
  const marcarBloque = (c, b, puntaje) => {
    if (!puntaje) return;
    const nuevas = new Map();
    b.criterios.forEach((cr) => {
      const actual = puntajeDe(c.id, b.id, cr.id) || {};
      const fila = { club_id: clubId, categoria, sesion_id: sesionId, candidato_id: c.id, bloque: b.id, criterio: cr.id,
        puntaje, dato_objetivo: actual.dato_objetivo ?? null, comentario: actual.comentario ?? null };
      cola.agregar(fila);
      nuevas.set(claveDePuntaje({ ...fila, evaluador_id: yo }), { ...fila, evaluador_id: yo });
    });
    setLocales((m) => { const n = new Map(m); nuevas.forEach((v, k) => n.set(k, v)); return n; });
  };
  // La nota del bloque: si todos sus criterios tienen la misma, ésa; si son distintas (carga completa), el promedio con "≈".
  const notaBloque = (c, b) => {
    const vs = b.criterios.map((cr) => puntajeDe(c.id, b.id, cr.id)?.puntaje).filter((v) => v != null).map(Number);
    if (!vs.length) return { valor: '', texto: '' };
    const iguales = vs.length === b.criterios.length && vs.every((v) => v === vs[0]);
    if (iguales) return { valor: String(vs[0]), texto: String(vs[0]) };
    return { valor: '', texto: `≈${(vs.reduce((a, v) => a + v, 0) / vs.length).toFixed(1)}` };
  };

  const crear = async () => {
    try {
      const s = await crearSesion({ clubId, categoria, fecha: nueva.fecha, etapa: Number(nueva.etapa), evaluadores: [yo] });
      setNueva(null); await recargar(); setSesionId(s.id); setSeleccion([]); setNBloque(0);
      avisar?.(`Sesión del ${s.fecha} (etapa ${s.etapa}) creada.`);
    } catch (err) { avisar?.(err?.message || 'No se pudo crear la sesión.', true); }
  };

  if (!puedeCargar) return <div className="bento-card" style={{ padding: 20, ...dim }}>Cargan puntajes el cuerpo técnico (CT), el manager y el superusuario.</div>;

  const ultimo = nBloque >= bloques.length - 1;
  /* TERMINAR: siempre a mano, en cualquier bloque. Si falta algo, lleva al primer bloque incompleto. */
  const terminar = (c) => {
    const f = faltan(c);
    if (f.length) {
      setNBloque(Math.max(0, bloques.findIndex((b) => b.id === f[0].id)));
      avisar?.(`Falta completar: ${f.map((b) => b.nombre).join(', ')}. Te llevé a ${f[0].nombre}.`, true);
      return;
    }
    guardar(c);
  };
  const uno = !cuarteto && !planilla ? elegidos[0] || null : null;
  const colorDe = (id) => { const i = elegidos.findIndex((c) => c.id === id); return i >= 0 ? COLORES_CUARTETO[i % COLORES_CUARTETO.length] : null; };
  const columnas = `repeat(${elegidos.length}, minmax(0, 1fr))`;
  const celda = { padding: '0 10px', minWidth: 0 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Indicador de la cola y modo */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontFamily: MONO, fontSize: 12, fontWeight: 800, color: cola.pendientes ? '#fbbf24' : ACENTO }}>
          {cola.pendientes ? `${cola.pendientes} SIN SUBIR` : '✓ TODO SUBIDO'}
        </span>
        {cola.pendientes > 0 && <button style={{ ...chip(false), minHeight: 32 }} onClick={cola.reintentar}>REINTENTAR</button>}
        {cola.error && <span style={{ fontSize: 11, color: '#ef4444' }}>{cola.error}</span>}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }} role="group" aria-label="Modo de carga">
          <button style={chip(!cuarteto && !planilla)} onClick={() => cambiarModo('uno')} title="Criterio por criterio, con los descriptores">UNO A UNO</button>
          {!esMovil && <button style={chip(cuarteto)} onClick={() => cambiarModo('cuarteto')} title="Hasta 4 candidatos lado a lado">CUARTETO</button>}
          <button style={chip(planilla)} onClick={() => cambiarModo('planilla')} title="Rápida: todos los candidatos, una nota por bloque">PLANILLA RÁPIDA</button>
        </div>
      </div>
      {entregas === null && <div style={{ fontSize: 12, color: '#fbbf24' }}>{MENSAJE_SIN_ENTREGAS} Mientras tanto se carga como antes, sin GUARDAR.</div>}

      {/* Sesión */}
      <div className="bento-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={rotulo}>SESIÓN</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select style={{ ...input, flex: 1, minWidth: 180 }} value={sesionId} onChange={(e) => { setSesionId(e.target.value); setSeleccion([]); setNBloque(0); }} aria-label="Sesión">
            <option value="">Elegí una sesión…</option>
            {sesiones.map((s) => <option key={s.id} value={s.id}>{s.fecha} · Etapa {s.etapa}</option>)}
          </select>
          <button style={botonSec} onClick={() => setNueva(nueva ? null : { fecha: hoy(), etapa: 1 })}>{nueva ? 'CANCELAR' : '+ SESIÓN'}</button>
        </div>
        {nueva && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
            <label style={{ ...campo, flex: 1, minWidth: 140 }}>FECHA<input type="date" style={input} value={nueva.fecha} onChange={(e) => setNueva({ ...nueva, fecha: e.target.value })} /></label>
            <label style={{ ...campo, width: 130 }}>ETAPA
              <select style={input} value={nueva.etapa} onChange={(e) => setNueva({ ...nueva, etapa: e.target.value })}>
                <option value={1}>1 · Evaluación</option><option value={2}>2 · Juego real</option>
              </select>
            </label>
            <button style={boton} onClick={crear}>CREAR</button>
          </div>
        )}
      </div>

      {sesion && !planilla && (
        <div className="bento-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={rotulo}>{cuarteto ? `CANDIDATOS · elegí hasta 4 (${elegidos.length}/4)` : 'CANDIDATO'} {etapa === 2 && '· sólo los que no quedaron en "No incorporar" en la etapa 1'}</div>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, flexWrap: cuarteto ? 'wrap' : 'nowrap' }}>
            {evaluables.length === 0 && <span style={dim}>{etapa === 2 ? 'Nadie tiene la etapa 1 decidida para pasar al juego real.' : 'No hay candidatos para evaluar.'}</span>}
            {evaluables.map((c) => {
              const e = edadRelativa(c.fecha_nacimiento, sesion.fecha);
              const av = avance(c);
              const estado = cerrada(c) ? ' · CERRADA' : miEntrega(c.id) ? ' · ✓ GUARDADA' : bloqueado(c) ? ' · LO EVALÚA OTRO'
                : av.hechos === av.total ? ' · LISTO PARA TERMINAR' : av.hechos > 0 ? ` · ${av.hechos}/${av.total}` : '';
              return (
                <button key={c.id} style={{ ...chip(seleccion.includes(c.id)), display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, minHeight: 52,
                  ...(cuarteto && colorDe(c.id) ? { borderColor: colorDe(c.id), color: colorDe(c.id), background: tinte(colorDe(c.id), 0.12), borderWidth: 2 } : null) }}
                  onClick={() => elegir(c)} aria-pressed={seleccion.includes(c.id)}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <FotoCandidato c={c} tam={28} color={cuarteto ? colorDe(c.id) : null} />
                    {c.apellido || c.nombre}
                  </span>
                  {c.senas && <Senas texto={c.senas} />}
                  <small style={{ fontSize: 10, fontWeight: 700, opacity: 0.8 }}>{c.puesto_principal}{e ? ` · ${e.etiqueta}` : ''}{estado}</small>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── UNO A UNO ── */}
      {uno && <EstadoCandidato c={uno} etapa={etapa} cerrada={cerrada(uno)} entrega={miEntrega(uno.id)} bloqueadoPor={bloqueado(uno) ? nombreDe(asignado(uno)) : null}
        guardaron={guardaron(uno.id)} corregir={() => corregir(uno)} ocupado={ocupado} />}
      {uno && editable(uno) && <EditarSenas candidato={uno} recargar={recargar} avisar={avisar} />}
      {uno && editable(uno) && (
        <>
          <PestanasBloques bloques={bloques} nBloque={nBloque} setNBloque={setNBloque} completo={(b) => completos(uno.id, b)} />
          <div className="bento-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14, animation: 'fadeIn .2s' }} key={`${uno.id}|${bloque.id}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <FotoCandidato c={uno} tam={esMovil ? 52 : 64} color={ACENTO} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 900, fontSize: 16 }}>{[uno.nombre, uno.apellido].filter(Boolean).join(' ')}</div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{uno.puesto_principal}</div>
              </div>
            </div>
            <CabezaBloque bloque={bloque} />
            {bloque.criterios.map((c) => <Criterio key={c.id} criterio={c} actual={puntajeDe(uno.id, bloque.id, c.id)} marcar={(cambios) => marcar(uno.id, c, cambios)} />)}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
              <button style={botonSec} disabled={nBloque === 0} onClick={() => setNBloque((n) => n - 1)}>← ANTERIOR</button>
              {!ultimo && <button style={faltan(uno).length ? boton : botonSec} onClick={() => setNBloque((n) => n + 1)}>SIGUIENTE →</button>}
            </div>
            {entregas !== null && (() => {
              const av = avance(uno); const f = faltan(uno);
              return (
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                  <span style={{ fontSize: 13, color: f.length ? 'var(--text-dim)' : ACENTO }}>
                    {f.length ? `Cargaste ${av.hechos} de ${av.total} criterios · falta ${f.map((b) => b.nombre).join(', ')}` : `✓ Completo: ${av.total} de ${av.total} criterios`}
                  </span>
                  <button style={{ ...boton, opacity: f.length ? 0.6 : 1 }} disabled={ocupado} onClick={() => terminar(uno)}
                    title={f.length ? 'Te lleva a lo que falta' : 'Guarda la evaluación y te ofrece ver el resultado'}>
                    {ocupado ? 'GUARDANDO…' : '✓ TERMINAR EVALUACIÓN'}
                  </button>
                </div>
              );
            })()}
          </div>
        </>
      )}

      {/* ── PLANILLA RÁPIDA: un candidato por fila, una nota (1 a 5) por bloque ── */}
      {sesion && planilla && (() => {
        const grupos = [evaluables.filter((c) => !esArquero(c.puesto_principal)), evaluables.filter((c) => esArquero(c.puesto_principal))].filter((g) => g.length);
        if (!grupos.length) return <div className="bento-card" style={{ padding: 16, ...dim }}>{etapa === 2 ? 'Nadie tiene la etapa 1 decidida para pasar al juego real.' : 'No hay candidatos para evaluar.'}</div>;
        return grupos.map((grupo) => {
          const bs = bloquesDeEtapa(etapa, grupo[0].puesto_principal);
          return (
            <div key={grupo[0].puesto_principal + bs.length} className="bento-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={rotulo}>PLANILLA RÁPIDA · {esArquero(grupo[0].puesto_principal) ? 'ARQUEROS' : 'JUGADORES DE CAMPO'} · una nota del 1 (flojo) al 5 (muy bueno) por bloque</div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ color: 'var(--text-dim)', fontSize: 11, textAlign: 'left' }}>
                      <th style={{ padding: '6px 8px', position: 'sticky', left: 0, background: 'var(--panel)', minWidth: 130 }}>Candidato</th>
                      {bs.map((b) => <th key={b.id} style={{ padding: '6px 4px', minWidth: 86, fontWeight: 700 }} title={b.descripcion || b.nombre}>{b.nombre}</th>)}
                      <th style={{ padding: '6px 8px', minWidth: 150 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {grupo.map((c) => {
                      const f = faltan(c); const ed = editable(c);
                      return (
                        <tr key={c.id} style={{ borderTop: '1px solid var(--border)' }}>
                          <td style={{ padding: '8px', position: 'sticky', left: 0, background: 'var(--panel)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FotoCandidato c={c} tam={28} /><b>{c.apellido || c.nombre}</b></div>
                            {c.senas && <Senas texto={c.senas} />}
                          </td>
                          {bs.map((b) => {
                            const n = notaBloque(c, b);
                            return (
                              <td key={b.id} style={{ padding: '6px 4px' }}>
                                {ed ? (
                                  <select style={{ ...input, minHeight: 40, padding: '4px 6px', width: '100%', fontWeight: 800, color: n.texto ? ACENTO : 'var(--text-dim)' }}
                                    value={n.valor} aria-label={`${c.apellido || c.nombre} · ${b.nombre}`} onChange={(e) => marcarBloque(c, b, Number(e.target.value))}>
                                    <option value="">{n.texto && !n.valor ? n.texto : '–'}</option>
                                    {[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}</option>)}
                                  </select>
                                ) : <b style={{ fontFamily: MONO }}>{n.texto || '–'}</b>}
                              </td>
                            );
                          })}
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                            {cerrada(c) ? <span style={dim}>CERRADA</span>
                              : miEntrega(c.id) ? <button style={{ ...botonSec, minHeight: 36 }} disabled={ocupado} onClick={() => corregir(c)}>✓ GUARDADA · CORREGIR</button>
                                : bloqueado(c) ? <span style={dim}>LO EVALÚA {nombreDe(asignado(c)).toUpperCase()}</span>
                                  : entregas !== null && (
                                    <button style={{ ...boton, minHeight: 36, opacity: f.length ? 0.5 : 1 }} disabled={ocupado || f.length > 0} onClick={() => guardar(c)}
                                      title={f.length ? `Falta: ${f.map((b) => b.nombre).join(', ')}` : 'Guarda la evaluación y te ofrece ver el resultado'}>
                                      {f.length ? `FALTAN ${f.length}` : '✓ TERMINAR'}
                                    </button>
                                  )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div style={dim}>Cada nota se guarda al elegirla. Vale para todos los criterios del bloque: para afinar uno solo, usá UNO A UNO.</div>
            </div>
          );
        });
      })()}

      {/* ── CUARTETO: hasta 4 candidatos lado a lado, el mismo bloque para todos ── */}
      {cuarteto && elegidos.length > 0 && (
        <>
          <PestanasBloques bloques={bloques} nBloque={nBloque} setNBloque={setNBloque}
            completo={(b) => elegidos.filter(editable).every((c) => completos(c.id, b)) && elegidos.some(editable)} />
          <div className="bento-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, animation: 'fadeIn .2s' }} key={`q|${bloque.id}`}>
            <CabezaBloque bloque={bloque} />
            <div style={{ position: 'relative', padding: '10px 0' }}>
              {/* Los carriles: recuadro y fondo del color de cada candidato, detrás de todo. */}
              <div aria-hidden style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: columnas, gap: 10, pointerEvents: 'none' }}>
                {elegidos.map((c) => (
                  <div key={c.id} style={{ border: `2px solid ${colorDe(c.id)}`, background: tinte(colorDe(c.id), 0.07), borderRadius: 12 }} />
                ))}
              </div>
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: columnas, gap: 10 }}>
                  {elegidos.map((c, i) => (
                    <div key={c.id} style={{ ...celda, paddingBottom: 8, borderBottom: `1px solid ${tinte(colorDe(c.id), 0.5)}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ position: 'relative', flexShrink: 0 }}>
                          <FotoCandidato c={c} tam={56} color={colorDe(c.id)} />
                          <span style={{ position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: '50%', background: colorDe(c.id), color: '#000', fontWeight: 900, fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--panel)' }}>{i + 1}</span>
                        </span>
                        <span style={{ fontWeight: 900, fontSize: 16, color: colorDe(c.id), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.apellido || c.nombre}</span>
                      </div>
                      {c.senas && <Senas texto={c.senas} />}
                      <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>{c.puesto_principal}{miEntrega(c.id) ? ' · ✓ guardada' : completos(c.id, bloque) ? ' · ✓ bloque completo' : ''}</div>
                    </div>
                  ))}
                </div>
                {bloque.criterios.map((crit) => (
                  <div key={crit.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {/* El nombre del criterio, una vez para todos, sobre una etiqueta para que se lea encima de los carriles. */}
                    <div style={{ padding: '0 10px' }}>
                      <span style={{ display: 'inline-block', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, padding: '4px 10px', fontWeight: 800, fontSize: 13 }}>
                        {crit.nombre}
                        <span style={{ fontWeight: 500, fontSize: 11, color: 'var(--text-dim)', marginLeft: 8 }}>1 · {crit.descriptores[1]} — 5 · {crit.descriptores[5]}</span>
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: columnas, gap: 10 }}>
                      {elegidos.map((c) => (
                        <div key={c.id} style={celda}>
                          {editable(c)
                            ? <Criterio compacto color={colorDe(c.id)} criterio={crit} actual={puntajeDe(c.id, bloque.id, crit.id)} marcar={(cambios) => marcar(c.id, crit, cambios)} />
                            : <div style={{ ...dim, fontSize: 11, padding: 8, border: '1px dashed var(--border)', borderRadius: 8 }}>
                                {cerrada(c) ? 'Carga cerrada.' : miEntrega(c.id) ? '✓ Guardada.' : `Lo evalúa ${nombreDe(asignado(c))}.`}
                              </div>}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                <div style={{ display: 'grid', gridTemplateColumns: columnas, gap: 10 }}>
                  {elegidos.map((c) => (
                    <div key={c.id} style={celda}>
                      {miEntrega(c.id) && !cerrada(c)
                        ? <button style={{ ...botonSec, width: '100%' }} disabled={ocupado} onClick={() => corregir(c)}>✓ GUARDADA · CORREGIR</button>
                        : editable(c) && entregas !== null && (
                          <button style={{ ...boton, width: '100%', opacity: faltan(c).length ? 0.5 : 1 }} disabled={ocupado} onClick={() => guardar(c)}
                            title={faltan(c).length ? `Falta: ${faltan(c).map((b) => b.nombre).join(', ')}` : ''}>
                            {faltan(c).length ? `FALTAN ${faltan(c).length} BLOQUES` : `✓ GUARDAR ${String(c.apellido || c.nombre).toUpperCase()}`}
                          </button>
                        )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
              <button style={botonSec} disabled={nBloque === 0} onClick={() => setNBloque((n) => n - 1)}>← ANTERIOR</button>
              <button style={boton} disabled={ultimo} onClick={() => setNBloque((n) => n + 1)}>SIGUIENTE →</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* CUARTETO: un color por candidato (el verde queda para "guardada"). Cada uno
   tiene su carril con recuadro y fondo de su color, de arriba a abajo. */
const COLORES_CUARTETO = ['#38bdf8', '#f472b6', '#fbbf24', '#a78bfa'];
const tinte = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;

/* La foto del candidato (si se le sacó en CANDIDATOS); si no, sus iniciales. */
function FotoCandidato({ c, tam = 40, color = null }) {
  const iniciales = `${(c.nombre || '')[0] || ''}${(c.apellido || '')[0] || ''}`.toUpperCase() || '?';
  return (
    <span style={{ width: tam, height: tam, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--panel)', border: `2px solid ${color || 'var(--border)'}`, color: color || 'var(--text-dim)', fontWeight: 900, fontSize: Math.round(tam * 0.36) }}>
      {c.foto_url ? <img src={c.foto_url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : iniciales}
    </span>
  );
}

function PestanasBloques({ bloques, nBloque, setNBloque, completo }) {
  return (
    <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }} role="tablist" aria-label="Bloques">
      {bloques.map((b, i) => (
        <button key={b.id} role="tab" aria-selected={i === nBloque} style={{ ...chip(i === nBloque), position: 'relative' }} onClick={() => setNBloque(i)}>
          {completo(b) ? '✓ ' : ''}{b.nombre}
        </button>
      ))}
    </div>
  );
}

function CabezaBloque({ bloque }) {
  return (
    <div>
      <div style={{ fontSize: 17, fontWeight: 900 }}>{bloque.nombre}</div>
      <div style={dim}>{bloque.transversal ? 'Transversal: puntuá sobre toda la prueba.' : bloque.nota || `Etapa ${bloque.etapa}`}</div>
    </div>
  );
}

/* Lo que pasa con el candidato elegido: cerrado, guardado (con CORREGIR) o asignado a otro. */
function EstadoCandidato({ c, etapa, cerrada, entrega, bloqueadoPor, guardaron, corregir, ocupado }) {
  const nombre = c.apellido || c.nombre;
  if (cerrada) return <div className="bento-card" style={{ padding: 16, ...dim }}>La carga de {nombre} en la etapa {etapa} ya se cerró: el resultado está en CIERRE.</div>;
  if (entrega) {
    return (
      <div className="bento-card" style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', borderColor: ACENTO }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontWeight: 900, color: ACENTO }}>✓ Ya guardaste tu evaluación de {nombre} (etapa {etapa})</div>
          <div style={dim}>El {new Date(entrega.entregado_at).toLocaleString('es-AR')}. {guardaron > 1 ? `La guardaron ${guardaron} evaluadores.` : ''} No se puede volver a evaluar en otra sesión de esta etapa.</div>
        </div>
        <button style={botonSec} disabled={ocupado} onClick={corregir}>CORREGIR</button>
      </div>
    );
  }
  if (bloqueadoPor) return <div className="bento-card" style={{ padding: 16, ...dim }}>Los candidatos de {c.puesto_principal} los evalúa sólo {bloqueadoPor} (así está en el configurador).</div>;
  return null;
}

/* compacto: para el cuarteto (el nombre del criterio va arriba, una vez para las 4 columnas). */
function Criterio({ criterio, actual, marcar, compacto = false, color = ACENTO }) {
  const [abrirNota, setAbrirNota] = useState(!!actual?.comentario);
  const p = actual?.puntaje || null;
  const descriptor = p ? (criterio.descriptores[p] || DESCRIPTOR_INTERMEDIO[p]) : null;
  const obj = criterio.objetivo;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compacto ? 6 : 8, paddingBottom: compacto ? 8 : 12, borderBottom: compacto ? 'none' : '1px solid var(--border)', minWidth: 0 }}>
      {!compacto && <div style={{ fontWeight: 800, fontSize: 14 }}>{criterio.nombre}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: compacto ? 4 : 6 }} role="radiogroup" aria-label={criterio.nombre}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={p === n} onClick={() => marcar({ puntaje: n })}
            style={{ minHeight: compacto ? 42 : 52, borderRadius: compacto ? 8 : 10, cursor: 'pointer', fontFamily: MONO, fontSize: compacto ? 16 : 20, fontWeight: 900, padding: 0,
              border: `${p === n ? 2 : 1}px solid ${p === n ? color : 'var(--border)'}`, background: p === n ? (color === ACENTO ? 'rgba(0,230,118,.16)' : tinte(color, 0.22)) : 'var(--panel)', color: p === n ? color : 'var(--text)' }}>
            {n}
          </button>
        ))}
      </div>
      <div style={{ fontSize: compacto ? 11 : 12, lineHeight: 1.35, color: descriptor ? 'var(--text)' : 'var(--text-dim)', minHeight: compacto ? 0 : 34 }}>
        {descriptor || (compacto ? null : <>1 · {criterio.descriptores[1]}<br />5 · {criterio.descriptores[5]}</>)}
      </div>
      {obj && p && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
          {obj.campos.map((k) => (
            <label key={k} style={{ ...campo, width: 110 }}>{k.toUpperCase()}
              <input type="number" min={0} inputMode="numeric" style={{ ...input, fontFamily: MONO }} defaultValue={actual?.dato_objetivo?.[k] ?? ''}
                onBlur={(e) => marcar({ dato_objetivo: { ...(actual?.dato_objetivo || {}), [k]: e.target.value === '' ? null : Number(e.target.value) } })} />
            </label>
          ))}
          <span style={dim}>{obj.etiqueta} (opcional)</span>
        </div>
      )}
      {p && (abrirNota ? (
        <textarea style={{ ...input, minHeight: 60 }} placeholder="Comentario (opcional)" defaultValue={actual?.comentario || ''}
          onBlur={(e) => marcar({ comentario: e.target.value.trim() || null })} />
      ) : <button style={{ ...chip(false), alignSelf: 'flex-start', minHeight: 32 }} onClick={() => setAbrirNota(true)}>+ COMENTARIO</button>)}
    </div>
  );
}

/* Las señas para reconocerlo en la cancha ("camiseta naranja, botines blancos"): gris e itálica. */
export function Senas({ texto, estilo = null }) {
  return <small style={{ fontSize: 11, fontStyle: 'italic', fontWeight: 500, color: 'var(--text-dim)', letterSpacing: 0, whiteSpace: 'normal', textAlign: 'left', ...estilo }}>{texto}</small>;
}

/* Editarlas en el momento (la ropa cambia de un día a otro). */
function EditarSenas({ candidato, recargar, avisar }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(candidato.senas || '');
  const guardar = async () => {
    try { await guardarCandidato({ id: candidato.id, senas: texto.trim() || null }); setEditando(false); await recargar(); } catch (err) {
      avisar?.(err?.message || 'No se pudieron guardar las señas.', true);
    }
  };
  if (!editando) {
    return (
      <button onClick={() => { setTexto(candidato.senas || ''); setEditando(true); }}
        style={{ ...chip(false), minHeight: 36, alignSelf: 'flex-start', display: 'flex', gap: 6, alignItems: 'center', whiteSpace: 'normal', textAlign: 'left' }}>
        {candidato.senas ? <Senas texto={`👕 ${candidato.senas}`} /> : <span>+ SEÑAS PARA RECONOCERLO</span>}
        <span aria-hidden="true">✎</span>
      </button>
    );
  }
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <input autoFocus style={{ ...input, fontStyle: 'italic' }} maxLength={120} placeholder="camiseta naranja, botines blancos" value={texto}
        onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') guardar(); }} aria-label="Señas para reconocerlo" />
      <button style={boton} onClick={guardar}>OK</button>
    </div>
  );
}
