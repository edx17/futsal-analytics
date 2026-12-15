// La cancha de futsal en SVG, con las mismas medidas que usa el analizador (cancha.py).
// Todo lo que va adentro se dibuja en METROS: x de 0 a largo (izquierda a derecha),
// y de 0 a ancho (banda lejana arriba, cercana abajo), igual que en el video.

const RADIO_CIRCULO = 3
const RADIO_AREA = 6
const MEDIO_ARCO = 1.5
const PENAL = 6
const DOBLE_PENAL = 10

function area(x0, s, c) {
  // cuartos de círculo de 6 m desde cada palo, unidos por la recta de 3 m
  const p = []
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (i / 24) * (Math.PI / 2)
    p.push([x0 + s * RADIO_AREA * Math.cos(a), c - MEDIO_ARCO + RADIO_AREA * Math.sin(a)])
  }
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * (Math.PI / 2)
    p.push([x0 + s * RADIO_AREA * Math.cos(a), c + MEDIO_ARCO + RADIO_AREA * Math.sin(a)])
  }
  return 'M' + p.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join('L')
}

export default function Cancha({ largo = 40, ancho = 20, margen = 1.6, children, titulo, className = '', sinArcos, ...resto }) {
  const c = ancho / 2
  const linea = { fill: 'none', stroke: 'var(--cancha-linea)', strokeWidth: 0.09, vectorEffect: 'none' }
  return (
    <svg
      className={`cancha-svg ${className}`}
      viewBox={`${-margen} ${-margen} ${largo + 2 * margen} ${ancho + 2 * margen}`}
      role="img"
      aria-label={titulo}
      preserveAspectRatio="xMidYMid meet"
      {...resto}
    >
      {titulo && <title>{titulo}</title>}
      <rect x={-margen} y={-margen} width={largo + 2 * margen} height={ancho + 2 * margen} rx={0.8} fill="#0a100c" />
      <rect x={0} y={0} width={largo} height={ancho} fill="var(--cancha)" />
      <g {...linea}>
        <rect x={0} y={0} width={largo} height={ancho} />
        <line x1={largo / 2} y1={0} x2={largo / 2} y2={ancho} />
        <circle cx={largo / 2} cy={c} r={RADIO_CIRCULO} />
        <path d={area(0, 1, c)} />
        <path d={area(largo, -1, c)} />
        {!sinArcos && (
          <>
            <path d={`M0,${c - MEDIO_ARCO} h-1 v${2 * MEDIO_ARCO} h1`} />
            <path d={`M${largo},${c - MEDIO_ARCO} h1 v${2 * MEDIO_ARCO} h-1`} />
          </>
        )}
      </g>
      <g fill="var(--cancha-linea)">
        <circle cx={largo / 2} cy={c} r={0.14} />
        {[PENAL, DOBLE_PENAL].map((d) => (
          <g key={d}>
            <circle cx={d} cy={c} r={0.12} />
            <circle cx={largo - d} cy={c} r={0.12} />
          </g>
        ))}
      </g>
      {children}
    </svg>
  )
}
