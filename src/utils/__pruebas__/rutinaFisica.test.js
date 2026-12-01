import { describe, it, expect } from 'vitest';
import { calcularBloqueCancha, resumenCancha, rutinaASesion, sesionARutina, ejerciciosConocidos, moverEnLista, PLANTILLAS_CANCHA } from '../rutinaFisica';

describe('calcularBloqueCancha', () => {
  it('15-15: 10 pasadas x 2 series con 3 minutos entre series', () => {
    const c = calcularBloqueCancha({ distancia: '60', tiempoTrabajo: '15', micropausa: '15', pasadas: '10', series: '2', macropausa: '3' });
    expect(c.pasadasTotales).toBe(20);
    expect(c.metros).toBe(1200);
    // 2 x (10*15 + 9*15) + 1 x 180 = 2 x 285 + 180 = 750
    expect(c.segundos).toBe(750);
  });
  it('sin tiempo de trabajo no inventa duración', () => {
    expect(calcularBloqueCancha({ distancia: '20', pasadas: '6', series: '2' }).segundos).toBe(0);
  });
  it('sin series cuenta una', () => {
    expect(calcularBloqueCancha({ distancia: '20', pasadas: '6', tiempoTrabajo: '4' }).pasadasTotales).toBe(6);
  });
  it('vacío da todo en cero', () => {
    expect(calcularBloqueCancha({})).toEqual({ pasadasTotales: 0, metros: 0, segundos: 0 });
  });
  it('suma varios bloques', () => {
    const r = resumenCancha(PLANTILLAS_CANCHA.slice(0, 2).map((p) => p.bloque));
    expect(r.metros).toBe(1200 + 1920);
  });
});

describe('rutinaASesion / sesionARutina', () => {
  it('gimnasio: rir pasa a peso y vuelve', () => {
    const sesion = rutinaASesion({ tipo: 'rutina_fisica', sub_modo: 'gimnasio', bloques: [{ id: 1, nombre: 'Sentadilla', tipo: 'Fuerza Máxima / Estructural', series: '4', reps: '6', rir: 'RIR 2', pausa: '90s', notas: 'lenta' }] });
    expect(sesion[0]).toMatchObject({ ejercicio: 'Sentadilla', series: '4', reps: '6', peso: 'RIR 2', pausa: '90s', notas: 'lenta' });
    const rutina = sesionARutina(sesion);
    expect(rutina.sub_modo).toBe('gimnasio');
    expect(rutina.bloques[0]).toMatchObject({ nombre: 'Sentadilla', rir: 'RIR 2', reps: '6' });
  });
  it('cancha: arma una línea legible', () => {
    const [it0] = rutinaASesion({ tipo: 'rutina_fisica', sub_modo: 'cancha', bloques: [PLANTILLAS_CANCHA[2].bloque] });
    expect(it0.ejercicio).toBe('RSA 6 × 20 m');
    expect(it0.reps).toBe('6 × 20 m · 4" trabajo · 24" pausa');
    expect(it0.pausa).toBe("3' entre series");
  });
  it('ignora lo que no es rutina y los ejercicios sin nombre', () => {
    expect(rutinaASesion(null)).toEqual([]);
    expect(sesionARutina([{ ejercicio: '  ' }, { ejercicio: 'Plancha' }]).bloques).toHaveLength(1);
  });
});

describe('ejerciciosConocidos', () => {
  it('ordena por uso y junta mayúsculas y espacios', () => {
    const lista = ejerciciosConocidos({
      sesiones: [{ detalle_fisico: [{ ejercicio: 'Plancha' }, { ejercicio: 'Sentadilla  búlgara' }] }, { detalle_fisico: [{ ejercicio: 'sentadilla búlgara' }, { ejercicio: '' }] }],
      rutinas: [{ editor_data: { tipo: 'rutina_fisica', sub_modo: 'gimnasio', bloques: [{ nombre: 'Peso muerto' }] } }],
    });
    expect(lista).toEqual(['Sentadilla búlgara', 'Peso muerto', 'Plancha']);
  });
});

describe('moverEnLista', () => {
  it('mueve y no se pasa de los bordes', () => {
    expect(moverEnLista([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moverEnLista([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
});
