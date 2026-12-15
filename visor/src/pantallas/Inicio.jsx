import { useState } from 'react'

export default function Inicio({ onAbrir, ejemplo: urlEjemplo }) {
  const [encima, setEncima] = useState(false)
  const [error, setError] = useState(null)
  const [cargando, setCargando] = useState(false)

  const leer = async (archivo) => {
    setError(null)
    setCargando(true)
    try {
      onAbrir(JSON.parse(await archivo.text()))
    } catch (e) {
      setError(e instanceof SyntaxError ? 'El archivo no es un JSON válido.' : e.message)
    } finally {
      setCargando(false)
    }
  }

  const ejemplo = async () => {
    setError(null)
    setCargando(true)
    try {
      const r = await fetch(urlEjemplo)
      if (!r.ok) throw new Error('No se encontró el partido de ejemplo.')
      onAbrir(await r.json())
    } catch (e) {
      setError(e.message)
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="contenido" role="main">
      <div className="inicio">
        <div className="fila" style={{ gap: 12 }}>
          <div className="marca-logo" aria-hidden="true">V</div>
          <span className="dim">Visor de futsal</span>
        </div>
        <h1>El partido, <em>medido</em>.<br />Listo para revisar en 5 minutos.</h1>
        <p className="dim" style={{ margin: 0, fontSize: '1.05rem' }}>
          Abrí el <b style={{ color: 'var(--text)' }}>partido.json</b> que deja el analizador en su carpeta de resultados.
          Todo queda en esta compu: no se sube nada.
        </p>
        <label
          className={`soltar ${encima ? 'encima' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setEncima(true) }}
          onDragLeave={() => setEncima(false)}
          onDrop={(e) => { e.preventDefault(); setEncima(false); e.dataTransfer.files[0] && leer(e.dataTransfer.files[0]) }}
        >
          <svg width="40" height="40" viewBox="0 0 24 24" fill="var(--accent)" aria-hidden="true"><path d="M19 13v6H5v-6H3v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6zm-6-.4 2.6-2.6L17 11.4 12 16.4 7 11.4 8.4 10l2.6 2.6V3h2z" /></svg>
          <b style={{ fontSize: '1.1rem' }}>Arrastrá el partido.json acá</b>
          <span className="dim">o</span>
          <span className="btn primario">{cargando ? 'Abriendo…' : 'Elegir archivo'}</span>
          <input type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files[0] && leer(e.target.files[0])} />
        </label>
        {error && <div className="aviso-caja" role="alert">{error}</div>}
        <div className="fila" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={ejemplo} disabled={cargando}>Ver un partido de ejemplo</button>
          <span className="dim chico">(simulado, para probar el Visor)</span>
        </div>
        <div className="pasos">
          <div><b>1 · Partido</b>Posesión, pases, remates, mapas de calor y la red de pases de cada equipo.</div>
          <div><b>2 · Repetición</b>El video y la cancha 2D juntos. Tocá un evento y salta a ese momento.</div>
          <div><b>3 · Revisión</b>Quién es cada número y qué remates fueron de verdad. Así los datos se vuelven confiables.</div>
        </div>
      </div>
    </div>
  )
}
