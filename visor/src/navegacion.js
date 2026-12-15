// Navegación por el "#" de la dirección: #/panel · #/repeticion?t=63 · #/revision · #/jugador/12
export function leerRuta() {
  const h = window.location.hash.replace(/^#\/?/, '')
  const [camino, query = ''] = h.split('?')
  const [pantalla = 'panel', param] = camino.split('/')
  return { pantalla, param, q: Object.fromEntries(new URLSearchParams(query)) }
}

export function ir(pantalla, param, q) {
  const qs = q ? '?' + new URLSearchParams(q).toString() : ''
  window.location.hash = `/${pantalla}${param != null ? '/' + param : ''}${qs}`
}
