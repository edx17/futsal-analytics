import { hayPantallaAnterior } from '../utils/useVolver';
import React, { useState, useEffect } from 'react';
import { useCategorias } from '../utils/useCategorias';
import { supabase } from '../supabase';
import { useNavigate, useLocation } from 'react-router-dom';
import { useToast } from '../components/ToastContext';
// IMPORTAMOS AUTH para sacar las categorías del usuario
import { useAuth } from '../context/AuthContext'; 
import { useEsMovil } from '../utils/useEsMovil';
import { Icono } from '../iconos';
import { useVistaModerna } from '../ui/vista';
import CreadorFisicoModerno from '../ui/pantallas/CreadorFisicoModerno';
import { useEjerciciosFisicos } from '../utils/useEjerciciosFisicos';
import { nuevoId, nuevoEjercicioGimnasio, nuevoBloqueCancha, moverEnLista } from '../utils/rutinaFisica';

const CreadorFisico = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();

  // EXTRAEMOS CATEGORÍAS DEL PERFIL
  const { perfil } = useAuth();
  const misCategorias = perfil?.categorias_asignadas || [];
  // Las del configurador del club (o las asignadas, si es del cuerpo técnico), en el orden del club.
  const { categorias: categoriasClub } = useCategorias({ asignadas: misCategorias });
  /* El club activo: el que eligió el superusuario o el del perfil. Antes,
     sin club_id en este navegador, la rutina se guardaba con 'club_default'. */
  const clubId = localStorage.getItem('club_id') || perfil?.club_id || null;
  const { nombres: ejerciciosUsados } = useEjerciciosFisicos(clubId);

  const moderna = useVistaModerna();

  const tareaAEditar = location.state?.editando;
  const tareaIdEditando = tareaAEditar?.id || null;

  // --- RESPONSIVE STATE ---
  const esMovil = useEsMovil();

  /* Todo arranca ya con la tarea que se edita (antes se cargaba en un
     efecto, después del primer render). */
  const datosFisicos = tareaAEditar?.editor_data?.tipo === 'rutina_fisica' ? tareaAEditar.editor_data : null;

  // --- ESTADO GENERAL DE LA FICHA ---
  const [fichaTecnica, setFichaTecnica] = useState(() => ({
    titulo: tareaAEditar?.titulo || '',
    categoria_recomendada: tareaAEditar?.categoria_recomendada || 'Todas',
    objetivo_principal: tareaAEditar?.objetivo_principal || '',
    duracion_estimada: tareaAEditar?.duracion_estimada || 45,
    intensidad_rpe: tareaAEditar?.intensidad_rpe || 8,
    descripcion: tareaAEditar?.descripcion || '',
    video_url: tareaAEditar?.video_url || '',
    espacio: tareaAEditar?.espacio || 'Gimnasio',
  }));

  // --- MODO DE CONSTRUCCIÓN ---
  // 'gimnasio' = Fuerza, Pesas, Preventivo | 'cancha' = Pasadas, Intermitentes, RSA
  const [modoFisico, setModoFisico] = useState(datosFisicos?.sub_modo || 'gimnasio');

  // --- BLOQUES DE GIMNASIO / CANCHA ---
  /* Ids con randomUUID: con Date.now() dos clics seguidos repetían id y
     al borrar o editar uno se tocaban los dos. */
  const [bloquesGimnasio, setBloquesGimnasio] = useState(() => (datosFisicos?.sub_modo !== 'cancha' && datosFisicos?.bloques?.length
    ? datosFisicos.bloques.map((b) => ({ tipo: '', ...b })) : [nuevoEjercicioGimnasio()]));
  const [bloquesCancha, setBloquesCancha] = useState(() => (datosFisicos?.sub_modo === 'cancha' && datosFisicos?.bloques?.length
    ? datosFisicos.bloques : [nuevoBloqueCancha(1)]));

  /* Cambios sin guardar: se compara con cómo arrancó la pantalla. */
  const firma = JSON.stringify({ fichaTecnica, modoFisico, bloquesGimnasio, bloquesCancha });
  const [firmaBase, setFirmaBase] = useState(firma);
  const hayCambios = firma !== firmaBase;
  useEffect(() => {
    if (!hayCambios) return undefined;
    const avisar = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [hayCambios]);
  const volver = () => {
    if (hayCambios && !window.confirm('Tenés cambios sin guardar en la rutina. ¿Salir igual?')) return;
    if (hayPantallaAnterior()) navigate(-1); else navigate('/inicio', { replace: true });
  };

  // --- FUNCIONES GIMNASIO ---
  const agregarEjercicioGimnasio = () => setBloquesGimnasio((l) => [...l, nuevoEjercicioGimnasio(l[l.length - 1]?.tipo || undefined)]);
  const actualizarEjercicio = (id, campo, valor) => setBloquesGimnasio((l) => l.map(b => b.id === id ? { ...b, [campo]: valor } : b));
  const eliminarEjercicio = (id) => {
    if (bloquesGimnasio.length > 1) setBloquesGimnasio((l) => l.filter(b => b.id !== id));
    else showToast("La rutina debe tener al menos un ejercicio.", "warning");
  };
  const moverEjercicio = (i, delta) => setBloquesGimnasio((l) => moverEnLista(l, i, delta));
  const duplicarEjercicio = (i) => setBloquesGimnasio((l) => [...l.slice(0, i + 1), { ...l[i], id: nuevoId() }, ...l.slice(i + 1)]);

  // --- FUNCIONES CANCHA ---
  const agregarBloqueCancha = () => setBloquesCancha((l) => [...l, nuevoBloqueCancha(l.length + 1)]);
  const actualizarBloqueCancha = (id, campo, valor) => setBloquesCancha((l) => l.map(b => b.id === id ? { ...b, [campo]: valor } : b));
  const eliminarBloqueCancha = (id) => {
    if (bloquesCancha.length > 1) setBloquesCancha((l) => l.filter(b => b.id !== id));
    else showToast("Debe haber al menos un bloque de trabajo.", "warning");
  };
  const moverBloqueCancha = (i, delta) => setBloquesCancha((l) => moverEnLista(l, i, delta));
  const duplicarBloqueCancha = (i) => setBloquesCancha((l) => [...l.slice(0, i + 1), { ...l[i], id: nuevoId(), nombreBloque: `${l[i].nombreBloque} (copia)` }, ...l.slice(i + 1)]);
  /* Una plantilla reemplaza el bloque vacío del arranque; si ya hay algo, se suma. */
  const aplicarPlantilla = (pl) => setBloquesCancha((l) => {
    const vacio = (b) => !b.distancia && !b.tiempoTrabajo && !b.pasadas && !b.series;
    const nuevo = { ...nuevoBloqueCancha(), ...pl.bloque };
    return l.length === 1 && vacio(l[0]) ? [nuevo] : [...l, nuevo];
  });

  // --- GUARDAR EN SUPABASE ---
  const [guardando, setGuardando] = useState(false);
  const confirmarGuardado = async () => {
    if (!fichaTecnica.titulo.trim()) {
      return showToast("Por favor, ingresá un nombre para la rutina.", "warning");
    }
    if (!clubId) return showToast("No hay un club elegido: no se puede guardar la rutina.", "error");

    // Armamos el JSON que va a la columna editor_data
    const dataFisica = {
      tipo: 'rutina_fisica',
      sub_modo: modoFisico,
      bloques: modoFisico === 'gimnasio' ? bloquesGimnasio : bloquesCancha
    };

    try {
      setGuardando(true);
      const payload = {
        club_id: clubId,
        titulo: fichaTecnica.titulo,
        categoria_recomendada: fichaTecnica.categoria_recomendada,
        espacio: fichaTecnica.espacio,
        url_grafico: null, // No hay canvas
        editor_data: dataFisica, 
        categoria_ejercicio: 'Físico', // Fijo para el filtro del Banco
        fase_juego: modoFisico === 'gimnasio' ? 'Fuerza / Prevención' : 'Acondicionamiento Metabólico',
        duracion_estimada: parseInt(fichaTecnica.duracion_estimada) || 0,
        intensidad_rpe: parseInt(fichaTecnica.intensidad_rpe) || 0,
        jugadores_involucrados: 'Individual/Grupal',
        objetivo_principal: fichaTecnica.objetivo_principal,
        descripcion: fichaTecnica.descripcion,
        video_url: fichaTecnica.video_url,
      };

      if (tareaIdEditando) {
        const { error } = await supabase.from('tareas').update(payload).eq('id', tareaIdEditando);
        if (error) throw error;
        showToast("¡Rutina FÍSICA actualizada con éxito!", "success");
      } else {
        const { error } = await supabase.from('tareas').insert([payload]);
        if (error) throw error;
        showToast("¡Nueva Rutina FÍSICA guardada en el Banco!", "success");
      }
      setFirmaBase(firma);
      navigate('/banco-tareas');

    } catch (err) {
      showToast("Error al guardar: " + err.message, "error");
    } finally {
      setGuardando(false);
    }
  };

  if (moderna) {
    return (
      <CreadorFisicoModerno v={{
        editando: !!tareaIdEditando, fichaTecnica, setFichaTecnica, categoriasClub, modoFisico, setModoFisico,
        bloquesGimnasio, actualizarEjercicio, agregarEjercicioGimnasio, eliminarEjercicio, moverEjercicio, duplicarEjercicio,
        bloquesCancha, actualizarBloqueCancha, agregarBloqueCancha, eliminarBloqueCancha, moverBloqueCancha, duplicarBloqueCancha, aplicarPlantilla,
        ejerciciosUsados, hayCambios, volver, confirmarGuardado, guardando,
      }} />
    );
  }

  return (
    <div style={{ paddingBottom: '80px', maxWidth: '1200px', margin: '0 auto', animation: 'fadeIn 0.3s' }}>
      
      {/* HEADER DE LA PANTALLA */}
      <div className="bento-card" style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', justifyContent: 'space-between', alignItems: esMovil ? 'flex-start' : 'center', gap: '15px', marginBottom: '20px', background: 'var(--panel)', border: '1px solid var(--border)', padding: '20px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '2rem' }}><Icono nombre="pesas" size="1.2em" relleno="propio" /></span>
            <div>
              <h1 className="stat-label" style={{ color: '#f59e0b', fontSize: '1.5rem', margin: 0, textTransform: 'uppercase' }}>CREADOR FÍSICO</h1>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-dim)' }}>Planificador de Cargas y Rutinas</p>
            </div>
          </div>
        </div>
        
        <div style={{ display: 'flex', gap: '10px', width: esMovil ? '100%' : 'auto' }}>
          <button onClick={volver} style={{ ...btnSecundario, flex: esMovil ? 1 : 'none', textAlign: 'center' }}><Icono nombre="volver" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Volver</button>
          <button onClick={confirmarGuardado} className="btn-action" style={{ background: '#f59e0b', color: '#000', flex: esMovil ? 1 : 'none', padding: '10px 20px', fontWeight: '900' }}>
            <Icono nombre="guardar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{tareaIdEditando ? 'ACTUALIZAR' : 'GUARDAR RUTINA'}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', gap: '20px' }}>
        
        {/* COLUMNA IZQUIERDA: DATOS GENERALES */}
        <div style={{ flex: '1 1 350px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div className="bento-card" style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: '20px' }}>
            <h3 style={{ color: '#f59e0b', margin: '0 0 15px 0', textTransform: 'uppercase', fontSize: '1.1rem', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>Ficha de la Rutina</h3>
            
            <div style={{ marginBottom: '15px' }}>
              <label style={labelStyle}>Nombre de la Sesión/Rutina *</label>
              <input type="text" placeholder="Ej: Fuerza Máxima - Tren Inferior" style={{ ...inputStyle, border: '1px solid #f59e0b' }} value={fichaTecnica.titulo} onChange={e => setFichaTecnica({ ...fichaTecnica, titulo: e.target.value })} />
            </div>

            {/* NUEVO CAMPO: CATEGORÍA RECOMENDADA */}
            <div style={{ marginBottom: '15px' }}>
              <label style={{ ...labelStyle, color: '#f59e0b' }}>Categoría de la Rutina</label>
              <select 
                style={{ ...inputStyle, borderColor: '#ca8a04' }} 
                value={fichaTecnica.categoria_recomendada} 
                onChange={e => setFichaTecnica({ ...fichaTecnica, categoria_recomendada: e.target.value })}
              >
                <option value="Todas">Todas las Categorías</option>
                {categoriasClub.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={labelStyle}>Objetivo Principal</label>
              <input type="text" placeholder="Ej: Mejorar curva Fuerza-Velocidad" style={inputStyle} value={fichaTecnica.objetivo_principal} onChange={e => setFichaTecnica({ ...fichaTecnica, objetivo_principal: e.target.value })} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', marginBottom: '15px' }}>
              <div>
                <label style={labelStyle}>Duración Total (min)</label>
                <input type="number" style={inputStyle} value={fichaTecnica.duracion_estimada} onChange={e => setFichaTecnica({ ...fichaTecnica, duracion_estimada: e.target.value })} />
              </div>
              <div>
                <label style={labelStyle}>RPE Global (1-10)</label>
                <input type="number" min="1" max="10" style={inputStyle} value={fichaTecnica.intensidad_rpe} onChange={e => setFichaTecnica({ ...fichaTecnica, intensidad_rpe: e.target.value })} />
              </div>
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={labelStyle}>Espacio de Trabajo</label>
              <select style={inputStyle} value={fichaTecnica.espacio} onChange={e => setFichaTecnica({ ...fichaTecnica, espacio: e.target.value })}>
                <option value="Gimnasio">Gimnasio</option>
                <option value="Cancha Principal">Cancha Principal</option>
                <option value="Pista/Arena">Otro</option>
              </select>
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={labelStyle}>Descripción / Notas del Profe</label>
              <textarea rows="4" style={{ ...inputStyle, height: 'auto', resize: 'vertical' }} placeholder="Detalles extra, calentamiento sugerido, etc..." value={fichaTecnica.descripcion} onChange={e => setFichaTecnica({ ...fichaTecnica, descripcion: e.target.value })}></textarea>
            </div>

            <div>
              <label style={labelStyle}>Link Video Demostrativo</label>
              <input type="text" placeholder="https://youtube.com/..." style={inputStyle} value={fichaTecnica.video_url} onChange={e => setFichaTecnica({ ...fichaTecnica, video_url: e.target.value })} />
            </div>
          </div>
        </div>

        {/* COLUMNA DERECHA: CONSTRUCTOR DINÁMICO */}
        <div style={{ flex: '2 1 600px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          
          {/* TOGGLE MODO */}
          <div className="bento-card" style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: '10px', display: 'flex', gap: '10px' }}>
            <button 
              onClick={() => setModoFisico('gimnasio')} 
              style={{ ...toggleBtnMode, background: modoFisico === 'gimnasio' ? '#f59e0b' : 'var(--panel)', color: modoFisico === 'gimnasio' ? '#000' : 'var(--text-dim)' }}
            >
              <Icono nombre="pesas" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />GIMNASIO / FUERZA
            </button>
            <button 
              onClick={() => setModoFisico('cancha')} 
              style={{ ...toggleBtnMode, background: modoFisico === 'cancha' ? '#f59e0b' : 'var(--panel)', color: modoFisico === 'cancha' ? '#000' : 'var(--text-dim)' }}
            >
              <Icono nombre="fisico" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />CANCHA / METABÓLICO
            </button>
          </div>

          {/* ÁREA DE CONSTRUCCIÓN */}
          <div className="bento-card" style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: esMovil ? '15px' : '25px', minHeight: '400px' }}>
            
            {/* ==================================================== */}
            {/* MODO GIMNASIO */}
            {/* ==================================================== */}
            {modoFisico === 'gimnasio' && (
              <div style={{ animation: 'fadeIn 0.3s' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 style={{ color: 'var(--text)', margin: 0 }}>Lista de Ejercicios</h3>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>Volumen total: {bloquesGimnasio.length} ej.</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  {bloquesGimnasio.map((ej, index) => (
                    <div key={ej.id} style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '8px', padding: '15px', position: 'relative' }}>
                      <div style={{ position: 'absolute', top: '-10px', left: '-10px', background: '#f59e0b', color: '#000', width: '25px', height: '25px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '900', fontSize: '0.8rem' }}>{index + 1}</div>
                      <button aria-label="Eliminar" onClick={() => eliminarEjercicio(ej.id)} style={{ position: 'absolute', top: '10px', right: '10px', background: 'transparent', border: 'none', color: '#ef4444', fontSize: '1.2rem', cursor: 'pointer' }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
                      
                      <div style={{ display: 'grid', gridTemplateColumns: esMovil ? '1fr' : '2fr 1fr 1fr 1fr 1fr', gap: '10px', marginTop: '10px' }}>
                        <div>
                          <label style={miniLabel}>Ejercicio</label>
                          <input type="text" placeholder="Ej: Sentadilla Búlgara" style={miniInput} value={ej.nombre} onChange={e => actualizarEjercicio(ej.id, 'nombre', e.target.value)} />
                        </div>
                        <div style={{ display: 'flex', gap: '10px' }}>
                          <div style={{flex: 1}}>
                            <label style={miniLabel}>Series</label>
                            <input type="number" placeholder="Ej: 4" style={miniInput} value={ej.series} onChange={e => actualizarEjercicio(ej.id, 'series', e.target.value)} />
                          </div>
                          <div style={{flex: 1}}>
                            <label style={miniLabel}>Reps</label>
                            <input type="text" placeholder="Ej: 8-10" style={miniInput} value={ej.reps} onChange={e => actualizarEjercicio(ej.id, 'reps', e.target.value)} />
                          </div>
                        </div>
                        <div>
                          <label style={miniLabel}>Int. (RIR / %RM)</label>
                          <input type="text" placeholder="Ej: RIR 2" style={miniInput} value={ej.rir} onChange={e => actualizarEjercicio(ej.id, 'rir', e.target.value)} />
                        </div>
                        <div>
                          <label style={miniLabel}>Pausa</label>
                          <input type="text" placeholder="Ej: 90s" style={miniInput} value={ej.pausa} onChange={e => actualizarEjercicio(ej.id, 'pausa', e.target.value)} />
                        </div>
                      </div>
                      
                      <div style={{ marginTop: '10px' }}>
                        <input type="text" placeholder="Notas (Ej: Carga excéntrica lenta...)" style={{ ...miniInput, width: '100%', background: 'var(--panel)' }} value={ej.notas} onChange={e => actualizarEjercicio(ej.id, 'notas', e.target.value)} />
                      </div>
                    </div>
                  ))}
                </div>

                <button onClick={agregarEjercicioGimnasio} style={{ marginTop: '20px', width: '100%', background: 'rgba(245, 158, 11, 0.1)', border: '1px dashed #f59e0b', color: '#f59e0b', padding: '15px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', transition: '0.2s' }}>
                  + AGREGAR EJERCICIO
                </button>
              </div>
            )}

            {/* ==================================================== */}
            {/* MODO CANCHA / METABÓLICO */}
            {/* ==================================================== */}
            {modoFisico === 'cancha' && (
              <div style={{ animation: 'fadeIn 0.3s' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 style={{ color: 'var(--text)', margin: 0 }}>Bloques de Acondicionamiento</h3>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {bloquesCancha.map((bloque) => (
                    <div key={bloque.id} style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '8px', padding: '20px', position: 'relative' }}>
                      <button aria-label="Eliminar" onClick={() => eliminarBloqueCancha(bloque.id)} style={{ position: 'absolute', top: '15px', right: '15px', background: 'transparent', border: 'none', color: '#ef4444', fontSize: '1.2rem', cursor: 'pointer' }}><Icono nombre="cerrar" size="1.2em" relleno="propio" /></button>
                      
                      <input 
                        type="text" 
                        value={bloque.nombreBloque} 
                        onChange={e => actualizarBloqueCancha(bloque.id, 'nombreBloque', e.target.value)}
                        style={{ background: 'transparent', border: 'none', borderBottom: '1px dashed var(--border)', color: '#f59e0b', fontSize: '1.2rem', fontWeight: '900', marginBottom: '15px', outline: 'none', width: '80%' }}
                      />

                      <div style={{ display: 'grid', gridTemplateColumns: esMovil ? '1fr 1fr' : 'repeat(6, 1fr)', gap: '12px' }}>
                        <div>
                          <label style={miniLabel}>Distancia (m)</label>
                          <input type="number" placeholder="Ej: 100" style={miniInput} value={bloque.distancia} onChange={e => actualizarBloqueCancha(bloque.id, 'distancia', e.target.value)} />
                        </div>
                        <div>
                          <label style={miniLabel}>T. Trabajo (s)</label>
                          <input type="number" placeholder="Ej: 15" style={miniInput} value={bloque.tiempoTrabajo} onChange={e => actualizarBloqueCancha(bloque.id, 'tiempoTrabajo', e.target.value)} />
                        </div>
                        <div>
                          <label style={miniLabel}>Micropausa (s)</label>
                          <input type="number" placeholder="Ej: 15" style={miniInput} value={bloque.micropausa} onChange={e => actualizarBloqueCancha(bloque.id, 'micropausa', e.target.value)} />
                        </div>
                        <div>
                          <label style={miniLabel}>Pasadas</label>
                          <input type="number" placeholder="Ej: 10" style={miniInput} value={bloque.pasadas} onChange={e => actualizarBloqueCancha(bloque.id, 'pasadas', e.target.value)} />
                        </div>
                        <div>
                          <label style={miniLabel}>Series</label>
                          <input type="number" placeholder="Ej: 3" style={miniInput} value={bloque.series} onChange={e => actualizarBloqueCancha(bloque.id, 'series', e.target.value)} />
                        </div>
                        <div>
                          <label style={miniLabel}>Macropausa (m)</label>
                          <input type="number" placeholder="Ej: 3" style={miniInput} value={bloque.macropausa} onChange={e => actualizarBloqueCancha(bloque.id, 'macropausa', e.target.value)} />
                        </div>
                      </div>

                      {/* Info calculada en vivo */}
                      <div style={{ marginTop: '15px', padding: '10px', background: 'var(--bg)', borderRadius: '6px', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                          Volumen Bloque: <strong style={{color: 'var(--text)'}}>{(Number(bloque.distancia) * Number(bloque.pasadas) * Number(bloque.series)) || 0} mts</strong>
                        </span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                          Pasadas Totales: <strong style={{color: 'var(--text)'}}>{(Number(bloque.pasadas) * Number(bloque.series)) || 0}</strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <button onClick={agregarBloqueCancha} style={{ marginTop: '20px', width: '100%', background: 'rgba(245, 158, 11, 0.1)', border: '1px dashed #f59e0b', color: '#f59e0b', padding: '15px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', transition: '0.2s' }}>
                  + AGREGAR BLOQUE METABÓLICO
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// --- ESTILOS ---
const labelStyle = { display: 'block', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-dim)', textTransform: 'uppercase', marginBottom: '5px' };
const inputStyle = { width: '100%', padding: '12px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '6px', color: 'var(--text)', fontSize: '16px', outline: 'none', boxSizing: 'border-box' };

const miniLabel = { display: 'block', fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' };
const miniInput = { width: '100%', padding: '10px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '6px', color: 'var(--text)', fontSize: '0.85rem', outline: 'none', boxSizing: 'border-box' };

const btnSecundario = { background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)', padding: '10px 15px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' };
const toggleBtnMode = { flex: 1, padding: '12px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '900', fontSize: '0.85rem', transition: '0.2s' };

export default CreadorFisico;