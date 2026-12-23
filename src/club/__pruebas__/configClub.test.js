import { describe, it, expect } from 'vitest';
import { normalizarConfig, erroresConfig, sumarModelo, sinConfigurar, parecida, categoriaPorEdad, pasesPorEdad, temporadaSugerida, categoriasActivas, hayConfig } from '../configClub';
import { categoriasVisiblesPara } from '../../utils/categorias';

const base = () => normalizarConfig({ pais: 'AR', ramas: ['Masculino', 'Femenino'], ligas: [{ id: 'afa', nombre: 'AFA' }, { id: 'futsala', nombre: 'Futsala' }] });

describe('configurador del club', () => {
  it('normaliza lo que viene de la base y descarta ligas que no existen', () => {
    const c = normalizarConfig({ ramas: ['Masculino', 'Otra'], ligas: [{ id: 'afa', nombre: ' AFA ' }, { nombre: '' }],
      categorias: [{ nombre: ' Primera ', ligas: ['afa', 'inventada'] }, { nombre: '' }, { nombre: 'Sub-17', tipo: 'sub', edad_max: '17', activa: false }] });
    expect(c.ramas).toEqual(['Masculino']);
    expect(c.ligas).toEqual([{ id: 'afa', nombre: 'AFA' }]);
    expect(c.categorias).toHaveLength(2);
    expect(c.categorias[0]).toMatchObject({ nombre: 'Primera', rama: 'Masculino', ligas: ['afa'], tipo: 'division', activa: true });
    expect(c.categorias[1]).toMatchObject({ tipo: 'sub', edad_max: 17, activa: false });
    expect(hayConfig(normalizarConfig({}))).toBe(false);
  });

  it('suma modelos sin repetir nombres, con la rama y la liga elegidas (una categoría puede ir en varias ligas)', () => {
    let c = sumarModelo(base(), 'afa', { rama: 'Masculino', ligaId: 'afa' });
    expect(categoriasActivas(c)).toEqual(['Primera', 'Tercera', 'Cuarta', 'Quinta', 'Sexta', 'Séptima', 'Octava']);
    c = sumarModelo(c, 'reserva', { rama: 'Femenino', ligaId: 'futsala' });
    expect(categoriasActivas(c, 'Femenino')).toEqual(['Reserva', 'Única']);   // "Primera" ya estaba
    c.categorias[0].ligas.push('futsala');
    expect(c.categorias[0].ligas).toEqual(['afa', 'futsala']);
    c = sumarModelo(c, 'promocional', { anioJuego: 2026, desde: 8, hasta: 9 });
    expect(c.categorias.slice(-2).map((x) => [x.nombre, x.anio])).toEqual([['Promocional 2018', 2018], ['Promocional 2017', 2017]]);
  });

  it('valida nombres repetidos, edad de las Sub y año de las promocionales', () => {
    const c = base();
    c.categorias = [{ nombre: 'Primera', tipo: 'division' }, { nombre: 'primera', tipo: 'division' }, { nombre: 'Sub', tipo: 'sub' }, { nombre: 'Promo', tipo: 'promocional' }];
    expect(Object.keys(erroresConfig(c)).sort()).toEqual(['cat.1', 'cat.2', 'cat.3']);
  });

  it('encuentra lo que está en los datos y no en el configurador, y sugiere con qué unificar', () => {
    const c = sumarModelo(base(), 'afa', {});
    expect(sinConfigurar(c, ['Primera', 'tercera', '3ra', 'Reserva'])).toEqual(['3ra', 'Reserva']);
    expect(parecida(c, '3ra')).toBe('Tercera');
    expect(parecida(c, 'SEPTIMA')).toBe('Séptima');
    expect(parecida(c, 'Reserva')).toBeNull();
  });

  it('sugiere la categoría por fecha de nacimiento (promocional por año, o la Sub más chica que le corresponde)', () => {
    let c = sumarModelo(base(), 'sub', {});
    c = sumarModelo(c, 'promocional', { anioJuego: 2026, desde: 8, hasta: 9 });
    expect(categoriaPorEdad(c, '2018-03-01', 2026)).toBe('Promocional 2018');
    expect(categoriaPorEdad(c, '2010-05-05', 2026)).toBe('Sub-17');
    expect(categoriaPorEdad(c, '2000-01-01', 2026)).toBeNull();
  });

  it('con configurador, el orden del club se respeta al recortar por categorías asignadas', () => {
    expect(categoriasVisiblesPara(['Reserva', 'Primera', 'Única'], [], { mantenerOrden: true })).toEqual(['Reserva', 'Primera', 'Única']);
    expect(categoriasVisiblesPara(['Reserva', 'Primera', 'Única'], ['Única', 'Reserva'], { mantenerOrden: true })).toEqual(['Reserva', 'Única']);
    expect(categoriasVisiblesPara(['Tercera', 'Primera'], [])).toEqual(['Primera', 'Tercera']);
  });
});

