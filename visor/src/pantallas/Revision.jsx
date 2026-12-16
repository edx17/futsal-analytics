import { useMemo, useState } from 'react'
import { ir, leerRuta } from '../navegacion.js'
import { candidatosUnion, dorsal, formatoTiempo, MIN_SEGUNDOS_REVISAR, normalizarNombre } from '../datos/partido.js'
import * as R from '../datos/revision.js'
import Cancha from '../componentes/Cancha.jsx'
import { fmt, textoEvento } from '../componentes/Graficos.jsx'
import { Recorte } from '../componentes/Video.jsx'
import Clip from '../componentes/Clip.jsx'

const SECCIONES = [
  { id: 'jugadores', nombre: 'Quién es quién' },
  { id: 'remates', nombre: 'Remates' },
  { id: 'dudosas', nombre: 'Jugadas dudosas' },
  { id: 'equipos', nombre: 'Equipos y plantel' },
]

const ver = (t) => ir('repeticion', null, { t: Math.max(0, t).toFixed(1), volver: `revision/${leerRuta().param || 'jugadores'}` })

export default function Revision({ modelo, rev, cambiarRev, fuente, pedirVideo, pend, seccion = 'jugadores', mostrar }) {
  const [todo, setTodo] = useState(false)
  const s = SECCIONES.some((x) => x.id === seccion) ? seccion : 'jugadores'

  const totales = useMemo(() => {
    const id = modelo.personas.filter((p) => !p.descartado && (p.rol === 'jugador' || p.rol === 'arquero') && p.segundos >= MIN_SEGUNDOS_REVISAR).length
    const rem = modelo.eventos.filter((e) => e.tipo === 'remate').length
    const dud = modelo.eventos.filter((e) => e.tipo !== 'remate' && e.confianza === 'baja').length
    return { jugadores: id, remates: rem, dudosas: dud, total: id + rem + dud }
  }, [modelo])
  const hechos = totales.total - pend.total
  const cuenta = { jugadores: pend.identidades.length, remates: pend.remates.length, dudosas: pend.dudosos.length }
  const conFotos = useMemo(() => Object.values(modelo.datos.muestras || {}).some((l) => l.some((m) => m.foto)), [modelo])
  const conClips = useMemo(() => modelo.eventos.some((e) => e.clip), [modelo])

  return (
    <div className="pila">
      <div className="encabezado">
        <div>
          <h1 className="titulo">Revisión</h1>
          <p className="dim" style={{ margin: '4px 0 0' }}>
            Lo que la IA no puede saber sola. Se guarda en este navegador mientras trabajás.
          </p>
        </div>
        <div style={{ minWidth: 240, flex: '0 1 340px' }}>
          <div className="fila" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <span className="chico dim">Revisado</span>
            <b className="num">{hechos} de {totales.total}</b>
          </div>
          <div className="progreso" role="progressbar" aria-valuemin={0} aria-valuemax={totales.total} aria-valuenow={hechos}>
            <i style={{ width: `${totales.total ? (100 * hechos) / totales.total : 100}%` }} />
          </div>
        </div>
      </div>

      <div className="fila" style={{ justifyContent: 'space-between' }}>
        <nav className="secciones" aria-label="Partes de la revisión">
          {SECCIONES.map((x) => (
            <a key={x.id} href={`#/revision/${x.id}`} className="btn chico" aria-pressed={s === x.id} style={{ textDecoration: 'none' }}>
              {x.nombre}
              {cuenta[x.id] > 0 && <span className="globo">{cuenta[x.id]}</span>}
            </a>
          ))}
        </nav>
        {s !== 'equipos' && (
          <label className="fila chico dim" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={todo} onChange={(e) => setTodo(e.target.checked)} /> Mostrar también lo ya revisado
          </label>
        )}
      </div>

      {((s === 'jugadores' && !conFotos && fuente?.tipo !== 'archivo') || (s !== 'jugadores' && s !== 'equipos' && !conClips)) && (
        <div className="aviso-caja" style={{ alignItems: 'center' }}>
          <span style={{ flex: 1 }}>
            {s === 'jugadores'
              ? 'Este partido.json no trae las fotos de los jugadores. '
              : 'Este partido.json no trae los clips de las jugadas. '}
            En el Analizador, tocá <b>«Actualizar»</b> en este partido y volvé a abrir el partido.json
            {s === 'jugadores' ? <>, o elegí el <b>archivo</b> de video (si analizaste un link, es tramo.mp4).</> : '.'}
          </span>
          {s === 'jugadores' && <button className="btn chico" onClick={pedirVideo}>Elegir video</button>}
        </div>
      )}

      {s === 'jugadores' && <Identidades modelo={modelo} rev={rev} cambiarRev={cambiarRev} fuente={fuente} todo={todo} mostrar={mostrar} />}
      {s === 'remates' && <Remates modelo={modelo} cambiarRev={cambiarRev} todo={todo} />}
      {s === 'dudosas' && <Dudosas modelo={modelo} cambiarRev={cambiarRev} todo={todo} />}
      {s === 'equipos' && <Equipos modelo={modelo} rev={rev} cambiarRev={cambiarRev} />}
    </div>
  )
}

