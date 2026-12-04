import { describe, it, expect } from 'vitest';
import { lecturaJugador } from '../informeDatos';

const base = {
  partidosJugados: 4, minutos: 96, impacto: 6.8, plusMinus: 2, esArqueroFijo: false, playstyles: [{ label: 'GOLEADOR' }],
  stats: { titularidades: 3, goles: 3, asistencias: 1, remates: 10, pctArco: 60, xG: 1.4, duelosDefTotales: 8, duelosDefGanados: 6, defPct: 75, recuperaciones: 5, perdidasPeligrosas: 1 },
  record: { pj: 4, pg: 2, pe: 1, pp: 1 },
};

describe('lecturaJugador', () => {
  it('cuenta minutos, goles, definición, duelos y +/-', () => {
    const { puntos } = lecturaJugador(base);
    expect(puntos[0]).toBe('Jugó 4 partidos y 96 minutos (3 de titular).');
    expect(puntos[1]).toContain('6.8: por encima de lo normal');
    expect(puntos.some((p) => p.includes('Hizo 3 goles y dio 1 asistencia, con 10 remates (60% al arco)'))).toBe(true);
    expect(puntos.some((p) => p.includes('Definió mejor de lo esperado'))).toBe(true);
    expect(puntos.some((p) => p.includes('2 goles más'))).toBe(true);
    expect(puntos.at(-1)).toBe('Su estilo: goleador.');
  });
  it('el arquero habla de atajadas', () => {
    const { puntos } = lecturaJugador({ ...base, esArqueroFijo: true, totalAtajadas: 1, totalGolesRecibidos: 2, pctAtajadas: '33.3', golesPrevenidos: '-0.80', playstyles: [] });
    expect(puntos.some((p) => p.includes('Atajó 1 tiro y le hicieron 2 goles (33.3% de atajadas)'))).toBe(true);
    expect(puntos.some((p) => p.includes('Recibió 0.8 goles más'))).toBe(true);
  });
  it('sin datos no dice nada', () => {
    expect(lecturaJugador({ vacio: true }).puntos).toEqual([]);
  });
});
