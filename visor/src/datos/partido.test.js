import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  buscarCuadro, candidatosUnion, crearModelo, dorsal, mapaCalor, pendientes, posesion, redDePases, revisionVacia, validar,
} from './partido.js'
import { descartar, estadoEvento, ponerNombre, unir } from './revision.js'

const datos = validar(JSON.parse(readFileSync(new URL('../../public/ejemplo/partido.json', import.meta.url))))

describe('partido de ejemplo', () => {
  const m = crearModelo(datos)

  it('la posesión coincide con la del analizador', () => {
    const r = datos.resumen.posesion
    expect(m.posesion.A_pct).toBeCloseTo(r.A_pct, 0)
    expect(m.posesion.cobertura_pct).toBeCloseTo(r.cobertura_pct, 0)
    const suma = m.posesion.porMinuto.reduce((s, x) => s + x.A + x.B, 0)
    expect(suma).toBeCloseTo(m.posesion.segundos.A + m.posesion.segundos.B, 3)
  })

  it('los pases y recuperaciones coinciden con el analizador', () => {
    expect(m.porEquipo.A.pases).toBe(datos.resumen.pases.A)
    expect(m.porEquipo.B.recuperaciones).toBe(datos.resumen.recuperaciones.B)
  })

  it('el mapa de calor suma los segundos jugados', () => {
    const p = m.personas.find((x) => x.rol === 'jugador')
    const g = mapaCalor(m, (id) => m.raiz(id) === p.raiz)
    const total = g.valores.reduce((s, v) => s + v, 0)
    expect(total).toBeGreaterThan(p.segundos * 0.9)
    expect(total).toBeLessThan(p.segundos * 1.1)
  })

  it('buscar el cuadro de un tiempo', () => {
    expect(buscarCuadro(m.cuadros, -5)).toBe(0)
    expect(m.cuadros[buscarCuadro(m.cuadros, 61.04)][0]).toBeCloseTo(61.0, 5)
    expect(buscarCuadro(m.cuadros, 1e9)).toBe(m.cuadros.length - 1)
  })

  it('red de pases: sólo compañeros, con la cantidad de pases', () => {
    const red = redDePases(m, 'A')
    const total = red.aristas.reduce((s, a) => s + a.n, 0)
    expect(total).toBeLessThanOrEqual(m.porEquipo.A.pases)
    expect(total).toBeGreaterThan(0)
  })
})

