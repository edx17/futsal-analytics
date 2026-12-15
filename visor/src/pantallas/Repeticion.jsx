import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ir } from '../navegacion.js'
import { buscarCuadro, formatoTiempo } from '../datos/partido.js'
import Cancha from '../componentes/Cancha.jsx'
import { ListaEventos, textoEvento } from '../componentes/Graficos.jsx'
import { Video } from '../componentes/Video.jsx'

const VELOCIDADES = [0.25, 0.5, 1, 2, 4]

export default function Repeticion({ modelo, fuente, pedirVideo, tInicial, volver }) {
  const [t, setT] = useState(() => (tInicial != null ? tInicial : modelo.t0))
  const [reproduciendo, setReproduciendo] = useState(false)
  const [velocidad, setVelocidad] = useState(1)
  const [estelas, setEstelas] = useState(true)
  const [nombres, setNombres] = useState(true)
  const [elegido, setElegido] = useState(null)
  const adaptador = useRef(null)
  const estado = useRef({ t, reproduciendo, velocidad })
  useEffect(() => {
    estado.current = { t, reproduciendo, velocidad }
  }, [t, reproduciendo, velocidad])
  const inicio = fuente?.inicio || 0

  // si llega un tiempo nuevo por la dirección (#/repeticion?t=…), saltar ahí
  useEffect(() => {
    if (tInicial == null) return
    setT(tInicial)
    adaptador.current?.ir(tInicial + inicio)
  }, [tInicial, inicio])

  const conAdaptador = useCallback((a) => {
    adaptador.current = a
    if (a) {
      a.ir(estado.current.t + inicio)
      a.velocidad(estado.current.velocidad)
    }
  }, [inicio])

  // el reloj: manda el video si hay; si no, uno propio
  useEffect(() => {
    let id
    let antes = performance.now()
    const paso = (ahora) => {
      const dt = (ahora - antes) / 1000
      antes = ahora
      const a = adaptador.current
      if (a) {
        const tv = a.tiempo() - inicio
        if (Math.abs(tv - estado.current.t) > 0.01) setT(tv)
        const pausa = a.enPausa()
        if (pausa === estado.current.reproduciendo) setReproduciendo(!pausa)
      } else if (estado.current.reproduciendo) {
        const nt = estado.current.t + dt * estado.current.velocidad
        if (nt >= modelo.t1) {
          setT(modelo.t1)
          setReproduciendo(false)
        } else setT(nt)
      }
      id = requestAnimationFrame(paso)
    }
    id = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(id)
  }, [inicio, modelo.t1])

  const saltar = useCallback((nt) => {
    nt = Math.min(modelo.t1, Math.max(modelo.t0 - inicio, nt))
    setT(nt)
    adaptador.current?.ir(nt + inicio)
  }, [modelo, inicio])

  const alternar = useCallback(() => {
    const a = adaptador.current
    if (a) {
      if (a.enPausa()) a.play()
      else a.pausa()
    } else {
      if (!estado.current.reproduciendo && estado.current.t >= modelo.t1 - 0.05) setT(modelo.t0)
      setReproduciendo((r) => !r)
    }
  }, [modelo])

  const cambiarVelocidad = (v) => {
    setVelocidad(v)
    adaptador.current?.velocidad(v)
  }

  useEffect(() => {
    const tecla = (e) => {
      if (e.target.closest('input, textarea, select, [contenteditable]')) return
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); alternar() }
      else if (e.key === 'ArrowRight') saltar(estado.current.t + (e.shiftKey ? 1 : 5))
      else if (e.key === 'ArrowLeft') saltar(estado.current.t - (e.shiftKey ? 1 : 5))
      else if (e.key === '.') saltar(estado.current.t + modelo.dtCuadro)
      else if (e.key === ',') saltar(estado.current.t - modelo.dtCuadro)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [alternar, saltar, modelo])

  const actual = useMemo(() => {
    let mejor = null
    for (const e of modelo.vigentes) {
      if (e.t <= t + 0.3 && e.t >= t - 2.5) mejor = e
    }
    return mejor
  }, [modelo, t])

  const p = elegido ? modelo.persona(elegido) : null

  return (
    <div className="pila">
      <div className="encabezado" style={{ marginBottom: 0 }}>
        <div>
          {volver && (
            <a className="btn fantasma chico" href={`#/${volver}`} style={{ marginLeft: -10, marginBottom: 6 }}>← Volver {volver.startsWith('revision') ? 'a la revisión' : volver.startsWith('jugador') ? 'a la ficha' : 'al partido'}</a>
          )}
          <h1 className="titulo">Repetición</h1>
        </div>
        <div className="fila">
          <button className="btn chico" aria-pressed={estelas} onClick={() => setEstelas(!estelas)}>Estelas</button>
          <button className="btn chico" aria-pressed={nombres} onClick={() => setNombres(!nombres)}>Nombres</button>
        </div>
      </div>

      <div className={`rep ${fuente ? '' : 'sin-video'}`}>
        <div className="pila" style={{ gap: 12 }}>
          {fuente && <Video fuente={fuente} onAdaptador={conAdaptador} />}
          <div className={fuente ? '' : 'tarjeta'} style={fuente ? undefined : { padding: 12 }}>
            <Cancha2D modelo={modelo} t={t} estelas={estelas} nombres={nombres} elegido={elegido} setElegido={setElegido} />
          </div>
          <div className="tarjeta" style={{ padding: 14 }}>
            <LineaTiempo modelo={modelo} t={t} onIr={saltar} />
            <div className="controles">
              <button className="btn icono" onClick={() => saltar(t - 5)} aria-label="Atrás 5 segundos" title="Atrás 5 s (←)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 18V6l-8.5 6zm.5-6 8.5 6V6z" /></svg>
              </button>
              <button className="btn primario icono" onClick={alternar} aria-label={reproduciendo ? 'Pausa' : 'Reproducir'} title="Reproducir / pausa (espacio)" style={{ width: 52 }}>
                {reproduciendo ? (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 19h4V5H6zm8-14v14h4V5z" /></svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                )}
              </button>
              <button className="btn icono" onClick={() => saltar(t + 5)} aria-label="Adelante 5 segundos" title="Adelante 5 s (→)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 18l8.5-6L4 6zm9-12v12l8.5-6z" /></svg>
              </button>
              <span className="reloj">{formatoTiempo(t)} <span className="dim" style={{ fontWeight: 500 }}>/ {formatoTiempo(modelo.t1)}</span></span>
              <span style={{ flex: 1 }} />
              <div className="filtros" style={{ margin: 0 }} role="group" aria-label="Velocidad">
                {VELOCIDADES.map((v) => (
                  <button key={v} className="btn chico" aria-pressed={velocidad === v} onClick={() => cambiarVelocidad(v)}>{v}×</button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="pila" style={{ gap: 12 }}>
          {!fuente && (
            <div className="tarjeta">
              <h3>Sumá el video</h3>
              <p className="sub" style={{ marginBottom: 10 }}>Con el video al lado se ve si la IA acertó. Archivo de la compu o link de YouTube.</p>
              <button className="btn primario" onClick={pedirVideo}>Elegir video</button>
            </div>
          )}
          {p && (
            <div className="tarjeta">
              <div className="cabeza-tarjeta">
                <div className="fila"><i className="punto" style={{ background: modelo.colores[p.equipo] || '#777' }} /><b>{p.etiqueta}</b>{p.rol === 'arquero' && <span className="chip">Arquero</span>}</div>
                <button className="btn fantasma chico" onClick={() => setElegido(null)} aria-label="Quitar selección">✕</button>
              </div>
              {modelo.juega(p) && <button className="btn chico" style={{ marginTop: 10 }} onClick={() => ir('jugador', p.raiz)}>Ver ficha</button>}
            </div>
          )}
          <div className="tarjeta">
            <h3>Jugadas</h3>
            {actual && <p className="sub" style={{ color: 'var(--text)', marginBottom: 10 }}>Ahora: {textoEvento(actual, modelo)}</p>}
            <ListaEventos modelo={modelo} eventos={modelo.vigentes} actual={actual?.id_evento} onIr={(e) => saltar(e.t - 3)} alto={fuente ? 360 : 520} />
          </div>
          <p className="dim chico" style={{ margin: 0 }}>Teclas: espacio = reproducir · ← → = 5 s (con Shift, 1 s) · , . = cuadro a cuadro</p>
        </div>
      </div>
    </div>
  )
}

function Cancha2D({ modelo, t, estelas, nombres, elegido, setElegido }) {
  const { cuadros, colores } = modelo
  const k = buscarCuadro(cuadros, t)
  const a = cuadros[k]
  const b = cuadros[Math.min(cuadros.length - 1, k + 1)]
  const r = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0
  const sig = new Map(b[1].map(([id, x, y]) => [id, [x, y]]))

  // estelas: los últimos 2 s (cortadas donde el jugador no se vio)
  const rastro = useMemo(() => {
    if (!estelas) return null
    const n = Math.round(2 / modelo.dtCuadro)
    const porId = new Map()
    for (let i = Math.max(0, k - n); i <= k; i++) {
      for (const [id, x, y] of cuadros[i][1]) {
        const l = porId.get(id) || []
        const ultimo = l[l.length - 1]
        if (ultimo && i - ultimo[2] > 3) l.length = 0
        l.push([x, y, i])
        porId.set(id, l)
      }
    }
    return porId
  }, [estelas, k, cuadros, modelo.dtCuadro])

  const pelota = a[2] && b[2] ? [a[2][0] + r * (b[2][0] - a[2][0]), a[2][1] + r * (b[2][1] - a[2][1]), a[2][2]] : a[2]
  const rastroPelota = []
  for (let i = Math.max(0, k - Math.round(1 / modelo.dtCuadro)); i <= k; i++) {
    const pp = cuadros[i][2]
    if (!pp) rastroPelota.length = 0
    else rastroPelota.push(pp)
  }

  return (
    <Cancha largo={modelo.largo} ancho={modelo.ancho} titulo="Cancha 2D en este momento" onClick={(e) => e.target.tagName === 'rect' && setElegido(null)}>
      {rastro && [...rastro.entries()].map(([id, l]) => {
        const p = modelo.persona(id)
        if (!p || l.length < 2 || p.rol === 'arbitro') return null
        return (
          <polyline key={`e${id}`} points={l.map(([x, y]) => `${x},${y}`).join(' ')} fill="none"
            stroke={colores[p.equipo] || '#888'} strokeWidth="0.12" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" />
        )
      })}
      {rastroPelota.length > 1 && (
        <polyline points={rastroPelota.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="#facc15" strokeWidth="0.12" opacity="0.8" strokeLinecap="round" />
      )}
      {a[1].map(([id, x0, y0]) => {
        const p = modelo.persona(id)
        if (!p || p.descartado) return null
        const s = sig.get(id)
        const x = s ? x0 + r * (s[0] - x0) : x0
        const y = s ? y0 + r * (s[1] - y0) : y0
        if (p.rol === 'arbitro' || !colores[p.equipo]) {
          return <circle key={id} cx={x} cy={y} r="0.32" fill="#5a5a5a" stroke="#000" strokeWidth="0.08"><title>Árbitro</title></circle>
        }
        const sel = elegido === p.raiz
        return (
          <g key={id} transform={`translate(${x},${y})`} style={{ cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); setElegido(p.raiz) }}>
            <title>{p.etiqueta}</title>
            <circle r="0.95" fill="transparent" />
            {sel && <circle r="0.95" fill="none" stroke="#fff" strokeWidth="0.12" />}
            <circle r="0.55" fill={colores[p.equipo]} stroke={p.rol === 'arquero' ? '#fff' : '#000'} strokeWidth={p.rol === 'arquero' ? 0.16 : 0.1} />
            {nombres && (
              <text y="-0.85" fontSize="0.72" textAnchor="middle" fill="#efefef" fontWeight="600" stroke="#000" strokeWidth="0.2" paintOrder="stroke">
                {p.nombre ? p.nombre.split(' ')[0].slice(0, 10) : `#${p.raiz}`}
              </text>
            )}
          </g>
        )
      })}
      {pelota && (
        <circle cx={pelota[0]} cy={pelota[1]} r="0.3" fill={pelota[2] ? 'none' : '#fff'} stroke={pelota[2] ? '#fff' : '#000'} strokeWidth="0.09">
          <title>{pelota[2] ? 'Pelota (estimada: no se veía)' : 'Pelota'}</title>
        </circle>
      )}
    </Cancha>
  )
}

function LineaTiempo({ modelo, t, onIr }) {
  const ref = useRef(null)
  const dur = Math.max(1, modelo.t1 - modelo.t0)
  const pct = (v) => `${(100 * Math.min(1, Math.max(0, (v - modelo.t0) / dur))).toFixed(3)}%`
  const desde = (ev) => {
    const r = ref.current.getBoundingClientRect()
    return modelo.t0 + Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * dur
  }
  const remates = modelo.vigentes.filter((e) => e.tipo === 'remate')
  return (
    <div
      ref={ref} className="linea-tiempo" role="slider" tabIndex={0} aria-label="Momento del partido"
      aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(t - modelo.t0)} aria-valuetext={formatoTiempo(t)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onIr(desde(e)) }}
      onPointerMove={(e) => e.buttons === 1 && onIr(desde(e))}
    >
      <div className="riel" />
      <div className="hecho" style={{ width: pct(t) }} />
      {remates.map((e) => (
        <span key={e.id_evento} className="marca" title={`${e.estado === 'gol' ? 'Gol' : 'Remate'} · ${formatoTiempo(e.t)}`}
          style={{ left: pct(e.t), top: e.equipo === 'A' ? 4 : 28, height: e.estado === 'gol' ? 14 : 10, background: modelo.colores[e.equipo], width: e.estado === 'gol' ? 5 : 3 }} />
      ))}
      <div className="cabezal" style={{ left: pct(t) }} />
    </div>
  )
}
