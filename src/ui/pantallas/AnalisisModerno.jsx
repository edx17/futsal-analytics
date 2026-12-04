import React from 'react';
import { Icono } from '../../iconos';

/* PANTALLAS DE ANÁLISIS · encabezado moderno compartido (en prueba)
 *
 * Origen de goles, Resumen plantel, Reportes y Comparar: el rótulo, el
 * título, las acciones y los filtros con la forma nueva. El contenido de
 * cada pantalla sigue en su página y se dibuja abajo (`children`) con la
 * forma nueva de las tarjetas (.rpm-leg). */

export function Seg({ rotulo, valor, opciones, onCambiar }) {
  return (
    <div className="rpm-filtro">
      <span className="m-rotulo">{rotulo}</span>
      <div className="m-seg">
        {opciones.map(([k, t]) => <button key={k} type="button" aria-pressed={valor === k} onClick={() => onCambiar(k)}>{t}</button>)}
      </div>
    </div>
  );
}

export function Chips({ rotulo, valor, opciones, onCambiar }) {
  return (
    <div className="rpm-filtro rpm-filtro-ancho">
      <span className="m-rotulo">{rotulo}</span>
      <div className="bt-chips">
        {opciones.map(([k, t]) => <button key={k} type="button" className="mc-chip" aria-pressed={valor === k} onClick={() => onCambiar(k)}>{t}</button>)}
      </div>
    </div>
  );
}

export function Lista({ rotulo, valor, opciones, onCambiar }) {
  return (
    <label className="rpm-filtro">
      <span className="m-rotulo">{rotulo}</span>
      <select className="m-input" value={valor} onChange={(e) => onCambiar(e.target.value)}>
        {opciones.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select>
    </label>
  );
}

export function BotonExplicar({ explicar, cambiar }) {
  return (
    <button type="button" className="m-btn m-btn-s" aria-pressed={explicar} onClick={cambiar}>
      <Icono nombre="pregunta" size={16} />{explicar ? 'Ocultar explicaciones' : 'Qué significa cada número'}
    </button>
  );
}

/* Sin `children` devuelve sólo el encabezado y los filtros: la página lo pone
   arriba de su contenido y le da a su contenedor las clases "rpm rpm-leg". */
export default function AnalisisModerno({ rotulo = 'Análisis', titulo, sub, acciones, filtros, nota, children }) {
  const Caja = children === undefined ? React.Fragment : 'div';
  return (
    <Caja {...(children === undefined ? {} : { className: 'rpm' })}>
      <div className="rpm-cab">
        <div>
          <div className="m-rotulo">{rotulo}</div>
          <h1 className="m-titulo m-titulo-punto rpm-h1">{titulo}</h1>
          {sub && <p className="rpm-sub">{sub}</p>}
        </div>
        {acciones && <div className="rpm-acciones">{acciones}</div>}
      </div>
      {filtros && (
        <section className="m-card rpm-filtros">
          {filtros}
          {nota && <p className="rpm-filtros-nota">{nota}</p>}
        </section>
      )}
      {children !== undefined && <div className="rpm-leg rpm-cuerpo">{children}</div>}
    </Caja>
  );
}
