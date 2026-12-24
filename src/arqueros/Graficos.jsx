import React, { forwardRef, useState } from 'react';
import { ALTURAS, AREA, TRAZOS, destinoRemate } from './modelo';

/* ARQUEROS · los dibujos: el arco de frente (zonas, alturas y pecheras), el
 * área vista de arriba (pelotas, conos, vallas…) y un arco chico para listas.
 * Medidas reglamentarias: arco 3 × 2 m, área de 6 m desde cada palo, penal a
 * 6 m y doble penal a 10 m. */

const COLS = ['izq', 'centro', 'der'];

/* Una pechera de entrenamiento colgada del travesaño por los tirantes:
 * escote en U, sisas, cuerpo que cae con pliegues y ruedo desparejo. */
export function Pechera({ x, w = 72, h = 100, rotulo = true, id }) {
  const r = x + w; const m = x + w / 2;
  const d = `M${x + 8},0 L${x + 22},0 Q${m},30 ${r - 22},0 L${r - 8},0 Q${r - 6},22 ${r + 2},30 `
    + `C${r + 5},${h * 0.55} ${r - 4},${h * 0.75} ${r + 3},${h} Q${r - 10},${h - 6} ${r - 20},${h + 3} Q${m},${h + 12} ${m - 12},${h + 1} `
    + `Q${x + 14},${h - 8} ${x - 3},${h + 2} C${x + 4},${h * 0.75} ${x - 5},${h * 0.55} ${x - 2},30 Q${x + 6},22 ${x + 8},0Z`;
  return (
    <g className="aq-pechera" pointerEvents="none">
      <defs>
        <linearGradient id={`pg-${id}`} x1="0" x2="1"><stop offset="0" stopColor="#ea580c" /><stop offset=".45" stopColor="#fb923c" /><stop offset="1" stopColor="#c2410c" /></linearGradient>
        <pattern id={`pm-${id}`} width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r=".8" fill="rgba(0,0,0,.25)" /></pattern>
      </defs>
      <path d={d} fill={`url(#pg-${id})`} /><path d={d} fill={`url(#pm-${id})`} /><path d={d} fill="none" stroke="#9a3412" strokeWidth="1.5" />
      <g fill="none" stroke="rgba(124,45,18,.55)" strokeWidth="2" strokeLinecap="round">
        <path d={`M${x + w * 0.25},34 C${x + w * 0.32},${h * 0.55} ${x + w * 0.22},${h * 0.8} ${x + w * 0.28},${h + 3}`} />
        <path d={`M${x + w * 0.74},34 C${x + w * 0.68},${h * 0.55} ${x + w * 0.78},${h * 0.8} ${x + w * 0.7},${h + 4}`} />
      </g>
      <path d={`M${m + 2},34 C${m + 6},${h * 0.55} ${m - 3},${h * 0.78} ${m + 1},${h + 8}`} fill="none" stroke="rgba(255,237,213,.45)" strokeWidth="2.5" strokeLinecap="round" />
      <g fill="none" stroke="#fb923c" strokeWidth="3" strokeLinecap="round"><path d={`M${x + 10},2 q5,-10 10,0`} /><path d={`M${r - 20},2 q5,-10 10,0`} /></g>
      {rotulo && <text x={m} y={h + 28} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fdba74">PECHERA</text>}
    </g>
  );
}

/* El arco de frente. `desdeArquero` lo espeja: la zona 1 queda a la derecha. */
export const ArcoArquero = forwardRef(function ArcoArquero({ zonas = [], pecheras = [], onZona, desdeArquero = false, chico = false }, ref) {
  const colX = (k) => (desdeArquero ? 2 - k : k) * 100;
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox={chico ? '-8 -12 316 220' : '-70 -30 470 270'} className="aq-arco" role="img" aria-label="Arco con las zonas marcadas" fontFamily="Inter, system-ui, sans-serif">
      {!chico && ALTURAS.map((a, f) => (
        <g key={a.id} fill="#8b97a9"><text x="-66" y={36 + f * 67} fontSize="12">{a.label.toUpperCase()}</text><text x="-66" y={50 + f * 67} fontSize="10">{a.rango}</text></g>
      ))}
      <rect x="0" y="0" width="300" height="200" fill="#0f1a14" />
      {Array.from({ length: 9 }, (_, i) => {
        const n = i + 1; const f = Math.floor(i / 3); const x = colX(i % 3); const y = f * 66.67; const on = zonas.includes(n);
        return (
          <g key={n} className={onZona ? 'aq-zona tocable' : 'aq-zona'} onClick={onZona ? () => onZona(n) : undefined}
            role={onZona ? 'button' : undefined} aria-pressed={onZona ? on : undefined} aria-label={onZona ? `Zona ${n}` : undefined}>
            <rect x={x} y={y} width="100" height="66.67" fill={on ? 'rgba(234,179,8,.38)' : 'transparent'} />
            {!chico && <text x={x + 50} y={y + 42} textAnchor="middle" fontSize="22" fontWeight="700" fill={on ? '#fde047' : '#475569'}>{n}</text>}
          </g>
        );
      })}
      <g stroke="rgba(255,255,255,.18)" strokeWidth="1.5" pointerEvents="none">
        <line x1="100" y1="0" x2="100" y2="200" /><line x1="200" y1="0" x2="200" y2="200" /><line x1="0" y1="66.67" x2="300" y2="66.67" /><line x1="0" y1="133.33" x2="300" y2="133.33" />
      </g>
      <path d="M0,205 L0,0 L300,0 L300,205" fill="none" stroke="#fff" strokeWidth="8" pointerEvents="none" />
      {pecheras.map((p) => <Pechera key={p} id={`${p}${chico ? 'c' : ''}`} x={colX(COLS.indexOf(p)) + 14} rotulo={!chico} />)}
      {!chico && (
        <g fontSize="11" fill="#8b97a9">
          <line x1="-40" y1="205" x2="340" y2="205" stroke="rgba(255,255,255,.5)" strokeWidth="2" />
          <text x="0" y="228">{desdeArquero ? 'palo der.' : 'palo izq.'}</text>
          <text x="150" y="228" textAnchor="middle">3 m</text>
          <text x="300" y="228" textAnchor="end">{desdeArquero ? 'palo izq.' : 'palo der.'}</text>
        </g>
      )}
    </svg>
  );
});

