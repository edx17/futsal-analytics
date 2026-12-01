import React, { useState, useEffect, useMemo } from 'react';
import { useConfigClub, segunClub } from '../club/useConfigClub';
import { supabase } from '../supabase';
import { useNavigate } from 'react-router-dom';
import { useEsMovil } from '../utils/useEsMovil';
import { Icono } from '../iconos';
import { useVistaModerna } from '../ui/vista';
import ContinuarPartidoModerno from '../ui/pantallas/ContinuarPartidoModerno';

function ContinuarPartido() {
  const navigate = useNavigate();
  const esMovil = useEsMovil();
  const clubId = localStorage.getItem('club_id');

  const [partidos, setPartidos] = useState([]);
  const [cargando, setCargando] = useState(true);

  // ESTADOS DE LOS FILTROS
  const [filtroCategoria, setFiltroCategoria] = useState('TODOS');
  const [filtroCompeticion, setFiltroCompeticion] = useState('TODAS');

  useEffect(() => {
    async function fetchPartidos() {
      if (!clubId) return;
      
      const { data, error } = await supabase
        .from('partidos')
        .select('*, eventos(id)') 
        .eq('club_id', clubId)
        .neq('estado', 'Finalizado') 
        .order('id', { ascending: false }); 

      if (data) {
        // Solo mostramos los que tienen al menos 1 evento trackeado
        const partidosEnJuego = data.filter(p => p.eventos && p.eventos.length > 0);
        setPartidos(partidosEnJuego);
      }
      if (error) console.error("Error cargando historial de partidos:", error);
      
      setCargando(false);
    }
    fetchPartidos();
  }, [clubId]);

  const configClub = useConfigClub();   // orden y lista del configurador del club
  const categoriasUnicas = useMemo(() => {
    return segunClub([...new Set(partidos.map(p => p.categoria).filter(Boolean))], configClub, { soloLasDeDatos: true });
  }, [partidos, configClub]);

  const competicionesUnicas = useMemo(() => {
    return [...new Set(partidos.map(p => p.competicion).filter(Boolean))];
  }, [partidos]);

  const partidosFiltrados = useMemo(() => {
    return partidos.filter(p => {
      const cumpleCategoria = filtroCategoria === 'TODOS' || p.categoria === filtroCategoria;
      const cumpleCompeticion = filtroCompeticion === 'TODAS' || p.competicion === filtroCompeticion;
      return cumpleCategoria && cumpleCompeticion;
    });
  }, [partidos, filtroCategoria, filtroCompeticion]);

  const moderna = useVistaModerna();

  const reanudarPartido = (partido) => {
    navigate('/toma-datos', { state: { partido } });
  };

  if (!clubId) {
    return <div style={{ color: '#ef4444', textAlign: 'center', marginTop: '50px' }}>Debes configurar tu club primero.</div>;
  }

  /* Interfaz moderna: misma lógica, otra vista (ui/pantallas/ContinuarPartidoModerno). */
  if (moderna) {
    return <ContinuarPartidoModerno v={{ cargando, partidos, partidosFiltrados, categoriasUnicas, competicionesUnicas, filtroCategoria, setFiltroCategoria, filtroCompeticion, setFiltroCompeticion, reanudarPartido, irA: navigate }} />;
  }

  return (
    <div style={{ animation: 'fadeIn 0.3s', maxWidth: '800px', margin: '0 auto', paddingBottom: '80px' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div className="stat-label" style={{ fontSize: '1.2rem', color: 'var(--accent)' }}>CONTINUAR PARTIDO (TRACKING)</div>
      </div>

      <div className="bento-card" style={{ marginBottom: '20px' }}>
        <div className="stat-label" style={{ marginBottom: '15px' }}>FILTROS DE BÚSQUEDA</div>
        <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
          
          <div style={{ flex: 1, minWidth: '200px' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '5px', fontWeight: 800 }}>CATEGORÍA</div>
            <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)} style={inputStyle}>
              <option value="TODOS">TODAS LAS CATEGORÍAS</option>
              {categoriasUnicas.map(cat => (
                <option key={cat} value={cat}>{cat.toUpperCase()}</option>
              ))}
            </select>
          </div>
          
          <div style={{ flex: 1, minWidth: '200px' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '5px', fontWeight: 800 }}>COMPETICIÓN</div>
            <select value={filtroCompeticion} onChange={(e) => setFiltroCompeticion(e.target.value)} style={inputStyle}>
              <option value="TODAS">TODAS LAS COMPETICIONES</option>
              {competicionesUnicas.map(comp => (
                <option key={comp} value={comp}>{comp.toUpperCase()}</option>
              ))}
            </select>
          </div>

        </div>
      </div>

      <div className="bento-card">
        <div className="stat-label" style={{ marginBottom: '20px' }}>PARTIDOS EN JUEGO ({partidosFiltrados.length})</div>
        
        {cargando ? (
          <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-dim)' }}>Cargando partidos...</div>
        ) : partidosFiltrados.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-dim)' }}>
            No hay partidos en curso actualmente.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {partidosFiltrados.map(p => (
              <div key={p.id} style={{ display: 'flex', flexDirection: esMovil ? 'column' : 'row', justifyContent: 'space-between', alignItems: esMovil ? 'stretch' : 'center', gap: esMovil ? '12px' : '0', padding: '15px', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: '6px' }}>
                <div>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '5px' }}>
                    <span style={{ background: 'var(--panel)', color: 'var(--accent)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: 800 }}>
                      {p.competicion}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)', fontWeight: 800 }}>
                      {p.categoria?.toUpperCase()}
                    </span>
                  </div>
                  <div style={{ fontWeight: 900, fontSize: '1.2rem', color: 'var(--text)' }}>
                    vs {p.rival?.toUpperCase() || 'RIVAL DESCONOCIDO'}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginTop: '5px' }}>
                    <Icono nombre="calendario" size="1.1em" relleno="propio" style={{ marginRight: 6 }} />{p.fecha} | <Icono nombre="reloj" size="1.1em" relleno="propio" style={{ marginRight: 6 }} />{p.horario} | <Icono nombre="ubicacion" size="1.1em" relleno="propio" style={{ marginRight: 6 }} />{p.condicion}
                  </div>
                </div>
                
                <button 
                  onClick={() => reanudarPartido(p)} 
                  className="btn-action" 
                  style={{ padding: '10px 20px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <span><Icono nombre="reproducir" size="1.2em" relleno="propio" /></span> CONTINUAR
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}

const inputStyle = { width: '100%', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', padding: '10px', borderRadius: '4px', outline: 'none', fontSize: '16px' };

export default ContinuarPartido;