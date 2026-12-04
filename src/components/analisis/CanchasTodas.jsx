import React, { useEffect } from 'react';
import { Icono } from '../../iconos';
import { getColorAccion } from '../../utils/helpers';
import { ACCIONES_MAPA, resumenZonas } from '../informe/informeDatos';
import './canchasTodas.css';

/* TODAS LAS CANCHAS DEL MAPEO TÁCTICO
 *
 * Lo mismo que el informe PDF, en pantalla: una cancha por cada acción del
 * filtro del Mapeo táctico, nosotros y el rival lado a lado, con dónde se
 * concentraron. Respeta los filtros del partido (tiempo, estado,
 * asimetría): recibe los eventos ya filtrados. Usa los colores del tema. */

const coord = (ev) => {
  const x = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
  const y = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
  return x == null || y == null ? null : [x * 2, y];
};

function Cancha({ eventos, color, porAccion }) {
  return (
    <svg className="tdc-cancha" viewBox="0 0 200 100" role="img">
      <rect x="0" y="0" width="200" height="100" className="tdc-piso" />
      <g className="tdc-lineas" fill="none" strokeWidth="0.7">
        <rect x="0.5" y="0.5" width="199" height="99" />
        <line x1="100" y1="0.5" x2="100" y2="99.5" />
        <circle cx="100" cy="50" r="15" />
        <path d="M0.5 20 A30 30 0 0 1 30 42 L30 58 A30 30 0 0 1 0.5 80" />
        <path d="M199.5 20 A30 30 0 0 0 170 42 L170 58 A30 30 0 0 0 199.5 80" />
      </g>
      <rect x="0" y="42.5" width="2" height="15" className="tdc-arco" />
      <rect x="198" y="42.5" width="2" height="15" className="tdc-arco" />
      {eventos.map((ev, i) => {
        const p = coord(ev);
        if (!p) return null;
        const c = porAccion ? (getColorAccion(ev.accion) === '#ffffff' ? '#94a3b8' : getColorAccion(ev.accion)) : color;
        return <circle key={ev.id || i} cx={p[0]} cy={p[1]} r="2.4" fill={c} fillOpacity="0.9" stroke="#000" strokeOpacity="0.55" strokeWidth="0.35" />;
      })}
    </svg>
  );
}

function Figura({ titulo, eventos, equipo, nombre, color, porAccion }) {
  const z = resumenZonas(eventos, equipo);
  return (
    <figure className="tdc-fig">
      <figcaption><b>{titulo}</b><span style={{ color }}>{nombre} · {eventos.length}</span></figcaption>
      <Cancha eventos={eventos} color={color} porAccion={porAccion} />
      <div className={`tdc-flecha ${equipo === 'Propio' ? '' : 'izq'}`}>{equipo === 'Propio' ? 'ataca hacia acá →' : '← ataca hacia acá'}</div>
      <p className="tdc-lee">{z.texto}</p>
    </figure>
  );
}

export default function CanchasTodas({ eventos = [], coincideAccion, nombrePropio, nombreRival, contexto, onCerrar }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCerrar]);
  const nos = eventos.filter((e) => e.equipo === 'Propio');
  const riv = eventos.filter((e) => e.equipo !== 'Propio');
  const VERDE = 'var(--accent, #00ff88)';
  const ROJO = '#ef4444';
  return (
    <div className="tdc-capa" role="dialog" aria-modal="true" aria-label="Todas las canchas">
      <div className="tdc-barra">
        <div><b>Mapeo táctico · todas las canchas</b><span>{contexto}</span></div>
        <button type="button" className="tdc-cerrar" onClick={onCerrar}><Icono nombre="cerrar" size={16} />Cerrar</button>
      </div>
      <div className="tdc-cuerpo">
        <p className="tdc-ayuda">Una cancha por acción, nosotros y el rival lado a lado. Cada punto es una acción donde se cargó. <b>Nosotros atacamos hacia la derecha</b> y el rival hacia la izquierda. Z1 a Z4 son las franjas desde el arco propio de cada equipo (Z1 salida, Z4 finalización).</p>
        <section className="tdc-par">
          <h3>Todas las acciones</h3>
          <div className="tdc-grilla">
            <Figura titulo="Todas las acciones" eventos={nos} equipo="Propio" nombre={nombrePropio} color={VERDE} porAccion />
            <Figura titulo="Todas las acciones" eventos={riv} equipo="Rival" nombre={nombreRival} color={ROJO} porAccion />
          </div>
          <div className="tdc-leyenda">
            {[['Gol', 'Remate - Gol'], ['Atajado', 'Remate - Atajado'], ['Desviado', 'Remate - Desviado'], ['Rebatido', 'Remate - Rebatido'], ['Recuperación', 'Recuperación'], ['Pérdida', 'Pérdida'], ['Pase incompleto', 'Pase Incompleto'], ['Duelo of. ganado', 'Duelo OFE Ganado'], ['Duelo of. perdido', 'Duelo OFE Perdido'], ['Duelo def. ganado', 'Duelo DEF Ganado'], ['Duelo def. perdido', 'Duelo DEF Perdido'], ['Falta', 'Falta cometida'], ['Lateral', 'Lateral'], ['Córner', 'Córner']].map(([t, acc]) => (
              <span key={t}><i style={{ background: getColorAccion(acc) === '#ffffff' ? '#94a3b8' : getColorAccion(acc) }} />{t}</span>
            ))}
          </div>
        </section>
        {ACCIONES_MAPA.map(([clave, titulo, expl]) => (
          <section key={clave} className="tdc-par">
            <h3>{titulo}</h3>
            <p className="tdc-ayuda">{expl}</p>
            <div className="tdc-grilla">
              <Figura titulo={titulo} eventos={nos.filter((e) => coincideAccion(e.accion, clave))} equipo="Propio" nombre={nombrePropio} color={VERDE} />
              <Figura titulo={titulo} eventos={riv.filter((e) => coincideAccion(e.accion, clave))} equipo="Rival" nombre={nombreRival} color={ROJO} />
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
