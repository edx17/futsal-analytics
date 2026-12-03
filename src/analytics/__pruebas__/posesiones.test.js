import { describe, it, expect } from 'vitest';
import { generarPosesiones } from '../posesiones';

const ev = (accion, minuto = 1, extra = {}) => ({ accion, minuto, equipo: 'Propio', zona_x: 70, zona_y: 50, ...extra });

describe('posesiones · cuándo termina un ataque', () => {
  it('el pase incompleto y el duelo ofensivo perdido cortan el ataque', () => {
    const p = generarPosesiones([
      ev('Pase Clave', 1), ev('Pase Incompleto', 1),
      ev('Recuperación', 2), ev('Duelo OFE Perdido', 2),
      ev('Recuperación', 3), ev('Remate - Atajado', 3),
    ]);
    expect(p.map((x) => x.resultado)).toEqual(['Pase Incompleto', 'Duelo OFE Perdido', 'Remate - Atajado']);
    expect(p.filter((x) => x.eventos.some((e) => e.accion.includes('Remate'))).length).toBe(1);
  });
  it('una recuperación con un ataque abierto cierra el anterior y abre uno nuevo', () => {
    const p = generarPosesiones([ev('Pase Clave', 1), ev('Recuperación', 2), ev('Remate - Gol', 2)]);
    expect(p).toHaveLength(2);
    expect(p[0].resultado).toBe('Sin registro');
    expect(p[1].resultado).toBe('Remate - Gol');
    expect(p[1].eventos.map((e) => e.accion)).toEqual(['Recuperación', 'Remate - Gol']);
  });
  it('las acciones de defensa y los cambios no abren ataques; si hay uno abierto, lo cierran', () => {
    const p = generarPosesiones([ev('Duelo DEF Ganado', 1), ev('Cambio', 1), ev('Falta cometida', 1), ev('Pase Clave', 2), ev('Duelo DEF Perdido', 3)]);
    expect(p).toHaveLength(1);
    expect(p[0].resultado).toBe('Defensa');
    expect(p[0].eventos.map((e) => e.accion)).toEqual(['Pase Clave']);
  });
  it('el remate sigue terminando el ataque y guarda su xG', () => {
    const [p] = generarPosesiones([ev('Recuperación', 1), ev('Remate - Desviado', 1, { zona_x: 90 })]);
    expect(p.resultado).toBe('Remate - Desviado');
    expect(p.xgGenerado).toBeGreaterThan(0);
  });
});

import { calcularXGEvento, calcularXGPartido, distanciaAlArco } from '../xg';

describe('xG · el detalle de remates suma lo mismo que el total', () => {
  it('cada remate con calcularXGEvento suma el xG del partido', () => {
    const remates = [
      { accion: 'Remate - Gol', equipo: 'Propio', zona_x: 92, zona_y: 50 },
      { accion: 'Remate - Atajado', equipo: 'Propio', zona_x: 70, zona_y: 30, origen_gol: 'Mano a Mano' },
      { accion: 'Remate - Desviado', equipo: 'Propio', zona_x: 60, zona_y: 80 },
    ];
    const suma = remates.reduce((t, r) => t + Number(calcularXGEvento(r).toFixed(2)), 0);
    expect(suma).toBeCloseTo(calcularXGPartido(remates), 1);
  });
  it('la distancia se mide al arco que ataca cada equipo', () => {
    expect(distanciaAlArco({ equipo: 'Propio', zona_x: 90, zona_y: 50 })).toBeCloseTo(4, 5);
    expect(distanciaAlArco({ equipo: 'Rival', zona_x: 10, zona_y: 50 })).toBeCloseTo(4, 5);
    expect(distanciaAlArco({ equipo: 'Propio', zona_x: null })).toBeNull();
  });
});
