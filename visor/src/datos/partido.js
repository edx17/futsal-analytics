// El partido tal como lo exporta el analizador (partido.json) + la revisión del cuerpo técnico.
// Todo lo que muestran las pantallas sale de crearModelo(): así la revisión (nombres,
// uniones de seguimientos, eventos descartados) se aplica en un solo lugar.

export const FORMATO = 'virtualclub-partido'
export const VERSION = 1
export const EQUIPOS = ['A', 'B']
export const TRANSICION_MAX_S = 3 // igual que el analizador: la posesión sigue entre dos controles del mismo equipo
export const ZONAS = [
  { clave: 'caminar', nombre: 'Caminar', rango: '< 6 km/h' },
  { clave: 'trote', nombre: 'Trote', rango: '6–12' },
  { clave: 'media', nombre: 'Media', rango: '12–18' },
  { clave: 'alta', nombre: 'Alta', rango: '18–25' },
  { clave: 'sprint', nombre: 'Sprint', rango: '> 25' },
]

export function validar(d) {
  if (!d || typeof d !== 'object') throw new Error('El archivo no es un JSON válido.')
  if (d.formato !== FORMATO) {
    if (d.cuadros && d.resumen) {
      throw new Error('Esto es un datos.json. Abrí el partido.json de la misma carpeta (o generalo con: python exportar.py <carpeta>).')
    }
    throw new Error('Este archivo no es un partido del analizador (falta "formato": "virtualclub-partido").')
  }
  if (d.version > VERSION) throw new Error(`El partido es de una versión más nueva (${d.version}). Actualizá el Visor.`)
  for (const k of ['meta', 'cuadros', 'jugadores', 'eventos', 'controles']) {
    if (!(k in d)) throw new Error(`Al partido le falta "${k}".`)
  }
  return d
}

export function revisionVacia() {
  return {
    version: 1,
    equipos: { A: { nombre: '' }, B: { nombre: '' } },
    nombres: {}, // raíz -> nombre
    uniones: {}, // id -> id con el que se unió
    descartados: {}, // raíz -> true (no es un jugador)
    eventos: {}, // id_evento -> estado
    plantel: [],
  }
}

// ── utilidades ──────────────────────────────────────────────────────────────
export function buscarCuadro(cuadros, t) {
  // índice del último cuadro con tiempo <= t
  let a = 0
  let b = cuadros.length - 1
  if (b < 0 || t <= cuadros[0][0]) return 0
  if (t >= cuadros[b][0]) return b
  while (a < b) {
    const m = (a + b + 1) >> 1
    if (cuadros[m][0] <= t) a = m
    else b = m - 1
  }
  return a
}

export function formatoTiempo(s) {
  if (s == null || !isFinite(s)) return '–'
  const neg = s < 0
  s = Math.abs(s)
  const m = Math.floor(s / 60)
  const r = Math.floor(s % 60)
  return `${neg ? '-' : ''}${m}:${String(r).padStart(2, '0')}`
}

export const normalizarNombre = (n) => (n || '').trim().toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ')

function raizDe(uniones, id) {
  let k = String(id)
  const vistos = new Set()
  while (uniones[k] != null && !vistos.has(k)) {
    vistos.add(k)
    k = String(uniones[k])
  }
  return k
}