describe('segunClub: la regla única de las listas de categorías', () => {
  it('sin configurador deja la lista como está; con configurador manda el club y no esconde datos', async () => {
    const { segunClub } = await import('../configClub');
    const sin = normalizarConfig({});
    expect(segunClub(['Tercera', 'Primera'], sin)).toEqual(['Tercera', 'Primera']);
    const c = normalizarConfig({ categorias: [{ nombre: 'Primera' }, { nombre: 'Tercera' }, { nombre: 'Cuarta' }, { nombre: 'Quinta', activa: false }] });
    expect(segunClub(['Cuarta', 'Primera', '3ra'], c)).toEqual(['Primera', 'Tercera', 'Cuarta', '3ra']);
    expect(segunClub(['Cuarta', 'Primera', 'Quinta', '3ra'], c, { soloLasDeDatos: true })).toEqual(['Primera', 'Cuarta', 'Quinta', '3ra']);
  });
});

describe('rama elegida: cada rama ve sólo sus categorías', () => {
  it('vistaPorRama recorta el configurador y segunClub esconde las de la otra rama aunque tengan datos', async () => {
    const { segunClub, vistaPorRama, soloRama } = await import('../configClub');
    const c = normalizarConfig({
      ramas: ['Masculino', 'Femenino'],
      categorias: [{ nombre: 'Primera', rama: 'Masculino' }, { nombre: 'Tercera', rama: 'Masculino' },
        { nombre: 'Primera Fem', rama: 'Femenino' }, { nombre: 'Reserva Fem', rama: 'Femenino' }],
    });
    expect(segunClub([], vistaPorRama(c, ''))).toEqual(['Primera', 'Tercera', 'Primera Fem', 'Reserva Fem']);
    expect(segunClub([], vistaPorRama(c, 'Femenino'))).toEqual(['Primera Fem', 'Reserva Fem']);
    expect(segunClub(['Primera', 'Primera Fem', 'Vieja'], vistaPorRama(c, 'Masculino'), { soloLasDeDatos: true })).toEqual(['Primera', 'Vieja']);
    expect(soloRama(['Tercera', 'Reserva Fem'], vistaPorRama(c, 'Femenino'))).toEqual(['Reserva Fem']);
    // Un club con una sola rama no se recorta.
    const una = normalizarConfig({ ramas: ['Masculino'], categorias: [{ nombre: 'Primera' }] });
    expect(vistaPorRama(una, 'Femenino')).toBe(una);
  });
});

describe('pase de temporada por edad', () => {
  const config = normalizarConfig({ ramas: ['Masculino'], categorias: [
    { nombre: 'Primera', tipo: 'division' }, { nombre: 'Tercera', tipo: 'division', edad_max: 19 },
    { nombre: 'Cuarta', tipo: 'division', edad_max: 17 }, { nombre: 'Promocional 2016', tipo: 'promocional', anio: 2016 },
  ] });
  const j = (id, categoria, fechanac) => ({ id, categoria, fechanac });
  it('pasa sólo a los que ya no entran en su categoría, a la que les toca', () => {
    const p = pasesPorEdad([
      j(1, 'Cuarta', '2009-07-30'), // 18 en 2027: a Tercera
      j(2, 'Cuarta', '2010-03-01'), // 17: se queda
      j(3, 'Tercera', '2007-01-10'), // 20: a Primera (sin límite)
      j(4, 'Primera', '2010-01-01'), // juega arriba: no se toca
      j(5, 'Promocional 2016', '2016-05-05'), // va por año: no cambia
      j(6, 'Cuarta', ''), // sin fecha: no se sabe
    ], config, 2027);
    expect(p.map((x) => [x.jugador.id, x.de, x.a, x.edad])).toEqual([[1, 'Cuarta', 'Tercera', 18], [3, 'Tercera', 'Primera', 20]]);
  });
  it('las divisiones con edad también sugieren categoría', () => {
    expect(categoriaPorEdad(config, '2010-06-01', 2027)).toBe('Cuarta');
  });
  it('desde noviembre se arma la temporada que viene', () => {
    expect(temporadaSugerida(new Date(2026, 11, 23))).toBe(2027);
    expect(temporadaSugerida(new Date(2026, 4, 1))).toBe(2026);
  });
});
