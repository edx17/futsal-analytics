import { useMemo } from 'react'
import { ir } from '../navegacion.js'
import { formatoTiempo, mapaCalor } from '../datos/partido.js'
import MapaCalor from '../componentes/MapaCalor.jsx'
import { fmt, ListaEventos, Zonas } from '../componentes/Graficos.jsx'

const ROL = { jugador: 'Jugador', arquero: 'Arquero', arbitro: 'Árbitro', otro: 'Otro' }

export default function Jugador({ modelo, raiz }) {
  const p = modelo.personas.find((x) => x.raiz === String(raiz))
  const ids = useMemo(() => new Set((p?.ids || []).map(String)), [p])
  const mapa = useMemo(() => (p ? mapaCalor(modelo, (id) => ids.has(String(id))) : null), [modelo, p, ids])
  const eventos = useMemo(
    () => (p ? modelo.eventos.filter((e) => (e.tipo === 'remate' ? e.quien === p.raiz : e.de === p.raiz || e.a === p.raiz)) : []),
    [modelo, p],
  )

  if (!p) {
    return (
      <div className="tarjeta vacio">
        <b>No encontramos a ese jugador</b>
        Puede que se haya unido con otro seguimiento. <a href="#/">Volver al partido</a>
      </div>
    )
  }

  const color = modelo.colores[p.equipo] || '#888'
  const companeros = modelo.personas
    .filter((o) => o.equipo === p.equipo && modelo.juega(o))
    .sort((a, b) => b.segundos - a.segundos)
  const i = companeros.findIndex((o) => o.raiz === p.raiz)
  const ant = i > 0 ? companeros[i - 1] : null
  const sig = i >= 0 && i < companeros.length - 1 ? companeros[i + 1] : null
  const minutos = p.segundos / 60
  const porMin = (v) => (minutos > 0 ? v / minutos : 0)

  return (
    <div className="pila" style={{ gap: 16 }}>
      <div className="fila" style={{ justifyContent: 'space-between' }}>
        <a href="#/" className="volver">← Partido</a>
        <span className="fila" style={{ gap: 6 }}>
          <button className="btn chico fantasma" disabled={!ant} onClick={() => ir('jugador', ant.raiz)} aria-label="Jugador anterior">‹ {ant?.etiqueta || 'Anterior'}</button>
          <button className="btn chico fantasma" disabled={!sig} onClick={() => ir('jugador', sig.raiz)} aria-label="Jugador siguiente">{sig?.etiqueta || 'Siguiente'} ›</button>
        </span>
      </div>

      <div className="encabezado" style={{ marginBottom: 0 }}>
        <div>
          <div className="fila" style={{ gap: 10 }}>
            <i className="punto" style={{ background: color, width: 14, height: 14 }} />
            <h1 className="titulo">{p.etiqueta}</h1>
          </div>
          <p className="dim" style={{ margin: '6px 0 0' }}>
            {modelo.nombresEquipo[p.equipo] || 'Sin equipo'} · {ROL[p.rol] || p.rol} · {formatoTiempo(p.segundos)} en cancha
            {p.ids.length > 1 && ` · ${p.ids.length} tramos unidos`}
            {p.descartado && ' · descartado'}
          </p>
        </div>
        {!p.nombre && (
          <a className="btn" href="#/revision/jugadores" style={{ textDecoration: 'none' }}>Ponerle nombre</a>
        )}
      </div>

      <div className="cifras">
        <Cifra v={fmt(p.distancia_m)} u="m recorridos" extra={`${fmt(p.m_por_min)} m por minuto`} />
        <Cifra v={fmt(p.vel_max_kmh, 1)} u="km/h máx." />
        <Cifra v={p.sprints} u="sprints" extra={p.sprints ? `${fmt(porMin(p.sprints) * 10, 1)} cada 10 min` : null} />
        <Cifra v={p.esfuerzos_alta} u="esfuerzos de alta" />
        <Cifra v={p.toques} u="toques" />
        <Cifra v={`${p.pases_dados} / ${p.pases_recibidos}`} u="pases dados / recibidos" />
        <Cifra v={p.recuperaciones} u="recuperaciones" extra={`${p.perdidas} pérdidas`} />
        <Cifra v={p.remates} u="remates" />
      </div>

      <div className="grilla g-2">
        <section className="tarjeta">
          <h2>Dónde jugó</h2>
          <p className="sub">Tiempo en cada zona de la cancha. Ataca hacia donde ataque su equipo en cada momento del video.</p>
          <MapaCalor mapa={mapa} largo={modelo.largo} ancho={modelo.ancho} color={color} titulo={`Mapa de calor de ${p.etiqueta}`} />
        </section>
        <section className="tarjeta">
          <h2>Intensidad</h2>
          <p className="sub">Metros recorridos en cada franja de velocidad (zonas de futsal).</p>
          <Zonas zonas={p.zonas} color={color} />
        </section>
      </div>

      <section className="tarjeta">
        <h2>Sus jugadas</h2>
        <p className="sub">Tocá una para verla en la repetición.</p>
        {eventos.length ? (
          <ListaEventos modelo={modelo} eventos={eventos} alto={360}
            onIr={(e) => ir('repeticion', null, { t: Math.max(0, e.t - 3).toFixed(1), volver: `jugador/${p.raiz}` })} />
        ) : (
          <p className="dim">No participó en pases, recuperaciones ni remates detectados.</p>
        )}
      </section>
    </div>
  )
}

function Cifra({ v, u, extra }) {
  return (
    <div className="cifra">
      <b>{v}</b>
      <span>{u}</span>
      {extra && <small>{extra}</small>}
    </div>
  )
}
