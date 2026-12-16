import { useEffect, useRef, useState } from 'react'
import { fmt } from './Graficos.jsx'

// Los cuadros de una jugada (los saca el analizador del video, con los jugadores
// marcados) pasados en loop, más lento que la realidad. Se puede congelar en el
// momento clave o ir cuadro por cuadro. Sólo se mueve mientras está a la vista.
const CAMARA_LENTA = 2
const sinMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function Clip({ clip, t, leyenda }) {
  const n = clip.cuadros.length
  const [i, setI] = useState(clip.clave)
  const [andando, setAndando] = useState(() => !sinMovimiento())
  const [visible, setVisible] = useState(() => !('IntersectionObserver' in window))
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return undefined
    const io = new IntersectionObserver(([x]) => setVisible(x.isIntersecting), { rootMargin: '100px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!andando || !visible) return undefined
    const sig = (i + 1) % n
    // el tiempo real entre cuadros, en cámara lenta; una pausa en el momento clave y al final
    const dt = sig === 0 ? 0.25 : clip.t[sig] - clip.t[i]
    const pausa = i === clip.clave ? 700 : i === n - 1 ? 600 : 0
    const id = setTimeout(() => setI(sig), Math.max(180, dt * 1000 * CAMARA_LENTA) + pausa)
    return () => clearTimeout(id)
  }, [andando, visible, i, n, clip])

  const congelar = () => {
    setAndando(false)
    setI(clip.clave)
  }
  const rel = clip.t[i] - t
  return (
    <div className="clip" ref={ref}>
      <div className="clip-imagen">
        {clip.cuadros.map((src, k) => (
          <img key={k} src={src} alt={k === clip.clave ? 'El momento de la jugada' : ''} style={{ opacity: k === i ? 1 : 0 }} />
        ))}
        <span className={`clip-marca num ${i === clip.clave ? 'clave' : ''}`}>
          {i === clip.clave ? 'Momento clave' : `${rel > 0 ? '+' : '−'}${fmt(Math.abs(rel), 1)} s`}
        </span>
      </div>
      <div className="fila clip-controles">
        <button type="button" className="btn chico fantasma" onClick={() => (andando ? congelar() : setAndando(true))}
          aria-label={andando ? 'Congelar en el momento clave' : 'Pasar en loop'}>
          {andando ? '❚❚ Congelar' : '▶ Loop'}
        </button>
        <div className="clip-puntos" role="group" aria-label="Cuadro por cuadro">
          {clip.cuadros.map((_, k) => (
            <button key={k} type="button" aria-pressed={k === i} className={k === clip.clave ? 'clave' : ''}
              aria-label={k === clip.clave ? 'Momento clave' : `Cuadro ${k + 1}`}
              onClick={() => { setAndando(false); setI(k) }} />
          ))}
        </div>
      </div>
      {leyenda && <span className="chico dim">{leyenda}</span>}
    </div>
  )
}