function Vacio({ titulo, texto }) {
  return (
    <div className="tarjeta vacio">
      <b>{titulo}</b>
      {texto}
    </div>
  )
}

const hayFotos = (muestras, fuente) => fuente?.tipo === 'archivo' || muestras.some((m) => m.foto)

// la foto de una persona más cercana a un momento (para comparar en el corte entre dos tramos)
function muestraCerca(modelo, persona, t) {
  let mejor = null
  for (const id of persona.ids) {
    for (const m of modelo.datos.muestras?.[id] || []) {
      if (!mejor || Math.abs(m.t - t) < Math.abs(mejor.t - t)) mejor = m
    }
  }
  return mejor
}

// ── quién es quién ──────────────────────────────────────────────────────────
function Identidades({ modelo, rev, cambiarRev, fuente, todo, mostrar }) {
  const lista = modelo.personas
    .filter((p) => (p.rol === 'jugador' || p.rol === 'arquero') && p.segundos >= MIN_SEGUNDOS_REVISAR && (todo || (!p.nombre && !p.descartado)))
    .sort((a, b) => (a.equipo === b.equipo ? b.segundos - a.segundos : a.equipo.localeCompare(b.equipo)))
  if (!lista.length) {
    return <Vacio titulo="Todos tienen nombre 🎉" texto="Cada seguimiento quedó asignado a un jugador (o descartado)." />
  }
  return (
    <>
      <p className="dim chico" style={{ margin: 0 }}>
        Cada número es un tramo en que la IA siguió a alguien sin perderlo. Ponele nombre, o unilo con otro tramo del mismo
        jugador: {modelo.datos.parecidos
          ? 'las sugerencias van de la más parecida (por su apariencia) y cercana a la menos.'
          : 'la primera sugerencia es la que termina más cerca (en tiempo y lugar) de donde empieza esta.'}
      </p>
      <datalist id="plantel">{rev.plantel.map((n) => <option key={n} value={n} />)}</datalist>
      <div className="tarjetas-rev">
        {lista.map((p) => (
          <Identidad key={`${p.raiz}|${p.nombre}`} p={p} modelo={modelo} cambiarRev={cambiarRev} fuente={fuente} mostrar={mostrar} />
        ))}
      </div>
    </>
  )
}

