import { describe, it, expect } from 'vitest';
import { pascua, feriadosDe, findesLargos, decidir, decisionDe } from '../feriados';

const fechas = (pais, a) => Object.fromEntries(feriadosDe(pais, [a]).map((x) => [x.nombre + x.fecha, x.fecha]));
const de = (pais, a, nombre) => feriadosDe(pais, [a]).filter((x) => x.nombre === nombre).map((x) => x.fecha);

describe('feriados', () => {
  it('calcula la Pascua', () => {
    expect(pascua(2026)).toBe('2026-04-05');
    expect(pascua(2027)).toBe('2027-03-28');
  });

  it('Argentina: Carnaval, Semana Santa y trasladables al lunes', () => {
    expect(de('AR', 2027, 'Carnaval')).toEqual(['2027-02-08', '2027-02-09']);
    expect(de('AR', 2027, 'Viernes Santo')).toEqual(['2027-03-26']);
    expect(de('AR', 2027, 'Paso a la Inmortalidad de Güemes')).toEqual(['2027-06-21']); // jueves → lunes siguiente
    expect(de('AR', 2027, 'Paso a la Inmortalidad de San Martín')).toEqual(['2027-08-16']); // martes → lunes anterior
    expect(de('AR', 2027, 'Día de la Soberanía Nacional')).toEqual(['2027-11-20']); // sábado, no se mueve
    expect(Object.keys(fechas('AR', 2027)).length).toBe(17);
  });

  it('Uruguay: Semana de Turismo', () => {
    expect(de('UY', 2027, 'Semana de Turismo')).toEqual(['2027-03-22', '2027-03-23', '2027-03-24', '2027-03-25', '2027-03-26']);
  });

  it('país sin feriados cargados', () => {
    expect(feriadosDe('ES', [2027])).toEqual([]);
  });

  it('marca los fines de semana largos', () => {
    const fl = findesLargos(feriadosDe('AR', [2027]));
    expect(['2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09'].every((d) => fl.has(d))).toBe(true); // Carnaval
    expect(['2027-07-09', '2027-07-10', '2027-07-11'].every((d) => fl.has(d))).toBe(true); // 9 de julio, viernes
    expect(fl.has('2027-03-24')).toBe(false); // miércoles suelto
    expect(fl.has('2027-03-25')).toBe(false); // Jueves Santo es no laborable: no cuenta
    expect(fl.has('2027-03-26')).toBe(true); // Viernes Santo
  });

  it('guarda qué se hace el feriado con las marcas de siempre', () => {
    let m = decidir([], '2027-07-09', 'horario', '10 h');
    expect(m).toEqual([{ fecha: '2027-07-09', tipo: 'entreno', nota: '10 h' }]);
    expect(decisionDe('2027-07-09', m).id).toBe('horario');
    m = decidir(m, '2027-07-09', 'libre');
    expect(m.map((x) => x.tipo)).toEqual(['sin_entreno']);
    m = decidir([...m, { fecha: '2027-07-09', tipo: 'inicio_temporada' }], '2027-07-09', '');
    expect(m.map((x) => x.tipo)).toEqual(['inicio_temporada']);
  });
});
