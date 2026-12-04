import React from 'react';
import { Icono } from '../../iconos';

/* "QUÉ SIGNIFICA" EN PANTALLA
 *
 * La explicación en criollo debajo de cada número o tarjeta, como en el
 * informe PDF. Se ven por defecto; quien ya las sabe las oculta con
 * <InterruptorExpl> y queda guardado en este dispositivo. */

export function InterruptorExpl({ on, cambiar }) {
  return (
    <button type="button" onClick={cambiar} aria-pressed={on} className="btn-secondary"
      style={{ padding: '6px 12px', fontSize: '0.75rem', minHeight: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <Icono nombre="pregunta" size="1.1em" />{on ? 'OCULTAR EXPLICACIONES' : 'QUÉ SIGNIFICA CADA NÚMERO'}
    </button>
  );
}

export default function Expl({ on, children, style }) {
  if (!on) return null;
  return (
    <p style={{ margin: '2px 0 10px', fontSize: '0.78rem', lineHeight: 1.45, color: 'var(--text-dim)', fontWeight: 500, textTransform: 'none', letterSpacing: 0, textAlign: 'left', ...style }}>
      {children}
    </p>
  );
}
