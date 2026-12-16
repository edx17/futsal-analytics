import { useMemo, useState } from 'react'
import { ir } from '../navegacion.js'
import { formatoTiempo, mapaCalor, mapaPelota, redDePases, MIN_SEGUNDOS_REVISAR } from '../datos/partido.js'
import { Comparacion, FlujoPosesion, fmt, ListaEventos, RedPases } from '../componentes/Graficos.jsx'
import MapaCalor from '../componentes/MapaCalor.jsx'

export default function Panel({ modelo, pend }) {
  const { colores, nombresEquipo, porEquipo, posesion, meta, datos } = modelo
  const [equipoRed, setEquipoRed] = useState('A')
  const [calor, setCalor] = useState('equipos')
  const irA = (t) => ir('repeticion', null, { t: Math.max(modelo.t0, t).toFixed(1), volver: 'panel' })

  const mapas = useMemo(() => ({
    A: mapaCalor(modelo, (id) => modelo.persona(id)?.equipo === 'A' && modelo.juega(modelo.persona(id))),
    B: mapaCalor(modelo, (id) => modelo.persona(id)?.equipo === 'B' && modelo.juega(modelo.persona(id))),
    pelota: mapaPelota(modelo),
  }), [modelo])
  const red = useMemo(() => redDePases(modelo, equipoRed), [modelo, equipoRed])

  const golesConfirmados = porEquipo.A.goles + porEquipo.B.goles > 0
  const probables = porEquipo.A.goles_probables + porEquipo.B.goles_probables
  const res = datos.resumen || {}
  const filas = [
    {
      etiqueta: 'Posesión', a: posesion.A_pct, b: posesion.B_pct, max: 100, texto: (v) => (v == null ? '–' : `${fmt(v)}%`),
      nota: `sobre el ${fmt(posesion.cobertura_pct)}% del tiempo que se pudo saber quién la tenía`,
    },
    { etiqueta: 'Pases', a: porEquipo.A.pases, b: porEquipo.B.pases },
    { etiqueta: 'Recuperaciones', a: porEquipo.A.recuperaciones, b: porEquipo.B.recuperaciones },
    { etiqueta: 'Remates', a: porEquipo.A.remates, b: porEquipo.B.remates },
    { etiqueta: 'Remates al arco', a: porEquipo.A.remates_al_arco, b: porEquipo.B.remates_al_arco },
    { etiqueta: 'Toques en el área rival', a: porEquipo.A.toques_area, b: porEquipo.B.toques_area },
    { etiqueta: 'Distancia recorrida (km)', a: porEquipo.A.distancia_m / 1000, b: porEquipo.B.distancia_m / 1000, dec: 1 },
    { etiqueta: 'Esfuerzos de alta intensidad (> 18 km/h)', a: porEquipo.A.esfuerzos_alta, b: porEquipo.B.esfuerzos_alta },
  ]

  return (
    <div className="pila">
      <section className="tarjeta" aria-label="Marcador">
        <div className="marcador">
          <div className="eq">
            <span className="barra-eq" style={{ background: colores.A }} />
            <span className="eq-nombre">{nombresEquipo.A}</span>
          </div>
          <div style={{ textAlign: 'center' }}>
            {golesConfirmados || probables ? (
              <div className={`goles ${golesConfirmados ? '' : 'dim'}`}
                title={probables ? 'Incluye goles deducidos del saque del medio: confirmalos en la Revisión' : undefined}>
                {porEquipo.A.goles + porEquipo.A.goles_probables} – {porEquipo.B.goles + porEquipo.B.goles_probables}
              </div>
            ) : (
              <div className="goles dim" title="Los goles se confirman en la Revisión">? – ?</div>
            )}
          </div>
          <div className="eq b">
            <span className="eq-nombre">{nombresEquipo.B}</span>
            <span className="barra-eq" style={{ background: colores.B }} />
          </div>
        </div>
        <div className="dim chico num" style={{ textAlign: 'center', marginTop: 6 }}>{probables ? `${probables === 1 ? '1 gol' : `${probables} goles`} por confirmar en la Revisión · ` : golesConfirmados ? '' : 'Goles por confirmar · '}{formatoTiempo(modelo.duracion)} analizados</div>
        <div className="fila" style={{ marginTop: 14, justifyContent: 'center' }}>
          {meta.simulado && <span className="chip aviso">Datos simulados</span>}
          <span className={`chip ${res.pelota_vista_pct >= 60 ? 'ok' : 'aviso'}`}>Pelota vista en el {fmt(res.pelota_vista_pct)}% del tiempo</span>
          {meta.calibracion_error_m != null && (
            <span className={`chip ${meta.calibracion_error_m <= 0.5 ? 'ok' : 'aviso'}`}>Calibración ± {fmt(meta.calibracion_error_m, 2)} m</span>
          )}
          <span className="chip">Cancha {fmt(modelo.largo)} × {fmt(modelo.ancho)} m</span>
        </div>
      </section>

      {pend.total > 0 && (
        <a href="#/revision" className="aviso-caja" style={{ textDecoration: 'none', alignItems: 'center' }}>
          <span style={{ flex: 1 }}>
            <b>Hay {pend.total} cosas para revisar.</b>{' '}
            {[
              pend.identidades.length && `${pend.identidades.length} seguimientos sin nombre`,
              pend.remates.length && `${pend.remates.length} remates`,
              pend.dudosos.length && `${pend.dudosos.length} jugadas dudosas`,
            ].filter(Boolean).join(' · ')}. Hasta entonces, los números son estimaciones.
          </span>
          <span className="btn chico">Revisar →</span>
        </a>
      )}

      <div className="grilla g-panel">
        <section className="tarjeta">
          <h2>Cara a cara</h2>
          <p className="sub">Estimado por la IA y corregido con tu revisión.</p>
          <Comparacion filas={filas} colores={colores} />
        </section>
        <section className="tarjeta">
          <h2>El flujo del partido</h2>
          <p className="sub">Cuántos segundos tuvo la pelota cada equipo en cada minuto. Tocá un minuto o un remate para verlo.</p>
          <FlujoPosesion modelo={modelo} onIr={irA} />
        </section>
      </div>

      <section className="tarjeta">
        <div className="cabeza-tarjeta">
          <div>
            <h2>Dónde se jugó</h2>
            <p className="sub">Mapas de calor: el tiempo que pasó cada equipo (o la pelota) en cada zona. Como se ve en el video.</p>
          </div>
          <div className="filtros" role="group" aria-label="Qué mapa ver">
            <button className="btn chico" aria-pressed={calor === 'equipos'} onClick={() => setCalor('equipos')}>Equipos</button>
            <button className="btn chico" aria-pressed={calor === 'pelota'} onClick={() => setCalor('pelota')}>Pelota</button>
          </div>
        </div>
        {calor === 'equipos' ? (
          <div className="grilla g-2">
            {['A', 'B'].map((eq) => (
              <div key={eq}>
                <div className="fila" style={{ marginBottom: 8 }}><i className="punto" style={{ background: colores[eq] }} /><b>{nombresEquipo[eq]}</b></div>
                <MapaCalor mapa={mapas[eq]} largo={modelo.largo} ancho={modelo.ancho} color={colores[eq]} titulo={`Mapa de calor de ${nombresEquipo[eq]}`} />
              </div>
            ))}
          </div>
        ) : (
          <div style={{ maxWidth: 720, margin: '0 auto' }}>
            <MapaCalor mapa={mapas.pelota} largo={modelo.largo} ancho={modelo.ancho} color="#e8e8e8" titulo="Mapa de calor de la pelota" />
          </div>
        )}
        <p className="dim chico" style={{ margin: '10px 0 0' }}>{textoLados(res.lados, nombresEquipo)}</p>
      </section>

      <div className="grilla g-panel">
        <section className="tarjeta">
          <div className="cabeza-tarjeta">
            <div>
              <h2>Red de pases</h2>
              <p className="sub">Quién se la pasa a quién.</p>
            </div>
            <div className="filtros" role="group" aria-label="Equipo">
              {['A', 'B'].map((eq) => (
                <button key={eq} className="btn chico" aria-pressed={equipoRed === eq} onClick={() => setEquipoRed(eq)}>
                  <i className="punto" style={{ background: colores[eq] }} />{nombresEquipo[eq]}
                </button>
              ))}
            </div>
          </div>
          <RedPases red={red} modelo={modelo} equipo={equipoRed} onJugador={(r) => ir('jugador', r)} />
        </section>
        <section className="tarjeta">
          <h2>Jugadas</h2>
          <p className="sub">Tocá una para verla en la repetición.</p>
          <ListaEventos modelo={modelo} eventos={modelo.vigentes} onIr={(e) => irA(e.t - 3)} alto={460} />
        </section>
      </div>

      <TablaJugadores modelo={modelo} />
    </div>
  )
}

