import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icono } from '../iconos';
import { estadoSuscripcion, fechaCorta, DIAS_GRACIA } from '../utils/planes';

/* EL CARTEL DE LA SUSCRIPCIÓN, arriba de cada pantalla del staff.
 *   · por vencer (≤ 7 días) → amarillo, se puede cerrar por hoy. Sólo manager y administración.
 *   · en gracia              → rojo: todo anda, quedan N días para renovar.
 *   · solo lectura           → rojo: se ve y se exporta, no se carga nada.
 * Al día, sin fecha o fundador: no aparece. */

const CLAVE_CERRADO = 'vc_aviso_susc_cerrado';
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export default function AvisoSuscripcion({ club, rol, esSuperUser }) {
  const navigate = useNavigate();
  const e = estadoSuscripcion(club);
  const hoy = new Date().toDateString();
  const [cerrado, setCerrado] = useState(() => { try { return localStorage.getItem(CLAVE_CERRADO) === hoy; } catch { return false; } });
  const decide = ['manager', 'admin', 'superuser'].includes(String(rol || '').toLowerCase());
  if (esSuperUser || !club) return null;
  if (e.estado === 'por_vencer' && (!decide || cerrado)) return null;
  if (!['por_vencer', 'gracia', 'solo_lectura'].includes(e.estado)) return null;

  const prueba = e.esPrueba ? 'La prueba' : 'La suscripción';
  const textos = {
    por_vencer: {
      t: e.dias === 0 ? `${prueba} vence hoy` : `${prueba} vence en ${plural(e.dias, 'día', 'días')}`,
      d: `El ${fechaCorta(e.vence)}. Renová antes y no se corta nada.`,
    },
    gracia: {
      t: `${prueba} venció el ${fechaCorta(e.vence)}`,
      d: e.dias === 0
        ? 'Hoy es el último día para renovar. Mañana la app queda en solo lectura.'
        : `Todo sigue andando ${plural(e.dias + 1, 'día', 'días')} más. Después la app queda en solo lectura: se puede ver y exportar, pero no cargar nada.`,
    },
    solo_lectura: {
      t: 'Solo lectura',
      d: `${prueba} venció el ${fechaCorta(e.vence)} y pasaron los ${DIAS_GRACIA} días de gracia. Podés ver y exportar todo; para volver a cargar, renová.`,
    },
  }[e.estado];
  const cerrar = () => { try { localStorage.setItem(CLAVE_CERRADO, hoy); } catch { /* */ } setCerrado(true); };

  return (
    <div className={`as-aviso ${e.estado === 'por_vencer' ? 'aviso' : 'mal'}`} role="status">
      <Icono nombre={e.estado === 'solo_lectura' ? 'candado' : 'aviso'} size={20} />
      <div className="as-txt"><b>{textos.t}</b><span>{textos.d}{!decide && ' Avisale al manager del club.'}</span></div>
      {decide && <button type="button" className="m-btn as-btn" onClick={() => navigate('/mi-suscripcion')}>Renovar</button>}
      {e.estado === 'por_vencer' && <button type="button" className="as-cerrar" aria-label="Cerrar por hoy" onClick={cerrar}><Icono nombre="cerrar" size={16} /></button>}
    </div>
  );
}