/* El área vista de arriba. Escala: 40 px por metro, arco arriba al centro. */
const PX = 40; const ANCHO = AREA.ancho * PX; const MARGEN = 20;
const aX = (x) => ANCHO / 2 + x * PX; const aY = (y) => MARGEN + y * PX;

/* Del toque en pantalla a metros sobre el área. */
function aMetros(ev) {
  const svg = ev.currentTarget.ownerSVGElement || ev.currentTarget; const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  return [(p.x - ANCHO / 2) / PX, (p.y - MARGEN) / PX];
}
/* Trazo suavizado: curvas que pasan por el punto medio entre cada par de puntos. */
function camino(puntos) {
  const q = puntos.map(([x, y]) => [aX(x), aY(y)]); const f = (v) => v.toFixed(1);
  let d = `M${f(q[0][0])},${f(q[0][1])}`;
  for (let k = 1; k < q.length - 1; k++) d += ` Q${f(q[k][0])},${f(q[k][1])} ${f((q[k][0] + q[k + 1][0]) / 2)},${f((q[k][1] + q[k + 1][1]) / 2)}`;
  const u = q[q.length - 1]; return `${d} L${f(u[0])},${f(u[1])}`;
}

/* modoTrazo ('balon' | 'mov'): se dibuja arrastrando el dedo o el mouse. */
export function AreaArquero({ elementos = [], zonas = [], trazos = [], onTocar, onQuitar, modoTrazo, onTrazo, onQuitarTrazo }) {
  const [enCurso, setEnCurso] = useState(null);
  const tocar = (ev) => {
    if (!onTocar || modoTrazo) return;
    const [mx, my] = aMetros(ev);
    const x = Math.round(mx * 2) / 2; const y = Math.round(my * 2) / 2;
    if (y < 0 || y > AREA.fondo) return;
    onTocar({ x: Math.max(-10, Math.min(10, x)), y });
  };
  const punto = (ev) => { const [x, y] = aMetros(ev); return [Math.round(Math.max(-10, Math.min(10, x)) * 10) / 10, Math.round(Math.max(0, Math.min(AREA.fondo, y)) * 10) / 10]; };
  const empezar = (ev) => { if (!modoTrazo) return; ev.currentTarget.setPointerCapture?.(ev.pointerId); setEnCurso([punto(ev)]); };
  const mover = (ev) => {
    if (!enCurso) return;
    const q = punto(ev); const u = enCurso[enCurso.length - 1];
    if (Math.hypot(q[0] - u[0], q[1] - u[1]) >= 0.4) setEnCurso([...enCurso, q]);
  };
  const terminar = () => { if (enCurso?.length >= 2) onTrazo?.({ tipo: modoTrazo, puntos: enCurso }); setEnCurso(null); };
  const dibujos = enCurso ? [...trazos, { tipo: modoTrazo, puntos: enCurso }] : trazos;
  const post = AREA.arco / 2; const R = AREA.radio * PX;
  /* número de cada pelota, en el orden en que se pusieron */
  const numero = []; elementos.forEach((e, i) => { if (e.tipo === 'pelota') numero[i] = numero.filter(Boolean).length + 1; });
  return (
    <svg viewBox={`0 0 ${ANCHO} ${MARGEN + AREA.fondo * PX}`} className={`aq-area${modoTrazo ? ' dibujando' : ''}`} onClick={tocar} onPointerDown={empezar} onPointerMove={mover} onPointerUp={terminar} onPointerCancel={terminar}
      role="img" aria-label={modoTrazo ? 'Área: arrastrá para dibujar' : 'Área: tocá para poner un elemento'} fontFamily="Inter, system-ui, sans-serif">
      <defs>{TRAZOS.map((t) => <marker key={t.id} id={`aq-punta-${t.id}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10z" fill={t.color} /></marker>)}</defs>
      <rect width={ANCHO} height={MARGEN + AREA.fondo * PX} fill="#0f3b2a" />
      <path d={`M${aX(-post) - R},${aY(0)} A${R},${R} 0 0 0 ${aX(-post)},${aY(AREA.radio)} L${aX(-post)},${aY(0)}Z`} fill="rgba(255,255,255,.05)" />
      <path d={`M${aX(post)},${aY(0)} L${aX(post)},${aY(AREA.radio)} A${R},${R} 0 0 0 ${aX(post) + R},${aY(0)}Z`} fill="rgba(255,255,255,.05)" />
      <rect x={aX(-post)} y={aY(0)} width={AREA.arco * PX} height={R} fill="rgba(255,255,255,.09)" />
      <g stroke="rgba(255,255,255,.85)" strokeWidth="2.5" fill="none">
        <line x1="0" y1={aY(0)} x2={ANCHO} y2={aY(0)} />
        <path d={`M${aX(-post) - R},${aY(0)} A${R},${R} 0 0 0 ${aX(-post)},${aY(AREA.radio)} L${aX(post)},${aY(AREA.radio)} A${R},${R} 0 0 0 ${aX(post) + R},${aY(0)}`} />
      </g>
      <rect x={aX(-post)} y={aY(0) - 14} width={AREA.arco * PX} height="14" fill="none" stroke="#fff" strokeWidth="3" />
      <circle cx={aX(0)} cy={aY(AREA.penal)} r="4" fill="#fff" /><circle cx={aX(0)} cy={aY(AREA.doblePenal)} r="4" fill="#fff" />
      <g fill="rgba(255,255,255,.6)" fontSize="13" fontWeight="600" pointerEvents="none">
        <text x={aX(0) + 8} y={aY(AREA.penal) + 18}>Penal · 6 m</text><text x={aX(0) + 8} y={aY(AREA.doblePenal) + 18}>Doble penal · 10 m</text>
        <text x={aX(0)} y={aY(3)} textAnchor="middle">CENTRAL</text><text x={aX(-5.2)} y={aY(1.5)} textAnchor="middle">LATERAL IZQ.</text>
        <text x={aX(5.2)} y={aY(1.5)} textAnchor="middle">LATERAL DER.</text><text x="20" y={aY(8)}>FUERA DEL ÁREA</text>
      </g>
      {/* los remates: de cada pelota al arco */}
      <g stroke="#fff" strokeWidth="2.5" strokeDasharray="8 6" fill="none" pointerEvents="none">
        {elementos.filter((e) => e.tipo === 'pelota').map((e, i) => (
          <line key={i} x1={aX(e.x)} y1={aY(e.y)} x2={aX(destinoRemate(e, i, zonas))} y2={aY(0) + 6} />
        ))}
      </g>
      {elementos.map((e, i) => {
        const x = aX(e.x); const y = aY(e.y);
        const quitar = (ev) => { ev.stopPropagation(); onQuitar?.(i); };
        const props = { key: i, onClick: quitar, className: onQuitar ? 'aq-el tocable' : 'aq-el' };
        if (e.tipo === 'pelota') {
          return (
            <g {...props}><circle cx={x} cy={y} r="13" fill="#fff" /><text x={x} y={y + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill="#111">{numero[i]}</text></g>
          );
        }
        if (e.tipo === 'cono') return <g {...props}><path d={`M${x - 9},${y + 8} l9,-17 l9,17z`} fill="#f97316" /></g>;
        if (e.tipo === 'valla') return <g {...props}><rect x={x - 30} y={y - 4} width="60" height="8" rx="2" fill="#f97316" /></g>;
        if (e.tipo === 'miniarco') return <g {...props}><rect x={x - 26} y={y - 10} width="52" height="20" fill="transparent" /><path d={`M${x - 22},${y + 8} V${y - 8} H${x + 22} V${y + 8}`} fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" /></g>;
        if (e.tipo === 'aro') return <g {...props}><circle cx={x} cy={y} r="14" fill="none" stroke="#38bdf8" strokeWidth="4" /></g>;
        return <g {...props}><circle cx={x} cy={y} r="14" fill="#eab308" stroke="#fde047" strokeWidth="3" /><text x={x} y={y + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill="#111">A</text></g>;
      })}
      {/* los trazos a mano, arriba de todo */}
      {dibujos.map((t, i) => {
        const color = TRAZOS.find((x) => x.id === t.tipo)?.color || '#fff'; const d = camino(t.puntos);
        const quitar = onQuitarTrazo && i < trazos.length ? (ev) => { ev.stopPropagation(); onQuitarTrazo(i); } : undefined;
        return (
          <g key={`t${i}`} className={quitar ? 'aq-el tocable' : 'aq-el'} onClick={quitar} pointerEvents={quitar ? 'auto' : 'none'}>
            {quitar && <path d={d} stroke="transparent" strokeWidth="18" fill="none" />}
            <path d={d} stroke={color} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round"
              strokeDasharray={t.tipo === 'balon' ? '10 7' : undefined} markerEnd={`url(#aq-punta-${t.tipo})`} />
          </g>
        );
      })}
    </svg>
  );
}

/* El arco chico, para la tarjeta del banco y las listas. */
export function MiniArco({ arquero, ancho = 60 }) {
  return <span className="aq-mini" style={{ width: ancho }}><ArcoArquero chico zonas={arquero?.zonas || []} pecheras={arquero?.pecheras || []} /></span>;
}
