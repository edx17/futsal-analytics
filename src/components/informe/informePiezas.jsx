import React from 'react';
import { getColorAccion } from '../../utils/helpers';
import { resumenZonas } from './informeDatos';

/* PIEZAS DE LOS INFORMES PDF (partido, temporada, jugador): canchas, secciones,
 * datos y tablas comparativas, en colores fijos de papel. */

export const VERDE = '#15803d';
export const ROJO = '#dc2626';

/* ── Piezas ─────────────────────────────────────────────────────────────── */

export function Cancha({ children, alto }) {
  /* 40 x 20 m → 200 x 100. Áreas de 6 m (30 u), círculo central de 3 m. */
  return (
    <svg className="inf-cancha" viewBox="0 0 200 100" style={alto ? { height: alto } : undefined} role="img">
      <rect x="0" y="0" width="200" height="100" fill="#f3f7f4" />
      <g fill="none" stroke="#9bb0a3" strokeWidth="0.7">
        <rect x="0.5" y="0.5" width="199" height="99" />
        <line x1="100" y1="0.5" x2="100" y2="99.5" />
        <circle cx="100" cy="50" r="15" />
        <path d="M0.5 20 A30 30 0 0 1 30 42 L30 58 A30 30 0 0 1 0.5 80" />
        <path d="M199.5 20 A30 30 0 0 0 170 42 L170 58 A30 30 0 0 0 199.5 80" />
        <line x1="50" y1="0.5" x2="50" y2="99.5" strokeDasharray="1.5 2" stroke="#c9d6cd" />
        <line x1="150" y1="0.5" x2="150" y2="99.5" strokeDasharray="1.5 2" stroke="#c9d6cd" />
      </g>
      <circle cx="100" cy="50" r="0.9" fill="#9bb0a3" />
      <circle cx="30" cy="50" r="0.9" fill="#9bb0a3" />
      <circle cx="170" cy="50" r="0.9" fill="#9bb0a3" />
      <rect x="0" y="42.5" width="2" height="15" fill="#64748b" />
      <rect x="198" y="42.5" width="2" height="15" fill="#64748b" />
      {children}
    </svg>
  );
}

const xy = (ev) => {
  const x = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
  const y = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
  return x == null || y == null ? null : [x * 2, y];
};

export function Puntos({ eventos, color, porAccion }) {
  return eventos.map((ev, i) => {
    const p = xy(ev);
    if (!p) return null;
    const c = porAccion ? (getColorAccion(ev.accion) === '#ffffff' ? '#64748b' : getColorAccion(ev.accion)) : color;
    return <circle key={ev.id || i} cx={p[0]} cy={p[1]} r={2.3} fill={c} fillOpacity="0.85" stroke="#0f172a" strokeWidth="0.35" />;
  });
}

export function Flecha({ ataca }) {
  return (
    <div className={`inf-flecha ${ataca === 'der' ? '' : 'izq'}`}>
      {ataca === 'der' ? <>Defiende este arco · <b>ataca hacia acá →</b></> : <><b>← ataca hacia acá</b> · defiende este arco</>}
    </div>
  );
}

export function Seccion({ n, titulo, que, children, nueva }) {
  return (
    <section className={nueva ? 'inf-sec inf-nueva' : 'inf-sec'}>
      <h2><span className="inf-n">{n}</span>{titulo}</h2>
      {que && <p className="inf-que">{que}</p>}
      {children}
    </section>
  );
}

export function Comparar({ filas, cols = ['Nosotros', 'Rival'], resaltar = true }) {
  return (
    <table className="inf-tabla inf-comparar">
      <thead><tr><th>Dato</th><th className={resaltar ? 'inf-num nos' : 'inf-num'}>{cols[0]}</th><th className={resaltar ? 'inf-num riv' : 'inf-num'}>{cols[1]}</th><th>Qué significa</th></tr></thead>
      <tbody>
        {filas.map(([dato, a, b, expl]) => {
          const na = Number(String(a).replace('%', '')); const nb = Number(String(b).replace('%', ''));
          return (
            <tr key={dato}>
              <td><b>{dato}</b></td>
              <td className={`inf-num ${resaltar && !Number.isNaN(na) && na > nb ? 'mas' : ''}`}>{a}</td>
              <td className={`inf-num ${resaltar && !Number.isNaN(nb) && nb > na ? 'mas' : ''}`}>{b}</td>
              <td className="inf-expl">{expl}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Dato({ rotulo, valor, expl, tono }) {
  return (
    <div className="inf-dato">
      <small>{rotulo}</small>
      <b className={tono || ''}>{valor}</b>
      {expl && <span>{expl}</span>}
    </div>
  );
}

/* Una cancha por acción y por equipo, con lo que se ve explicado abajo. */
/* Con muchas acciones los puntos se tapan: la cancha se parte en 12 sectores
   (4 franjas x 3 carriles) con cuántas hubo en cada uno, más fuerte cuantas
   más hay. */
export function Sectores({ eventos, color }) {
  const c = Array.from({ length: 12 }, () => 0);
  let total = 0;
  eventos.forEach((ev) => {
    const x = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
    const y = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;
    if (x == null || y == null) return;
    const col = Math.min(3, Math.floor(Number(x) / 25)); const fila = Math.min(2, Math.floor(Number(y) / 33.34));
    c[fila * 4 + col] += 1; total += 1;
  });
  const max = Math.max(1, ...c);
  return c.map((n, i) => {
    const col = i % 4; const fila = Math.floor(i / 4);
    const x = col * 50; const y = fila * 33.33;
    return (
      <g key={i}>
        <rect x={x + 0.8} y={y + 0.8} width={48.4} height={31.7} rx="2" fill={color} fillOpacity={n ? 0.1 + 0.6 * (n / max) : 0} />
        {n > 0 && <text x={x + 25} y={y + 18} textAnchor="middle" fontSize="8" fontWeight="800" fill="#0f172a">{n}</text>}
        {n > 0 && <text x={x + 25} y={y + 26} textAnchor="middle" fontSize="4.5" fill="#334155">{Math.round((n / total) * 100)}%</text>}
      </g>
    );
  });
}

export function CanchaAccion({ titulo, eventos, equipo, color, porAccion, nombreEquipo, sectoresDesde = Infinity }) {
  const z = resumenZonas(eventos, equipo);
  const agrupar = eventos.length > sectoresDesde;
  return (
    <figure className="inf-fig">
      <figcaption><b>{titulo}</b><span style={{ color }}>{nombreEquipo} · {eventos.length}</span></figcaption>
      <Cancha>{agrupar ? <Sectores eventos={eventos} color={color} /> : <Puntos eventos={eventos} color={color} porAccion={porAccion} />}</Cancha>
      <Flecha ataca={equipo === 'Propio' ? 'der' : 'izq'} />
      <p className="inf-lee">{z.texto}</p>
    </figure>
  );
}