function textoLados(lados, nombres) {
  if (!lados?.length) return ''
  const cambios = []
  let previo = null
  for (const l of lados) {
    if (l.defiende_izquierdo && l.defiende_izquierdo !== previo) {
      cambios.push(`desde ${formatoTiempo(l.desde)}, ${nombres[l.defiende_izquierdo]} defiende el arco izquierdo`)
      previo = l.defiende_izquierdo
    }
  }
  return cambios.length ? 'Orientación: ' + cambios.join('; ') + '.' : ''
}

const COLUMNAS = [
  { clave: 'etiqueta', nombre: 'Jugador', texto: true },
  { clave: 'minutos', nombre: 'Min' },
  { clave: 'distancia_m', nombre: 'Distancia (m)' },
  { clave: 'm_por_min', nombre: 'm/min' },
  { clave: 'alta', nombre: 'Alta + sprint (m)' },
  { clave: 'sprints', nombre: 'Sprints' },
  { clave: 'vel_max_kmh', nombre: 'Vel. máx (km/h)', dec: 1 },
  { clave: 'toques', nombre: 'Toques' },
  { clave: 'pases_dados', nombre: 'Pases' },
  { clave: 'recuperaciones', nombre: 'Recup.' },
]

function TablaJugadores({ modelo }) {
  const [orden, setOrden] = useState({ clave: 'minutos', desc: true })
  const [equipo, setEquipo] = useState('A')
  const filas = useMemo(() => {
    const f = modelo.personas
      .filter((p) => modelo.juega(p) && p.equipo === equipo && p.segundos >= MIN_SEGUNDOS_REVISAR)
      .map((p) => ({ ...p, minutos: p.segundos / 60, alta: p.zonas.alta + p.zonas.sprint }))
    const s = orden.desc ? -1 : 1
    return f.sort((a, b) => (typeof a[orden.clave] === 'string' ? s * a[orden.clave].localeCompare(b[orden.clave]) : s * (a[orden.clave] - b[orden.clave])))
  }, [modelo, equipo, orden])
  const sinNombre = filas.filter((p) => !p.nombre).length
  return (
    <section className="tarjeta">
      <div className="cabeza-tarjeta">
        <div>
          <h2>Jugadores</h2>
          <p className="sub">Tocá una fila para ver la ficha. Tocá un título para ordenar.</p>
        </div>
        <div className="filtros" role="group" aria-label="Equipo">
          {['A', 'B'].map((eq) => (
            <button key={eq} className="btn chico" aria-pressed={equipo === eq} onClick={() => setEquipo(eq)}>
              <i className="punto" style={{ background: modelo.colores[eq] }} />{modelo.nombresEquipo[eq]}
            </button>
          ))}
        </div>
      </div>
      {sinNombre > 0 && (
        <p className="dim chico" style={{ marginTop: 0 }}>
          Los "#número" son seguimientos sin nombre: un mismo jugador puede aparecer en varias filas hasta que lo unas en la <a href="#/revision">Revisión</a>.
        </p>
      )}
      <div className="tabla-envoltura">
        <table className="tabla">
          <thead>
            <tr>
              {COLUMNAS.map((c) => (
                <th key={c.clave} aria-sort={orden.clave === c.clave ? (orden.desc ? 'descending' : 'ascending') : 'none'}>
                  <button onClick={() => setOrden({ clave: c.clave, desc: orden.clave === c.clave ? !orden.desc : !c.texto })}>
                    {c.nombre}{orden.clave === c.clave ? (orden.desc ? ' ↓' : ' ↑') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((p) => (
              <tr key={p.raiz} onClick={() => ir('jugador', p.raiz)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && ir('jugador', p.raiz)}>
                <td>
                  <span className="fila" style={{ gap: 8, flexWrap: 'nowrap' }}>
                    <i className="punto" style={{ background: modelo.colores[p.equipo] }} />
                    <b style={{ fontWeight: p.nombre ? 700 : 500, color: p.nombre ? 'var(--text)' : 'var(--text-2)' }}>{p.etiqueta}</b>
                    {p.rol === 'arquero' && <span className="chip">Arquero</span>}
                  </span>
                </td>
                {COLUMNAS.slice(1).map((c) => <td key={c.clave}>{fmt(p[c.clave], c.dec ?? (c.clave === 'minutos' ? 1 : 0))}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
