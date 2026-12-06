import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { PLANES, precioDe, renovar, esFundador, estadoSuscripcion, fechaCorta } from '../utils/planes';
import { useAuth } from '../context/AuthContext';
import { TablaResponsive } from '../components/TablaResponsive';
import { Icono } from '../iconos';
import { useVistaEnPrueba } from '../ui/vista';
import AnalisisModerno from '../ui/pantallas/AnalisisModerno';
import PanelAltas from '../components/suscripcion/PanelAltas';
import PagosClub from '../components/suscripcion/PagosClub';

function AdmSuscripciones() {
  const { perfil } = useAuth();
  const [clubes, setClubes] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Estado para el modal de edición
  const [clubSeleccionado, setClubSeleccionado] = useState(null);
  const [formData, setFormData] = useState({
    plan_actual: '',
    suscripcion_activa: false,
    fecha_vencimiento: ''
  });
  const [guardando, setGuardando] = useState(false);
  // Rediseño en prueba: sólo lo ve el superusuario con la interfaz moderna.
  const enPrueba = useVistaEnPrueba();
  const [ahora] = useState(() => Date.now());

  // Verificación de seguridad: Solo el SuperUser debería ver esto
  const esSuperUser = perfil?.rol === 'superuser';

  useEffect(() => {
    if (esSuperUser) {
      fetchClubes();
    }
  }, [perfil]);

  const fetchClubes = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('clubes')
      .select('id, nombre, plan_actual, suscripcion_activa, fecha_vencimiento')
      .order('nombre', { ascending: true });

    if (error) {
      console.error("Error cargando clubes:", error);
    } else {
      setClubes(data || []);
    }
    setLoading(false);
  };

  const abrirEdicion = (club) => {
    setClubSeleccionado(club);
    setFormData({
      plan_actual: club.plan_actual || 'trial',
      suscripcion_activa: club.suscripcion_activa || false,
      fecha_vencimiento: club.fecha_vencimiento || ''
    });
  };

  const handleGuardar = async (e) => {
    e.preventDefault();
    setGuardando(true);

    const { error } = await supabase
      .from('clubes')
      .update({
        plan_actual: formData.plan_actual,
        suscripcion_activa: formData.suscripcion_activa,
        fecha_vencimiento: formData.fecha_vencimiento || null
      })
      .eq('id', clubSeleccionado.id);

    if (error) {
      alert("Error al actualizar: " + error.message);
    } else {
      alert("¡Suscripción actualizada con éxito!");
      setClubSeleccionado(null);
      fetchClubes(); // Recargar la tabla
    }
    setGuardando(false);
  };

  if (!esSuperUser) {
    return <div style={{ color: '#ef4444', textAlign: 'center', marginTop: '50px' }}>Acceso denegado. Solo para administradores del sistema.</div>;
  }

  const GRUPOS_CLUBES = { gen: 'var(--text-dim)' };
  const GRUPOS_CLUBES_LABEL = { gen: 'ESTADO DE CUENTA' };
  const COLS_CLUBES = [
    { k: 'plan', t: 'PLAN', g: 'gen', r: c => (c.plan_actual || 'Básico').toUpperCase() },
    { k: 'estado', t: 'ESTADO', g: 'gen', r: c => c.suscripcion_activa
      ? <span style={{ background: 'rgba(0,255,136,0.1)', color: '#00ff88', padding: '4px 8px', borderRadius: '4px', fontWeight: 800, fontSize: '0.7rem' }}><Icono nombre="ok" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />ACTIVA</span>
      : <span style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', padding: '4px 8px', borderRadius: '4px', fontWeight: 800, fontSize: '0.7rem' }}><Icono nombre="prohibido" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />SUSPENDIDA</span> },
    { k: 'venc', t: 'VENCIMIENTO', g: 'gen', r: c => {
      if (!c.fecha_vencimiento) return '-';
      const e = estadoSuscripcion(c);
      const dias = e.estado === 'por_vencer' || e.estado === 'al_dia' ? e.dias : 0;
      return <>
        {fechaCorta(String(c.fecha_vencimiento))}
        {c.suscripcion_activa && dias <= 5 && dias > 0 && <span style={{ color: '#facc15', marginLeft: '8px', fontSize: '0.7rem' }}><Icono nombre="aviso" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />({dias}d)</span>}
        {c.suscripcion_activa && dias <= 0 && <span style={{ color: '#ef4444', marginLeft: '8px', fontSize: '0.7rem' }}><Icono nombre="error" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Vencida</span>}
      </>;
    } },
    { k: 'acc', t: 'ACCIONES', g: 'gen', r: c => (
      <button onClick={() => abrirEdicion(c)} style={{ background: 'transparent', border: '1px solid #c084fc', color: '#c084fc', padding: '8px 12px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', minHeight: '38px' }}>
        <Icono nombre="ajustes" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />GESTIONAR
      </button>
    ) },
  ];

  /* El resumen de arriba (en prueba): activos, vencidos y los que vencen en 30 días. */
  const hoy = new Date(ahora).toISOString().slice(0, 10);
  const en30 = new Date(ahora + 30 * 864e5).toISOString().slice(0, 10);
  const vencido = (c) => c.fecha_vencimiento && String(c.fecha_vencimiento).slice(0, 10) < hoy;
  const kpis = [
    ['Clubes', clubes.length, ''],
    ['Activos', clubes.filter((c) => c.suscripcion_activa && !vencido(c)).length, 'ok'],
    ['Vencen en 30 días', clubes.filter((c) => c.fecha_vencimiento && !vencido(c) && String(c.fecha_vencimiento).slice(0, 10) <= en30).length, 'aviso'],
    ['Vencidos o inactivos', clubes.filter((c) => !c.suscripcion_activa || vencido(c)).length, 'mal'],
  ];
  return (
    <div className={enPrueba ? 'rpm rpm-leg sis-leg' : undefined} style={{ animation: 'fadeIn 0.3s', paddingBottom: '80px' }}>
      {enPrueba && (
        <>
          <AnalisisModerno rotulo="Sistema" titulo="Suscripciones" sub="El plan y el vencimiento de cada club. Tocá un club para cambiarlo." />
          <div className="sis-kpis">
            {kpis.map(([t, n, tono]) => <div key={t} className="m-card rpm-indice"><span className="m-rotulo">{t}</span><span className={`m-numero ${tono}`}>{loading ? '…' : n}</span></div>)}
          </div>
        </>
      )}
      <div style={{ marginBottom: '30px', display: enPrueba ? 'none' : undefined }}>
        <div className="stat-label" style={{ color: 'var(--text-dim)' }}>PANEL DE CONTROL MASTER</div>
        <div style={{ fontSize: '2rem', fontWeight: 900, color: '#c084fc' }}>ADMINISTRAR SUSCRIPCIONES</div>
      </div>

      <PanelAltas />

      <div className="bento-card">
        {loading ? (
          <div style={{ color: 'var(--text-dim)', textAlign: 'center', padding: '20px' }}>Cargando clubes...</div>
        ) : (
          <TablaResponsive
            filas={clubes}
            columnas={COLS_CLUBES}
            colsClave={['plan', 'estado', 'venc']}
            grupos={GRUPOS_CLUBES}
            gruposLabel={GRUPOS_CLUBES_LABEL}
            titulo="CLUBES REGISTRADOS"
            vacio="No hay clubes registrados."
            getId={(c) => c.id}
            getTitulo={(c) => c.nombre.toUpperCase()}
          >
          <div className="table-wrapper">
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-dim)', textAlign: 'left' }}>
                  <th style={{ padding: '10px' }}>CLUB</th>
                  <th style={{ padding: '10px' }}>PLAN</th>
                  <th style={{ padding: '10px' }}>ESTADO</th>
                  <th style={{ padding: '10px' }}>VENCIMIENTO</th>
                  <th style={{ padding: '10px', textAlign: 'center' }}>ACCIONES</th>
                </tr>
              </thead>
              <tbody>
                {clubes.map(c => {
                  const eSu = estadoSuscripcion(c); const diasRestantes = eSu.estado === 'por_vencer' || eSu.estado === 'al_dia' ? eSu.dias : 0;

                  return (
                    <tr key={c.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '15px 10px', fontWeight: 800, color: 'var(--text)' }}>{c.nombre.toUpperCase()}</td>
                      <td style={{ padding: '15px 10px', color: 'var(--accent)', fontWeight: 800, textTransform: 'uppercase' }}>
                        {c.plan_actual || 'Básico'}
                      </td>
                      <td style={{ padding: '15px 10px' }}>
                        {c.suscripcion_activa ? (
                          <span style={{ background: 'rgba(0,255,136,0.1)', color: '#00ff88', padding: '4px 8px', borderRadius: '4px', fontWeight: 800, fontSize: '0.7rem' }}><Icono nombre="ok" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />ACTIVA</span>
                        ) : (
                          <span style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', padding: '4px 8px', borderRadius: '4px', fontWeight: 800, fontSize: '0.7rem' }}><Icono nombre="prohibido" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />SUSPENDIDA</span>
                        )}
                      </td>
                      <td style={{ padding: '15px 10px', color: 'var(--text-dim)' }}>
                        {c.fecha_vencimiento ? (
                          <>
                            {fechaCorta(String(c.fecha_vencimiento))}
                            {c.suscripcion_activa && diasRestantes <= 5 && diasRestantes > 0 && <span style={{ color: '#facc15', marginLeft: '10px', fontSize: '0.7rem' }}><Icono nombre="aviso" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />({diasRestantes}d)</span>}
                            {c.suscripcion_activa && diasRestantes <= 0 && <span style={{ color: '#ef4444', marginLeft: '10px', fontSize: '0.7rem' }}><Icono nombre="error" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Vencida</span>}
                          </>
                        ) : '-'}
                      </td>
                      <td style={{ padding: '15px 10px', textAlign: 'center' }}>
                        <button 
                          onClick={() => abrirEdicion(c)}
                          style={{ background: 'transparent', border: '1px solid #c084fc', color: '#c084fc', padding: '6px 12px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 800, cursor: 'pointer', transition: '0.2s' }}
                          onMouseOver={(e) => { e.currentTarget.style.background = '#c084fc'; e.currentTarget.style.color = '#000'; }}
                          onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#c084fc'; }}
                        >
                          <Icono nombre="ajustes" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />GESTIONAR
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </TablaResponsive>
        )}
      </div>

      {/* MODAL DE EDICIÓN */}
      {clubSeleccionado && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 1100, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '20px' }}>
          <div className="bento-card" style={{ maxWidth: '640px', width: '100%', maxHeight: '92dvh', overflowY: 'auto', border: '1px solid #c084fc' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid var(--border)', paddingBottom: '15px' }}>
              <div style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--text)' }}>EDITAR CLUB: <span style={{ color: '#c084fc' }}>{clubSeleccionado.nombre}</span></div>
              <button aria-label="Cerrar" onClick={() => setClubSeleccionado(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text)', fontSize: '1.5rem', cursor: 'pointer', display: 'flex' }}><Icono nombre="cerrar" size="1em" /></button>
            </div>

            <form onSubmit={handleGuardar} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-dim)', fontWeight: 800, marginBottom: '8px' }}>PLAN ASIGNADO</label>
                <select 
                  value={formData.plan_actual} 
                  onChange={(e) => setFormData({...formData, plan_actual: e.target.value})}
                  style={{ width: '100%', padding: '12px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: '4px', outline: 'none' }}
                >
                  <option value="trial">Trial (Prueba)</option>
                  {PLANES.map(pl => (
                    <option key={pl.id} value={pl.id}>
                      {pl.nombre} — {pl.limiteCategorias ? `${pl.limiteCategorias} ${pl.limiteCategorias === 1 ? 'categoría' : 'categorías'}` : 'sin límite'}
                    </option>
                  ))}
                  {/* Los nombres viejos siguen en la lista para no perder de
                      vista a los clubes que todavía los tienen asignados. */}
                  {['basico', 'pro', 'premium'].includes(formData.plan_actual) && (
                    <option value={formData.plan_actual}>{formData.plan_actual} (plan viejo)</option>
                  )}
                </select>

                {(() => {
                  const precio = precioDe(formData.plan_actual);
                  if (!precio) return null;
                  return (
                    <p style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '6px', fontWeight: 700 }}>
                      Se le cobra: {precio.etiqueta} · anual {precioDe(formData.plan_actual, 'anual').etiqueta}
                    </p>
                  );
                })()}

                {esFundador(clubSeleccionado) && (
                  <p style={{ fontSize: '0.75rem', color: '#facc15', marginTop: '6px', fontWeight: 700 }}>
                    <Icono nombre="estrella" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />Socio fundador: no paga y no tiene tope de categorías.
                  </p>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-dim)', fontWeight: 800, marginBottom: '8px' }}>ESTADO DEL SERVICIO</label>
                <select 
                  value={formData.suscripcion_activa.toString()} 
                  onChange={(e) => setFormData({...formData, suscripcion_activa: e.target.value === 'true'})}
                  style={{ width: '100%', padding: '12px', background: 'var(--bg)', border: '1px solid var(--border)', color: formData.suscripcion_activa ? '#00ff88' : '#ef4444', borderRadius: '4px', outline: 'none', fontWeight: 800 }}
                >
                  <option value="true">ACTIVO (Con Acceso)</option>
                  <option value="false">SUSPENDIDO (Sin Acceso)</option>
                </select>
                <p style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '5px' }}>Si lo suspendés, los usuarios de este club no podrán cargar datos ni ver reportes.</p>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-dim)', fontWeight: 800, marginBottom: '8px' }}>FECHA DE VENCIMIENTO</label>
                <input 
                  type="date" 
                  value={formData.fecha_vencimiento} 
                  onChange={(e) => setFormData({...formData, fecha_vencimiento: e.target.value})}
                  style={{ width: '100%', padding: '12px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: '4px', outline: 'none' }}
                />

                {/* Cobrar es a mano; contar los días no tiene por qué serlo.
                    Renovar SUMA sobre lo que le queda si todavía está vigente:
                    pagar tres días antes no puede costarle esos días. */}
                <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                  {[
                    { t: '+ 1 MES', args: { meses: 1 } },
                    { t: '+ 3 MESES', args: { meses: 3 } },
                    { t: '+ 1 AÑO', args: { anios: 1 } },
                  ].map(op => (
                    <button key={op.t} type="button"
                      onClick={() => setFormData(f => ({
                        ...f,
                        fecha_vencimiento: renovar(f.fecha_vencimiento, op.args),
                        suscripcion_activa: true,
                      }))}
                      style={{ flex: 1, minWidth: '90px', padding: '9px', background: 'transparent', border: '1px solid var(--accent)', color: 'var(--accent)', borderRadius: '4px', cursor: 'pointer', fontWeight: 800, fontSize: '0.72rem' }}>
                      {op.t}
                    </button>
                  ))}
                </div>
                <p style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '6px' }}>
                  Renovar activa el servicio y suma el tiempo a lo que le quede. Vacío = sin vencimiento.
                </p>
              </div>

              <button 
                type="submit" 
                disabled={guardando}
                style={{ background: '#c084fc', color: '#000', padding: '15px', fontWeight: 900, border: 'none', borderRadius: '4px', cursor: 'pointer', marginTop: '10px' }}
              >
                {guardando ? 'GUARDANDO CAMBIOS...' : <><Icono nombre="guardar" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />APLICAR CAMBIOS</>}
              </button>

            </form>
            <PagosClub key={clubSeleccionado.id} club={clubSeleccionado} onCambio={fetchClubes} />
          </div>
        </div>
      )}
    </div>
  );
}

export default AdmSuscripciones;