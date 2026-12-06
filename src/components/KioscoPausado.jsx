import React from 'react';
import Marca from '../ui/Marca';
import { Icono } from '../iconos';

/* KIOSCO CON LA SUSCRIPCIÓN PAUSADA: el club pasó los 7 días de gracia sin
 * renovar (o Virtual.Club la suspendió). Los jugadores no entran; sus datos
 * quedan guardados y vuelven apenas el club renueva. */
export default function KioscoPausado({ club, onDesvincular }) {
  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', color: 'var(--text)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, boxSizing: 'border-box', textAlign: 'center', gap: 18 }}>
      <Marca />
      <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 16, padding: '32px 24px', maxWidth: 420, width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <span style={{ width: 60, height: 60, borderRadius: 18, display: 'grid', placeItems: 'center', background: 'rgba(245,184,61,0.15)', color: '#F5B83D' }}><Icono nombre="pausa" size={28} /></span>
        <h2 style={{ fontFamily: 'Outfit', fontWeight: 900, margin: 0, fontSize: '1.6rem' }}>SUSCRIPCIÓN <span style={{ color: '#F5B83D' }}>PAUSADA</span></h2>
        <p style={{ color: 'var(--text-dim)', margin: 0, lineHeight: 1.5 }}>
          {club?.nombre ? <><b style={{ color: 'var(--text)' }}>{club.nombre}</b> tiene</> : 'Tu club tiene'} la suscripción a Virtual.Club en pausa, así que por ahora no se puede entrar al kiosco.
        </p>
        <p style={{ color: 'var(--text-dim)', margin: 0, lineHeight: 1.5, fontSize: '0.9rem' }}>Tus datos, tu wellness y tus cartas quedan guardados. Apenas el club renueve, entrás como siempre.</p>
      </div>
      <button type="button" onClick={onDesvincular} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', fontSize: '0.8rem', cursor: 'pointer', textDecoration: 'underline' }}>Usar otro club en este dispositivo</button>
    </div>
  );
}
