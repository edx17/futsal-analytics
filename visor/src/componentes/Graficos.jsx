import { useMemo, useState } from 'react'
import Cancha from './Cancha.jsx'
import { formatoTiempo, ZONAS } from '../datos/partido.js'

const fmt = (v, dec = 0) => (v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('es-AR', { maximumFractionDigits: dec, minimumFractionDigits: dec }))

// ── A vs B, una fila por número ─────────────────────────────────────────────
export function Comparacion({ filas, colores }) {
  return (
    <div className="comp" role="table" aria-label="Comparación entre equipos">
      {filas.map((f) => {
        const max = Math.max(f.a ?? 0, f.b ?? 0, f.max ?? 0) || 1
        return (
          <div key={f.etiqueta} className="comp-fila" role="row">
            <span className="comp-et" role="rowheader">{f.etiqueta}</span>
            <span className="comp-v num" role="cell">{f.texto ? f.texto(f.a) : fmt(f.a, f.dec)}</span>
            <div className="comp-barras" aria-hidden="true">
              <div><i style={{ width: `${(100 * (f.a ?? 0)) / max}%`, background: colores.A }} /></div>
              <div><i style={{ width: `${(100 * (f.b ?? 0)) / max}%`, background: colores.B }} /></div>
            </div>
            <span className="comp-v b num" role="cell">{f.texto ? f.texto(f.b) : fmt(f.b, f.dec)}</span>
            {f.nota && <span className="comp-nota">{f.nota}</span>}
          </div>
        )
      })}
    </div>
  )
}

