import { beforeEach, describe, expect, it } from 'vitest'
import * as R from './revision.js'
import { revisionVacia } from './partido.js'

function almacen() {
  const m = new Map()
  return {
    get length() { return m.size },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  }
}

describe('revisión de un partido vuelto a exportar', () => {
  beforeEach(() => { globalThis.localStorage = almacen() })

  it('trae la revisión más reciente del mismo partido', () => {
    const vieja = { ...revisionVacia(), nombres: { 3: 'Juan' } }
    const mas = { ...revisionVacia(), nombres: { 3: 'Juan', 7: 'Pedro' } }
    R.guardar({ titulo: 'Fecha 21', generado: '2026-12-10T10:00:00' }, vieja)
    R.guardar({ titulo: 'Fecha 21', generado: '2026-12-12T10:00:00' }, mas)
    R.guardar({ titulo: 'Otro partido', generado: '2026-12-20T10:00:00' }, { ...revisionVacia(), nombres: { 1: 'X' } })
    const r = R.anterior({ titulo: 'Fecha 21', generado: '2026-12-16T10:00:00' })
    expect(r.nombres).toEqual({ 3: 'Juan', 7: 'Pedro' })
  })

  it('no trae nada si no hay o si estaba vacía', () => {
    expect(R.anterior({ titulo: 'Fecha 21', generado: 'x' })).toBeNull()
    R.guardar({ titulo: 'Fecha 21', generado: 'a' }, revisionVacia())
    expect(R.anterior({ titulo: 'Fecha 21', generado: 'b' })).toBeNull()
  })
  it('con firma: la misma corrida reusa la revisión; otra corrida empieza de cero', () => {
    const rev = { ...revisionVacia(), nombres: { 3: 'Juan' } }
    R.guardar({ titulo: 'F21', generado: 'a', firma_seguimientos: 'abc' }, rev)
    expect(R.cargar({ titulo: 'F21', generado: 'b', firma_seguimientos: 'abc' }).nombres).toEqual({ 3: 'Juan' })
    expect(R.cargar({ titulo: 'F21', generado: 'c', firma_seguimientos: 'xyz' }).nombres).toEqual({})
    expect(R.anterior({ titulo: 'F21', generado: 'c', firma_seguimientos: 'xyz' })).toBeNull()
  })
  it('con otros seguimientos se trae sólo el plantel y los equipos', () => {
    const rev = { ...revisionVacia(), nombres: { 3: 'Juan', 8: 'Pedro' }, plantel: ['Luis'] }
    rev.equipos = { A: { nombre: 'Libertadores' }, B: { nombre: '25 de Mayo' } }
    R.guardar({ titulo: 'F21', generado: 'viejo' }, rev)
    const p = R.plantelAnterior({ titulo: 'F21', generado: 'n', firma_seguimientos: 'nueva' })
    expect(p.nombres).toEqual({})
    expect(p.plantel.sort()).toEqual(['Juan', 'Luis', 'Pedro'])
    expect(p.equipos.A.nombre).toBe('Libertadores')
  })
})
