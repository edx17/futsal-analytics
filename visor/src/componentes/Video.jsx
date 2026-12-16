import { useEffect, useRef, useState } from 'react'

// El video puede ser un archivo de la compu (no se sube a ningún lado) o el link de
// YouTube del partido. Las dos opciones se manejan con el mismo "adaptador":
//   tiempo() · ir(seg) · play() · pausa() · velocidad(r) · enPausa()
// `inicio` es el segundo del video en el que arranca el análisis (t = 0 del partido).

export function idYoutube(url) {
  if (!url) return null
  try {
    const u = new URL(url.trim())
    if (u.hostname.endsWith('youtu.be')) return u.pathname.slice(1).split('/')[0] || null
    if (u.hostname.includes('youtube.com')) {
      if (u.searchParams.get('v')) return u.searchParams.get('v')
      const m = u.pathname.match(/\/(live|shorts|embed)\/([\w-]{6,})/)
      if (m) return m[2]
    }
  } catch {
    // no es una URL
  }
  return /^[\w-]{11}$/.test(url.trim()) ? url.trim() : null
}

let promesaYT = null
function cargarApiYoutube() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (!promesaYT) {
    promesaYT = new Promise((ok, mal) => {
      const previo = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        previo?.()
        ok(window.YT)
      }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      s.onerror = () => {
        promesaYT = null
        mal(new Error('No se pudo cargar YouTube'))
      }
      document.head.appendChild(s)
    })
  }
  return promesaYT
}

export function Video({ fuente, onAdaptador, onError }) {
  const ref = useRef(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (fuente?.tipo !== 'archivo' || !ref.current) return
    const v = ref.current
    onAdaptador({
      tiempo: () => v.currentTime,
      ir: (s) => { v.currentTime = Math.max(0, s) },
      play: () => v.play().catch(() => {}),
      pausa: () => v.pause(),
      velocidad: (r) => { v.playbackRate = r },
      enPausa: () => v.paused,
    })
    return () => onAdaptador(null)
  }, [fuente, onAdaptador])

  useEffect(() => {
    if (fuente?.tipo !== 'youtube' || !ref.current) return
    let player = null
    let vivo = true
    const div = document.createElement('div')
    ref.current.replaceChildren(div)
    cargarApiYoutube()
      .then((YT) => {
        if (!vivo) return
        player = new YT.Player(div, {
          videoId: fuente.ytId,
          playerVars: { rel: 0, modestbranding: 1, playsinline: 1, controls: 1, start: Math.floor(fuente.inicio || 0) },
          events: {
            onReady: () => vivo && onAdaptador({
              tiempo: () => player.getCurrentTime?.() ?? 0,
              ir: (s) => player.seekTo(Math.max(0, s), true),
              play: () => player.playVideo(),
              pausa: () => player.pauseVideo(),
              velocidad: (r) => player.setPlaybackRate(r),
              enPausa: () => player.getPlayerState?.() !== 1,
            }),
            onError: () => {
              setError('YouTube no deja reproducir este video acá (puede ser privado o con la inserción desactivada).')
              onError?.()
            },
          },
        })
      })
      .catch(() => setError('No se pudo cargar YouTube. Revisá la conexión.'))
    return () => {
      vivo = false
      onAdaptador(null)
      try { player?.destroy() } catch { /* ya no está */ }
    }
  }, [fuente, onAdaptador, onError])

  if (!fuente) return null
  return (
    <div className="video-caja">
      {fuente.tipo === 'archivo' ? (
        <video ref={ref} src={fuente.url} playsInline preload="auto" controls={false} />
      ) : (
        <div ref={ref} />
      )}
      {error && <div className="aviso-caja" style={{ position: 'absolute', inset: 'auto 12px 12px 12px' }}>{error}</div>}
    </div>
  )
}

// ── recortes de jugadores (sólo con archivo local) ──────────────────────────
// Un único <video> oculto va saltando a cada momento pedido y recorta la caja del
// jugador. Se hace de a uno (en fila) y se guarda en memoria.
const cache = new Map()
let cola = Promise.resolve()
let oculto = null

export function pedirRecorte(fuente, tamVideo, t, caja) {
  if (fuente?.tipo !== 'archivo' || !caja) return Promise.resolve(null)
  const clave = `${fuente.url}|${t}|${caja.join(',')}`
  if (cache.has(clave)) return cache.get(clave)
  const p = (cola = cola.then(
    () =>
      new Promise((ok) => {
        if (!oculto || oculto.src !== fuente.url) {
          oculto = document.createElement('video')
          oculto.muted = true
          oculto.preload = 'auto'
          oculto.src = fuente.url
        }
        const v = oculto
        const listo = () => {
          v.removeEventListener('seeked', listo)
          try {
            const sx = v.videoWidth / (tamVideo?.[0] || v.videoWidth)
            const sy = v.videoHeight / (tamVideo?.[1] || v.videoHeight)
            const [x1, y1, x2, y2] = caja
            const w = (x2 - x1) * sx
            const h = (y2 - y1) * sy
            const pad = 0.15
            const cw = 120
            const ch = 200
            const c = document.createElement('canvas')
            c.width = cw
            c.height = ch
            const ctx = c.getContext('2d')
            ctx.fillStyle = '#0a0a0a'
            ctx.fillRect(0, 0, cw, ch)
            // encuadre 3:5 centrado en la caja, con un poco de aire
            const altoF = h * (1 + 2 * pad)
            const anchoF = (altoF * cw) / ch
            const cx = (x1 * sx + x2 * sx) / 2
            const cy = (y1 * sy + y2 * sy) / 2
            ctx.drawImage(v, cx - anchoF / 2, cy - altoF / 2, anchoF, altoF, 0, 0, cw, ch)
            ok(c.toDataURL('image/jpeg', 0.82))
          } catch {
            ok(null)
          }
        }
        const ir = () => {
          v.addEventListener('seeked', listo)
          v.currentTime = Math.max(0, (fuente.inicio || 0) + t)
        }
        if (v.readyState >= 1) ir()
        else v.addEventListener('loadedmetadata', ir, { once: true })
        setTimeout(() => ok(null), 8000)
      }),
  ))
  cache.set(clave, p)
  return p
}

// La foto viene adentro de partido.json (el analizador la saca del video) o, si es un
// partido.json viejo, se recorta acá del archivo de video.
export function Recorte({ fuente, tamVideo, muestra, onClick, className = '', titulo = 'Ver este momento' }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    if (muestra.foto) return
    let vivo = true
    pedirRecorte(fuente, tamVideo, muestra.t, muestra.caja).then((s) => vivo && setSrc(s))
    return () => { vivo = false }
  }, [fuente, tamVideo, muestra])
  const img = muestra.foto || src
  return (
    <button className={`recorte ${className}`} onClick={onClick} title={titulo} type="button">
      {img ? <img src={img} alt="" /> : <span>{fuente?.tipo === 'archivo' ? '…' : 'sin video'}</span>}
    </button>
  )
}