// ── el flujo del partido: posesión por minuto, A arriba y B abajo ──────────
export function FlujoPosesion({ modelo, onIr }) {
  const [hover, setHover] = useState(null)
  const { porMinuto } = modelo.posesion
  const remates = modelo.vigentes.filter((e) => e.tipo === 'remate')
  const W = 800
  const H = 220
  const mid = H / 2
  const alto = mid - 34
  const n = porMinuto.length
  const ancho = W / n
  const t0 = modelo.t0
  const dur = Math.max(1, modelo.duracion)
  const x = (t) => ((t - t0) / dur) * W
  const { colores, nombresEquipo } = modelo

  return (
    <div className="grafico" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 -8 ${W} ${H + 30}`} role="img" aria-label="Posesión minuto a minuto">
        {[0.5, 1].map((r) => (
          <g key={r} stroke="#303030" strokeWidth="1">
            <line x1={0} x2={W} y1={mid - alto * r} y2={mid - alto * r} strokeDasharray="2 4" />
            <line x1={0} x2={W} y1={mid + alto * r} y2={mid + alto * r} strokeDasharray="2 4" />
          </g>
        ))}
        {porMinuto.map((m, i) => {
          const hA = (alto * m.A) / 60
          const hB = (alto * m.B) / 60
          const x0 = i * ancho + 2
          const w = Math.max(2, ancho - 4)
          return (
            <g key={i}>
              {hA > 0 && <path d={barra(x0, mid - 1, w, hA, -1)} fill={colores.A} />}
              {hB > 0 && <path d={barra(x0, mid + 1, w, hB, 1)} fill={colores.B} />}
              <rect
                x={i * ancho} y={0} width={ancho} height={H} fill="transparent" style={{ cursor: 'pointer' }}
                onMouseMove={(ev) => {
                  const r = ev.currentTarget.ownerSVGElement.getBoundingClientRect()
                  setHover({ i, px: ((i + 0.5) / n) * r.width, py: (mid / (H + 38)) * r.height })
                }}
                onClick={() => onIr?.(m.desde)}
              >
                <title>{`Minuto ${i + 1}: ${nombresEquipo.A} ${m.A.toFixed(0)} s · ${nombresEquipo.B} ${m.B.toFixed(0)} s`}</title>
              </rect>
            </g>
          )
        })}
        <line x1={0} x2={W} y1={mid} y2={mid} stroke="#474747" strokeWidth="1.5" />
        {remates.map((e) => {
          const arriba = e.equipo === 'A'
          const y = arriba ? 6 : H - 6
          const gol = e.estado === 'gol'
          return (
            <g key={e.id_evento} transform={`translate(${x(e.t)},${y})`} style={{ cursor: 'pointer' }} onClick={() => onIr?.(e.t - 3)}>
              <title>{`${gol ? 'Gol' : 'Remate'} de ${nombresEquipo[e.equipo]} · ${formatoTiempo(e.t)}`}</title>
              {gol ? (
                <circle r="7" fill={colores[e.equipo]} stroke="#fff" strokeWidth="2" />
              ) : (
                <path d={arriba ? 'M-6,-5 L6,-5 L0,6 Z' : 'M-6,5 L6,5 L0,-6 Z'} fill={colores[e.equipo]} stroke="#000" strokeWidth="1.5" />
              )}
            </g>
          )
        })}
        {porMinuto.map((m, i) =>
          i % Math.max(1, Math.ceil(n / 10)) === 0 ? (
            <text key={i} x={i * ancho + ancho / 2} y={H + 20} fill="#9c9c9c" fontSize="12" textAnchor="middle">{i + 1}'</text>
          ) : null,
        )}
      </svg>
      {hover && (
        <div className="tooltip" style={{ left: hover.px, top: hover.py }}>
          <b>Minuto {hover.i + 1}</b>
          {['A', 'B'].map((eq) => (
            <div key={eq} className="linea">
              <span><i className="punto" style={{ background: colores[eq] }} /> {nombresEquipo[eq]}</span>
              <span className="num">{porMinuto[hover.i][eq].toFixed(0)} s</span>
            </div>
          ))}
          <span className="dim chico">Tocá para verlo</span>
        </div>
      )}
      <div className="leyenda" style={{ marginTop: 6 }}>
        <span><i className="punto" style={{ background: colores.A }} />{nombresEquipo.A} (arriba)</span>
        <span><i className="punto" style={{ background: colores.B }} />{nombresEquipo.B} (abajo)</span>
        <span>▲▼ remate · ● gol confirmado</span>
      </div>
    </div>
  )
}

function barra(x, y, w, h, dir) {
  // barra con la punta redondeada (4 px) y la base recta, pegada al eje
  const r = Math.min(4, h, w / 2)
  if (dir < 0) return `M${x},${y} V${y - h + r} Q${x},${y - h} ${x + r},${y - h} H${x + w - r} Q${x + w},${y - h} ${x + w},${y - h + r} V${y} Z`
  return `M${x},${y} V${y + h - r} Q${x},${y + h} ${x + r},${y + h} H${x + w - r} Q${x + w},${y + h} ${x + w},${y + h - r} V${y} Z`
}

// ── red de pases ────────────────────────────────────────────────────────────
export function RedPases({ red, modelo, equipo, onJugador }) {
  const [hover, setHover] = useState(null)
  const color = modelo.colores[equipo]
  const pos = Object.fromEntries(red.nodos.map((n) => [n.raiz, n]))
  const maxN = Math.max(1, ...red.aristas.map((a) => a.n))
  const maxT = Math.max(1, ...red.nodos.map((n) => n.toques))
  if (!red.nodos.length) return <p className="dim">Sin datos de este equipo.</p>
  return (
    <div className="grafico">
      <Cancha largo={modelo.largo} ancho={modelo.ancho} titulo={`Red de pases de ${modelo.nombresEquipo[equipo]}`}>
        {red.aristas.map((a) => {
          const p = pos[a.a]
          const q = pos[a.b]
          const activa = hover && (hover === a.a || hover === a.b)
          return (
            <line
              key={`${a.a}-${a.b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={color} strokeLinecap="round"
              strokeWidth={0.08 + 0.42 * (a.n / maxN)} opacity={hover ? (activa ? 0.95 : 0.12) : 0.25 + 0.6 * (a.n / maxN)}
            >
              <title>{`${p.etiqueta} ↔ ${q.etiqueta}: ${a.n} pases`}</title>
            </line>
          )
        })}
        {red.aristas.filter((a) => hover && (a.a === hover || a.b === hover)).map((a) => {
          const p = pos[a.a]
          const q = pos[a.b]
          return (
            <text key={`t${a.a}-${a.b}`} x={(p.x + q.x) / 2} y={(p.y + q.y) / 2 - 0.3} fontSize="0.9" fill="#efefef" textAnchor="middle" fontWeight="700"
              stroke="#000" strokeWidth="0.25" paintOrder="stroke">{a.n}</text>
          )
        })}
        {red.nodos.map((n) => {
          const r = 0.55 + 0.75 * Math.sqrt(n.toques / maxT)
          return (
            <g key={n.raiz} transform={`translate(${n.x},${n.y})`} style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHover(n.raiz)} onMouseLeave={() => setHover(null)} onClick={() => onJugador?.(n.raiz)}>
              <title>{`${n.etiqueta}: ${n.toques} toques`}</title>
              <circle r={r + 0.6} fill="transparent" />
              <circle r={r} fill={color} stroke="var(--cancha)" strokeWidth="0.2" />
              {n.rol === 'arquero' && <circle r={r + 0.3} fill="none" stroke="#fff" strokeWidth="0.12" />}
              <text y={r + 1.05} fontSize="0.85" fill="#efefef" textAnchor="middle" fontWeight="600" stroke="#000" strokeWidth="0.22" paintOrder="stroke">
                {recortar(n.etiqueta)}
              </text>
            </g>
          )
        })}
      </Cancha>
      <p className="dim chico" style={{ margin: '8px 0 0' }}>
        Cada círculo está en la posición media del jugador; más grande = más toques. Las líneas más gruesas son más pases entre esos dos.
      </p>
    </div>
  )
}

