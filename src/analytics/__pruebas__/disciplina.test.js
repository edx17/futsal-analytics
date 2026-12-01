import { describe, it, expect } from 'vitest';
import {
  dia, normalizarUmbral, inicioPeriodo, periodoAnterior, cuentaPeriodo, acumulacionActual,
  sancionesPendientes, fechasPendientesDe, porResolver, pendientesAlReiniciar, resolucion,
} from '../disciplina.js';

const am = (jugadorId, fecha, categoria = 'Tercera') => ({ jugadorId, fecha, categoria, accion: 'Tarjeta Amarilla' });
const baja = (jugador_id, created_at, categoria = 'Tercera') => ({ tipo: 'acumulacion', jugador_id, categoria, created_at, fecha_sancion: '2026-12-31' });
const cinco = (jid, mes = '09', cat = 'Tercera') => [1, 2, 3, 4, 5].map((d) => am(jid, `2026-${mes}-0${d}`, cat));

describe('fechas y corte', () => {
  it('entiende los formatos de fecha', () => {
    expect(dia('2026-06-21')).toBe('2026-06-21');
    expect(dia('2026-06-21T20:00:00Z')).toBe('2026-06-21');
    expect(dia('21/06/2026')).toBe('2026-06-21');
    expect(dia('')).toBe('');
  });
  it('el corte va de 2 a 20; si no, 5', () => {
    expect(normalizarUmbral(3)).toBe(3);
    expect(normalizarUmbral('4')).toBe(4);
    expect(normalizarUmbral(0)).toBe(5);
    expect(normalizarUmbral(null)).toBe(5);
    expect(normalizarUmbral(50)).toBe(5);
  });
});

describe('período', () => {
  it('sin reinicios arranca el 1° de enero', () => {
    expect(inicioPeriodo([], 'Tercera', '2026-12-01')).toBe('2026-01-01');
    expect(inicioPeriodo([], 'Tercera', '2027-01-02')).toBe('2027-01-01');
  });
  it('un reinicio manual corta el período, de su categoría o de todas', () => {
    const r = [{ categoria: 'Tercera', desde: '2026-08-15' }, { categoria: null, desde: '2026-10-01' }];
    expect(inicioPeriodo(r, 'Tercera', '2026-09-01')).toBe('2026-08-15');
    expect(inicioPeriodo(r, 'Primera', '2026-09-01')).toBe('2026-01-01');
    expect(inicioPeriodo(r, 'Primera', '2026-11-01')).toBe('2026-10-01');
    // Un reinicio del año pasado no cuenta: el 1° de enero es más nuevo.
    expect(inicioPeriodo(r, 'Tercera', '2027-02-01')).toBe('2027-01-01');
    // Un reinicio a futuro todavía no corre.
    expect(inicioPeriodo([{ desde: '2026-12-20' }], 'Tercera', '2026-12-01')).toBe('2026-01-01');
  });
  it('el período anterior termina el día antes del vigente', () => {
    expect(periodoAnterior([], 'Tercera', '2027-01-05')).toEqual({ desde: '2026-01-01', hasta: '2026-12-31' });
    expect(periodoAnterior([{ desde: '2026-08-15' }], 'Tercera', '2026-09-01')).toEqual({ desde: '2026-01-01', hasta: '2026-08-14' });
  });
});

