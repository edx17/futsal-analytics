import { describe, it, expect } from 'vitest';
import { zonaDe, ladoDe, resumenZonas, lecturaRapida, ordenarCronologico, porcentaje } from '../informeDatos';

describe('informe del partido · zonas', () => {
  it('cuenta la franja desde el arco propio de cada equipo', () => {
    expect(zonaDe({ zona_x_norm: 10, zona_y_norm: 50 }, 'Propio').zona).toBe('Z1');
    expect(zonaDe({ zona_x_norm: 90, zona_y_norm: 50 }, 'Propio').zona).toBe('Z4');
    // El rival ataca hacia la izquierda: x = 90 es su salida.
    expect(zonaDe({ zona_x_norm: 90, zona_y_norm: 50 }, 'Rival').zona).toBe('Z1');
    expect(zonaDe({ zona_x: null }, 'Propio')).toBeNull();
  });
  it('el lado se mira hacia el arco que ataca cada equipo', () => {
    expect(ladoDe({ zona_x_norm: 50, zona_y_norm: 10 }, 'Propio')).toBe('izquierda');
    expect(ladoDe({ zona_x_norm: 50, zona_y_norm: 10 }, 'Rival')).toBe('derecha');
  });
  it('dice dónde se concentraron las acciones', () => {
    const evs = [{ zona_x_norm: 30, zona_y_norm: 50 }, { zona_x_norm: 40, zona_y_norm: 45 }, { zona_x_norm: 80, zona_y_norm: 10 }, { zona_x: null }];
    const r = resumenZonas(evs, 'Propio');
    expect(r.porZona).toEqual([0, 2, 0, 1]);
    expect(r.texto).toMatch(/^Más en Z2 elaboración \(67%\), sobre todo por el centro/);
    expect(r.texto).toMatch(/1 sin ubicación/);
    expect(resumenZonas([], 'Propio').texto).toBe('No hubo acciones de este tipo.');
  });
});

describe('informe del partido · lectura rápida', () => {
  const base = {
    marcadorReal: { propio: 3, rival: 1 }, xgPropio: 2.4, xgRival: 0.8, matchControl: 62, golesVsXg: 0.6,
    stats: { propio: { goles: 3, atajados: 5, remates: 14, perdidasPeligrosas: 4, rec: 10, recAltas: 3, rojas: 0 }, rival: { goles: 1, atajados: 2, remates: 6, rojas: 1 } },
    duelos: { ofensivos: { ganados: 6, total: 10 }, defensivos: { ganados: 9, total: 12 } },
  };
  it('redacta el partido con los números reales', () => {
    const l = lecturaRapida(base, 'Riestra');
    expect(l.resultado).toBe('Ganamos');
    expect(l.puntos[0]).toBe('Ganamos 3 a 1 contra Riestra.');
    expect(l.puntos).toContain('Controlamos el partido (índice de control 62%).');
    expect(l.puntos).toContain('Rematamos 14 veces (8 al arco) y el rival 6 (3 al arco).');
    expect(l.puntos.some((p) => p.includes('4 pérdidas peligrosas'))).toBe(true);
    expect(l.puntos).toContain('Ganamos 15 de 22 duelos (68%).');
    expect(l.puntos).toContain('Expulsiones: 0 nuestras y 1 del rival.');
  });
  it('empate y derrota', () => {
    expect(lecturaRapida({ ...base, marcadorReal: { propio: 1, rival: 1 } }).resultado).toBe('Empatamos');
    expect(lecturaRapida({ ...base, marcadorReal: { propio: 0, rival: 2 } }).resultado).toBe('Perdimos');
  });
});

describe('informe del partido · utilidades', () => {
  it('ordena primer tiempo antes que el segundo', () => {
    const r = ordenarCronologico([{ periodo: 'ST', minuto: 2 }, { periodo: 'PT', minuto: 15 }, { periodo: 'PT', minuto: 3, segundos: 10 }]);
    expect(r.map((e) => `${e.periodo}${e.minuto}`)).toEqual(['PT3', 'PT15', 'ST2']);
  });
  it('porcentaje sin dividir por cero', () => {
    expect(porcentaje(1, 4)).toBe('25%');
    expect(porcentaje(1, 0)).toBe('—');
  });
});
