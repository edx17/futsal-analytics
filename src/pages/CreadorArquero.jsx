import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ToastContext';
import { useCategorias } from '../utils/useCategorias';
import { Icono } from '../iconos';
import { esArquero } from '../utils/citacion';
import { ArcoArquero, AreaArquero } from '../arqueros/Graficos';
import {
  NATURALEZA_ARQUEROS, TEMAS, SITUACIONES, MOMENTOS, LANZADORES, TIPOS_PELOTA, ZONAS, FRANJAS, MATERIALES, ELEMENTOS_AREA, TRAZOS, DESTINOS,
  normalizarArquero, alternar, textoPecheras, materialesDelDibujo, rematesTarea, etiquetaZona, textoQuienes, distanciaM,
} from '../arqueros/modelo';
import '../arqueros/arqueros.css';

/* CREADOR DE TAREAS DE ARQUEROS
 *
 * La ficha de una tarea específica de arqueros: qué se trabaja, quiénes, el
 * área (de dónde salen los remates y dónde van conos, vallas y aros), el arco
 * (a qué zonas y alturas, y las pecheras colgadas del travesaño), los
 * materiales y la dosificación. Se guarda en el banco como naturaleza
 * "Arqueros"; la ficha va en tareas.arquero. */

/* El planificador agrupa por fase del juego: la situación de partido manda. */
const FASE_DE = { ABP: 'Balón Parado', '5v4': 'Situaciones Especiales', Contraataque: 'Transiciones' };

const Chips = ({ opciones, valor, onCambiar, multiple = true }) => (
  <div className="aq-chips">
    {opciones.map((o) => {
      const id = typeof o === 'string' ? o : o.id; const label = typeof o === 'string' ? o : o.label;
      const on = multiple ? valor.includes(id) : valor === id;
      return <button key={id} type="button" className="aq-chip" aria-pressed={on} onClick={() => onCambiar(multiple ? alternar(valor, id) : id)}>{label}</button>;
    })}
  </div>
);

const Numero = ({ rotulo, valor, onCambiar, sufijo }) => (
  <label className="aq-dato"><span className="m-rotulo">{rotulo}</span>
    <span style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
      <input type="number" min="0" inputMode="numeric" value={valor} onChange={(e) => onCambiar(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))} />
      {sufijo && <small className="mb-mut">{sufijo}</small>}
    </span>
  </label>
);

