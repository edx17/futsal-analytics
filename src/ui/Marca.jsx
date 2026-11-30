import React from 'react';

/* LA MARCA: VIRTUAL.CLUB (con el ícono VF de VirtualFutsal)
 *
 * INTOCABLE. Es exactamente la de la barra de siempre: el ícono
 * /favicon-32x32.png, "VIRTUAL" + ".CLUB" en Outfit 900, 1.2rem, 1px de
 * espaciado. Los colores son fijos (NO usan las variables del tema ni los
 * colores del club):
 *   oscuro  VIRTUAL #FFFFFF · .CLUB #00FF88   (la de siempre)
 *   claro   VIRTUAL #101114 · .CLUB #00FF88   (versión para fondo claro, aprobada)
 * Ningún reemplazo masivo de colores o fuentes tiene que tocar este archivo.
 */
export const MARCA = Object.freeze({
  icono: '/favicon-32x32.png',
  fuente: "'Outfit', sans-serif",
  verde: '#00FF88',
  blanco: '#FFFFFF',
  oscuroSobreClaro: '#101114',
});

export default function Marca({ variante = 'oscuro', soloIcono = false }) {
  const texto = variante === 'claro' ? MARCA.oscuroSobreClaro : MARCA.blanco;
  return (
    <div className="m-marca" style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', whiteSpace: 'nowrap' }} aria-label="Virtual.Club">
      <img src={MARCA.icono} alt="VF" style={{ height: 26, objectFit: 'contain' }} onError={(e) => { e.target.style.display = 'none'; }} />
      {!soloIcono && (
        <div style={{ fontFamily: MARCA.fuente, fontWeight: 900, fontSize: '1.2rem', letterSpacing: '1px', color: texto }}>
          VIRTUAL<span style={{ color: MARCA.verde }}>.CLUB</span>
        </div>
      )}
    </div>
  );
}
