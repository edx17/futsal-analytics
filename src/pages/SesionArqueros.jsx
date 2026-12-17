import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ToastContext';
import { useCategorias } from '../utils/useCategorias';
import { categoriaActual } from '../club/useConfigClub';
import { esArquero } from '../utils/citacion';
import { Icono } from '../iconos';
import { MiniArco } from '../arqueros/Graficos';
import {
  NATURALEZA_ARQUEROS, TIPO_SESION_ARQUEROS, MOMENTOS, MATERIALES, RESULTADOS,
  sesionVacia, normalizarSesion, idBloque, minutosBloque, minutosSesion, rematesSesion, materialesSesion, cargaSesion,
  rematesTarea, registrar, conteo, efectividad, totalArquero, totalTiros,
} from '../arqueros/modelo';
import '../arqueros/arqueros.css';

/* SESIÓN DE ARQUEROS
 *
 * Armar: qué tareas del banco (naturaleza Arqueros) se hacen y en qué orden,
 * con qué arqueros, y el material que hay que llevar.
 * En la cancha: un toque por remate (limpia, rebote o gol) por arquero.
 * Resumen: el % de paradas limpias de cada uno.
 * Se guarda en `sesiones` (tipo Arqueros) para que aparezca en el planificador. */

const hoy = () => new Date().toLocaleDateString('en-CA');
const nombre = (j) => j ? (j.apellido || j.nombre || 'Arquero') : 'Arquero';
const fechaLarga = (f) => new Date(`${f}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'numeric' });

export default function SesionArqueros() {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const { perfil } = useAuth();
  const { categorias } = useCategorias({ asignadas: perfil?.categorias_asignadas || [] });
  const clubId = localStorage.getItem('club_id') || perfil?.club_id || null;
  const pedido = location.state || {};

  const [meta, setMeta] = useState(() => ({ id: null, fecha: pedido.fecha || hoy(), categoria_equipo: pedido.categoria || (categoriaActual() !== 'Todas' && categoriaActual()) || '', objetivo: '' }));
  const [s, setS] = useState(sesionVacia);
  const [tareas, setTareas] = useState([]);
  const [jugadores, setJugadores] = useState([]);
  const [anteriores, setAnteriores] = useState([]);
  const [modo, setModo] = useState('armar');
  const [bloqueCancha, setBloqueCancha] = useState(null);
  const [restar, setRestar] = useState(false);
  const [eligiendo, setEligiendo] = useState(false);
  const [busca, setBusca] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [cargando, setCargando] = useState(() => !!clubId);

  const abrir = (fila) => {
    setMeta({ id: fila.id, fecha: fila.fecha, categoria_equipo: fila.categoria_equipo || '', objetivo: fila.objetivo || '' });
    setS(normalizarSesion(fila.arqueros));
    setBloqueCancha(null);
  };

  useEffect(() => {
    if (!clubId) return undefined;
    let vivo = true;
    (async () => {
      const desde = new Date(Date.now() - 45 * 864e5).toLocaleDateString('en-CA');
      const [rt, rj, rs] = await Promise.all([
        supabase.from('tareas').select('id, titulo, duracion_estimada, intensidad_rpe, categoria_ejercicio, arquero').eq('club_id', clubId).eq('categoria_ejercicio', NATURALEZA_ARQUEROS),
        supabase.from('jugadores').select('id, nombre, apellido, posicion, categoria, activo').eq('club_id', clubId),
        supabase.from('sesiones').select('*').eq('club_id', clubId).eq('tipo_sesion', TIPO_SESION_ARQUEROS).gte('fecha', desde).order('fecha', { ascending: false }),
      ]);
      if (!vivo) return;
      setTareas(rt.data || []);
      setJugadores((rj.data || []).filter((j) => esArquero(j) && j.activo !== false));
      const filas = rs.data || [];
      setAnteriores(filas);
      const elegida = pedido.sesionId && filas.find((f) => f.id === pedido.sesionId);
      if (elegida) abrir(elegida);
      else if (pedido.sesionId) {
        const { data } = await supabase.from('sesiones').select('*').eq('id', pedido.sesionId).maybeSingle();
        if (vivo && data) abrir(data);
      }
      if (vivo) setCargando(false);
    })();
    return () => { vivo = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId]);

  const porId = useMemo(() => Object.fromEntries(tareas.map((t) => [t.id, t])), [tareas]);
  const arquerosCat = jugadores.filter((j) => !meta.categoria_equipo || j.categoria === meta.categoria_equipo || s.arqueros.includes(String(j.id)));
  const jugPorId = Object.fromEntries(jugadores.map((j) => [String(j.id), j]));
  const elegidos = s.arqueros.map((id) => jugPorId[id]).filter(Boolean);
  const minutos = minutosSesion(s.bloques, porId);
  const remates = rematesSesion(s.bloques, porId);
  const carga = cargaSesion(s.bloques, porId);
  const material = materialesSesion(s.bloques, porId);
  const bloqueActivo = s.bloques.find((b) => b.id === bloqueCancha) || s.bloques[0];

  const setSes = (k, v) => setS((x) => ({ ...x, [k]: v }));
  const agregarTarea = (t) => { setS((x) => ({ ...x, bloques: [...x.bloques, { id: idBloque(), tarea_id: t.id, momento: t.arquero?.momento || 'tecnica', minutos: null }] })); setEligiendo(false); setBusca(''); };
  const cambiarBloque = (id, k, v) => setS((x) => ({ ...x, bloques: x.bloques.map((b) => (b.id === id ? { ...b, [k]: v } : b)) }));
  const quitarBloque = (id) => setS((x) => ({ ...x, bloques: x.bloques.filter((b) => b.id !== id) }));
  const moverBloque = (i, d) => setS((x) => { const b = [...x.bloques]; const j = i + d; if (j < 0 || j >= b.length) return x; [b[i], b[j]] = [b[j], b[i]]; return { ...x, bloques: b }; });
  const alternarArquero = (id) => setS((x) => ({ ...x, arqueros: x.arqueros.includes(id) ? x.arqueros.filter((y) => y !== id) : [...x.arqueros, id] }));

  const payload = (ses) => ({
    club_id: clubId, fecha: meta.fecha, tipo_sesion: TIPO_SESION_ARQUEROS, objetivo: meta.objetivo || null,
    categoria_equipo: meta.categoria_equipo || null, nivel_carga: cargaSesion(ses.bloques, porId),
    tareas_ids: [...new Set(ses.bloques.map((b) => b.tarea_id))], bloque_fisico: false, arqueros: ses,
  });

  const guardar = async () => {
    if (!clubId) return;
    if (!meta.categoria_equipo) { showToast('Elegí la categoría: así aparece en su planificador.', 'warning'); return; }
    setGuardando(true);
    try {
      if (meta.id) {
        const { error } = await supabase.from('sesiones').update(payload(s)).eq('id', meta.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('sesiones').insert([payload(s)]).select('*').single();
        if (error) throw error;
        setMeta((m) => ({ ...m, id: data.id }));
        setAnteriores((a) => [data, ...a]);
      }
      showToast('Sesión de arqueros guardada. Ya está en el planificador.', 'success');
    } catch (err) {
      showToast(`No se pudo guardar: ${err.message}`, 'error');
    } finally {
      setGuardando(false);
    }
  };

  /* En la cancha cada toque se guarda solo (si la sesión ya existe). */
  const tocar = (jugId, tipo) => {
    if (!bloqueActivo) return;
    const registro = registrar(s.registro, bloqueActivo.id, jugId, tipo, restar ? -1 : 1);
    const nueva = { ...s, registro };
    setS(nueva);
    if (meta.id) supabase.from('sesiones').update({ arqueros: nueva }).eq('id', meta.id).then(({ error }) => { if (error) showToast('No se pudo guardar el último toque. Revisá la conexión.', 'error'); });
  };

  const tareasFiltradas = tareas.filter((t) => !busca || `${t.titulo} ${(t.arquero?.temas || []).join(' ')}`.toLowerCase().includes(busca.toLowerCase()));

  return (
    <div className="aq">
      <div className="m-centro-tit">
        <div>
          <div className="m-rotulo">Arqueros · {fechaLarga(meta.fecha)} · {s.hora}{s.lugar ? ` · ${s.lugar}` : ''}</div>
          <h1 className="m-titulo m-titulo-punto">Sesión de arqueros</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="m-seg" role="group" aria-label="Modo">
            {[['armar', 'Armar'], ['cancha', 'En la cancha'], ['resumen', 'Resumen']].map(([id, t]) => <button key={id} type="button" aria-pressed={modo === id} onClick={() => setModo(id)}>{t}</button>)}
          </div>
          <button type="button" className="m-btn m-btn-s" onClick={() => navigate('/microciclo')}><Icono nombre="microciclo" size={15} />Planificador</button>
          <button type="button" className="m-btn aq-btn-arq" onClick={guardar} disabled={guardando}>
            <Icono nombre={guardando ? 'cargando' : 'guardar'} size={15} girar={guardando} />{guardando ? 'Guardando…' : 'Guardar sesión'}
          </button>
        </div>
      </div>

      {cargando ? <div className="m-card"><div className="mb-vacio"><Icono nombre="cargando" size={16} girar />Cargando…</div></div> : (
        <div className="aq-ses">
          <div className="aq-col">
            <div className="aq-resumen">
              <div className="aq-dato"><span className="m-rotulo">Arqueros</span><b style={{ fontSize: 16 }}>{elegidos.length ? elegidos.map(nombre).join(' · ') : '—'}</b></div>
              <div className="aq-dato"><span className="m-rotulo">Duración</span><b>{minutos}′</b></div>
              <div className="aq-dato"><span className="m-rotulo">Remates por arquero</span><b>{remates}</b></div>
              <div className="aq-dato"><span className="m-rotulo">Carga estimada</span><b style={{ color: 'var(--arqt)' }}>{carga}</b></div>
            </div>

            {modo === 'armar' && (
              <div className="m-card" style={{ padding: 0, overflow: 'hidden' }}>
                {s.bloques.length === 0 ? (
                  <div className="mb-vacio" style={{ padding: 22 }}><Icono nombre="info" size={16} />Todavía no hay tareas. Agregalas del banco o creá una nueva.</div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="aq-tabla">
                      <thead><tr><th style={{ paddingLeft: 18 }}>Bloque</th><th>Tarea</th><th className="ocultar-movil">Arco</th><th>Volumen</th><th className="ocultar-movil">Material</th><th>Min</th><th aria-label="Acciones" /></tr></thead>
                      <tbody>
                        {s.bloques.map((b, i) => {
                          const t = porId[b.tarea_id]; const a = t?.arquero;
                          return (
                            <tr key={b.id}>
                              <td style={{ paddingLeft: 18 }}>
                                <select className="m-input" aria-label="Momento" value={b.momento} onChange={(e) => cambiarBloque(b.id, 'momento', e.target.value)}>
                                  {MOMENTOS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                                </select>
                              </td>
                              <td><b>{t?.titulo || 'Tarea borrada'}</b><small>{(a?.temas || []).join(' · ')}{a?.pecheras?.length ? ' · pechera colgante' : ''}</small></td>
                              <td className="ocultar-movil"><MiniArco arquero={a} /></td>
                              <td>{a?.series && a?.reps ? `${a.series} × ${a.reps}` : 'libre'}</td>
                              <td className="ocultar-movil" style={{ color: 'var(--mut)', fontSize: 12.5 }}>
                                {MATERIALES.filter((m) => a?.materiales?.[m.id]).map((m) => `${m.icono}${a.materiales[m.id]}`).join(' · ') || '—'}
                              </td>
                              <td><input type="number" min="0" className="m-input" style={{ width: 64 }} aria-label="Minutos" value={b.minutos ?? minutosBloque(b, t)} onChange={(e) => cambiarBloque(b.id, 'minutos', e.target.value === '' ? null : Number(e.target.value))} /></td>
                              <td style={{ whiteSpace: 'nowrap' }}>
                                <button type="button" className="tn-ico" aria-label="Subir" onClick={() => moverBloque(i, -1)} disabled={i === 0}><Icono nombre="subirFlecha" size={14} /></button>
                                <button type="button" className="tn-ico" aria-label="Bajar" onClick={() => moverBloque(i, 1)} disabled={i === s.bloques.length - 1}><Icono nombre="bajarFlecha" size={14} /></button>
                                <button type="button" className="tn-ico" aria-label="Quitar" onClick={() => quitarBloque(b.id)}><Icono nombre="cerrar" size={14} /></button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <div style={{ padding: '12px 18px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="m-btn m-btn-s" onClick={() => setEligiendo((x) => !x)}><Icono nombre="agregar" size={15} />Agregar tarea del banco</button>
                  <button type="button" className="m-btn m-btn-s" onClick={() => navigate('/creador-arquero')}><Icono nombre="editar" size={15} />Crear tarea nueva</button>
                </div>
                {eligiendo && (
                  <div style={{ padding: '0 18px 16px' }}>
                    <input className="m-input" style={{ width: '100%', marginBottom: 8 }} placeholder="Buscar por nombre o tema…" value={busca} onChange={(e) => setBusca(e.target.value)} />
                    {tareas.length === 0 ? <div className="aq-nota info">El banco no tiene tareas de arqueros todavía. Creá la primera con «Crear tarea nueva».</div> : (
                      <div className="aq-lista-ses">
                        {tareasFiltradas.map((t) => (
                          <button key={t.id} type="button" onClick={() => agregarTarea(t)}>
                            <span><b>{t.titulo}</b><small className="mb-mut" style={{ display: 'block' }}>{(t.arquero?.temas || []).join(' · ') || 'Arqueros'} · {t.duracion_estimada || '–'}′ · {rematesTarea(t.arquero)} remates</small></span>
                            <MiniArco arquero={t.arquero} ancho={48} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {modo === 'cancha' && (
              <div className="m-card">
                <h3>En la cancha · registro rápido</h3>
                <p className="aq-ayuda">Un toque por remate. {RESULTADOS.map((r) => `${r.label} = ${r.ayuda}`).join(' · ')}. El % cuenta sólo las limpias.{!meta.id && ' Guardá la sesión primero para que cada toque quede guardado.'}</p>
                {s.bloques.length === 0 || elegidos.length === 0 ? (
                  <div className="aq-nota info">Para registrar, primero agregá tareas y elegí los arqueros en «Armar».</div>
                ) : (<>
                  <div className="aq-chips" style={{ marginBottom: 12 }}>
                    {s.bloques.map((b, i) => <button key={b.id} type="button" className="aq-chip" aria-pressed={bloqueActivo?.id === b.id} onClick={() => setBloqueCancha(b.id)}>{i + 1}. {porId[b.tarea_id]?.titulo || 'Tarea'}</button>)}
                  </div>
                  <table className="aq-tabla">
                    <thead><tr><th>Arquero</th>{RESULTADOS.map((r) => <th key={r.id}>{r.label}</th>)}<th>%</th></tr></thead>
                    <tbody>
                      {elegidos.map((j) => {
                        const c = conteo(s.registro, bloqueActivo.id, String(j.id)); const p = efectividad(c);
                        return (
                          <tr key={j.id}>
                            <td><b>{nombre(j)}</b></td>
                            {RESULTADOS.map((r) => <td key={r.id}><button type="button" className={`aq-cnt ${r.id}`} aria-label={`${restar ? 'Restar' : 'Sumar'} ${r.label} a ${nombre(j)}`} onClick={() => tocar(String(j.id), r.id)}>{c[r.id]}</button></td>)}
                            <td><b>{p == null ? '—' : p}</b></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', marginTop: 12, fontSize: 13, color: 'var(--mut)' }}>
                    <input type="checkbox" checked={restar} onChange={(e) => setRestar(e.target.checked)} />Corregir: cada toque resta uno
                  </label>
                </>)}
              </div>
            )}

            {modo === 'resumen' && (
              <div className="m-card">
                <h3>Resumen</h3><p className="aq-ayuda">Paradas limpias sobre el total de remates, por arquero y por tarea.</p>
                {elegidos.length === 0 ? <div className="aq-nota info">No hay arqueros elegidos.</div> : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="aq-tabla">
                      <thead><tr><th>Arquero</th>{s.bloques.map((b, i) => <th key={b.id} title={porId[b.tarea_id]?.titulo}>{i + 1}. {(porId[b.tarea_id]?.titulo || '').slice(0, 18)}</th>)}<th>Total</th></tr></thead>
                      <tbody>
                        {elegidos.map((j) => {
                          const tot = totalArquero(s.registro, String(j.id));
                          return (
                            <tr key={j.id}>
                              <td><b>{nombre(j)}</b></td>
                              {s.bloques.map((b) => { const c = conteo(s.registro, b.id, String(j.id)); const p = efectividad(c); return <td key={b.id}>{p == null ? '—' : `${p}%`}<small>{totalTiros(c) ? `${c.limpia}/${totalTiros(c)}` : ''}</small></td>; })}
                              <td><b>{efectividad(tot) == null ? '—' : `${efectividad(tot)}%`}</b><small>{totalTiros(tot)} remates</small></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="aq-col">
            <div className="m-card">
              <h3>La sesión</h3><p className="aq-ayuda">Cuándo, dónde y con quiénes. Aparece en el planificador de la categoría.</p>
              <div className="aq-datos" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 10 }}>
                <label className="aq-campo" style={{ margin: 0 }}><span className="m-rotulo">Fecha</span><input type="date" className="m-input" value={meta.fecha} onChange={(e) => setMeta((m) => ({ ...m, fecha: e.target.value }))} /></label>
                <label className="aq-campo" style={{ margin: 0 }}><span className="m-rotulo">Hora</span><input type="time" className="m-input" value={s.hora} onChange={(e) => setSes('hora', e.target.value)} /></label>
              </div>
              <label className="aq-campo"><span className="m-rotulo">Categoría</span>
                <select className="m-input" value={meta.categoria_equipo} onChange={(e) => setMeta((m) => ({ ...m, categoria_equipo: e.target.value }))}>
                  <option value="">Elegí…</option>{categorias.map((c) => <option key={c} value={c}>{c}</option>)}
                </select></label>
              <label className="aq-campo"><span className="m-rotulo">Lugar</span><input className="m-input" value={s.lugar} onChange={(e) => setSes('lugar', e.target.value)} placeholder="Ej: Cancha 2" /></label>
              <label className="aq-campo"><span className="m-rotulo">Objetivo</span><input className="m-input" value={meta.objetivo} onChange={(e) => setMeta((m) => ({ ...m, objetivo: e.target.value }))} placeholder="Ej: reacción y desvío a los palos" /></label>
              <div className="aq-campo"><span className="m-rotulo">Arqueros</span>
                {arquerosCat.length === 0 ? <span className="aq-ayuda" style={{ margin: 0 }}>No hay arqueros en {meta.categoria_equipo || 'el plantel'}. Se marcan con la posición «Arquero» en Mi plantel.</span> : (
                  <div className="aq-chips">{arquerosCat.map((j) => <button key={j.id} type="button" className="aq-chip" aria-pressed={s.arqueros.includes(String(j.id))} onClick={() => alternarArquero(String(j.id))}>{nombre(j)}</button>)}</div>
                )}
              </div>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, color: 'var(--tx)' }}>
                <input type="checkbox" checked={s.paralelo} onChange={(e) => setSes('paralelo', e.target.checked)} style={{ marginTop: 3 }} />
                <span>En paralelo con el equipo<small className="mb-mut" style={{ display: 'block' }}>Los arqueros trabajan aparte mientras el equipo entrena. En el planificador se ve como «bloque paralelo».</small></span>
              </label>
            </div>

            <div className="m-card">
              <h3>Para llevar a la cancha</h3><p className="aq-ayuda">De cada material, lo máximo que pide una tarea (se van usando de a una).</p>
              {Object.keys(material).length === 0 ? <span className="aq-ayuda">Sin materiales cargados en las tareas.</span> : (
                <div className="aq-mat dos">
                  {MATERIALES.filter((m) => material[m.id]).map((m) => (
                    <div key={m.id} className="aq-mi"><span className={m.id === 'pecheras' ? 'ic pech' : 'ic'}>{m.icono}</span><span>{m.label}</span><span className="num"><strong>{material[m.id]}</strong></span></div>
                  ))}
                </div>
              )}
            </div>

            {anteriores.length > 0 && (
              <div className="m-card">
                <h3>Sesiones de arqueros</h3><p className="aq-ayuda">Las últimas y las que vienen. Tocá una para abrirla.</p>
                <div className="aq-lista-ses">
                  {anteriores.slice(0, 8).map((f) => (
                    <button key={f.id} type="button" aria-pressed={meta.id === f.id} onClick={() => abrir(f)}>
                      <span>{fechaLarga(f.fecha)}{f.arqueros?.hora ? ` · ${f.arqueros.hora}` : ''}</span><small className="mb-mut">{f.categoria_equipo}</small>
                    </button>
                  ))}
                  <button type="button" onClick={() => { setMeta({ id: null, fecha: hoy(), categoria_equipo: meta.categoria_equipo, objetivo: '' }); setS(sesionVacia()); }}><span><Icono nombre="agregar" size={13} /> Nueva sesión</span></button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