describe('revisión', () => {
  it('poner nombre baja los pendientes', () => {
    let rev = revisionVacia()
    const m0 = crearModelo(datos, rev)
    const p = pendientes(m0).identidades[0]
    rev = ponerNombre(rev, p.raiz, 'Juan')
    const m1 = crearModelo(datos, rev)
    expect(pendientes(m1).identidades.length).toBe(pendientes(m0).identidades.length - 1)
    expect(m1.persona(p.raiz).etiqueta).toBe('Juan')
    expect(rev.plantel).toContain('Juan')
  })

  it('unir dos seguimientos suma sus números y no deja pases a sí mismo', () => {
    const m0 = crearModelo(datos)
    // en el ejemplo, un arquero y un árbitro nunca se cruzan con nadie de su "equipo": buscamos un par posible
    const corto = m0.personas.find((p) => candidatosUnion(m0, p).length > 0)
    const otro = candidatosUnion(m0, corto)[0].persona
    expect(otro).toBeTruthy()
    const m1 = crearModelo(datos, unir(revisionVacia(), corto.raiz, otro.raiz))
    const unido = m1.persona(otro.raiz)
    expect(unido.ids.length).toBe(2)
    expect(unido.segundos).toBeCloseTo(corto.segundos + otro.segundos, 3)
    expect(m1.vigentes.every((e) => e.tipo === 'remate' || e.tipo === 'saque' || e.de !== e.a)).toBe(true)
  })

  it('no ofrece unir a dos que estuvieron juntos en cancha', () => {
    const m0 = crearModelo(datos)
    const titulares = m0.personas.filter((p) => p.rol === 'jugador' && p.segundos > 290)
    for (const p of titulares) {
      expect(candidatosUnion(m0, p).some((o) => titulares.includes(o.persona))).toBe(false)
    }
  })

  it('un remate descartado no cuenta; un gol confirmado sí', () => {
    const m0 = crearModelo(datos)
    const rem = m0.eventos.filter((e) => e.tipo === 'remate')
    let rev = estadoEvento(revisionVacia(), rem[0].id_evento, 'descartado')
    rev = estadoEvento(rev, rem[1].id_evento, 'gol')
    const m1 = crearModelo(datos, rev)
    const eq0 = rem[0].equipo
    const eq1 = rem[1].equipo
    expect(m1.porEquipo[eq0].remates).toBe(m0.porEquipo[eq0].remates - 1)
    expect(m1.porEquipo[eq1].goles).toBe(1)
  })

  it('la primera sugerencia para unir es la más cercana en tiempo y lugar', () => {
    const m0 = crearModelo(datos)
    for (const p of m0.personas.filter((x) => x.rol === 'jugador' && x.segundos < 120)) {
      const c = candidatosUnion(m0, p)
      if (c.length > 1) expect(c[0].puntaje).toBeLessThanOrEqual(c[1].puntaje)
    }
  })

  it('descartar a alguien lo saca de los totales', () => {
    const m0 = crearModelo(datos)
    const p = m0.personas.find((x) => x.equipo === 'A' && x.rol === 'jugador')
    const m1 = crearModelo(datos, descartar(revisionVacia(), p.raiz))
    expect(m1.porEquipo.A.distancia_m).toBeCloseTo(m0.porEquipo.A.distancia_m - p.distancia_m, 1)
  })
})

describe('validar', () => {
  it('avisa si le pasan un datos.json', () => {
    expect(() => validar({ cuadros: [], resumen: {} })).toThrow(/partido.json/)
  })
  it('posesión sin controles', () => {
    expect(posesion([], 0, 100).A_pct).toBe(null)
  })
})

describe('mismo nombre, mismo jugador', () => {
  const base = crearModelo(datos)
  const [a, b] = base.personas
    .filter((p) => p.rol === 'jugador' && p.equipo === 'A')
    .flatMap((p, i, l) => l.slice(i + 1).map((q) => [p, q]))
    .find(([p, q]) => !p.intervalos.some(([i1, f1]) => q.intervalos.some(([i2, f2]) => i1 < f2 && i2 < f1)))

  it('dos tramos con el mismo nombre se cuentan como uno', () => {
    let rev = ponerNombre(revisionVacia(), a.raiz, 'Matoff')
    rev = ponerNombre(rev, b.raiz, ' matoff ')
    const m = crearModelo(datos, rev)
    const juntos = m.personas.filter((p) => p.nombre.trim().toLowerCase() === 'matoff')
    expect(juntos).toHaveLength(1)
    expect(juntos[0].segundos).toBeCloseTo(a.segundos + b.segundos, 3)
    expect(juntos[0].raices.sort()).toEqual([a.raiz, b.raiz].sort())
    expect(juntos[0].conflicto).toBe(false)
    expect(m.persona(Number(b.ids[0])).raiz).toBe(juntos[0].raiz)
  })

  it('el rol es el de la mayor parte del tiempo', () => {
    const arq = base.personas.find((p) => p.rol === 'arquero' && p.equipo === 'A')
    let rev = ponerNombre(revisionVacia(), a.raiz, 'Perviu')
    rev = ponerNombre(rev, arq.raiz, 'Perviu')
    const p = crearModelo(datos, rev).personas.find((x) => x.nombre === 'Perviu')
    expect(p.rol).toBe(arq.segundos > a.segundos ? 'arquero' : 'jugador')
  })

  it('mismo nombre en dos tramos a la vez: se avisa', () => {
    const otro = base.personas.find((p) => p.raiz !== a.raiz && p.equipo === 'A' && p.rol === 'jugador' &&
      p.intervalos.some(([i1, f1]) => a.intervalos.some(([i2, f2]) => i1 < f2 - 1 && i2 < f1 - 1)))
    let rev = ponerNombre(revisionVacia(), a.raiz, 'Mack')
    rev = ponerNombre(rev, otro.raiz, 'Mack')
    expect(crearModelo(datos, rev).personas.find((x) => x.nombre === 'Mack').conflicto).toBe(true)
  })
})

