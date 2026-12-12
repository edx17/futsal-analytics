import { describe, it, expect } from 'vitest';
import { BLOQUES, BLOQUES_ARQUERO, TRANSVERSALES, bloquesDeEtapa, bloquesParaCierre, bloquesDePuesto, transversalesDe, VERSION_RUBRICA, PUESTOS } from '../rubrica';
import { CONFIG_DEFAULT, resolverConfig, erroresDeConfig, distintosDelDefault, restaurar, aPaso } from '../configDefault';
import * as configMod from '../configDefault';
import { edadRelativa } from '../edadRelativa';
import { evaluarCandidato, semaforo, simular, ejesRadar } from '../evaluacionPrueba';

/* Puntúa todos los criterios de los bloques pedidos con el mismo número, para un evaluador. */
const cargar = (ev, bloques, puntaje) => bloques.flatMap((id) => {
  const b = [...BLOQUES, ...TRANSVERSALES].find((x) => x.id === id);
  return b.criterios.map((c) => ({ evaluador_id: ev, bloque: id, criterio: c.id, puntaje: typeof puntaje === 'function' ? puntaje(id) : puntaje }));
});
const ETAPA1 = ['sin_pelota', 'con_pelota', 'finalizacion', 'transiciones', 'tarea_jugada', 'inteligencia_juego', 'actitud'];

describe('pruebas: la rúbrica', () => {
  it('cada criterio tiene descriptores 1/3/5 e ids únicos dentro del bloque', () => {
    expect(VERSION_RUBRICA).toBe(2);
    [...BLOQUES, ...BLOQUES_ARQUERO, ...TRANSVERSALES, ...transversalesDe('Arquero')].forEach((b) => {
      expect(b.id).toMatch(/^[a-z_]+$/);
      const ids = b.criterios.map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
      b.criterios.forEach((c) => { expect(c.id).toMatch(/^[a-z_]+$/); expect(Object.keys(c.descriptores)).toEqual(['1', '3', '5']); });
    });
  });
  it('la etapa 1 no tiene juego real; la 2 sí; los transversales en las dos', () => {
    expect(bloquesDeEtapa(1).map((b) => b.id)).toEqual(ETAPA1);
    expect(bloquesDeEtapa(2).map((b) => b.id)).toEqual(['juego_real', 'inteligencia_juego', 'actitud']);
    expect(bloquesParaCierre(1).some((b) => b.id === 'juego_real')).toBe(false);
    expect(bloquesParaCierre(2)).toHaveLength(8);
  });
  it('el arquero tiene su rúbrica en la etapa 1; comparte juego real y transversales', () => {
    expect(PUESTOS).toEqual(['Cierre', 'Ala', 'Pivot', 'Arquero']);
    expect(bloquesDeEtapa(1, 'Arquero').map((b) => b.id)).toEqual([
      'arq_activacion', 'arq_paradas', 'arq_uno_contra_uno', 'arq_juego_pies', 'arq_saque', 'arq_transiciones', 'arq_tarea_jugada', 'inteligencia_juego', 'actitud']);
    expect(bloquesDeEtapa(2, 'Arquero').map((b) => b.id)).toEqual(['juego_real', 'inteligencia_juego', 'actitud']);
    expect(transversalesDe('Arquero').find((t) => t.id === 'actitud').criterios.map((c) => c.id)).toContain('reaccion_gol');
    expect(transversalesDe('Ala').find((t) => t.id === 'actitud').criterios.map((c) => c.id)).not.toContain('reaccion_gol');
    // cada bloque del puesto tiene su peso por defecto
    PUESTOS.forEach((p) => bloquesDePuesto(p).forEach((b) => expect(CONFIG_DEFAULT.ponderaciones[p][b.id], `${p}.${b.id}`).toBeGreaterThan(0)));
    expect(CONFIG_DEFAULT.bloques_clave.Arquero).toBe('arq_paradas');
  });
});