function Identidad({ p, modelo, cambiarRev, fuente, mostrar }) {
  const [nombre, setNombre] = useState(p.nombre)
  const sugerencias = useMemo(() => candidatosUnion(modelo, p).slice(0, 3), [modelo, p])
  const muestras = useMemo(() => {
    const todas = p.ids.flatMap((id) => modelo.datos.muestras?.[id] || [])
    todas.sort((a, b) => a.t - b.t)
    if (todas.length <= 4) return todas
    return [0, 1, 2, 3].map((i) => todas[Math.round((i * (todas.length - 1)) / 3)])
  }, [modelo, p])
  const hecha = !!p.nombre || p.descartado
  const dor = dorsal(modelo, p)
  const guardar = () => {
    if (nombre.trim() === p.nombre) return
    // si ya eran varios tramos con el mismo nombre, el nombre nuevo va para todos
    cambiarRev((r) => p.raices.reduce((acc, x) => R.ponerNombre(acc, x, nombre), r))
    const otro = nombre.trim() && modelo.personas.find((o) => o.raiz !== p.raiz && o.nombre && normalizarNombre(o.nombre) === normalizarNombre(nombre))
    if (otro) mostrar(`Unido con el otro ${otro.nombre}: se cuentan como un solo jugador.`)
  }
  const ini = p.intervalos[0]?.[0]
  const fin = p.intervalos[p.intervalos.length - 1]?.[1]
  return (
    <article className={`tarjeta rev-card ${hecha ? 'hecha' : ''}`} aria-label={`Seguimiento ${p.etiqueta}`}>
      <div className="cabeza-tarjeta">
        <div className="fila" style={{ gap: 8 }}>
          <i className="punto" style={{ background: modelo.colores[p.equipo] }} aria-label={modelo.nombresEquipo[p.equipo]} />
          <b>{p.etiqueta}</b>
          {p.rol === 'arquero' && <span className="chip">Arquero</span>}
          {dor && <span className="chip" title={`El analizador leyó ${dor.numero} en la camiseta ${dor.votos} veces de ${dor.intentos} intentos (experimental: confirmalo en las fotos)`}>¿Dorsal {dor.numero}?</span>}
          {p.ids.length > 1 && <span className="chip">{p.ids.length} tramos unidos</span>}
          {p.descartado && <span className="chip">Descartado</span>}
          {p.raices.length > 1 && <span className="chip">{p.raices.length} con este nombre</span>}
        </div>
        <span className="dim chico num" title="Tiempo en que se lo ve">{formatoTiempo(p.segundos)} visto · {formatoTiempo(ini)}–{formatoTiempo(fin)}</span>
      </div>
      {p.conflicto && (
        <div className="aviso-caja chico">
          Este nombre está en dos tramos al mismo tiempo: uno de los dos es otra persona. Revisá las fotos y cambiale el nombre al que no es.
        </div>
      )}
      {hayFotos(muestras, fuente) && <div className="recortes">
        {muestras.map((m) => (
          <Recorte key={`${m.t}`} fuente={fuente} tamVideo={modelo.meta.tam_video} muestra={m} onClick={() => ver(m.t - 2)} />
        ))}
      </div>}
      <form className="fila" style={{ flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); guardar() }}>
        <input className="campo" list="plantel" placeholder="¿Quién es?" value={nombre} onChange={(e) => setNombre(e.target.value)} onBlur={guardar}
          aria-label={`Nombre para ${p.etiqueta}`} />
        <button className="btn primario" type="submit" disabled={!nombre.trim()}>Guardar</button>
      </form>
      {sugerencias.length > 0 && !p.descartado && (
        <div className="pila" style={{ gap: 6 }}>
          <span className="chico dim">¿Es el mismo jugador que…?</span>
          {sugerencias.map((c) => {
            const foto = muestraCerca(modelo, c.persona, c.t)
            return (
            <div key={c.persona.raiz} className="sugerencia">
              <span className="quien">
                {foto && hayFotos([foto], fuente) && (
                  <Recorte className="mini" fuente={fuente} tamVideo={modelo.meta.tam_video} muestra={foto}
                    onClick={() => ver(foto.t - 2)} titulo={`${c.persona.etiqueta}: ver este momento`} />
                )}
                <span className="chico" style={{ minWidth: 0 }}>
                  <b>{c.persona.etiqueta}</b>{' '}
                  <span className="dim">· {c.hueco_s < 60 ? `${fmt(c.hueco_s, 1)} s` : formatoTiempo(c.hueco_s)} {c.persona.intervalos[0][0] > (p.intervalos[0]?.[0] ?? 0) ? 'después' : 'antes'}, a {fmt(c.dist_m)} m</span>
                  {c.mismoDorsal && <span className="chip parecido muy">Mismo dorsal</span>}
                  {c.nivel && <span className={`chip parecido ${c.nivel}`}>{{ muy: 'Muy parecido', algo: 'Parecido', poco: 'Poco parecido' }[c.nivel]}</span>}
                </span>
              </span>
              <span className="fila" style={{ gap: 4, flexWrap: 'nowrap' }}>
                <button className="btn chico fantasma" onClick={() => ver(c.t - 3)} title="Ver el momento del cambio">Ver</button>
                <button className="btn chico" onClick={() => {
                  // queda la raíz del que más se vio
                  const [va, queda] = c.persona.segundos > p.segundos ? [p.raiz, c.persona.raiz] : [c.persona.raiz, p.raiz]
                  cambiarRev((r) => R.unir(r, va, queda))
                  mostrar(`Unidos: ${p.etiqueta} y ${c.persona.etiqueta}`)
                }}>Unir</button>
              </span>
            </div>
            )
          })}
        </div>
      )}
      <div className="fila" style={{ justifyContent: 'space-between' }}>
        {p.ids.length > 1 ? (
          <button className="btn chico fantasma" onClick={() => cambiarRev((r) => p.ids.filter((id) => String(id) !== p.raiz).reduce((acc, id) => R.separar(acc, String(id)), r))}>
            Deshacer uniones
          </button>
        ) : <span />}
        <button className="btn chico fantasma" onClick={() => cambiarRev((r) => p.raices.reduce((acc, x) => R.descartar(acc, x, !p.descartado), r))}>
          {p.descartado ? 'Volver a contarlo' : 'No es un jugador'}
        </button>
      </div>
    </article>
  )
}

