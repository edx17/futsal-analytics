import { describe, it, expect, vi } from 'vitest';

vi.mock('../../supabase', () => ({ supabase: {} }));
import { MODULOS, DEFAULTS, tableroDelRol, ordenDelTablero, alternarModulo, moverModulo, modulosDelRol } from '../tablero.js';

describe('el tablero de cada uno', () => {
  it('sin nada guardado ni definido por el club, el de la app', () => {
    expect(ordenDelTablero(null, 'ct', null)).toEqual(DEFAULTS.ct);
  });
  it('el del club pisa al de la app, y lo propio pisa al del club', () => {
    const tableros = { ct: ['m_proximo', 'm_triage'] };
    expect(ordenDelTablero(null, 'ct', tableros)).toEqual(['m_proximo', 'm_triage']);
    expect(ordenDelTablero(['m_pulso'], 'ct', tableros)).toEqual(['m_pulso']);
  });
  it('nunca muestra un bloque que el rol no tiene, ni repetidos', () => {
    expect(tableroDelRol('tesorero', { tesorero: ['m_triage', 'm_plata', 'm_plata'] })).toEqual(['m_plata']);
    expect(ordenDelTablero(['m_triage', 'cualquiera'], 'tesorero', null)).toEqual(DEFAULTS.tesorero);
    const ids = new Set(modulosDelRol('admin').map((m) => m.id));
    expect(ordenDelTablero(null, 'admin', null).every((id) => ids.has(id))).toBe(true);
  });
  it('prende, apaga y mueve', () => {
    expect(alternarModulo(['a', 'b'], 'a')).toEqual(['b']);
    expect(alternarModulo(['b'], 'a')).toEqual(['b', 'a']);
    expect(moverModulo(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moverModulo(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moverModulo(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
  it('los defaults de la app sólo usan bloques que existen para ese rol', () => {
    Object.entries(DEFAULTS).forEach(([rol, ids]) => {
      const ok = new Set(MODULOS.filter((m) => m.roles.includes(rol)).map((m) => m.id));
      expect(ids.every((id) => ok.has(id))).toBe(true);
    });
  });
});