describe('pruebas: configuración', () => {
  it('categoría > club > defaults', () => {
    expect(resolverConfig([], 'Primera').fuente).toBe('default');
    const filas = [
      { categoria: null, version: 3, umbrales: { incorporar: 4 }, ponderaciones: { Ala: { finalizacion: 1.5 } }, bloques_clave: {} },
      { categoria: 'Primera', version: 2, umbrales: { divergencia_min: 1 }, ponderaciones: {}, bloques_clave: { Pivot: 'tarea_jugada' } },
    ];
    const deCat = resolverConfig(filas, 'Primera');
    expect(deCat.fuente).toBe('categoria');
    expect(deCat.config.umbrales).toMatchObject({ incorporar: 4, divergencia_min: 1, seguir_observando: 3 });
    expect(deCat.config.ponderaciones.Ala.finalizacion).toBe(1.5);
    expect(deCat.config.bloques_clave.Pivot).toBe('tarea_jugada');
    expect(resolverConfig(filas, 'Reserva')).toMatchObject({ fuente: 'club', fila: { version: 3 } });
  });
  it('valida pesos, umbrales y bloque clave', () => {
    expect(erroresDeConfig(CONFIG_DEFAULT)).toEqual({});
    const mal = restaurar(CONFIG_DEFAULT);
    mal.ponderaciones.Cierre.sin_pelota = 2.5;
    mal.umbrales.incorporar = 3;
    mal.bloques_clave.Ala = 'volar';
    expect(Object.keys(erroresDeConfig(mal)).sort()).toEqual(['Cierre.sin_pelota', 'clave.Ala', 'umbrales.incorporar']);
    const mal2 = restaurar(CONFIG_DEFAULT); mal2.bloques_clave.Arquero = 'transiciones';   // es de campo, no del arquero
    expect(Object.keys(erroresDeConfig(mal2))).toEqual(['clave.Arquero']);
  });
  it('marca lo distinto al default y restaura por puesto o todo', () => {
    const c = restaurar(CONFIG_DEFAULT);
    c.ponderaciones.Pivot.finalizacion = 1.2; c.umbrales.divergencia_min = 3;
    expect([...distintosDelDefault(c)].sort()).toEqual(['Pivot.finalizacion', 'umbrales.divergencia_min']);
    expect(distintosDelDefault(restaurar(c, 'Pivot')).has('Pivot.finalizacion')).toBe(false);
    expect(distintosDelDefault(restaurar(c)).size).toBe(0);
    expect(aPaso(1.2500001)).toBe(1.3);
  });
});

describe('pruebas: edad relativa', () => {
  it('trimestre y edad decimal a la fecha de la prueba', () => {
    expect(edadRelativa('2010-02-15', '2026-11-13')).toMatchObject({ trimestre: 1, etiqueta: 'Q1', edad: 16.7 });
    expect(edadRelativa('2010-11-30', '2026-11-13')).toMatchObject({ trimestre: 4, edad: 15.9 });
    expect(edadRelativa(null)).toBeNull();
  });
});

