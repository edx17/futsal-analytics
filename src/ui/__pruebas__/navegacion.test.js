import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { menuPara, seccionesPara, buscarSecciones, esActiva } from '../navegacion';

const permisos = (rol) => ({
  rolActual: rol, esSuperUser: rol === 'superuser', esJugador: rol === 'jugador',
  puedeEscribirDeportivo: ['superuser', 'manager', 'ct'].includes(rol),
  puedeVerDeportivo: ['superuser', 'manager', 'admin', 'ct', 'jugador'].includes(rol),
  puedeControlarAdmin: ['superuser', 'manager', 'admin'].includes(rol),
  manejaPlata: ['superuser', 'manager', 'admin', 'tesorero'].includes(rol),
  puedeConfigurar: ['superuser', 'manager', 'admin'].includes(rol),
  puedeJugar: ['superuser', 'manager', 'admin', 'ct'].includes(rol),   // ROLES_JUEGO de App.jsx
});
const grupos = (rol) => menuPara(permisos(rol)).map((g) => g.id);

describe('menú moderno: mismos permisos que la barra de siempre', () => {
  it('cada rol ve sus grupos', () => {
    expect(grupos('superuser')).toEqual(['operaciones', 'competicion', 'analisis', 'planificacion', 'plantel', 'juegos', 'god', 'administracion', 'sistema']);
    expect(grupos('ct')).toEqual(['operaciones', 'competicion', 'analisis', 'planificacion', 'plantel', 'juegos']);
    expect(grupos('tesorero')).toEqual(['liga', 'administracion']);
    expect(grupos('jugador')).toEqual(['analisis', 'plantel', 'liga']);
  });

  it('el jugador ve "Mi perfil" y "Mi estado físico", y no ve lo del staff', () => {
    const ids = seccionesPara(permisos('jugador')).map((s) => s.nombre);
    expect(ids).toContain('Mi perfil');
    expect(ids).toContain('Mi estado físico');
    expect(ids).not.toContain('Mi plantel');
    expect(ids).not.toContain('Presentismo');
  });

  it('todas las rutas de la barra de siempre están en el menú moderno', () => {
    const app = readFileSync(new URL('../../App.jsx', import.meta.url), 'utf8');
    const bloque = app.slice(app.indexOf('const renderNavLinks'), app.indexOf('El manual, para todos'));
    const rutasViejas = [...bloque.matchAll(/NavLink to="([^"]+)"/g)].map((m) => m[1]);
    const rutasNuevas = new Set(seccionesPara(permisos('superuser')).map((s) => s.ruta));
    expect(rutasViejas.filter((r) => !rutasNuevas.has(r))).toEqual([]);
  });

  it('busca sin acentos y marca activa la sección (también sus subrutas)', () => {
    const s = seccionesPara(permisos('manager'));
    expect(buscarSecciones(s, 'citacion').map((x) => x.nombre)).toEqual(['Citación']);
    expect(buscarSecciones(s, 'plan').map((x) => x.id)).toContain('microciclo');   // por el grupo
    expect(esActiva({ ruta: '/resumen' }, '/resumen/123')).toBe(true);
    expect(esActiva({ ruta: '/juegos', activoEn: /^\/(juegos|sobres)(\/|$)/ }, '/sobres')).toBe(true);
  });
});
