import { describe, it, expect } from 'vitest';
import { formatearConvocados, resolverPlantilla, PLANTILLA_DEFAULT } from '../citacion';

const J = [
  { id: 1, apellido: 'Pérez', nombre: 'Juan', posicion: 'Arquero' },
  { id: 2, apellido: 'Gómez', nombre: 'Leo', posicion: 'Ala' },
  { id: 3, apellido: 'Álvarez', nombre: 'Tomi', posicion: 'Cierre' },
  { id: 4, apellido: 'Díaz', nombre: 'Fede', posicion: 'Pivot' },
  { id: 5, apellido: 'Benítez', nombre: 'Nico', posicion: 'Ala Pivot' },
];

describe('formatearConvocados', () => {
  it('alfabético: arqueros primero y el resto por apellido, apellido en negrita', () => {
    expect(formatearConvocados(J)).toBe('*Pérez*, Juan\n\n*Álvarez*, Tomi\n*Benítez*, Nico\n*Díaz*, Fede\n*Gómez*, Leo');
  });
  it('por puesto: un bloque por puesto con título', () => {
    const t = formatearConvocados(J, { orden: 'puesto' });
    expect(t).toContain('_Arqueros_\n*Pérez*, Juan');
    expect(t).toContain('_Cierres_\n*Álvarez*, Tomi');
    expect(t).toContain('_Alas_\n*Gómez*, Leo');
    expect(t).toContain('_Ala pivots_\n*Benítez*, Nico');
    expect(t).toContain('_Pivots_\n*Díaz*, Fede');
  });
  it('por cuartetos: arqueros, cada cuarteto y los que faltan', () => {
    const t = formatearConvocados(J, { orden: 'cuartetos', cuartetos: { 2: 1, 3: 1, 4: 2 } });
    expect(t).toBe('_Arqueros_\n*Pérez*, Juan\n\n_1° cuarteto_\n*Álvarez*, Tomi\n*Gómez*, Leo\n\n_2° cuarteto_\n*Díaz*, Fede\n\n_Sin cuarteto_\n*Benítez*, Nico');
  });
  it('el renglón espaciado del club fundador', () => {
    expect(formatearConvocados([J[1]], { linea: 'espaciada' })).toBe(' *Gómez* , Leo');
  });
});

describe('plantilla genérica', () => {
  const partido = { fecha: '2026-12-13', jornada: '5', competicion: 'Clausura', rival: 'Rival', condicion: 'Local', horario: '20:30' };
  it('arma encabezado, cruce y sin bloques vacíos', () => {
    const t = resolverPlantilla(PLANTILLA_DEFAULT, { partido, convocados: J.slice(0, 2), miClub: 'Tu Club', horaCitacion: '19:00', sede: 'Cancha', direccion: 'Calle 1' });
    expect(t.startsWith('Fecha 5 - Clausura\n*Tu Club* vs Rival')).toBe(true);
    expect(t).toContain('*Convocados (2):*');
    expect(t).not.toContain('Indumentaria');
    expect(t).not.toContain('{{');
  });
  it('la indumentaria sale con título sólo si está cargada', () => {
    const t = resolverPlantilla(PLANTILLA_DEFAULT, { partido, convocados: [], indumentaria: 'Camiseta blanca' });
    expect(t).toContain('*Indumentaria:*\nCamiseta blanca');
  });
});