const recortar = (s, n = 12) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

// ── zonas de intensidad de un jugador ──────────────────────────────────────
export function Zonas({ zonas, color }) {
  const total = ZONAS.reduce((s, z) => s + (zonas[z.clave] || 0), 0)
  const [hover, setHover] = useState(null)
  return (
    <div>
      <div style={{ display: 'flex', gap: 2, height: 22, borderRadius: 6, overflow: 'hidden' }} role="img"
        aria-label={ZONAS.map((z) => `${z.nombre} ${Math.round(zonas[z.clave] || 0)} m`).join(', ')}>
        {ZONAS.map((z, i) => {
          const v = zonas[z.clave] || 0
          if (!total || v <= 0) return null
          return (
            <div key={z.clave} title={`${z.nombre} (${z.rango}): ${Math.round(v)} m`}
              onMouseEnter={() => setHover(z.clave)} onMouseLeave={() => setHover(null)}
              style={{ flex: v, background: color, opacity: 0.25 + 0.75 * (i / (ZONAS.length - 1)), outline: hover === z.clave ? '2px solid #fff' : 'none', outlineOffset: -2 }} />
          )
        })}
      </div>
      <table className="tabla" style={{ marginTop: 10 }}>
        <thead><tr><th>Zona</th><th>km/h</th><th>Metros</th><th>%</th></tr></thead>
        <tbody>
          {ZONAS.map((z, i) => (
            <tr key={z.clave} style={{ cursor: 'default', background: hover === z.clave ? 'var(--hover)' : undefined }}>
              <td><i className="punto" style={{ background: color, opacity: 0.25 + 0.75 * (i / (ZONAS.length - 1)), marginRight: 8 }} />{z.nombre}</td>
              <td className="dim">{z.rango}</td>
              <td>{fmt(zonas[z.clave])}</td>
              <td>{total ? fmt((100 * (zonas[z.clave] || 0)) / total) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ── eventos ─────────────────────────────────────────────────────────────────
export function textoEvento(e, modelo) {
  const n = (id) => modelo.persona(id)?.etiqueta || `#${id}`
  if (e.tipo === 'pase') return `Pase de ${n(e.de)} a ${n(e.a)}${e.largo_m >= 1 ? ` · ${fmt(e.largo_m)} m` : ''}`
  if (e.tipo === 'recuperacion') return `${n(e.a)} recupera (pierde ${n(e.de)})`
  if (e.tipo === 'remate') {
    const q = e.estado === 'gol' ? 'Gol' : e.estado === 'sin revisar' && e.gol_probable ? 'Probable gol'
      : e.estado === 'al_arco' || (e.estado === 'sin revisar' && e.al_arco) ? 'Remate al arco' : 'Remate'
    return `${q}${e.quien != null ? ` de ${n(e.quien)}` : ' (falta quién)'} · ${e.vel_kmh ? `${e.vel_kmh} km/h ` : ''}desde ${fmt(e.distancia_m)} m`
  }
  if (e.tipo === 'saque') {
    const que = SAQUES[e.despues_de] || 'Saque'
    return `${que}${e.quien != null ? ` · saca ${n(e.quien)}` : ''} · parado ${fmt(e.t - e.parado_desde)} s`
  }
  return e.tipo
}

const SAQUES = {
  inicio: 'Saque inicial', segundo_tiempo: 'Saque del segundo tiempo', gol: 'Saque del medio después de un gol',
  lateral: 'Lateral', corner: 'Corner', arco: 'Saque de arco',
}

const NOMBRE_TIPO = { pase: 'Pases', recuperacion: 'Recuperaciones', remate: 'Remates', saque: 'Saques' }

export function ListaEventos({ modelo, eventos, actual, onIr, alto = 420 }) {
  const [tipo, setTipo] = useState('todos')
  const [equipo, setEquipo] = useState('ambos')
  const lista = useMemo(
    () => eventos.filter((e) => (tipo === 'todos' || e.tipo === tipo) && (equipo === 'ambos' || e.equipo === equipo)),
    [eventos, tipo, equipo],
  )
  return (
    <div>
      <div className="filtros" role="group" aria-label="Filtrar eventos">
        {['todos', 'remate', 'pase', 'recuperacion', 'saque'].map((t) => (
          <button key={t} className="btn chico" aria-pressed={tipo === t} onClick={() => setTipo(t)}>
            {t === 'todos' ? 'Todos' : NOMBRE_TIPO[t]}
          </button>
        ))}
        <span style={{ width: 8 }} />
        {['ambos', 'A', 'B'].map((q) => (
          <button key={q} className="btn chico" aria-pressed={equipo === q} onClick={() => setEquipo(q)}>
            {q !== 'ambos' && <i className="punto" style={{ background: modelo.colores[q] }} />}
            {q === 'ambos' ? 'Ambos' : modelo.nombresEquipo[q]}
          </button>
        ))}
      </div>
      <ul className="eventos" style={{ maxHeight: alto, overflowY: 'auto' }}>
        {lista.length === 0 && <li className="dim" style={{ padding: 12 }}>No hay eventos con ese filtro.</li>}
        {lista.map((e) => (
          <li key={e.id_evento}>
            <button className={`evento ${actual === e.id_evento ? 'actual' : ''}`} onClick={() => onIr(e)}>
              <span className="t">{formatoTiempo(e.t)}</span>
              <i className="punto" style={{ background: modelo.colores[e.equipo] }} aria-label={modelo.nombresEquipo[e.equipo]} />
              <span className="que">{textoEvento(e, modelo)}</span>
              <Estado e={e} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Estado({ e }) {
  if (e.estado === 'gol') return <span className="chip ok">✓ Gol</span>
  if (e.estado === 'sin revisar' && e.gol_probable) return <span className="chip aviso">¿Gol?</span>
  if (e.estado === 'confirmado' || e.estado === 'al_arco' || e.estado === 'remate') return <span className="chip ok">✓ Revisado</span>
  if (e.confianza === 'baja') return <span className="chip aviso">Dudoso</span>
  return null
}

export { fmt }