describe('sugerencias por parecido de apariencia', () => {
  it('el más parecido sube y se marca', () => {
    const base = crearModelo(datos)
    // una persona cuya tercera sugerencia queda a menos de 20 s de la primera
    const p = base.personas.find((x) => {
      const c = candidatosUnion(base, x)
      return c.length >= 3 && c[2].puntaje - c[0].puntaje < 20
    })
    const tercero = candidatosUnion(base, p)[2].persona
    const parecidos = { [p.ids[0]]: [[Number(tercero.ids[0]), 0.95]] }
    const m = crearModelo({ ...datos, parecidos, umbral_parecido: 0.8 })
    const con = candidatosUnion(m, m.personas.find((x) => x.raiz === p.raiz))
    expect(con[0].persona.raiz).toBe(tercero.raiz)
    expect(con[0].nivel).toBe('muy')
    expect(con[1].nivel).toBeNull() // sin dato de parecido no se marca
  })
})

describe('sugerencias por dorsal leído', () => {
  it('el mismo dorsal sube, uno distinto baja', () => {
    const base = crearModelo(datos)
    const p = base.personas.find((x) => candidatosUnion(base, x).length >= 3)
    const c = candidatosUnion(base, p)
    const [primero, tercero] = [c[0].persona, c[2].persona]
    const d = (n) => ({ numero: n, votos: 3, parte: 1, intentos: 10 })
    const dorsales = { [p.ids[0]]: d('10'), [tercero.ids[0]]: d('10'), [primero.ids[0]]: d('7') }
    const m = crearModelo({ ...datos, dorsales })
    const yo = m.personas.find((x) => x.raiz === p.raiz)
    expect(dorsal(m, yo).numero).toBe('10')
    const con = candidatosUnion(m, yo)
    const lugar = (raiz) => con.findIndex((x) => x.persona.raiz === raiz)
    expect(lugar(tercero.raiz)).toBeLessThan(2)
    expect(con[lugar(tercero.raiz)].mismoDorsal).toBe(true)
    expect(con[lugar(primero.raiz)].mismoDorsal).toBe(false)
    expect(lugar(primero.raiz)).toBeGreaterThan(0)
  })
})

describe('goles deducidos del saque del medio', () => {
  it('cuentan como probables hasta que se confirman o se descartan', () => {
    const m0 = crearModelo(datos)
    const probables = m0.eventos.filter((e) => e.gol_probable)
    expect(probables.length).toBeGreaterThan(0)
    const total = (m) => m.porEquipo.A.goles_probables + m.porEquipo.B.goles_probables
    expect(total(m0)).toBe(probables.length)
    const g = probables[0]
    const m1 = crearModelo(datos, estadoEvento(revisionVacia(), g.id_evento, 'gol'))
    expect(total(m1)).toBe(probables.length - 1)
    expect(m1.porEquipo[g.equipo].goles).toBe(1)
    const m2 = crearModelo(datos, estadoEvento(revisionVacia(), g.id_evento, 'descartado'))
    expect(total(m2)).toBe(probables.length - 1)
    expect(m2.porEquipo[g.equipo].goles).toBe(0)
    // los saques están en la lista de jugadas, sin jugador "de" ni "a"
    expect(m0.eventos.some((e) => e.tipo === 'saque')).toBe(true)
  })
})