describe('pruebas: el motor', () => {
  const config = restaurar(CONFIG_DEFAULT);
  it('promedia por criterio entre evaluadores, pondera por puesto y da el semáforo', () => {
    const ev = [...cargar('a', ETAPA1, 4), ...cargar('b', ETAPA1, 4)];
    const r = evaluarCandidato({ evaluaciones: ev, puesto: 'Ala', config, etapa: 1 });
    expect(r).toMatchObject({ evaluadores: 2, suficiente: true, puntaje: 4, recomendacion: 'incorporar', limitadoPorBloqueClave: false });
    expect(r.divergencias).toEqual([]);
    expect(r.bloques.find((b) => b.id === 'juego_real')).toBeUndefined();
  });
  it('el peso cambia el resultado: un pivot que no define cae más que un ala', () => {
    const p = (id) => (id === 'finalizacion' ? 1 : 4);
    const ev = [...cargar('a', ETAPA1, p), ...cargar('b', ETAPA1, p)];
    const ala = evaluarCandidato({ evaluaciones: ev, puesto: 'Ala', config, etapa: 1 });
    const pivot = evaluarCandidato({ evaluaciones: ev, puesto: 'Pivot', config, etapa: 1 });
    expect(pivot.puntaje).toBeLessThan(ala.puntaje);
    expect(pivot.limitadoPorBloqueClave).toBe(false); // ya no llega a "incorporar"
    expect(pivot.aMejorar[0]).toMatchObject({ id: 'finalizacion', puntaje: 1 });
  });
  it('el bloque clave flojo limita a "seguir observando"', () => {
    const p = (id) => (id === 'transiciones' ? 2 : 5);
    const ev = [...cargar('a', ETAPA1, p), ...cargar('b', ETAPA1, p)];
    const r = evaluarCandidato({ evaluaciones: ev, puesto: 'Cierre', config, etapa: 1 });
    expect(r.puntaje).toBeGreaterThanOrEqual(3.8);
    expect(r).toMatchObject({ recomendacion: 'observar', limitadoPorBloqueClave: true, bloqueClave: { id: 'transiciones', puntaje: 2 } });
  });
  it('marca divergencia y avisa si falta un evaluador', () => {
    const ev = [...cargar('a', ['con_pelota'], 5), ...cargar('b', ['con_pelota'], 2)];
    const r = evaluarCandidato({ evaluaciones: ev, puesto: 'Ala', config, etapa: 1 });
    expect(r.divergencias).toEqual([{ id: 'con_pelota', nombre: 'Activación con pelota', diferencia: 3 }]);
    const dos = restaurar(config); dos.umbrales.evaluadores_min = 2;
    expect(evaluarCandidato({ evaluaciones: cargar('a', ['con_pelota'], 5), puesto: 'Ala', config: dos, etapa: 1 }).suficiente).toBe(false);
  });
  it('el mínimo de evaluadores es configurable: con 1 alcanza con el DT', () => {
    const solo = restaurar(config); solo.umbrales.evaluadores_min = 1;
    const r = evaluarCandidato({ evaluaciones: cargar('dt', ETAPA1, 4), puesto: 'Ala', config: solo, etapa: 1 });
    expect(r).toMatchObject({ evaluadores: 1, minimoEvaluadores: 1, suficiente: true, divergencias: [] });
    const mal = restaurar(config); mal.umbrales.evaluadores_min = 1.5;
    expect(Object.keys(erroresDeConfig(mal))).toEqual(['umbrales.evaluadores_min']);
    mal.umbrales.evaluadores_min = 0;
    expect(Object.keys(erroresDeConfig(mal))).toEqual(['umbrales.evaluadores_min']);
  });
  it('la etapa 2 suma el juego real; sin puntajes no hay recomendación', () => {
    const ev = [...cargar('a', [...ETAPA1, 'juego_real'], 3), ...cargar('b', [...ETAPA1, 'juego_real'], 3)];
    expect(evaluarCandidato({ evaluaciones: ev, puesto: 'Ala', config, etapa: 2 }).bloques.find((b) => b.id === 'juego_real').puntaje).toBe(3);
    expect(evaluarCandidato({ evaluaciones: [], puesto: 'Ala', config, etapa: 1 })).toMatchObject({ puntaje: null, recomendacion: null });
    expect(semaforo(2.99, config)).toEqual({ recomendacion: 'no_incorporar', limitadoPorBloqueClave: false });
    expect(semaforo(3, config).recomendacion).toBe('observar');
  });
  it('arquero: sus bloques, su bloque clave y sus datos objetivos', () => {
    const ARQ1 = bloquesDeEtapa(1, 'Arquero').map((b) => b.id);
    const p = (id) => (id === 'arq_paradas' ? 2 : 5);
    const conDatos = (ev) => [...cargar(ev, [], 0), ...ARQ1.flatMap((id) => {
      const b = [...BLOQUES_ARQUERO, ...transversalesDe('Arquero')].find((x) => x.id === id);
      return b.criterios.map((c) => ({ evaluador_id: ev, bloque: id, criterio: c.id, puntaje: p(id),
        dato_objetivo: c.id === 'remate_bajo' ? { remates: ev === 'a' ? 10 : 8, atajadas: 6 } : null }));
    })];
    const r = evaluarCandidato({ evaluaciones: [...conDatos('a'), ...conDatos('b')], puesto: 'Arquero', config, etapa: 1 });
    expect(r.bloques.map((b) => b.id)).toEqual(ARQ1);
    expect(r).toMatchObject({ recomendacion: 'observar', limitadoPorBloqueClave: true, bloqueClave: { id: 'arq_paradas', puntaje: 2 } });
    expect(r.objetivos).toEqual([{ bloque: 'arq_paradas', criterio: 'remate_bajo', etiqueta: 'Atajadas / remates al arco', total: 10, logrados: 6, pct: 60 }]);
    expect(ejesRadar(r).map((e) => e.nombre)).toContain('Paradas');
  });
  it('los puntajes de campo no cuentan para un arquero (y al revés)', () => {
    const r = evaluarCandidato({ evaluaciones: [...cargar('a', ETAPA1, 5), ...cargar('b', ETAPA1, 5)], puesto: 'Arquero', config, etapa: 1 });
    expect(r.bloques.filter((b) => !b.transversal).every((b) => b.puntaje == null)).toBe(true);
  });
  it('la simulación muestra quién cambia de recomendación', () => {
    const ev = [...cargar('a', ETAPA1, 4), ...cargar('b', ETAPA1, 4)];
    const mas = restaurar(config); mas.umbrales.incorporar = 4.5; mas.umbrales.seguir_observando = 3.5;
    const s = simular([{ candidato: { id: 'x', puesto_principal: 'Ala' }, evaluaciones: ev, etapa: 1 }], config, mas);
    expect(s[0]).toMatchObject({ actual: { recomendacion: 'incorporar' }, nueva: { recomendacion: 'observar' }, cambia: true });
    expect(ejesRadar(evaluarCandidato({ evaluaciones: ev, puesto: 'Ala', config, etapa: 1 })).map((e) => e.id))
      .toEqual(['sin_pelota', 'con_pelota', 'finalizacion', 'transiciones', 'tarea_jugada']);
  });
});

