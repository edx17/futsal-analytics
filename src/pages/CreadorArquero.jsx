import React, { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ToastContext';
import { useCategorias } from '../utils/useCategorias';
import { Icono } from '../iconos';
import { ArcoArquero, AreaArquero } from '../arqueros/Graficos';
import {
  NATURALEZA_ARQUEROS, TEMAS, SITUACIONES, MOMENTOS, LANZADORES, TIPOS_PELOTA, ZONAS, FRANJAS, MATERIALES, ELEMENTOS_AREA,
  normalizarArquero, alternar, textoPecheras, materialesDelDibujo, rematesTarea, etiquetaZona,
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
const FASE_DE = { 'ABP en contra': 'Balón Parado', '5v4': 'Situaciones Especiales', Contraataque: 'Transiciones' };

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
    descripcion: editando?.descripcion || '',
  }));
  const [a, setA] = useState(() => normalizarArquero(editando?.arquero));
  const [herramienta, setHerramienta] = useState('pelota');
  const [desdeArquero, setDesdeArquero] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const arcoRef = useRef(null);

  const set = (k) => (v) => setA((x) => ({ ...x, [k]: v }));
  const setF = (k) => (e) => setFicha((f) => ({ ...f, [k]: e.target.value }));

  /* Lo que pide el dibujo es el mínimo: si dibujás una pelota más, sube. */
  const ponerElemento = (pos) => setA((x) => {
    const elementos = [...x.elementos, { tipo: herramienta, ...pos }];
    const minimo = materialesDelDibujo(elementos); const materiales = { ...x.materiales };
    for (const [k, v] of Object.entries(minimo)) materiales[k] = Math.max(materiales[k] || 0, v);
    return { ...x, elementos, materiales };
  });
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
        formato_tarea: arquero.momento === 'situacional' ? 'Sintético' : arquero.momento === 'grupo' ? 'Juego Condicionado' : 'Analítico',
        duracion_estimada: parseInt(ficha.duracion_estimada, 10) || 0,
        intensidad_rpe: parseInt(ficha.intensidad_rpe, 10) || 0,
        jugadores_involucrados: `${arquero.arqueros} arq.${arquero.alternados ? ' alternados' : ''} · ${arquero.lanzador}`,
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
  const herramientas = [...ELEMENTOS_AREA, { id: 'borrar', label: 'Tocar para borrar' }];

  return (
    <div className="aq">
      <div className="m-centro-tit">
        <div><div className="m-rotulo">Banco de tareas · {editando ? 'Editar tarea' : 'Nueva tarea'}</div><h1 className="m-titulo m-titulo-punto">Tarea de arqueros</h1></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="m-btn m-btn-s" onClick={() => navigate('/banco-tareas')}>Cancelar</button>
          <button type="button" className="m-btn aq-btn-arq" onClick={guardar} disabled={guardando}>
            <Icono nombre={guardando ? 'cargando' : 'guardar'} size={15} girar={guardando} />{guardando ? 'Guardando…' : 'Guardar en el banco'}
          </button>
        </div>
      </div>

      <div className="aq-grilla">
        <div className="aq-col">
          <div className="m-card">
            <h3>1 · Qué se trabaja</h3><p className="aq-ayuda">Así se encuentra después en el banco y en el planificador.</p>
            <label className="aq-campo"><span className="m-rotulo">Nombre</span><input className="m-input" value={ficha.titulo} onChange={setF('titulo')} placeholder="Ej: Reacción tras pechera + desvío al palo" /></label>
            <div className="aq-campo"><span className="m-rotulo">Tema (uno o más)</span><Chips opciones={TEMAS} valor={a.temas} onCambiar={set('temas')} /></div>
            <div className="aq-campo"><span className="m-rotulo">Situación de partido</span><Chips opciones={SITUACIONES} valor={a.situaciones} onCambiar={set('situaciones')} /></div>
            <div className="aq-campo" style={{ marginBottom: 0 }}><span className="m-rotulo">Momento de la sesión</span><Chips opciones={MOMENTOS} valor={a.momento} onCambiar={set('momento')} multiple={false} /></div>
          </div>
          <div className="m-card">
            <h3>2 · Quiénes</h3><p className="aq-ayuda">Cuántos arqueros entran a la vez y quién patea.</p>
            <div className="aq-datos" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 10 }}>
              <Numero rotulo="Arqueros" valor={a.arqueros} onCambiar={(v) => set('arqueros')(Math.min(4, Math.max(1, Number(v) || 1)))} />
              <button type="button" className="aq-dato" style={{ cursor: 'pointer', textAlign: 'left' }} onClick={() => set('alternados')(!a.alternados)}>
                <span className="m-rotulo">Cómo entran</span><b style={{ fontSize: 15, marginTop: 4 }}>{a.alternados ? 'Alternados' : 'A la vez'}</b>
              </button>
            </div>
            <span className="m-rotulo">Lanzador</span>
            <div style={{ marginTop: 6 }}><Chips opciones={LANZADORES} valor={a.lanzador} onCambiar={set('lanzador')} multiple={false} /></div>
          </div>
        </div>

        <div className="aq-col">
          <div className="m-card">
            <div className="aq-cab-card"><div><h3>3 · El espacio · área y origen de los remates</h3>
              <p className="aq-ayuda" style={{ margin: 0 }}>Elegí qué poner y tocá el área. Tocá un elemento para sacarlo. Las medidas son las reglamentarias.</p></div></div>
            <div className="aq-herr" role="group" aria-label="Qué poner">
              {herramientas.map((h) => <button key={h.id} type="button" className="aq-chip" aria-pressed={herramienta === h.id} onClick={() => setHerramienta(h.id)}>{h.label}</button>)}
            </div>
            <AreaArquero elementos={a.elementos} onTocar={herramienta === 'borrar' ? undefined : ponerElemento} onQuitar={quitarElemento} />
            <div className="aq-ley">
              <span><b style={{ color: 'var(--tx)' }}>●</b> pelota numerada (con su distancia al arco)</span><span><b style={{ color: '#f97316' }}>▲</b> cono</span>
              <span><b style={{ color: '#f97316' }}>▬</b> valla</span><span><b style={{ color: '#38bdf8' }}>◯</b> aro</span><span><b style={{ color: '#eab308' }}>●</b> arquero</span><span>- - remate al arco</span>
            </div>
          </div>

          <div className="m-card">
            <div className="aq-cab-card">
              <div><h3>4 · El arco · zonas y alturas</h3><p className="aq-ayuda" style={{ margin: 0 }}>Tocá las zonas adonde van los remates.</p></div>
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
        </div>

        <div className="aq-col">
          <div className="m-card">
            <h3>5 · Materiales</h3><p className="aq-ayuda">Se suman solos en la sesión: sabés qué llevar a la cancha.</p>
            <div className="aq-mat">
              {MATERIALES.map((m) => {
                const v = a.materiales[m.id] || 0;
                return (
                  <div key={m.id} className={v ? 'aq-mi' : 'aq-mi cero'}>
                    <span className={m.id === 'pecheras' ? 'ic pech' : 'ic'}>{m.icono}</span>
                    <span>{m.label}<small>{m.id === 'vallas' ? `${a.valla_cm} cm` : m.detalle}</small></span>
                    <span className="num">
                      <button type="button" aria-label={`Menos ${m.label}`} onClick={() => setMaterial(m.id, v - 1)}>−</button>
                      <strong>{v}</strong>
                      <button type="button" aria-label={`Más ${m.label}`} onClick={() => setMaterial(m.id, v + 1)}>+</button>
                    </span>
                  </div>
                );
              })}
            </div>
            {(a.materiales.vallas || 0) > 0 && (
              <label className="aq-campo" style={{ marginTop: 10, marginBottom: 0 }}><span className="m-rotulo">Altura de las vallas (cm)</span>
                <input type="number" min="0" className="m-input" value={a.valla_cm} onChange={(e) => set('valla_cm')(Math.max(0, Number(e.target.value) || 0))} /></label>
            )}
          </div>

          <div className="m-card">
            <h3>6 · Dosificación</h3><p className="aq-ayuda">Volumen por arquero: {remates} {remates === 1 ? 'remate' : 'remates'}.</p>
            <div className="aq-datos">
              <Numero rotulo="Series" valor={a.series} onCambiar={set('series')} />
              <Numero rotulo="Repet." valor={a.reps} onCambiar={set('reps')} />
              <Numero rotulo="Minutos" valor={ficha.duracion_estimada} onCambiar={(v) => setFicha((f) => ({ ...f, duracion_estimada: v }))} />
              <Numero rotulo="Trabajo" valor={a.trabajo_s} onCambiar={set('trabajo_s')} sufijo="seg" />
              <Numero rotulo="Pausa" valor={a.pausa_s} onCambiar={set('pausa_s')} sufijo="seg" />
              <Numero rotulo="RPE" valor={ficha.intensidad_rpe} onCambiar={(v) => setFicha((f) => ({ ...f, intensidad_rpe: Math.min(10, Number(v) || 0) }))} sufijo="/10" />
            </div>
            <label className="aq-campo" style={{ marginTop: 12 }}><span className="m-rotulo">Cuenta como parada buena</span>
              <input className="m-input" value={a.criterio} onChange={(e) => set('criterio')(e.target.value)} placeholder="Ej: blocaje o desvío afuera, sin dar rebote al centro" /></label>
            <label className="aq-campo"><span className="m-rotulo">Progresión</span>
              <input className="m-input" value={a.progresion} onChange={(e) => set('progresion')(e.target.value)} placeholder="Ej: sacar el aviso · segunda pechera · rebote con remate" /></label>
            <label className="aq-campo"><span className="m-rotulo">Objetivo</span>
              <input className="m-input" value={ficha.objetivo_principal} onChange={setF('objetivo_principal')} placeholder="Ej: reaccionar a una pelota que aparece tarde" /></label>
            <label className="aq-campo"><span className="m-rotulo">Consignas y desarrollo</span>
              <textarea className="m-input mcm-area" value={ficha.descripcion} onChange={setF('descripcion')} placeholder="Cómo arranca, el orden de los remates, qué corrige el entrenador…" /></label>
            <label className="aq-campo" style={{ marginBottom: 0 }}><span className="m-rotulo">Recomendada para</span>
              <select className="m-input" value={ficha.categoria_recomendada} onChange={setF('categoria_recomendada')}>
                <option value="Todas">Todas las categorías</option>{categorias.map((c) => <option key={c} value={c}>{c}</option>)}
              </select></label>
          </div>
        </div>
      </div>
    </div>
  );
}
