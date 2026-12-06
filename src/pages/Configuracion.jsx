import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabase'; // IMPORTAMOS SUPABASE
import { useToast } from '../components/ToastContext';
import { useTheme } from '../context/ThemeContext';
import VisorManual from '../components/VisorManual';
import { linkManualAbsoluto } from '../utils/manual';
import { Icono } from '../iconos';
import ConfiguradorClub from '../components/club/ConfiguradorClub';
import { useVistaModerna } from '../ui/vista';
import ConfiguracionModerno from '../ui/pantallas/ConfiguracionModerno';

function Configuracion() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [clubName, setClubName] = useState(localStorage.getItem('mi_club') || '');
  const [clubId, setClubId] = useState(localStorage.getItem('club_id') || '');
  const [escudoUrl, setEscudoUrl] = useState(localStorage.getItem('escudo_url') || '');
  const [subiendo, setSubiendo] = useState(false);
  const [verManual, setVerManual] = useState(false);

  const { theme, toggleTheme } = useTheme();
  const moderna = useVistaModerna();

  // Al cargar, buscamos si ya existe el club en la base para traer su escudo
  useEffect(() => {
    if (clubId) {
      const fetchClub = async () => {
        const { data } = await supabase.from('clubes').select('nombre, escudo_url').eq('id', clubId).single();
        if (data) {
          if (data.nombre) setClubName(data.nombre);
          if (data.escudo_url) setEscudoUrl(data.escudo_url);
        }
      };
      fetchClub();
    }
  }, [clubId]);

  // FUNCIÓN PARA SUBIR ESCUDO AL STORAGE
  const handleSubirEscudo = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setSubiendo(true);
    try {
      // Si no hay ID, creamos uno provisorio para nombrar la imagen
      let tempClubId = clubId;
      if (!tempClubId.trim()) {
        tempClubId = `club_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        setClubId(tempClubId);
      }

      const fileExt = file.name.split('.').pop();
      const fileName = `escudo_${tempClubId}_${Date.now()}.${fileExt}`;

      // Subimos al bucket "escudos"
      const { error: uploadError } = await supabase.storage
        .from('escudos')
        .upload(fileName, file, { cacheControl: '3600', upsert: true });

      if (uploadError) throw uploadError;

      // Obtenemos la URL pública
      const { data: { publicUrl } } = supabase.storage
        .from('escudos')
        .getPublicUrl(fileName);

      setEscudoUrl(publicUrl);
      showToast('Escudo cargado correctamente. ¡No te olvides de Guardar!', 'success');
    } catch (error) {
      showToast('Error al subir el escudo: ' + error.message, 'error');
    } finally {
      setSubiendo(false);
    }
  };

  const handleGuardarClub = async () => {
    if (!clubName.trim()) {
      showToast("El nombre del club es obligatorio.", "warning");
      return;
    }

    let finalClubId = clubId;
    if (!finalClubId.trim()) {
      finalClubId = `club_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    }

    try {
      // Guardamos o actualizamos (UPSERT) en la base de datos
      /* El club ya existe: se actualiza (un upsert pide permiso de alta, que
         sólo tiene el superuser). Sin club todavía, se crea como antes. */
      const datos = { nombre: clubName.toUpperCase(), escudo_url: escudoUrl };
      const { error } = clubId.trim()
        ? await supabase.from('clubes').update(datos).eq('id', finalClubId)
        : await supabase.from('clubes').upsert({ id: finalClubId, ...datos }, { onConflict: 'id' });

      if (error) throw error;

      // Actualizamos Storage Local
      localStorage.setItem('mi_club', clubName.toUpperCase());
      localStorage.setItem('club_id', finalClubId);
      if (escudoUrl) localStorage.setItem('escudo_url', escudoUrl);
      
      setClubId(finalClubId);
      showToast('¡Club configurado con éxito!', 'success');
      navigate('/inicio', { replace: true });
    } catch (error) {
      showToast('Error al guardar: ' + error.message, 'error');
    }
  };

  const copiarLinkManual = async () => {
    try {
      await navigator.clipboard.writeText(linkManualAbsoluto());
      showToast('Link del manual copiado', 'success');
    } catch {
      showToast(linkManualAbsoluto(), 'info');
    }
  };

  if (moderna) {
    return (
      <>
        <ConfiguracionModerno v={{
          clubName, setClubName, clubId, setClubId, clubGuardado: localStorage.getItem('club_id') || '',
          escudoUrl, subiendo, handleSubirEscudo, handleGuardarClub, verManual: () => setVerManual(true), copiarLinkManual,
        }} />
        {verManual && <VisorManual onCerrar={() => setVerManual(false)} />}
      </>
    );
  }

  return (
    <div style={{ animation: 'fadeIn 0.3s', maxWidth: '600px', margin: '0 auto', paddingBottom: '80px' }}>
      
      <div style={{ textAlign: 'center', marginBottom: '40px' }}>
        <div style={{ fontSize: '4rem', marginBottom: '10px' }}><Icono nombre="club" size="1.2em" relleno="propio" /></div>
        <h2 style={{ color: 'var(--accent)', fontWeight: 900, textTransform: 'uppercase' }}>Configuración Institucional</h2>
        <p style={{ color: 'var(--text-dim)' }}>Establecé los datos de tu equipo o vinculá este dispositivo a un club existente.</p>
      </div>

      {/* TARJETA DE APARIENCIA */}
      <div className="bento-card" style={{ marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div className="stat-label">APARIENCIA VISUAL</div>
          <p style={{ margin: '5px 0 0 0', fontSize: '0.85rem', color: 'var(--text-dim)' }}>Alterná entre modo claro y oscuro.</p>
        </div>
        <button 
          onClick={toggleTheme} 
          style={{
            padding: '10px 20px',
            borderRadius: '8px',
            cursor: 'pointer',
            background: 'var(--bg)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}
        >
          <Icono nombre={theme === 'dark' ? 'sol' : 'sueno'} size="1.2em" relleno="propio" style={{ marginRight: 6 }} />{theme === 'dark' ? 'Claro' : 'Oscuro'}
        </button>
      </div>

      {/* TARJETA DE DATOS PRINCIPALES */}
      <div className="bento-card" style={{ marginBottom: '30px' }}>
        <div className="stat-label" style={{ marginBottom: '20px' }}>DATOS PRINCIPALES</div>
        
        {/* ESCUDO DEL CLUB */}
        <div style={{ marginBottom: '25px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ width: '100px', height: '100px', borderRadius: '50%', background: 'var(--panel)', border: '2px dashed var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: '15px' }}>
            {subiendo ? (
              <span style={{ color: 'var(--text-dim)', fontSize: '0.8rem' }}>Subiendo...</span>
            ) : escudoUrl ? (
              <img src={escudoUrl} alt="Escudo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            ) : (
              <span style={{ fontSize: '2.5rem' }}><Icono nombre="escudo" size="1.2em" relleno="propio" /></span>
            )}
          </div>
          <input 
            type="file" 
            accept="image/*" 
            onChange={handleSubirEscudo} 
            id="file-escudo" 
            style={{ display: 'none' }} 
          />
          <label htmlFor="file-escudo" className="btn-secondary" style={{ cursor: 'pointer', fontSize: '0.85rem' }}>
            {escudoUrl ? 'CAMBIAR ESCUDO' : 'SUBIR ESCUDO'}
          </label>
        </div>

        <div style={{ marginBottom: '20px' }}>
          <div className="section-title" style={{ color: 'var(--text-dim)', fontSize: '0.8rem', fontWeight: 800, marginBottom: '10px' }}>NOMBRE DE MI CLUB</div>
          <input 
            type="text" 
            value={clubName} 
            onChange={(e) => setClubName(e.target.value)} 
            placeholder="Nombre de mi Club"
            style={{ width: '100%', padding: '15px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)', borderRadius: '4px', outline: 'none', fontSize: '1.2rem', fontWeight: 800 }}
          />
        </div>

        <div style={{ marginBottom: '30px' }}>
          <div className="section-title" style={{ color: 'var(--text-dim)', fontSize: '0.8rem', fontWeight: 800, marginBottom: '10px' }}>ID DE CLUB (SISTEMA MULTI-DISPOSITIVO)</div>
          <input 
            type="text" 
            value={clubId} 
            onChange={(e) => setClubId(e.target.value)} 
            placeholder="Dejar en blanco para generar uno nuevo"
            style={{ width: '100%', padding: '15px', background: 'var(--panel)', border: '1px dashed var(--accent)', color: 'var(--accent)', borderRadius: '4px', outline: 'none', fontSize: '16px' }}
          />
          <p style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '10px' }}>
            *Si estás creando el club por primera vez, <strong>ingresá el ID que te informamos.</strong>. Si tenes problemas para vincular tu club, contactanos.
          </p>
        </div>

        <button onClick={handleGuardarClub} className="btn-action" style={{ width: '100%', padding: '20px', fontSize: '1.1rem' }}>
          GUARDAR Y ENTRAR AL SISTEMA
        </button>
      </div>

      {/* Ramas, país, ligas y categorías: lo que el resto de la app ofrece. */}
      <ConfiguradorClub clubId={localStorage.getItem('club_id') || ''} />

      {/* El manual es una página pública del mismo dominio: se puede ver acá,
          pasar por link a alguien sin usuario o guardar como PDF. */}
      <div className="bento-card" style={{ marginTop: '20px' }}>
        <div className="stat-label" style={{ marginBottom: '8px' }}><Icono nombre="libroTactico" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />MANUAL DE USO</div>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-dim)', margin: '0 0 14px', lineHeight: 1.5 }}>
          Todo lo que hace Virtual.Club, pantalla por pantalla. Para ver acá, para pasarle el link a alguien
          del club (no necesita usuario) o para guardarlo como PDF.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: '10px' }}>
          <button onClick={() => setVerManual(true)} className="btn-action" style={{ minHeight: '46px' }}>VER MANUAL</button>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(linkManualAbsoluto());
                showToast('Link del manual copiado', 'success');
              } catch {
                showToast(linkManualAbsoluto(), 'info');
              }
            }}
            className="btn-secondary"
            style={{ minHeight: '46px' }}
          >
            <Icono nombre="enlace" size="1.2em" relleno="propio" style={{ marginRight: 6 }} />COPIAR LINK PARA COMPARTIR
          </button>
        </div>
      </div>

      {verManual && <VisorManual onCerrar={() => setVerManual(false)} />}
    </div>
  );
}

export default Configuracion;