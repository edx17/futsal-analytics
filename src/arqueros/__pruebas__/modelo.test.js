import { describe, it, expect } from 'vitest';
import {
  ZONAS, etiquetaZona, normalizarArquero, arqueroVacio, zonasTapadas, textoPecheras, distanciaM, materialesDelDibujo,
  textoQuienes, destinoRemate, normalizarSesion, materialesSesion, minutosSesion, rematesSesion, cargaSesion, registrar, conteo, efectividad, totalArquero,
} from '../modelo';

const porId = {
  a: { id: 'a', duracion_estimada: 10, intensidad_rpe: 4, arquero: { series: 2, reps: 8, materiales: { pelotas: 6, escalera: 1 } } },
  b: { id: 'b', duracion_estimada: 15, intensidad_rpe: 8, arquero: { series: 3, reps: 6, materiales: { pelotas: 12, conos: 2, pecheras: 1 } } },
};

describe('arco', () => {
  it('9 zonas numeradas desde el campo', () => {
    expect(ZONAS).toHaveLength(9);
    expect(etiquetaZona(1)).toBe('1 · alta izq.');
    expect(etiquetaZona(9)).toBe('9 · baja der.');
  });
  it('una pechera tapa la zona alta y la media de su franja', () => {
    expect(zonasTapadas(['centro'])).toEqual([2, 5]);
    expect(zonasTapadas(['izq', 'der'])).toEqual([1, 3, 4, 6]);
    expect(textoPecheras(['centro'])).toContain('zonas 2 y 5');
    expect(textoPecheras([])).toBe('');
  });
});

describe('ficha de la tarea', () => {
  it('normaliza lo que viene de la base', () => {
    expect(normalizarArquero(null)).toEqual(arqueroVacio());
    const a = normalizarArquero({ zonas: [9, '1', 1, 12], temas: ['Remate', 'Otra'], pecheras: ['centro', 'x'], arqueros: 9, materiales: { pelotas: '12', conos: 0, raro: 3 }, elementos: [{ tipo: 'pelota', x: 40, y: -1 }, { tipo: 'nave' }] });
    expect(a.zonas).toEqual([1, 9]);
    expect(a.temas).toEqual(['Remate']);
    expect(a.pecheras).toEqual(['centro']);
    expect(a.arqueros).toBe(4);
    expect(a.materiales).toEqual({ pelotas: 12 });
    expect(a.elementos).toEqual([{ tipo: 'pelota', x: 10, y: 0 }]);
  });
  it('distancia y materiales del dibujo', () => {
    expect(distanciaM({ x: 0, y: 6 })).toBe(6);
    expect(distanciaM({ x: -3, y: 7.5 })).toBe(8);
    expect(materialesDelDibujo([{ tipo: 'pelota' }, { tipo: 'pelota' }, { tipo: 'cono' }, { tipo: 'arquero' }])).toEqual({ pelotas: 2, conos: 1 });
  });
});

describe('sesión', () => {
  const bloques = [{ id: '1', tarea_id: 'a' }, { id: '2', tarea_id: 'b', minutos: 20 }];
  it('suma minutos y remates, y el material es el máximo por tarea', () => {
    expect(minutosSesion(bloques, porId)).toBe(30);
    expect(rematesSesion(bloques, porId)).toBe(34);
    expect(materialesSesion(bloques, porId)).toEqual({ pelotas: 12, escalera: 1, conos: 2, pecheras: 1 });
  });
  it('carga con el RPE pesado por minutos', () => {
    expect(cargaSesion(bloques, porId)).toBe('Media-Alta'); // (10·4 + 20·8) / 30 = 6,7
    expect(cargaSesion([], porId)).toBe('Media');
  });
  it('normaliza y descarta bloques sin tarea', () => {
    const s = normalizarSesion({ hora: '18:30:00', bloques: [{ tarea_id: 'a', momento: 'x' }, { momento: 'tecnica' }], arqueros: [5] });
    expect(s.hora).toBe('18:30');
    expect(s.bloques).toHaveLength(1);
    expect(s.bloques[0].momento).toBe('tecnica');
    expect(s.arqueros).toEqual(['5']);
  });
});

