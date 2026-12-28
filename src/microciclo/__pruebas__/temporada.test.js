import { describe, it, expect } from 'vitest';
import { diaSemana, sumarDias, periodoDe, entrena, diaTemporada, contarEntrenos, errorPeriodo, siguientePeriodo } from '../temporada';

const pre = { tipo: 'pretemporada', desde: '2027-01-11', hasta: '2027-02-28', dias: [1, 2, 3, 4, 5] };
const temp = { tipo: 'temporada', desde: '2027-03-01', hasta: '2027-11-30', dias: [1, 3, 4] };
const vac = { tipo: 'vacaciones', desde: '2027-07-12', hasta: '2027-07-25', dias: [] };

describe('calendario de la temporada', () => {
  it('días de la semana y sumas de fechas', () => {
    expect(diaSemana('2027-01-11')).toBe(1); // lunes
    expect(diaSemana('2027-01-17')).toBe(7); // domingo
    expect(sumarDias('2027-02-28', 1)).toBe('2027-03-01');
  });

  it('el período más corto gana cuando se pisan', () => {
    expect(periodoDe('2027-07-14', [pre, temp, vac]).tipo).toBe('vacaciones');
    expect(periodoDe('2027-03-10', [pre, temp, vac]).tipo).toBe('temporada');
    expect(periodoDe('2026-12-01', [pre, temp])).toBeNull();
  });

  it('el patrón marca los entrenos y las marcas lo corrigen', () => {
    expect(entrena('2027-01-11', [pre], [])).toBe(true);
    expect(entrena('2027-01-16', [pre], [])).toBe(false); // sábado
    expect(entrena('2027-01-11', [pre], [{ fecha: '2027-01-11', tipo: 'sin_entreno' }])).toBe(false);
    expect(entrena('2027-01-16', [pre], [{ fecha: '2027-01-16', tipo: 'entreno' }])).toBe(true);
    expect(entrena('2027-07-14', [temp, vac], [])).toBe(false);
  });

  it('la marca de partido se esconde si ya hay partido cargado', () => {
    const m = [{ fecha: '2027-03-06', tipo: 'inicio_temporada' }];
    expect(diaTemporada('2027-03-06', [temp], m).partidos).toHaveLength(1);
    expect(diaTemporada('2027-03-06', [temp], m, true).partidos).toHaveLength(0);
    expect(diaTemporada('2027-03-01', [temp], []).inicioPeriodo).toBe(true);
  });

  it('cuenta los entrenamientos de un período', () => {
    const p = { ...pre, hasta: '2027-01-24' }; // dos semanas, lun a vie
    expect(contarEntrenos(p, [])).toBe(10);
    expect(contarEntrenos(p, [{ fecha: '2027-01-12', tipo: 'sin_entreno' }, { fecha: '2027-01-16', tipo: 'entreno' }])).toBe(10);
    expect(contarEntrenos(p, [{ fecha: '2027-01-12', tipo: 'sin_entreno' }])).toBe(9);
  });

  it('valida y propone el siguiente período', () => {
    expect(errorPeriodo({ tipo: 'temporada', desde: '2027-03-01', hasta: '2027-02-01' })).toMatch(/anterior/);
    expect(errorPeriodo(pre)).toBeNull();
    expect(siguientePeriodo([pre], '2027-01-01')).toMatchObject({ tipo: 'temporada', desde: '2027-03-01' });
    expect(siguientePeriodo([], '2027-01-04')).toMatchObject({ tipo: 'pretemporada', desde: '2027-01-04' });
  });
});