describe('cuenta de amarillas', () => {
  it('cada 5 una fecha; dada de baja deja de estar suspendido', () => {
    const t = cinco(7);
    let [f] = cuentaPeriodo({ tarjetas: t, desde: '2026-01-01' });
    expect(f).toMatchObject({ amarillas: 5, ganadas: 1, pendientes: 1, faltan: 5 });
    [f] = cuentaPeriodo({ tarjetas: t, sanciones: [baja(7, '2026-09-10')], desde: '2026-01-01' });
    expect(f.pendientes).toBe(0);
  });
  it('a una del corte', () => {
    const [f] = cuentaPeriodo({ tarjetas: cinco(7).slice(0, 4), desde: '2026-01-01' });
    expect(f.alBorde).toBe(true);
    expect(f.faltan).toBe(1);
  });
  it('por categoría y con el corte del club', () => {
    const t = [...cinco(7, '09', 'Primera').slice(0, 3), ...cinco(7, '10', 'Tercera').slice(0, 3)];
    const filas = cuentaPeriodo({ tarjetas: t, umbral: 3, desde: '2026-01-01' });
    expect(filas.map((f) => [f.categoria, f.pendientes])).toEqual([['Primera', 1], ['Tercera', 1]]);
  });
  it('EL BUG DE ENERO: la baja del año pasado no descuenta este año', () => {
    const t = [...cinco(7), ...[1, 2, 3, 4, 5].map((d) => am(7, `2027-03-0${d}`))];
    const filas = acumulacionActual({ tarjetas: t, sanciones: [baja(7, '2026-09-10')], hoy: '2027-03-10' });
    expect(filas[0]).toMatchObject({ amarillas: 5, cumplidas: 0, pendientes: 1 });
  });
  it('después de un reinicio manual las amarillas de antes no cuentan', () => {
    const t = [...cinco(7, '07').slice(0, 4), am(7, '2026-09-02')];
    const filas = acumulacionActual({ tarjetas: t, reinicios: [{ desde: '2026-08-15' }], hoy: '2026-09-10' });
    expect(filas[0]).toMatchObject({ amarillas: 1, pendientes: 0, desde: '2026-08-15' });
  });
});

describe('sanciones que arrastran', () => {
  const s = [
    { tipo: 'roja_directa', jugador_id: 7, fechas_tribunal: 3, fechas_cumplidas: 1 },
    { tipo: 'arrastre', jugador_id: 7, categoria: 'Tercera', fechas_tribunal: 1 },
    { tipo: 'anulada', jugador_id: 7, categoria: 'Tercera', fechas_tribunal: 0 },
    { tipo: 'acumulacion', jugador_id: 7, fechas_tribunal: 1, fechas_cumplidas: 1 },
  ];
  it('la roja va en todas las categorías; el arrastre sólo en la suya', () => {
    const p = sancionesPendientes(s);
    expect(fechasPendientesDe(p, 7)).toBe(3);
    expect(fechasPendientesDe(p, 7, 'Tercera')).toBe(3);
    expect(fechasPendientesDe(p, 7, 'Primera')).toBe(2);
    expect(fechasPendientesDe(p, 8)).toBe(0);
  });
});

describe('cambio de período', () => {
  const t = cinco(7, '11');
  it('en enero aparece lo que quedó sin cumplir del año pasado', () => {
    const pr = porResolver({ tarjetas: t, hoy: '2027-01-03' });
    expect(pr).toHaveLength(1);
    expect(pr[0]).toMatchObject({ jugadorId: 7, desde: '2026-01-01', pendientes: 1 });
  });
  it('una vez arrastrado o anulado ya no se pregunta', () => {
    const [fila] = porResolver({ tarjetas: t, hoy: '2027-01-03' });
    const arr = resolucion(fila, 'arrastre', { clubId: 'c' });
    expect(arr).toMatchObject({ tipo: 'arrastre', fechas_tribunal: 1, fecha_sancion: '2026-01-01', categoria: 'Tercera' });
    expect(porResolver({ tarjetas: t, sanciones: [arr], hoy: '2027-01-03' })).toHaveLength(0);
    const anu = resolucion(fila, 'anulada', { clubId: 'c' });
    expect(anu.fechas_tribunal).toBe(0);
    expect(porResolver({ tarjetas: t, sanciones: [anu], hoy: '2027-01-03' })).toHaveLength(0);
    // El arrastre deja la fecha pendiente; la anulada, no.
    expect(fechasPendientesDe(sancionesPendientes([arr]), 7)).toBe(1);
    expect(fechasPendientesDe(sancionesPendientes([anu]), 7)).toBe(0);
  });
  it('antes de reiniciar a mano se ve quién tiene fechas sin cumplir', () => {
    expect(pendientesAlReiniciar({ tarjetas: t, hoy: '2026-12-01' })).toHaveLength(1);
    expect(pendientesAlReiniciar({ tarjetas: t, hoy: '2026-12-01', categoria: 'Primera' })).toHaveLength(0);
  });
});