describe('registro en la cancha', () => {
  it('suma y resta sin bajar de cero, sin tocar el original', () => {
    const r0 = {};
    let r = registrar(r0, '2', 'j1', 'limpia');
    r = registrar(r, '2', 'j1', 'limpia');
    r = registrar(r, '2', 'j1', 'gol');
    r = registrar(r, '2', 'j1', 'rebote', -1);
    expect(r0).toEqual({});
    expect(conteo(r, '2', 'j1')).toEqual({ limpia: 2, rebote: 0, gol: 1 });
    expect(efectividad(conteo(r, '2', 'j1'))).toBe(67);
    expect(efectividad(conteo(r, '2', 'j2'))).toBeNull();
  });
  it('total por arquero entre bloques', () => {
    let r = registrar({}, '1', 'j1', 'limpia');
    r = registrar(r, '2', 'j1', 'gol');
    r = registrar(r, '2', 'j2', 'limpia');
    expect(totalArquero(r, 'j1')).toEqual({ limpia: 1, rebote: 0, gol: 1 });
  });
});

describe('ajustes de la ficha', () => {
  it('«Situacional» de antes pasa a «Analítico» y el lanzador viejo a la lista', () => {
    const a = normalizarArquero({ momento: 'situacional', lanzador: 'Otro arquero' });
    expect(a.momento).toBe('analitico');
    expect(a.lanzadores).toEqual(['Otro arquero']);
  });
  it('los arqueros por nombre cuentan solos', () => {
    const a = normalizarArquero({ arqueros_ids: [3, 7], arqueros_nombres: ['Pérez', 'Gómez'], lanzadores: ['Entrenador', 'Jugador de campo'] });
    expect(a.arqueros).toBe(2);
    expect(textoQuienes(a)).toBe('Pérez, Gómez · patea entrenador / jugador de campo');
  });
  it('los remates se reparten entre las franjas marcadas; sin zonas, al palo lejano', () => {
    expect([0, 1, 2].map((k) => destinoRemate({ x: 0, y: 6 }, k, [1, 9]))).toEqual([-1, 1, -1]);
    expect(destinoRemate({ x: -8, y: 0 }, 0, [])).toBe(1.1);
    expect(destinoRemate({ x: 5, y: 4 }, 0, [])).toBe(-1.1);
    expect(destinoRemate({ x: 0, y: 7 }, 0, [])).toBe(0);
  });
});

describe('contenidos y situaciones', () => {
  it('los nombres de antes pasan a los nuevos y los que no existen más se sacan', () => {
    const a = normalizarArquero({ temas: ['1v1 / achique', 'Caída / suelo', 'Reacción', 'Blocaje'], situaciones: ['ABP en contra', 'Ataque posicional rival', 'Remate de media distancia', '5v4'] });
    expect(a.temas).toEqual(['Achique', 'Caídas', 'Blocaje']);
    expect(a.situaciones).toEqual(['ABP', 'Ataque posicional', '5v4']);
  });

  it('guarda los trazos a mano y el mini-arco, y descarta lo inválido', () => {
    const a = normalizarArquero({
      elementos: [{ tipo: 'miniarco', x: 3, y: 8 }],
      trazos: [{ tipo: 'balon', puntos: [[0, 2], [30, 4]] }, { tipo: 'mov', puntos: [[1, 1]] }, { tipo: 'otro', puntos: [[0, 0], [1, 1]] }],
    });
    expect(a.elementos).toEqual([{ tipo: 'miniarco', x: 3, y: 8 }]);
    expect(a.trazos).toEqual([{ tipo: 'balon', puntos: [[0, 2], [10, 4]] }]);
    expect(materialesDelDibujo(a.elementos)).toEqual({ miniarco: 1 });
    expect(arqueroVacio().trazos).toEqual([]);
  });

  it('respeta el destino elegido de cada remate', () => {
    expect(destinoRemate({ x: -5, y: 6, destino: 'primer' }, 0, [])).toBeCloseTo(-1.1);
    expect(destinoRemate({ x: -5, y: 6, destino: 'segundo' }, 0, [3])).toBeCloseTo(1.1);
    expect(destinoRemate({ x: 5, y: 6, destino: 'centro' }, 0, [])).toBe(0);
    expect(destinoRemate({ x: 5, y: 6 }, 0, [])).toBeCloseTo(-1.1);
    const a = normalizarArquero({ elementos: [{ tipo: 'pelota', x: 1, y: 6, destino: 'primer' }, { tipo: 'pelota', x: 1, y: 6, destino: 'x' }] });
    expect(a.elementos.map((e) => e.destino)).toEqual(['primer', undefined]);
  });
});
