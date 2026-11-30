import { describe, it, expect } from 'vitest';
import { momentoDelPartido, cuentaRegresiva, cuandoEs } from '../centro.js';

describe('momentoDelPartido', () => {
  it('lee las formas de horario que se cargan', () => {
    expect(momentoDelPartido('2026-12-06', '21:00').fecha.getHours()).toBe(21);
    const p = momentoDelPartido('2026-12-06', '18.30');
    expect([p.fecha.getHours(), p.fecha.getMinutes(), p.conHora]).toEqual([18, 30, true]);
    expect(momentoDelPartido('2026-12-06', '20hs').fecha.getHours()).toBe(20);
  });
  it('sin hora toma el día; sin fecha, nada', () => {
    expect(momentoDelPartido('2026-12-06', '').conHora).toBe(false);
    expect(momentoDelPartido('2026-12-06', 'a confirmar').conHora).toBe(false);
    expect(momentoDelPartido(null, '21:00')).toBeNull();
  });
});

describe('cuentaRegresiva y cuandoEs', () => {
  const ahora = new Date(2026, 10, 30, 10, 0);
  it('cuenta días, horas y minutos', () => {
    expect(cuentaRegresiva(new Date(2026, 11, 2, 21, 15), ahora)).toEqual({ dias: 2, horas: 11, minutos: 15, pasado: false });
    expect(cuentaRegresiva(new Date(2026, 10, 29), ahora).pasado).toBe(true);
  });
  it('habla en días de calendario', () => {
    expect(cuandoEs(new Date(2026, 10, 30, 23), ahora)).toBe('Hoy');
    expect(cuandoEs(new Date(2026, 11, 1, 1), ahora)).toBe('Mañana');
    expect(cuandoEs(new Date(2026, 11, 6, 20), ahora)).toBe('En 6 días');
  });
});
