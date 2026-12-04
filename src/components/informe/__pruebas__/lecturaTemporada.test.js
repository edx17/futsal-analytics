import { describe, it, expect } from 'vitest';
import { lecturaTemporada, coincideAccion } from '../informeDatos';

describe('lecturaTemporada', () => {
  const base = {
    statsEquipo: { victorias: 2, empates: 1, derrotas: 1, golesFavor: 9, golesContra: 5, xgTotal: 6, xgRival: 3 },
    historialPartidos: [{ resultado: 'V' }, { resultado: 'V' }, { resultado: 'E' }, { resultado: 'D' }],
    topGoleadores: [{ apellido: 'Perez', goles: 4 }], topAsistidores: [{ apellido: 'Gomez', asistencias: 0 }], partidosSinCaptura: 1,
  };
  it('cuenta puntos, goles y avisa los partidos sin datos', () => {
    const { puntos } = lecturaTemporada(base, { mejorGanando: 2, mejorInvicto: 3, peorSinGanar: 1 });
    expect(puntos[0]).toContain('Sacamos 7 de 12 puntos (58%)');
    expect(puntos[1]).toContain('diferencia de +4');
    expect(puntos.some((p) => p.includes('dominamos'))).toBe(true);
    expect(puntos.some((p) => p.includes('Goleador: PEREZ con 4 goles'))).toBe(true);
    expect(puntos.some((p) => p.includes('asistencias'))).toBe(false);
    expect(puntos.at(-1)).toContain('1 de los 4 partidos no tienen acciones');
  });
  it('sin partidos no dice nada', () => {
    expect(lecturaTemporada({ statsEquipo: { victorias: 0, empates: 0, derrotas: 0 } }).puntos).toEqual([]);
  });
});

describe('coincideAccion', () => {
  it('junta duelos directos e indirectos y busca el resto por nombre', () => {
    expect(coincideAccion('Duelo DEF Indirecto Ganado', 'DUELO_DEF_GAN')).toBe(true);
    expect(coincideAccion('Duelo DEF Perdido', 'DUELO_DEF_GAN')).toBe(false);
    expect(coincideAccion('Remate - Atajado', 'Remate')).toBe(true);
    expect(coincideAccion(null, 'Gol')).toBe(false);
  });
});
