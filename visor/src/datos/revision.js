// La revisión se guarda sola en este navegador (localStorage) y se puede bajar como
// revision.json para pasarla a otra compu o, más adelante, subirla a VirtualClub.
import { revisionVacia } from './partido.js'

export function clave(meta) {
  return `visor:revision:${meta?.titulo || 'partido'}|${meta?.generado || ''}`
}

export function cargar(meta) {
  try {
    const s = localStorage.getItem(clave(meta))
    if (s) return normalizar(JSON.parse(s))
  } catch {
    // almacenamiento lleno o bloqueado: se sigue sin guardar
  }
  return revisionVacia()
}

// Si el mismo partido se volvió a exportar (por ejemplo, para sumarle las fotos), su
// partido.json es otro y la revisión hecha quedó guardada con la clave vieja: se trae
// la más reciente del mismo partido. Los números de seguimiento no cambian porque el
// analizador reusa lo ya detectado.
export function anterior(meta) {
  try {
    const prefijo = `visor:revision:${meta?.titulo || 'partido'}|`
    let mejor = null
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k?.startsWith(prefijo) || k === clave(meta)) continue
      const generado = k.slice(prefijo.length)
      if (!mejor || generado > mejor.generado) mejor = { k, generado }
    }
    if (!mejor) return null
    const rev = normalizar(JSON.parse(localStorage.getItem(mejor.k)))
    const vacia = ['nombres', 'uniones', 'descartados', 'eventos'].every((x) => !Object.keys(rev[x] || {}).length) &&
      !rev.plantel?.length
    return vacia ? null : rev
  } catch {
    return null
  }
}

export function guardar(meta, rev) {
  try {
    localStorage.setItem(clave(meta), JSON.stringify(rev))
    return true
  } catch {
    return false
  }
}

export function normalizar(r) {
  const base = revisionVacia()
  if (!r || typeof r !== 'object') return base
  return {
    ...base,
    ...r,
    equipos: { A: { ...base.equipos.A, ...r.equipos?.A }, B: { ...base.equipos.B, ...r.equipos?.B } },
    nombres: { ...r.nombres },
    uniones: { ...r.uniones },
    descartados: { ...r.descartados },
    eventos: { ...r.eventos },
    plantel: Array.isArray(r.plantel) ? r.plantel.filter((x) => typeof x === 'string') : [],
  }
}

export function descargar(meta, rev) {
  const datos = { formato: 'virtualclub-revision', partido: { titulo: meta?.titulo, generado: meta?.generado }, ...rev }
  const blob = new Blob([JSON.stringify(datos, null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `revision-${(meta?.titulo || 'partido').replace(/[^\w-]+/g, '_')}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function leerArchivo(texto, meta) {
  const r = JSON.parse(texto)
  if (r.formato !== 'virtualclub-revision') throw new Error('Ese archivo no es una revisión del Visor.')
  if (r.partido?.generado && meta?.generado && r.partido.generado !== meta.generado) {
    throw new Error('Esa revisión es de otro partido (o de otra corrida del analizador).')
  }
  return normalizar(r)
}

// cambios: siempre devuelven una revisión nueva (para React)
export function ponerNombre(rev, raiz, nombre) {
  const nombres = { ...rev.nombres }
  if (nombre.trim()) nombres[raiz] = nombre.trim()
  else delete nombres[raiz]
  const plantel = nombre.trim() && !rev.plantel.includes(nombre.trim()) ? [...rev.plantel, nombre.trim()] : rev.plantel
  return { ...rev, nombres, plantel }
}

export function unir(rev, raizQueSeVa, raizQueQueda) {
  // el nombre de cualquiera de los dos se conserva en la raíz que queda
  const nombres = { ...rev.nombres }
  if (!nombres[raizQueQueda] && nombres[raizQueSeVa]) nombres[raizQueQueda] = nombres[raizQueSeVa]
  delete nombres[raizQueSeVa]
  return { ...rev, nombres, uniones: { ...rev.uniones, [raizQueSeVa]: raizQueQueda } }
}

export function separar(rev, id) {
  const uniones = { ...rev.uniones }
  delete uniones[id]
  return { ...rev, uniones }
}

export function descartar(rev, raiz, si = true) {
  const descartados = { ...rev.descartados }
  if (si) descartados[raiz] = true
  else delete descartados[raiz]
  return { ...rev, descartados }
}

export function estadoEvento(rev, idEvento, estado) {
  const eventos = { ...rev.eventos }
  if (estado && estado !== 'sin revisar') eventos[idEvento] = estado
  else delete eventos[idEvento]
  return { ...rev, eventos }
}

export function nombreEquipo(rev, eq, nombre) {
  return { ...rev, equipos: { ...rev.equipos, [eq]: { ...rev.equipos[eq], nombre } } }
}
