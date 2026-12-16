import { useMemo, useState } from 'react'
import Cancha from './Cancha.jsx'

// Mapa de calor: segundos en cada metro cuadrado, suavizado. Un solo tono (el del equipo):
// más intenso = más tiempo. Al pasar el mouse dice cuántos segundos hubo en esa zona.
function suavizar({ nx, ny, valores }) {
  const k = [1, 4, 6, 4, 1]
  const tmp = new Float32Array(nx * ny)
  const out = new Float32Array(nx * ny)
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      let s = 0
      let w = 0
      for (let d = -2; d <= 2; d++) {
        const ii = i + d
        if (ii >= 0 && ii < nx) {
          s += valores[j * nx + ii] * k[d + 2]
          w += k[d + 2]
        }
      }
      tmp[j * nx + i] = s / w
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      let s = 0
      let w = 0
      for (let d = -2; d <= 2; d++) {
        const jj = j + d
        if (jj >= 0 && jj < ny) {
          s += tmp[jj * nx + i] * k[d + 2]
          w += k[d + 2]
        }
      }
      out[j * nx + i] = s / w
    }
  }
  return out
}

export default function MapaCalor({ mapa, largo, ancho, color, titulo, children }) {
  const [hover, setHover] = useState(null)
  const suave = useMemo(() => suavizar(mapa), [mapa])
  const max = useMemo(() => suave.reduce((m, v) => Math.max(m, v), 0), [suave])
  const { nx, ny, celda } = mapa
  const total = useMemo(() => mapa.valores.reduce((s, v) => s + v, 0), [mapa])

  const mover = (ev) => {
    const svg = ev.currentTarget
    const pt = svg.createSVGPoint()
    pt.x = ev.clientX
    pt.y = ev.clientY
    const p = pt.matrixTransform(svg.getScreenCTM().inverse())
    const i = Math.floor(p.x / celda)
    const j = Math.floor(p.y / celda)
    if (i < 0 || j < 0 || i >= nx || j >= ny) return setHover(null)
    // los segundos reales en un cuadrado de 3x3 m alrededor (más útil que un solo metro)
    let s = 0
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const ii = i + di
        const jj = j + dj
        if (ii >= 0 && jj >= 0 && ii < nx && jj < ny) s += mapa.valores[jj * nx + ii]
      }
    }
    const r = svg.getBoundingClientRect()
    setHover({ x: ev.clientX - r.left, y: ev.clientY - r.top, s, pct: total ? (100 * s) / total : 0 })
  }

  return (
    <div className="grafico" onMouseLeave={() => setHover(null)}>
      <div>
        <Cancha largo={largo} ancho={ancho} titulo={titulo} onMouseMove={mover}>
          <g style={{ mixBlendMode: 'screen' }}>
            {Array.from(suave).map((v, k) => {
              if (max <= 0 || v < max * 0.04) return null
              const i = k % nx
              const j = Math.floor(k / nx)
              const a = Math.pow(v / max, 0.7)
              return (
                <rect key={k} x={i * celda} y={j * celda} width={celda + 0.02} height={celda + 0.02} fill={color} opacity={0.08 + 0.82 * a} />
              )
            })}
          </g>
          {children}
        </Cancha>
      </div>
      {hover && (
        <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
          <b className="num">{hover.s.toFixed(0)} s en esta zona</b>
          <span className="dim num">{hover.pct.toFixed(1)}% del tiempo (3 × 3 m)</span>
        </div>
      )}
      <div className="leyenda" style={{ marginTop: 8, justifyContent: 'space-between' }}>
        <span>
          Menos tiempo
          <i style={{ display: 'inline-block', width: 90, height: 8, borderRadius: 4, background: `linear-gradient(90deg, transparent, ${color})`, border: '1px solid var(--border-2)' }} />
          Más tiempo
        </span>
      </div>
    </div>
  )
}
