import { describe, it, expect } from 'vitest';
import { analizarABP } from '../engine';

const ev = (o) => ({ periodo: 'PT', minuto: 5, segundos: 0, zona_x_norm: 90, zona_y_norm: 10, ...o });

describe('analizarABP', () => {
  it('un córner nuestro que termina en gol a los 4 s cuenta remate y gol, a favor', () => {
    const r = analizarABP([ev({ accion: 'Córner', equipo: 'Propio' }), ev({ accion: 'Remate - Gol', equipo: 'Propio', segundos: 4 })], 'Propio');
    expect(r.totales.favor.corner).toMatchObject({ n: 1, remates: 1, goles: 1 });
    expect(r.zonas.favor.corner['Z4-I']).toMatchObject({ n: 1, remates: 1 });
  });
  it('la falta que cometemos es tiro libre en contra; la que nos hacen, a favor', () => {
    const r = analizarABP([ev({ accion: 'Falta cometida', equipo: 'Propio' }), ev({ accion: 'Falta recibida', equipo: 'Propio', minuto: 9 }), ev({ accion: 'Falta cometida', equipo: 'Rival', minuto: 12 })], 'Propio');
    expect(r.totales.contra.libre.n).toBe(1);
    expect(r.totales.favor.libre.n).toBe(2);
  });
  it('la ventaja no es pelota parada', () => {
    const r = analizarABP([ev({ accion: 'Falta cometida (Ventaja)', equipo: 'Rival' })], 'Propio');
    expect(r.totales.favor.libre).toBeUndefined();
  });
  it('un remate a los 15 s, o del otro equipo, no cuenta', () => {
    const r = analizarABP([ev({ accion: 'Lateral', equipo: 'Propio' }), ev({ accion: 'Remate - Atajado', equipo: 'Rival', segundos: 3 }), ev({ accion: 'Remate - Desviado', equipo: 'Propio', segundos: 15 })], 'Propio');
    expect(r.totales.favor.lateral).toMatchObject({ n: 1, remates: 0 });
  });
  it('el lateral del rival que termina en remate suyo va en contra con remate', () => {
    const r = analizarABP([ev({ accion: 'Lateral', equipo: 'Rival' }), ev({ accion: 'Remate - Atajado', equipo: 'Rival', segundos: 5 })], 'Propio');
    expect(r.totales.contra.lateral).toMatchObject({ n: 1, remates: 1 });
  });
  it('el mapa de siempre suma sólo lo de a favor', () => {
    const r = analizarABP([ev({ accion: 'Córner', equipo: 'Propio' }), ev({ accion: 'Córner', equipo: 'Rival' })], 'Propio');
    expect(r.mapaClasico['Z4-I']).toMatchObject({ favor: 1, rematesGenerados: 0 });
  });
});
