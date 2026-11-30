import { describe, it, expect } from 'vitest';
import { contraste, sobre, legible, variablesTema, SUPERFICIES, PALETAS } from '../tema';

describe('tema por club: siempre legible', () => {
  it('contraste WCAG: blanco/negro 21, mismo color 1', () => {
    expect(contraste('#FFFFFF', '#000000')).toBeCloseTo(21, 0);
    expect(contraste('#123456', '#123456')).toBeCloseTo(1, 5);
  });

  it('texto sobre un color: negro sobre amarillo y celeste, blanco sobre rojo oscuro y negro', () => {
    expect(sobre('#FFD400')).toBe('#000000');
    expect(sobre('#6CC3F0')).toBe('#000000');
    expect(sobre('#7A1630')).toBe('#FFFFFF');
    expect(sobre('#141414')).toBe('#FFFFFF');
  });

  it('el primario como texto llega a 4.5:1 en oscuro y en claro, con los colores difíciles', () => {
    for (const fondo of [SUPERFICIES.oscuro.bg, SUPERFICIES.claro.bg]) {
      for (const c of ['#FFD400', '#6CC3F0', '#FFFFFF', '#141414', '#0B8F3C', '#D81E2B']) {
        expect(contraste(legible(c, fondo), fondo)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('los tres clubes de ejemplo y las paletas sugeridas: todos los pares texto/fondo pasan AA', () => {
    const clubes = [{ p: '#0B8F3C', q: '#FFD400' }, { p: '#D81E2B', q: '#141414' }, { p: '#6CC3F0', q: '#FFFFFF' }, ...PALETAS];
    for (const club of clubes) {
      for (const fondo of ['oscuro', 'claro']) {
        const { vars } = variablesTema({ ...club, fondo });
        expect(contraste(vars['--p'], vars['--onp'])).toBeGreaterThanOrEqual(4.5);
        expect(contraste(vars['--q'], vars['--onq'])).toBeGreaterThanOrEqual(4.5);
        expect(contraste(vars['--pt'], vars['--bg'])).toBeGreaterThanOrEqual(4.5);
        expect(contraste(vars['--tx'], vars['--s1'])).toBeGreaterThanOrEqual(4.5);
        expect(contraste(vars['--mut'], vars['--s1'])).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('auto sigue al sistema; colores inválidos caen en los de la app', () => {
    expect(variablesTema({ fondo: 'auto' }, { sistemaOscuro: false }).modo).toBe('claro');
    expect(variablesTema({ p: 'rojo' }).vars['--p']).toBe('#00FF88');
  });
});

describe('paleta desde el escudo', () => {
  it('toma los colores más frecuentes y saturados (primario el más fuerte), sin transparentes', async () => {
    const { paletaDePixeles } = await import('../tema');
    const px = (r, g, b, a = 255, n = 1) => Array.from({ length: n }, () => [r, g, b, a]).flat();
    const datos = [...px(11, 143, 60, 255, 50), ...px(255, 212, 0, 255, 30), ...px(255, 255, 255, 255, 20), ...px(0, 0, 0, 0, 100)];
    const pal = paletaDePixeles(datos);
    expect(pal.p).toMatch(/^#/);
    expect(contraste(pal.p, '#0B8F3C')).toBeLessThan(1.3);   // el verde
    expect([pal.q, pal.a].some((c) => contraste(c, '#FFD400') < 1.3)).toBe(true);   // el amarillo
    expect(paletaDePixeles(px(0, 0, 0, 0, 10))).toBeNull();
  });
});