describe('pruebas: ligas y evaluadores por puesto', () => {
  const { minimoDelPuesto, asignadoDelPuesto, ligasSugeridas } = configMod;

  it('la lista de ligas de la categoría pisa a la del club; sin lista propia, vale la del club', () => {
    const club = { categoria: null, ligas: [{ nombre: 'AFA', minimo: 3.8 }, { nombre: 'Futsala', minimo: 3.2 }] };
    const cat = { categoria: 'Tercera', ligas: [{ nombre: 'LAMBA', minimo: 3 }] };
    expect(resolverConfig([club], 'Primera').config.ligas.map((l) => l.nombre)).toEqual(['AFA', 'Futsala']);
    expect(resolverConfig([club, cat], 'Tercera').config.ligas.map((l) => l.nombre)).toEqual(['LAMBA']);
    expect(resolverConfig([club, { categoria: 'Tercera', ligas: [] }], 'Tercera').config.ligas).toHaveLength(2);
  });

  it('sugiere las ligas que alcanza el puntaje, nunca con "No incorporar"', () => {
    const config = { ligas: [{ nombre: 'AFA', minimo: 3.8 }, { nombre: 'Futsala', minimo: 3.2 }, { nombre: 'LAMBA', minimo: 2.5 }] };
    expect(ligasSugeridas(config, { puntaje: 3.5, recomendacion: 'observar' })).toEqual(['Futsala', 'LAMBA']);
    expect(ligasSugeridas(config, { puntaje: 4.1, recomendacion: 'incorporar' })).toEqual(['AFA', 'Futsala', 'LAMBA']);
    expect(ligasSugeridas(config, { puntaje: 2.8, recomendacion: 'no_incorporar' })).toEqual([]);
    expect(ligasSugeridas(config, { puntaje: null })).toEqual([]);
  });

  it('el mínimo de evaluadores se puede fijar por puesto; de fábrica alcanza con 1', () => {
    const base = resolverConfig([], 'Primera').config;
    expect(minimoDelPuesto(base, 'Arquero')).toBe(1);
    const c = resolverConfig([{ categoria: null, evaluadores_puesto: { Arquero: { min: null, asignado: 'ent-arq' }, Pivot: { min: 3 } } }], 'Primera').config;
    expect(minimoDelPuesto(c, 'Arquero')).toBe(1);
    expect(asignadoDelPuesto(c, 'Arquero')).toBe('ent-arq');
    expect(minimoDelPuesto(c, 'Pivot')).toBe(3);
    expect(minimoDelPuesto(c, 'Ala')).toBe(1);
    expect(asignadoDelPuesto(c, 'Ala')).toBeNull();
  });

  it('valida ligas y mínimos, y restaurar defaults no borra ligas ni asignados', () => {
    const c = resolverConfig([], 'Primera').config;
    c.ligas = [{ nombre: 'AFA', minimo: 3.8 }, { nombre: 'afa', minimo: 3 }, { nombre: '', minimo: 3 }, { nombre: 'X', minimo: 9 }];
    c.evaluadores_puesto.Arquero = { min: 7, asignado: 'ent-arq' };
    const e = erroresDeConfig(c);
    expect(Object.keys(e).sort()).toEqual(['evaluadores.Arquero', 'liga.1', 'liga.2', 'liga.3']);
    const r = restaurar(c);
    expect(r.ligas).toHaveLength(4);
    expect(r.evaluadores_puesto.Arquero.asignado).toBe('ent-arq');
    expect(r.ponderaciones).toEqual(CONFIG_DEFAULT.ponderaciones);
  });
});