// ── remates ─────────────────────────────────────────────────────────────────
const ESTADOS_REMATE = [
  { id: 'gol', nombre: 'Gol' },
  { id: 'al_arco', nombre: 'Al arco' },
  { id: 'remate', nombre: 'Afuera' },
  { id: 'descartado', nombre: 'No fue remate' },
]

function Remates({ modelo, cambiarRev, todo }) {
  const lista = modelo.eventos.filter((e) => e.tipo === 'remate' && (todo || e.estado === 'sin revisar'))
  if (!lista.length) return <Vacio titulo="Remates revisados" texto="No quedan remates sin confirmar." />
  return (
    <>
      <p className="dim chico" style={{ margin: 0 }}>
        La IA marca un remate cuando la pelota sale rápido hacia el arco rival después de que alguien la tuvo (y no la recibe un compañero). Si después hubo un saque del medio, lo marca «¿Fue gol?». Mirá la jugada y elegí qué pasó.
      </p>
      <div className="tarjetas-rev">
        {lista.map((e) => (
          <article key={e.id_evento} className={`tarjeta rev-card ${e.estado !== 'sin revisar' ? 'hecha' : ''}`}>
            <div className="cabeza-tarjeta">
              <div className="fila" style={{ gap: 8 }}>
                <i className="punto" style={{ background: modelo.colores[e.equipo] }} />
                <b>{modelo.nombresEquipo[e.equipo]}</b>
              </div>
              <span className="dim chico num">{formatoTiempo(e.t)}</span>
            </div>
            <span>{textoEvento(e, modelo)}</span>
            {e.gol_probable && e.estado === 'sin revisar' && (
              <div className="aviso-caja">
                <span>
                  <b>¿Fue gol?</b>{' '}
                  {e.gol_por === 'arco' ? 'La IA vio la pelota adentro del arco.'
                    : e.gol_por === 'arco y saque' ? `La IA vio la pelota adentro del arco y después sacó del medio ${modelo.nombresEquipo[e.equipo === 'A' ? 'B' : 'A']}.`
                      : `Después hubo un saque del medio de ${modelo.nombresEquipo[e.equipo === 'A' ? 'B' : 'A']}.`}
                  {e.origen === 'gol sin remate visto'
                    ? e.id == null
                      ? ' La IA vio la pelota adentro del arco pero no el remate: mirá la jugada para saber quién fue.'
                      : ' La IA no vio el remate: es el último toque antes del gol.'
                    : ''}
                </span>
              </div>
            )}
            {e.clip
              ? <Clip clip={e.clip} t={e.t} leyenda="Recuadro: quién remata · amarillo: la pelota" />
              : <MiniRemate modelo={modelo} e={e} />}
            <button className={`btn ${e.clip ? 'chico fantasma' : ''}`} onClick={() => ver(e.t - 4)}>▶ Ver en el video completo</button>
            <div className="filtros" style={{ margin: 0 }} role="group" aria-label="¿Qué pasó?">
              {ESTADOS_REMATE.map((x) => (
                <button key={x.id} className={`btn chico ${x.id === 'descartado' ? 'peligro' : ''}`} aria-pressed={e.estado === x.id}
                  onClick={() => cambiarRev((r) => R.estadoEvento(r, e.id_evento, e.estado === x.id ? 'sin revisar' : x.id))}>
                  {x.nombre}
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
    </>
  )
}

function MiniRemate({ modelo, e }) {
  // el analizador da la distancia al arco que ataca: el arco es el que está a esa distancia
  const arcoX = Math.abs(e.x - e.distancia_m) < Math.abs(modelo.largo - e.x - e.distancia_m) ? 0 : modelo.largo
  return (
    <Cancha largo={modelo.largo} ancho={modelo.ancho} titulo="Desde dónde fue el remate">
      <defs>
        <marker id={`f${e.id_evento}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="#fff" />
        </marker>
      </defs>
      <line x1={e.x} y1={e.y} x2={arcoX} y2={modelo.ancho / 2} stroke="#fff" strokeWidth="0.15" strokeDasharray="0.4 0.3" markerEnd={`url(#f${e.id_evento})`} />
      <circle cx={e.x} cy={e.y} r="0.6" fill={modelo.colores[e.equipo]} stroke="#000" strokeWidth="0.1" />
    </Cancha>
  )
}

// ── jugadas dudosas ─────────────────────────────────────────────────────────
function Dudosas({ modelo, cambiarRev, todo }) {
  const lista = modelo.eventos.filter((e) => e.tipo !== 'remate' && e.confianza === 'baja' && (todo || e.estado === 'sin revisar'))
  if (!lista.length) return <Vacio titulo="Nada dudoso" texto="No quedan pases ni recuperaciones dudosas." />
  return (
    <>
      <p className="dim chico" style={{ margin: 0 }}>
        Jugadas donde la pelota casi no se vio entre un jugador y otro. Si no estás seguro, dejala: no pasa nada.
      </p>
      <div className="tarjetas-rev">
        {lista.map((e) => (
          <article key={e.id_evento} className={`tarjeta rev-card ${e.estado !== 'sin revisar' ? 'hecha' : ''}`}>
            <div className="cabeza-tarjeta">
              <div className="fila" style={{ gap: 8 }}>
                <i className="punto" style={{ background: modelo.colores[e.equipo] }} />
                <b>{e.tipo === 'pase' ? 'Pase' : 'Recuperación'}</b>
              </div>
              <span className="dim chico num">{formatoTiempo(e.t)} · pelota vista {e.pelota_vista_pct}%</span>
            </div>
            <span>{textoEvento(e, modelo)}</span>
            {e.clip && <Clip clip={e.clip} t={e.t} leyenda={e.tipo === 'pase' ? 'Recuadros: quién da y quién recibe · amarillo: la pelota' : 'Recuadros: quién pierde y quién recupera · amarillo: la pelota'} />}
            <button className={`btn ${e.clip ? 'chico fantasma' : ''}`} onClick={() => ver(e.t - 3)}>▶ Ver en el video completo</button>
            <div className="filtros" style={{ margin: 0 }} role="group" aria-label="¿Estuvo bien?">
              <button className="btn chico" aria-pressed={e.estado === 'confirmado'}
                onClick={() => cambiarRev((r) => R.estadoEvento(r, e.id_evento, e.estado === 'confirmado' ? 'sin revisar' : 'confirmado'))}>Estuvo bien</button>
              <button className="btn chico peligro" aria-pressed={e.estado === 'descartado'}
                onClick={() => cambiarRev((r) => R.estadoEvento(r, e.id_evento, e.estado === 'descartado' ? 'sin revisar' : 'descartado'))}>No fue así</button>
            </div>
          </article>
        ))}
      </div>
    </>
  )
}

// ── equipos y plantel ───────────────────────────────────────────────────────
function Equipos({ modelo, rev, cambiarRev }) {
  const [texto, setTexto] = useState(rev.plantel.join('\n'))
  return (
    <div className="grilla g-2">
      <section className="tarjeta pila" style={{ gap: 12 }}>
        <h2>Los equipos</h2>
        {['A', 'B'].map((eq) => (
          <label key={eq} className="pila" style={{ gap: 6 }}>
            <span className="fila chico dim"><i className="punto" style={{ background: modelo.colores[eq] }} />Equipo {eq} ({eq === 'A' ? 'azul' : 'naranja'} en el Visor)</span>
            <input className="campo" defaultValue={rev.equipos[eq].nombre} placeholder={`Equipo ${eq}`}
              onBlur={(e) => cambiarRev((r) => R.nombreEquipo(r, eq, e.target.value.trim()))} />
          </label>
        ))}
        <p className="dim chico" style={{ margin: 0 }}>
          ¿Cuál es cuál? El A es el color de camiseta que más apareció en el video. Fijate en la repetición.
        </p>
      </section>
      <section className="tarjeta pila" style={{ gap: 12 }}>
        <h2>Plantel</h2>
        <p className="sub" style={{ margin: 0 }}>Un nombre por línea. Aparecen como sugerencia al nombrar a cada jugador.</p>
        <textarea className="campo" rows={10} value={texto} onChange={(e) => setTexto(e.target.value)}
          onBlur={() => cambiarRev((r) => ({ ...r, plantel: [...new Set(texto.split('\n').map((x) => x.trim()).filter(Boolean))] }))} />
      </section>
    </div>
  )
}