// ── el modelo ───────────────────────────────────────────────────────────────
export function crearModelo(d, rev = revisionVacia()) {
  const meta = d.meta || {}
  const largo = meta.largo || 40
  const ancho = meta.ancho || 20
  const cuadros = d.cuadros
  const t0 = cuadros.length ? cuadros[0][0] : 0
  const t1 = cuadros.length ? cuadros[cuadros.length - 1][0] : 0
  const dtCuadro = cuadros.length > 1 ? (t1 - t0) / (cuadros.length - 1) : 0.1
  // Dos tramos con el mismo nombre son el mismo jugador aunque no se hayan unido a mano:
  // la raíz final de cada tramo es la de su grupo de nombre (la primera de ese nombre).
  const porNombre = {}
  for (const [r, n] of Object.entries(rev.nombres || {})) {
    const clave = normalizarNombre(n)
    if (!clave) continue
    if (!porNombre[clave] || Number(r) < Number(porNombre[clave])) porNombre[clave] = r
  }
  const raizMano = (id) => raizDe(rev.uniones || {}, id)
  const raiz = (id) => {
    const r = raizMano(id)
    const n = rev.nombres?.[r]
    return (n && porNombre[normalizarNombre(n)]) || r
  }

  const nombresEquipo = {
    A: rev.equipos?.A?.nombre || meta.equipos?.A?.nombre || 'Equipo A',
    B: rev.equipos?.B?.nombre || meta.equipos?.B?.nombre || 'Equipo B',
  }
  const colores = { A: meta.equipos?.A?.color || '#338ced', B: meta.equipos?.B?.color || '#e76624' }

  // intervalos y posición media de cada seguimiento
  const tramos = {}
  for (const [t, js] of cuadros) {
    for (const [id, x, y] of js) {
      const tr = (tramos[id] ||= { ini: t, fin: t, sx: 0, sy: 0, n: 0, p0: [x, y] })
      tr.fin = t
      tr.p1 = [x, y]
      tr.sx += x
      tr.sy += y
      tr.n += 1
    }
  }

  // las personas: los seguimientos agrupados por raíz (las uniones de la revisión)
  const porRaiz = new Map()
  for (const f of d.jugadores) {
    const r = raiz(f.id)
    const rol = d.roles?.[f.id]?.rol || f.rol || 'jugador'
    let p = porRaiz.get(r)
    if (!p) {
      p = {
        raiz: r, ids: [], raices: [], equipo: f.equipo, rol, segundos: 0, porEquipo: {}, porRol: {}, distancia_m: 0, vel_max_kmh: 0,
        sprints: 0, esfuerzos_alta: 0, toques: 0, zonas: Object.fromEntries(ZONAS.map((z) => [z.clave, 0])),
        intervalos: [], pases_dados: 0, pases_recibidos: 0, recuperaciones: 0, perdidas: 0, remates: 0,
      }
      porRaiz.set(r, p)
    }
    p.ids.push(f.id)
    const rm = raizMano(f.id)
    if (!p.raices.includes(rm)) p.raices.push(rm)
    p.porEquipo[f.equipo] = (p.porEquipo[f.equipo] || 0) + (f.segundos || 0)
    p.porRol[rol] = (p.porRol[rol] || 0) + (f.segundos || 0)
    p.segundos += f.segundos || 0
    p.distancia_m += f.distancia_m || 0
    p.vel_max_kmh = Math.max(p.vel_max_kmh, f.vel_max_kmh || 0)
    p.sprints += f.sprints || 0
    p.esfuerzos_alta += f.esfuerzos_alta || 0
    p.toques += f.toques || 0
    for (const z of ZONAS) p.zonas[z.clave] += f[`m_${z.clave}`] || 0
    if (tramos[f.id]) p.intervalos.push([tramos[f.id].ini, tramos[f.id].fin, tramos[f.id].p0, tramos[f.id].p1])
  }
  for (const p of porRaiz.values()) {
    // equipo y rol: los de la mayor parte del tiempo (un tramo corto de "arquero" o con la
    // camiseta mal leída no cambia lo que es el jugador)
    const mayor = (o, previo) => Object.entries(o).sort((a, b) => b[1] - a[1])[0]?.[0] || previo
    const enEquipo = Object.fromEntries(Object.entries(p.porEquipo).filter(([e]) => EQUIPOS.includes(e)))
    p.equipo = mayor(Object.keys(enEquipo).length ? enEquipo : p.porEquipo, p.equipo)
    const enCancha = Object.fromEntries(Object.entries(p.porRol).filter(([r]) => r === 'jugador' || r === 'arquero'))
    p.rol = mayor(Object.keys(enCancha).length ? enCancha : p.porRol, p.rol)
    delete p.porEquipo
    delete p.porRol
    p.descartado = !!rev.descartados?.[p.raiz]
    p.nombre = rev.nombres?.[p.raiz] || ''
    p.etiqueta = p.nombre || `#${p.raiz}`
    p.m_por_min = p.segundos > 0 ? (p.distancia_m / p.segundos) * 60 : 0
    let sx = 0
    let sy = 0
    let n = 0
    for (const id of p.ids) {
      const tr = tramos[id]
      if (tr) {
        sx += tr.sx
        sy += tr.sy
        n += tr.n
      }
    }
    p.x_media = n ? sx / n : largo / 2
    p.y_media = n ? sy / n : ancho / 2
    p.intervalos.sort((a, b) => a[0] - b[0])
    // mismo nombre en dos tramos a la vez: uno de los dos es otra persona
    let finHasta = -Infinity
    p.conflicto = false
    for (const [ini, fin] of p.intervalos) {
      if (p.raices.length > 1 && ini < finHasta - 0.5) p.conflicto = true
      finHasta = Math.max(finHasta, fin)
    }
  }
  const persona = (id) => porRaiz.get(raiz(id))
  const juega = (p) => p && !p.descartado && (p.rol === 'jugador' || p.rol === 'arquero') && EQUIPOS.includes(p.equipo)

  // eventos con su estado de revisión
  const eventos = []
  for (const e of d.eventos) {
    const estado = rev.eventos?.[e.id_evento] || 'sin revisar'
    const ev = { ...e, estado }
    if (e.tipo === 'remate') ev.quien = e.id == null ? null : raiz(e.id)
    else if (e.tipo === 'saque') ev.quien = e.id == null ? null : raiz(e.id)
    else {
      ev.de = raiz(e.de)
      ev.a = raiz(e.a)
      // con una unión, un "pase" de alguien a sí mismo deja de ser pase
      if (ev.de === ev.a) continue
    }
    eventos.push(ev)
  }
  const vigentes = eventos.filter((e) => e.estado !== 'descartado')

  for (const e of vigentes) {
    if (e.tipo === 'pase') {
      const a = persona(e.de)
      const b = persona(e.a)
      if (a) a.pases_dados += 1
      if (b) b.pases_recibidos += 1
    } else if (e.tipo === 'recuperacion') {
      const a = persona(e.de)
      const b = persona(e.a)
      if (a) a.perdidas += 1
      if (b) b.recuperaciones += 1
    } else if (e.tipo === 'remate') {
      const q = persona(e.quien)
      if (q) q.remates += 1
    }
  }

  // controles de pelota (con las uniones aplicadas)
  const controles = d.controles.map(([id, eq, ini, fin, x0, y0, x1, y1]) => ({ id: raiz(id), equipo: eq, ini, fin, x0, y0, x1, y1 }))

  const porEquipo = {}
  for (const eq of EQUIPOS) {
    const rem = vigentes.filter((e) => e.tipo === 'remate' && e.equipo === eq)
    const gente = [...porRaiz.values()].filter((p) => p.equipo === eq && juega(p))
    porEquipo[eq] = {
      pases: vigentes.filter((e) => e.tipo === 'pase' && e.equipo === eq).length,
      recuperaciones: vigentes.filter((e) => e.tipo === 'recuperacion' && e.equipo === eq).length,
      remates: rem.length,
      remates_al_arco: rem.filter((e) => (e.estado === 'sin revisar' ? e.al_arco : e.estado === 'al_arco' || e.estado === 'gol')).length,
      goles: rem.filter((e) => e.estado === 'gol').length,
      // deducidos del saque del medio que vino después, todavía sin confirmar
      goles_probables: rem.filter((e) => e.estado === 'sin revisar' && e.gol_probable).length,
      toques_area: d.resumen?.toques_en_area_rival?.[eq] ?? null,
      distancia_m: gente.reduce((s, p) => s + p.distancia_m, 0),
      sprints: gente.reduce((s, p) => s + p.sprints, 0),
      esfuerzos_alta: gente.reduce((s, p) => s + p.esfuerzos_alta, 0),
    }
  }

  return {
    datos: d, meta, rev, largo, ancho, cuadros, t0, t1, duracion: t1 - t0, dtCuadro,
    nombresEquipo, colores, raiz, persona, juega, tramos,
    personas: [...porRaiz.values()],
    eventos, vigentes, controles, porEquipo,
    posesion: posesion(controles, t0, t1),
  }
}