export default function CreadorArquero() {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const { perfil } = useAuth();
  const { categorias } = useCategorias({ asignadas: perfil?.categorias_asignadas || [] });
  const clubId = localStorage.getItem('club_id') || perfil?.club_id || null;
  const editando = location.state?.editando || null;

  const [ficha, setFicha] = useState(() => ({
    titulo: editando?.titulo || '',
    duracion_estimada: editando?.duracion_estimada ?? 15,
    intensidad_rpe: editando?.intensidad_rpe ?? 6,
    categoria_recomendada: editando?.categoria_recomendada || 'Todas',
    objetivo_principal: editando?.objetivo_principal || '',
    /* lo de antes («parada buena» y «progresión») se suma a la explicación */
    descripcion: [editando?.descripcion, editando?.arquero?.criterio && `Cuenta como parada buena: ${editando.arquero.criterio}`,
      editando?.arquero?.progresion && `Progresión: ${editando.arquero.progresion}`].filter(Boolean).join('\n'),
  }));
  const [arquerosClub, setArquerosClub] = useState([]);
  useEffect(() => {
    if (!clubId) return;
    supabase.from('jugadores').select('id, nombre, apellido, posicion, activo').eq('club_id', clubId).then(({ data }) => {
      setArquerosClub((data || []).filter((j) => esArquero(j) && j.activo !== false)
        .sort((x, y) => `${x.apellido}${x.nombre}`.localeCompare(`${y.apellido}${y.nombre}`)));
    });
  }, [clubId]);
  const nombreArq = (j) => [j.nombre, j.apellido].filter(Boolean).join(' ');
  const alternarArquero = (j) => setA((x) => {
    const id = String(j.id); const ids = alternar(x.arqueros_ids, id);
    const nombres = ids.map((k) => { const q = arquerosClub.find((y) => String(y.id) === k); return q ? nombreArq(q) : x.arqueros_nombres[x.arqueros_ids.indexOf(k)] || ''; });
    return { ...x, arqueros_ids: ids, arqueros_nombres: nombres, arqueros: ids.length || 1 };
  });
  const [a, setA] = useState(() => normalizarArquero(editando?.arquero));
  const [herramienta, setHerramienta] = useState('pelota');
  const [desdeArquero, setDesdeArquero] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [verMas, setVerMas] = useState(false);
  const arcoRef = useRef(null);

  /* Se puede poner en el área lo que está en Materiales (pelota y arquero, siempre) */
  const herramientas = [...ELEMENTOS_AREA.filter((e) => !e.material || e.material === 'pelotas' || (a.materiales[e.material] || 0) > 0),
    ...TRAZOS.map((t) => ({ id: `trazo_${t.id}`, label: `✎ ${t.label}` })), { id: 'borrar', label: 'Tocar para borrar' }];
  const herr = herramientas.some((h) => h.id === herramienta) ? herramienta : 'pelota';
  const faltan = ELEMENTOS_AREA.filter((e) => e.material && e.material !== 'pelotas' && !(a.materiales[e.material] > 0)).map((e) => e.label.toLowerCase());
  const pelotas = a.elementos.filter((e) => e.tipo === 'pelota');

  const set = (k) => (v) => setA((x) => ({ ...x, [k]: v }));
  const setF = (k) => (e) => setFicha((f) => ({ ...f, [k]: e.target.value }));

  /* Lo que pide el dibujo es el mínimo: si dibujás una pelota más, sube. */
  const ponerElemento = (pos) => setA((x) => {
    const elementos = [...x.elementos, { tipo: herr, ...pos }];
    const minimo = materialesDelDibujo(elementos); const materiales = { ...x.materiales };
    for (const [k, v] of Object.entries(minimo)) materiales[k] = Math.max(materiales[k] || 0, v);
    return { ...x, elementos, materiales };
  });
  const modoTrazo = herr.startsWith('trazo_') ? herr.slice(6) : null;
  const ponerTrazo = (t) => setA((x) => ({ ...x, trazos: [...x.trazos, t] }));
  const quitarTrazo = (i) => setA((x) => ({ ...x, trazos: x.trazos.filter((_, k) => k !== i) }));
  const setDestino = (i, d) => setA((x) => ({ ...x, elementos: x.elementos.map((e, k) => (k !== i ? e : d === 'auto' ? { tipo: e.tipo, x: e.x, y: e.y } : { ...e, destino: d })) }));
  const quitarElemento = (i) => setA((x) => ({ ...x, elementos: x.elementos.filter((_, k) => k !== i) }));
  const setMaterial = (id, v) => setA((x) => ({ ...x, materiales: { ...x.materiales, [id]: Math.max(0, v) } }));
  const alternarPechera = (p) => setA((x) => {
    const pecheras = alternar(x.pecheras, p);
    /* El contador sigue al dibujo, salvo que lo hayan subido a mano (repuestos). */
    const antes = x.materiales.pecheras || 0;
    const cant = antes === x.pecheras.length ? pecheras.length : Math.max(antes, pecheras.length);
    return { ...x, pecheras, materiales: { ...x.materiales, pecheras: cant } };
  });

  const guardar = async () => {
    if (!ficha.titulo.trim()) { showToast('Ponele un nombre a la tarea.', 'warning'); return; }
    if (!clubId) { showToast('No hay un club activo.', 'error'); return; }
    setGuardando(true);
    try {
      const arquero = normalizarArquero(a);
      let url_grafico = null;
      try { url_grafico = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(arcoRef.current))}`; } catch { /* sin gráfico */ }
      const payload = {
        club_id: clubId,
        titulo: ficha.titulo.trim(),
        categoria_ejercicio: NATURALEZA_ARQUEROS,
        fase_juego: FASE_DE[arquero.situaciones[0]] || 'Defensa',
        subfase_juego: arquero.temas[0] || null,
        formato_tarea: arquero.momento === 'grupo' ? 'Juego Condicionado' : 'Analítico',
        duracion_estimada: parseInt(ficha.duracion_estimada, 10) || 0,
        intensidad_rpe: parseInt(ficha.intensidad_rpe, 10) || 0,
        jugadores_involucrados: textoQuienes(arquero),
        categoria_recomendada: ficha.categoria_recomendada,
        objetivo_principal: ficha.objetivo_principal,
        descripcion: ficha.descripcion,
        espacio: 'Área',
        url_grafico,
        arquero,
      };
      const { error } = editando?.id
        ? await supabase.from('tareas').update(payload).eq('id', editando.id)
        : await supabase.from('tareas').insert([payload]);
      if (error) throw error;
      showToast(editando?.id ? 'Tarea de arqueros actualizada.' : 'Tarea de arqueros guardada en el banco.', 'success');
      navigate('/banco-tareas');
    } catch (err) {
      showToast(`No se pudo guardar: ${err.message}`, 'error');
    } finally {
      setGuardando(false);
    }
  };

  const remates = rematesTarea(a);

  return (
    <div className="aq aq-creador">
      <div className="m-centro-tit">
        <div><div className="m-rotulo">Banco de tareas · {editando ? 'Editar tarea' : 'Nueva tarea'}</div><h1 className="m-titulo m-titulo-punto">Tarea de arqueros</h1></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="m-btn m-btn-s" onClick={() => navigate('/banco-tareas')}>Cancelar</button>
          <button type="button" className="m-btn aq-btn-arq" onClick={guardar} disabled={guardando}>
            <Icono nombre={guardando ? 'cargando' : 'guardar'} size={15} girar={guardando} />{guardando ? 'Guardando…' : 'Guardar en el banco'}
          </button>
        </div>
      </div>

      <div className="aq-crea">
        <div className="m-card aq-textos-card" style={{ gridArea: 'texto' }}>
          <h3>Explicación y objetivo</h3><p className="aq-ayuda">Lo que lee el entrenador en la cancha.</p>
          <div className="aq-textos">
            <label className="aq-campo"><span className="m-rotulo">Explicación del ejercicio</span>
              <textarea className="m-input mcm-area" value={ficha.descripcion} onChange={setF('descripcion')} placeholder="Cómo arranca, el orden de los remates, qué cuenta como parada buena, la progresión, qué corrige el entrenador…" /></label>
            <label className="aq-campo"><span className="m-rotulo">Objetivo</span>
              <textarea className="m-input mcm-area" rows={2} value={ficha.objetivo_principal} onChange={setF('objetivo_principal')} placeholder="Ej: reaccionar a una pelota que aparece tarde y blocar sin dar rebote" /></label>
            <label className="aq-campo"><span className="m-rotulo">Recomendada para</span>
              <select className="m-input" value={ficha.categoria_recomendada} onChange={setF('categoria_recomendada')}>
                <option value="Todas">Todas las categorías</option>{categorias.map((c) => <option key={c} value={c}>{c}</option>)}
              </select></label>
          </div>
        </div>
        <div className="aq-lado aq-izq">
          <div className="m-card" style={{ gridArea: 'que' }}>
            <h3>Qué se trabaja</h3><p className="aq-ayuda">Así se encuentra después en el banco y en el planificador.</p>
            <label className="aq-campo"><span className="m-rotulo">Nombre</span><input className="m-input" value={ficha.titulo} onChange={setF('titulo')} placeholder="Ej: Reacción tras pechera + desvío al palo" /></label>
            <div className="aq-campo"><span className="m-rotulo">Contenido (uno o más)</span><Chips opciones={TEMAS} valor={a.temas} onCambiar={set('temas')} /></div>
            <div className="aq-campo"><span className="m-rotulo">Situación de partido</span><Chips opciones={SITUACIONES} valor={a.situaciones} onCambiar={set('situaciones')} /></div>
            <div className="aq-campo" style={{ marginBottom: 0 }}><span className="m-rotulo">Momento de la sesión</span><Chips opciones={MOMENTOS} valor={a.momento} onCambiar={set('momento')} multiple={false} /></div>
          </div>
          <div className="m-card" style={{ gridArea: 'quien' }}>
            <h3>Quiénes</h3><p className="aq-ayuda">Qué arqueros hacen la tarea y quién patea (uno o más).</p>
            <span className="m-rotulo">Arqueros</span>
            <div style={{ margin: '6px 0 12px' }}>
              {arquerosClub.length || a.arqueros_ids.length ? (
                <div className="aq-chips">
                  {arquerosClub.map((j) => <button key={j.id} type="button" className="aq-chip" aria-pressed={a.arqueros_ids.includes(String(j.id))} onClick={() => alternarArquero(j)}>{nombreArq(j)}</button>)}
                  {a.arqueros_ids.filter((k) => !arquerosClub.some((j) => String(j.id) === k)).map((k) => (
                    <button key={k} type="button" className="aq-chip" aria-pressed onClick={() => alternarArquero({ id: k })}>{a.arqueros_nombres[a.arqueros_ids.indexOf(k)] || 'Arquero'}</button>
                  ))}
                </div>
              ) : <p className="aq-ayuda" style={{ margin: 0 }}>No hay arqueros en el plantel: cargá la posición «Arquero» en Mi plantel.</p>}
            </div>
            <span className="m-rotulo">Lanzador</span>
            <div style={{ marginTop: 6 }}><Chips opciones={LANZADORES} valor={a.lanzadores} onCambiar={(v) => set('lanzadores')(v.length ? v : a.lanzadores)} /></div>
          </div>
          <div className="m-card" style={{ gridArea: 'dosis' }}>
            <h3>Dosificación</h3><p className="aq-ayuda">Volumen por arquero: {remates} {remates === 1 ? 'remate' : 'remates'}.</p>
            <div className="aq-datos" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <Numero rotulo="Series" valor={a.series} onCambiar={set('series')} />
              <Numero rotulo="Remates" valor={a.reps} onCambiar={set('reps')} />
              <Numero rotulo="Minutos" valor={ficha.duracion_estimada} onCambiar={(v) => setFicha((f) => ({ ...f, duracion_estimada: v }))} />
              <Numero rotulo="Pausa" valor={a.pausa_s} onCambiar={set('pausa_s')} sufijo="seg" />
            </div>
          </div>
        </div>
        <div className="aq-lado aq-der">
          <div className="m-card" style={{ gridArea: 'arco' }}>
            <div className="aq-cab-card">
              <div><h3>El arco · zonas y alturas</h3><p className="aq-ayuda" style={{ margin: 0 }}>Tocá las zonas adonde van los remates.</p></div>
              <div className="m-seg" role="group" aria-label="Cómo se ve el arco">
                <button type="button" aria-pressed={!desdeArquero} onClick={() => setDesdeArquero(false)}>Desde el campo</button>
                <button type="button" aria-pressed={desdeArquero} onClick={() => setDesdeArquero(true)}>Desde el arquero</button>
              </div>
            </div>
            <div className="aq-arco-fila">
              <ArcoArquero ref={arcoRef} zonas={a.zonas} pecheras={a.pecheras} onZona={(z) => set('zonas')(alternar(a.zonas, z).sort((x, y) => x - y))} desdeArquero={desdeArquero} />
              <div>
                <span className="m-rotulo">Zonas objetivo</span>
                <p className="aq-ayuda" style={{ margin: '4px 0 12px' }}>{a.zonas.length ? a.zonas.map(etiquetaZona).join(' · ') : 'Ninguna marcada: tocá el arco.'}</p>
                <span className="m-rotulo">Tipo de pelota</span>
                <div style={{ margin: '6px 0 12px' }}><Chips opciones={TIPOS_PELOTA} valor={a.tipos_pelota} onCambiar={set('tipos_pelota')} /></div>
                <span className="m-rotulo">Pecheras colgadas del travesaño</span>
                <div style={{ margin: '6px 0 10px' }}>
                  <div className="aq-chips">{FRANJAS.map((f) => (
                    <button key={f.id} type="button" className="aq-chip" aria-pressed={a.pecheras.includes(f.id)} onClick={() => alternarPechera(f.id)}>
                      {{ izq: 'Izquierda', centro: 'Centro', der: 'Derecha' }[f.id]}
                    </button>
                  ))}</div>
                </div>
                {a.pecheras.length > 0 && <div className="aq-nota">{textoPecheras(a.pecheras)}</div>}
              </div>
            </div>
            <p className="aq-ayuda" style={{ margin: '10px 0 0' }}>Zonas: {ZONAS.length} (3 alturas × 3 franjas). {desdeArquero ? 'Visto desde el arquero: la zona 1 queda a su derecha.' : 'Visto desde el campo, como lo ve el que patea.'}</p>
          </div>
          <div className="m-card aq-matbar" style={{ gridArea: 'mat' }}>
            <div className="aq-matbar-cab"><h3>Materiales</h3><span className="aq-ayuda">Se suman solos en la sesión: sabés qué llevar a la cancha.</span></div>
            <div className="aq-matlista">
              {MATERIALES.filter((m) => (a.materiales[m.id] || 0) > 0).map((m) => {
                const v = a.materiales[m.id];
                return (
                  <span key={m.id} className="aq-mf">
                    <span className={m.id === 'pecheras' ? 'ic pech' : 'ic'}>{m.icono}</span>{m.label}
                    <button type="button" aria-label={`Menos ${m.label}`} onClick={() => setMaterial(m.id, v - 1)}>−</button>
                    <strong>{v}</strong>
                    <button type="button" aria-label={`Más ${m.label}`} onClick={() => setMaterial(m.id, v + 1)}>+</button>
                    {m.id === 'vallas' && <label className="aq-mf-cm"><input type="number" min="0" aria-label="Altura de las vallas en cm" value={a.valla_cm} onChange={(e) => set('valla_cm')(Math.max(0, Number(e.target.value) || 0))} />cm</label>}
                  </span>
                );
              })}
              {MATERIALES.some((m) => !(a.materiales[m.id] > 0)) && (
                <span className="aq-mas">
                  <button type="button" className="aq-chip" aria-expanded={verMas} onClick={() => setVerMas((x) => !x)}>+ Material</button>
                  {verMas && (
                    <span className="aq-mas-menu" role="menu">
                      {MATERIALES.filter((m) => !(a.materiales[m.id] > 0)).map((m) => (
                        <button key={m.id} type="button" role="menuitem" onClick={() => { setMaterial(m.id, 1); setVerMas(false); }}>
                          <span className={m.id === 'pecheras' ? 'ic pech' : 'ic'}>{m.icono}</span><span>{m.label}{m.detalle && <small>{m.detalle}</small>}</span>
                        </button>
                      ))}
                    </span>
                  )}
                </span>
              )}
            </div>
          </div>
          <div className="m-card" style={{ gridArea: 'piz' }}>
            <div className="aq-cab-card"><div><h3>Pizarra · área y origen de los remates</h3>
              <p className="aq-ayuda" style={{ margin: 0 }}>Elegí qué poner y tocá el área. Con el lápiz (✎) arrastrá para dibujar la trayectoria del balón o un desplazamiento. Tocá un elemento para sacarlo; los trazos, con «Tocar para borrar».</p></div></div>
            <div className="aq-herr" role="group" aria-label="Qué poner">
              {herramientas.map((h) => <button key={h.id} type="button" className="aq-chip" aria-pressed={herr === h.id} onClick={() => setHerramienta(h.id)}>{h.label}</button>)}
            </div>
            {faltan.length > 0 && <p className="aq-ayuda" style={{ margin: '0 0 8px' }}>Para poner {faltan.join(', ').replace(/, ([^,]+)$/, ' o $1')}, sumalos en Materiales.</p>}
            <AreaArquero elementos={a.elementos} zonas={a.zonas} trazos={a.trazos} onTocar={herr === 'borrar' ? undefined : ponerElemento} onQuitar={modoTrazo ? undefined : quitarElemento}
              modoTrazo={modoTrazo} onTrazo={ponerTrazo} onQuitarTrazo={herr === 'borrar' ? quitarTrazo : undefined} />
            {pelotas.length > 0 && (
              <div className="aq-remates">
                <p className="aq-ayuda" style={{ margin: 0 }}>Adónde va cada remate. En automático, {a.zonas.length ? 'se reparten entre las zonas marcadas en el arco' : 'va al palo lejano (la del medio, al centro)'}.</p>
                {a.elementos.map((e, i) => e.tipo !== 'pelota' ? null : (
                  <label key={i} className="aq-remate"><b>{a.elementos.slice(0, i + 1).filter((x) => x.tipo === 'pelota').length}</b><span>{distanciaM(e)} m</span>
                    <select className="m-input" value={e.destino || 'auto'} onChange={(ev) => setDestino(i, ev.target.value)} aria-label="Destino del remate">
                      {DESTINOS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                    </select></label>
                ))}
              </div>
            )}
            <div className="aq-ley">
              <span><b style={{ color: 'var(--tx)' }}>●</b> pelota numerada</span><span><b style={{ color: '#f97316' }}>▲</b> cono</span>
              <span><b style={{ color: '#f97316' }}>▬</b> valla</span><span><b style={{ color: '#38bdf8' }}>◯</b> aro</span><span><b style={{ color: '#eab308' }}>●</b> arquero</span><span><b>⊓</b> mini-arco</span><span>- - remate al arco</span>
              <span><b style={{ color: '#fde047' }}>- →</b> balón</span><span><b style={{ color: '#c084fc' }}>—→</b> desplazamiento</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
