import { describe, it, expect } from 'vitest';
import { estadoSuscripcion, hoyArgentina, puedeEscribir } from '../planes';

// 15/12/2026 a las 22:30 de Argentina = 16/12 01:30 en UTC.
const NOCHE = new Date('2026-12-16T01:30:00Z');
const club = (fecha, extra = {}) => ({ plan_actual: 'ct', suscripcion_activa: true, fecha_vencimiento: fecha, ...extra });

describe('estadoSuscripcion', () => {
  it('usa el día de Argentina, no el de Londres', () => {
    expect(hoyArgentina(NOCHE)).toBe('2026-12-15');
    // Vence hoy: a las 22:30 todavía vale (antes se cortaba a las 21 del día anterior).
    expect(estadoSuscripcion(club('2026-12-15'), NOCHE)).toMatchObject({ estado: 'por_vencer', dias: 0 });
  });
  it('al día, por vencer y sin fecha', () => {
    expect(estadoSuscripcion(club('2027-01-30'), NOCHE).estado).toBe('al_dia');
    expect(estadoSuscripcion(club('2026-12-20'), NOCHE)).toMatchObject({ estado: 'por_vencer', dias: 5 });
    expect(estadoSuscripcion(club(null), NOCHE).estado).toBe('al_dia');
  });
  it('7 días de gracia y después solo lectura', () => {
    expect(estadoSuscripcion(club('2026-12-14'), NOCHE)).toMatchObject({ estado: 'gracia', dias: 6, finGracia: '2026-12-21' });
    expect(estadoSuscripcion(club('2026-12-08'), NOCHE)).toMatchObject({ estado: 'gracia', dias: 0 });
    expect(estadoSuscripcion(club('2026-12-07'), NOCHE).estado).toBe('solo_lectura');
    expect(puedeEscribir(club('2026-12-07'), NOCHE)).toBe(false);
    expect(puedeEscribir(club('2026-12-14'), NOCHE)).toBe(true);
  });
  it('suspendida a mano manda sobre la fecha', () => {
    expect(estadoSuscripcion(club('2027-06-01', { suscripcion_activa: false }), NOCHE).estado).toBe('suspendida');
  });
  it('marca la prueba', () => {
    expect(estadoSuscripcion(club('2026-12-20', { plan_actual: 'trial' }), NOCHE).esPrueba).toBe(true);
  });
});