// ── posesión ────────────────────────────────────────────────────────────────
export function posesion(controles, t0, t1, minuto = 60) {
  const tramos = []
  for (const k of controles) tramos.push([k.equipo, k.ini, k.fin])
  for (let i = 0; i + 1 < controles.length; i++) {
    const a = controles[i]
    const b = controles[i + 1]
    if (a.equipo === b.equipo && b.ini - a.fin <= TRANSICION_MAX_S && b.ini > a.fin) tramos.push([a.equipo, a.fin, b.ini])
  }
  const n = Math.max(1, Math.ceil((t1 - t0) / minuto))
  const porMinuto = Array.from({ length: n }, (_, i) => ({ desde: t0 + i * minuto, A: 0, B: 0 }))
  const total = { A: 0, B: 0 }
  for (const [eq, a, b] of tramos) {
    total[eq] += b - a
    // repartir el tramo entre los minutos que toca
    let s = a
    while (s < b) {
      const i = Math.min(n - 1, Math.floor((s - t0) / minuto))
      const fin = Math.min(b, t0 + (i + 1) * minuto)
      porMinuto[i][eq] += Math.max(0, fin - s)
      if (fin <= s) break
      s = fin
    }
  }
  const asignado = total.A + total.B
  const dur = t1 - t0
  return {
    A_pct: asignado ? (100 * total.A) / asignado : null,
    B_pct: asignado ? (100 * total.B) / asignado : null,
    segundos: total,
    cobertura_pct: dur > 0 ? (100 * asignado) / dur : 0,
    porMinuto,
  }
}

