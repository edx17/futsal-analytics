import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { crearModelo, pendientes, revisionVacia, validar } from './datos/partido.js'
import * as R from './datos/revision.js'
import { idYoutube } from './componentes/Video.jsx'
import { ir, leerRuta } from './navegacion.js'
import Inicio from './pantallas/Inicio.jsx'
import Panel from './pantallas/Panel.jsx'
import Repeticion from './pantallas/Repeticion.jsx'
import Revision from './pantallas/Revision.jsx'
import Jugador from './pantallas/Jugador.jsx'

const PESTANAS = [
  { id: 'panel', nombre: 'Partido', icono: 'M3 13h4v8H3zM10 3h4v18h-4zM17 9h4v12h-4z' },
  { id: 'repeticion', nombre: 'Repetición', icono: 'M8 5v14l11-7z' },
  { id: 'revision', nombre: 'Revisión', icono: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z' },
]

export default function App({ ejemplo = './ejemplo/partido.json' }) {
  const [datos, setDatos] = useState(null)
  const [rev, setRev] = useState(null)
  const [fuente, setFuente] = useState(null) // video
  const [ruta, setRuta] = useState(leerRuta)
  const [aviso, setAviso] = useState(null)
  const [dialogoVideo, setDialogoVideo] = useState(false)

  useEffect(() => {
    const f = () => {
      const nueva = leerRuta()
      // otra pantalla (u otro jugador): arrancar arriba, como en cualquier app
      setRuta((vieja) => {
        if (vieja.pantalla !== nueva.pantalla || vieja.param !== nueva.param) window.scrollTo(0, 0)
        return nueva
      })
    }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])

  const temporizador = useRef(null)
  const mostrar = useCallback((texto) => {
    setAviso(texto)
    clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => setAviso(null), 2800)
  }, [])

  const abrir = useCallback((d) => {
    const ok = validar(d)
    setDatos(ok)
    const previa = R.cargar(ok.meta)
    const vacia = JSON.stringify(previa) === JSON.stringify(revisionVacia())
    const heredada = vacia ? R.anterior(ok.meta) : null
    const plantel = vacia && !heredada ? R.plantelAnterior(ok.meta) : null
    setRev(heredada || plantel || previa)
    if (heredada) {
      R.guardar(ok.meta, heredada)
      mostrar('Traje la revisión que ya tenías de este partido.')
    } else if (plantel) {
      R.guardar(ok.meta, plantel)
      mostrar('Este análisis tiene otros seguimientos: traje el plantel y los equipos, los nombres hay que ponerlos de nuevo.')
    }
    setFuente(null)
    // si el análisis se hizo desde un link de YouTube, se ofrece directo
    const yt = idYoutube(ok.meta?.video_fuente)
    if (yt) setFuente({ tipo: 'youtube', ytId: yt, inicio: ok.meta.desde || 0, nombre: 'YouTube' })
    if (!window.location.hash || window.location.hash === '#/' || window.location.hash === '#') ir('panel')
  }, [mostrar])

  const cambiarRev = useCallback(
    (f) => {
      setRev((r) => {
        const nueva = typeof f === 'function' ? f(r) : f
        if (!R.guardar(datos.meta, nueva)) mostrar('No se pudo guardar en este navegador: descargá la revisión.')
        return nueva
      })
    },
    [datos, mostrar],
  )

  const modelo = useMemo(() => (datos && rev ? crearModelo(datos, rev) : null), [datos, rev])
  const pend = useMemo(() => (modelo ? pendientes(modelo) : null), [modelo])

  if (!modelo) return <Inicio onAbrir={abrir} ejemplo={ejemplo} />

  const { pantalla, param, q } = ruta
  const meta = modelo.meta
  const comun = { modelo, rev, cambiarRev, fuente, mostrar, pedirVideo: () => setDialogoVideo(true) }

  return (
    <div className="app">
      <header className="barra">
        <div className="marca">
          <div className="marca-logo" aria-hidden="true">V</div>
          <div className="marca-texto">
            <b title={meta.titulo}>{meta.titulo || 'Partido'}</b>
            <span>Visor de futsal{meta.simulado ? ' · datos simulados' : ''}</span>
          </div>
        </div>
        <nav className="pestanas" aria-label="Secciones">
          {PESTANAS.map((p) => (
            <a key={p.id} className="pestana" href={`#/${p.id}`} aria-current={pantalla === p.id || (p.id === 'panel' && pantalla === 'jugador') ? 'page' : undefined}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={p.icono} /></svg>
              {p.nombre}
              {p.id === 'revision' && pend.total > 0 && <span className="globo" aria-label={`${pend.total} pendientes`}>{pend.total}</span>}
            </a>
          ))}
        </nav>
        <div className="barra-der">
          <button className="btn chico" onClick={() => setDialogoVideo(true)} title="Elegir el video del partido">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11z" /></svg>
            <span className="solo-escritorio">{fuente ? (fuente.tipo === 'youtube' ? 'YouTube' : 'Video local') : 'Elegir video'}</span>
          </button>
          <Menu
            onCambiar={() => { setDatos(null); setRev(null); setFuente(null) }}
            onDescargar={() => R.descargar(meta, rev)}
            onImportar={async (archivo) => {
              try {
                cambiarRev(R.leerArchivo(await archivo.text(), meta))
                mostrar('Revisión cargada.')
              } catch (e) {
                mostrar(e.message)
              }
            }}
          />
        </div>
      </header>
      <div className="contenido" role="main">
        {pantalla === 'repeticion' && <Repeticion {...comun} tInicial={q.t != null ? Number(q.t) : null} volver={q.volver} />}
        {pantalla === 'revision' && <Revision {...comun} pend={pend} seccion={param} />}
        {pantalla === 'jugador' && <Jugador {...comun} raiz={param} />}
        {!['repeticion', 'revision', 'jugador'].includes(pantalla) && <Panel {...comun} pend={pend} />}
      </div>
      <DialogoVideo abierto={dialogoVideo} cerrar={() => setDialogoVideo(false)} meta={meta} fuente={fuente} setFuente={setFuente} />
      {aviso && <div className="toast" role="status">{aviso}</div>}
    </div>
  )
}