// ── mapas de calor: segundos en cada celda de 1 m ───────────────────────────
export function mapaCalor(modelo, incluir, celda = 1) {
  const nx = Math.ceil(modelo.largo / celda)
  const ny = Math.ceil(modelo.ancho / celda)
  const g = new Float32Array(nx * ny)
  const dt = modelo.dtCuadro
  for (const [, js] of modelo.cuadros) {
    for (const [id, x, y] of js) {
      if (!incluir(id)) continue
      const i = Math.min(nx - 1, Math.max(0, Math.floor(x / celda)))
      const j = Math.min(ny - 1, Math.max(0, Math.floor(y / celda)))
      g[j * nx + i] += dt
    }
  }
  return { nx, ny, celda, valores: g, max: g.reduce((m, v) => Math.max(m, v), 0) }
}

export function mapaPelota(modelo, celda = 1) {
  const nx = Math.ceil(modelo.largo / celda)
  const ny = Math.ceil(modelo.ancho / celda)
  const g = new Float32Array(nx * ny)
  for (const [, , p] of modelo.cuadros) {
    if (!p || p[2]) continue
    const i = Math.min(nx - 1, Math.max(0, Math.floor(p[0] / celda)))
    const j = Math.min(ny - 1, Math.max(0, Math.floor(p[1] / celda)))
    g[j * nx + i] += modelo.dtCuadro
  }
  return { nx, ny, celda, valores: g, max: g.reduce((m, v) => Math.max(m, v), 0) }
}

// ── red de pases de un equipo ───────────────────────────────────────────────
export function redDePases(modelo, equipo) {
  const nodos = modelo.personas
    .filter((p) => p.equipo === equipo && modelo.juega(p) && p.segundos >= 5)
    .map((p) => ({ raiz: p.raiz, etiqueta: p.etiqueta, x: p.x_media, y: p.y_media, toques: p.toques, rol: p.rol }))
  const ids = new Set(nodos.map((n) => n.raiz))
  const aristas = new Map()
  for (const e of modelo.vigentes) {
    if (e.tipo !== 'pase' || e.equipo !== equipo || !ids.has(e.de) || !ids.has(e.a)) continue
    const k = [e.de, e.a].sort().join('|')
    const a = aristas.get(k) || { a: e.de < e.a ? e.de : e.a, b: e.de < e.a ? e.a : e.de, n: 0 }
    a.n += 1
    aristas.set(k, a)
  }
  return { nodos, aristas: [...aristas.values()].sort((a, b) => a.n - b.n) }
}

// ── revisión ────────────────────────────────────────────────────────────────
export function seSolapan(a, b, margen = 0.5) {
  return a.some(([i1, f1]) => b.some(([i2, f2]) => i1 < f2 - margen && i2 < f1 - margen))
}

// parecido de apariencia entre dos personas (el mejor entre sus tramos), si el analizador lo calculó
export function parecido(modelo, p, o) {
  const tabla = modelo.datos.parecidos
  if (!tabla) return null
  let mejor = null
  for (const a of p.ids) {
    for (const [b, sim] of tabla[a] || []) {
      if (o.ids.some((x) => String(x) === String(b)) && (mejor == null || sim > mejor)) mejor = sim
    }
  }
  return mejor
}

// el dorsal que el analizador leyó en la camiseta (experimental): el más votado entre sus tramos
export function dorsal(modelo, p) {
  const tabla = modelo.datos.dorsales
  if (!tabla) return null
  let mejor = null
  for (const id of p.ids) {
    const d = tabla[id] ?? tabla[String(id)]
    if (d && (!mejor || d.votos > mejor.votos)) mejor = d
  }
  return mejor
}

export function candidatosUnion(modelo, p) {
  // con quién se puede unir: mismo equipo, nunca en cancha al mismo tiempo.
  // Ordenados por lo cerca (en tiempo y lugar) que termina uno y empieza el otro y, si el
  // analizador reconoció la apariencia, sobre todo por lo parecidos que son.
  const umbral = modelo.datos.umbral_parecido
  return modelo.personas
    .filter((o) => o.raiz !== p.raiz && o.equipo === p.equipo && !o.descartado && !seSolapan(o.intervalos, p.intervalos))
    .map((o) => {
      let mejor = null
      for (const a of p.intervalos) {
        for (const b of o.intervalos) {
          const [antes, despues] = a[1] <= b[0] ? [a, b] : [b, a]
          const hueco = despues[0] - antes[1]
          const dist = Math.hypot(despues[2][0] - antes[3][0], despues[2][1] - antes[3][1])
          const puntaje = hueco + dist / 4
          if (!mejor || puntaje < mejor.puntaje) mejor = { hueco_s: hueco, dist_m: dist, puntaje, t: antes[1] }
        }
      }
      const sim = umbral != null ? parecido(modelo, p, o) : null
      // 0,1 de coseno sobre el umbral vale como 20 s menos de hueco (y 0,1 abajo, 20 s más)
      const puntaje = mejor.puntaje - (sim != null ? 200 * (sim - umbral) : 0)
      const nivel = sim == null ? null : sim >= umbral ? 'muy' : sim >= umbral - 0.05 ? 'algo' : 'poco'
      // el mismo dorsal leído en los dos vale como 60 s menos de hueco; distinto, 60 s más
      const da = dorsal(modelo, p)
      const db = dorsal(modelo, o)
      const mismoDorsal = da && db ? da.numero === db.numero : null
      return { persona: o, ...mejor, puntaje: puntaje + (mismoDorsal == null ? 0 : mismoDorsal ? -60 : 60), parecido: sim, nivel, mismoDorsal }
    })
    .sort((a, b) => a.puntaje - b.puntaje)
}

export const MIN_SEGUNDOS_REVISAR = 5

export function pendientes(modelo) {
  const identidades = modelo.personas.filter(
    (p) => !p.descartado && (p.rol === 'jugador' || p.rol === 'arquero') && p.segundos >= MIN_SEGUNDOS_REVISAR && !p.nombre,
  )
  const remates = modelo.eventos.filter((e) => e.tipo === 'remate' && e.estado === 'sin revisar')
  const dudosos = modelo.eventos.filter((e) => e.tipo !== 'remate' && e.confianza === 'baja' && e.estado === 'sin revisar')
  return { identidades, remates, dudosos, total: identidades.length + remates.length + dudosos.length }
}