function Menu({ onCambiar, onDescargar, onImportar }) {
  const [abierto, setAbierto] = useState(false)
  const input = useRef(null)
  useEffect(() => {
    if (!abierto) return
    const cerrar = (e) => !e.target.closest?.('.menu') && setAbierto(false)
    document.addEventListener('pointerdown', cerrar)
    return () => document.removeEventListener('pointerdown', cerrar)
  }, [abierto])
  return (
    <div className="menu" style={{ position: 'relative' }}>
      <button className="btn icono chico" aria-label="Más opciones" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" /></svg>
      </button>
      {abierto && (
        <div role="menu" className="tarjeta" style={{ position: 'absolute', right: 0, top: 44, padding: 6, minWidth: 230, boxShadow: 'var(--sombra)', display: 'grid', zIndex: 40 }}>
          <button role="menuitem" className="btn fantasma" style={{ justifyContent: 'flex-start' }} onClick={() => { setAbierto(false); onDescargar() }}>Descargar la revisión</button>
          <button role="menuitem" className="btn fantasma" style={{ justifyContent: 'flex-start' }} onClick={() => input.current.click()}>Cargar una revisión…</button>
          <button role="menuitem" className="btn fantasma" style={{ justifyContent: 'flex-start' }} onClick={() => { setAbierto(false); onCambiar() }}>Abrir otro partido</button>
          <input ref={input} type="file" accept=".json,application/json" hidden onChange={(e) => { setAbierto(false); e.target.files[0] && onImportar(e.target.files[0]); e.target.value = '' }} />
        </div>
      )}
    </div>
  )
}

function DialogoVideo({ abierto, cerrar, meta, fuente, setFuente }) {
  const ref = useRef(null)
  const [link, setLink] = useState(meta.video_fuente && idYoutube(meta.video_fuente) ? meta.video_fuente : '')
  useEffect(() => {
    const d = ref.current
    if (abierto && !d.open) d.showModal()
    if (!abierto && d.open) d.close()
  }, [abierto])
  // un archivo bajado por el analizador (tramo.mp4) ya empieza en el segundo analizado
  const inicioArchivo = meta.video_descargado ? 0 : meta.desde || 0
  return (
    <dialog ref={ref} className="dialogo" onClose={cerrar} aria-labelledby="titulo-video">
      <h2 id="titulo-video">El video del partido</h2>
      <p className="dim" style={{ margin: 0 }}>Con el video al lado de la cancha 2D se revisa mucho más rápido. No se sube a ningún lado.</p>
      <div className="opciones-video">
        <label className="opcion">
          <span style={{ flex: 1 }}>
            <b>Un archivo de esta compu</b>
            <br /><span className="dim chico">{meta.video_descargado ? 'El tramo.mp4 que bajó el analizador, o el partido entero.' : 'El mismo archivo que se analizó.'} Permite ver los recortes de cada jugador.</span>
          </span>
          <span className="btn">Elegir…</span>
          <input type="file" accept="video/*" hidden onChange={(e) => {
            const f = e.target.files[0]
            if (!f) return
            if (fuente?.tipo === 'archivo') URL.revokeObjectURL(fuente.url)
            const esTramo = /tramo/i.test(f.name)
            setFuente({ tipo: 'archivo', url: URL.createObjectURL(f), nombre: f.name, inicio: esTramo ? 0 : inicioArchivo })
            cerrar()
          }} />
        </label>
        <div className="opcion" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <b>Un link de YouTube</b>
          <div className="fila">
            <input className="campo" style={{ flex: 1, minWidth: 200 }} placeholder="https://youtu.be/…" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Link de YouTube" />
            <button className="btn primario" disabled={!idYoutube(link)} onClick={() => {
              setFuente({ tipo: 'youtube', ytId: idYoutube(link), inicio: Number(meta.desde || 0), nombre: 'YouTube' })
              cerrar()
            }}>Usar</button>
          </div>
        </div>
      </div>
      {fuente && (
        <div className="fila" style={{ marginBottom: 14 }}>
          <label htmlFor="inicio" className="dim chico" style={{ flex: 1 }}>
            Sincronización: el análisis arranca en el segundo… del video (si la cancha 2D va adelantada o atrasada, ajustalo acá)
          </label>
          <input id="inicio" key={`${fuente.url || fuente.ytId}|${fuente.inicio}`} className="campo num" type="number" step="0.5"
            style={{ width: 110 }} defaultValue={fuente.inicio}
            onBlur={(e) => setFuente({ ...fuente, inicio: Number(e.target.value) || 0 })} />
        </div>
      )}
      <div className="fila" style={{ justifyContent: 'flex-end' }}>
        {fuente && <button className="btn fantasma" onClick={() => { setFuente(null); cerrar() }}>Quitar el video</button>}
        <button className="btn" onClick={cerrar}>Listo</button>
      </div>
    </dialog>
  )
}
