import { describe, it, expect } from 'vitest';
import { ocurrencias, eventosPersonales, pendientes, momentoDeAlerta, alertasEntre } from '../agendaPersonal';

describe('ocurrencias', () => {
  it('sin repetición: sólo su día, si cae en el tramo', () => {
    expect(ocurrencias({ fecha: '2026-12-03' }, '2026-12-01', '2026-12-07')).toEqual(['2026-12-03']);
    expect(ocurrencias({ fecha: '2026-11-30' }, '2026-12-01', '2026-12-07')).toEqual([]);
  });
  it('semanal: todas las del tramo, aunque haya empezado antes', () => {
    expect(ocurrencias({ fecha: '2026-11-02', repeticion: 'semanal' }, '2026-12-01', '2026-12-31'))
      .toEqual(['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
  });
  it('respeta repetir_hasta', () => {
    expect(ocurrencias({ fecha: '2026-12-07', repeticion: 'semanal', repetir_hasta: '2026-12-15' }, '2026-12-01', '2026-12-31'))
      .toEqual(['2026-12-07', '2026-12-14']);
  });
  it('mensual: se saltea los meses que no tienen ese día', () => {
    expect(ocurrencias({ fecha: '2026-01-31', repeticion: 'mensual' }, '2026-01-01', '2026-05-31'))
      .toEqual(['2026-01-31', '2026-03-31', '2026-05-31']);
  });
  it('sin fecha no cae en ningún día', () => {
    expect(ocurrencias({ fecha: null }, '2026-12-01', '2026-12-07')).toEqual([]);
  });
});

describe('eventosPersonales', () => {
  it('arma eventos con hora corta y marca invitaciones; no muestra tareas hechas', () => {
    const ev = eventosPersonales([
      { id: 1, tipo: 'reunion', titulo: 'Staff', fecha: '2026-12-01', hora: '10:00:00', duracion_min: 60, autor: 'otro', invitados: ['yo'], repeticion: 'ninguna' },
      { id: 2, tipo: 'tarea', titulo: 'Hecha', fecha: '2026-12-01', hecho: true, autor: 'yo' },
    ], '2026-12-01', '2026-12-07', 'yo');
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ id: 'ap-1-2026-12-01', hora: '10:00', sub: '60 min · Te invitaron' });
  });
});

describe('pendientes', () => {
  it('vencidas y de hoy primero, sin fecha al final', () => {
    const p = pendientes([
      { id: 'a', tipo: 'tarea', titulo: 'Sin fecha' },
      { id: 'b', tipo: 'tarea', titulo: 'Futura', fecha: '2026-12-09' },
      { id: 'c', tipo: 'tarea', titulo: 'Vencida', fecha: '2026-11-28' },
      { id: 'd', tipo: 'tarea', titulo: 'Hecha', fecha: '2026-11-20', hecho: true },
      { id: 'e', tipo: 'reunion', titulo: 'No es tarea', fecha: '2026-12-01' },
    ], '2026-12-01');
    expect(p.map((x) => x.id)).toEqual(['c', 'b', 'a']);
    expect(p[0].vencida).toBe(true);
  });
});

describe('alertas', () => {
  it('con hora: resta los minutos, aunque cruce de día', () => {
    expect(momentoDeAlerta({ hora: '10:00', alerta_min: 30 }, '2026-12-03')).toBe('2026-12-03T09:30');
    expect(momentoDeAlerta({ hora: '00:15', alerta_min: 30 }, '2026-12-03')).toBe('2026-12-02T23:45');
    expect(momentoDeAlerta({ hora: '10:00', alerta_min: 1440 }, '2026-12-03')).toBe('2026-12-02T10:00');
  });
  it('sin hora: 9 de la mañana del día o del anterior', () => {
    expect(momentoDeAlerta({ alerta_min: 0 }, '2026-12-03')).toBe('2026-12-03T09:00');
    expect(momentoDeAlerta({ alerta_min: 1440 }, '2026-12-03')).toBe('2026-12-02T09:00');
    expect(momentoDeAlerta({ alerta_min: null }, '2026-12-03')).toBeNull();
  });
  it('alertasEntre toma sólo las de la ventana (abierta a izquierda)', () => {
    const items = [
      { id: 1, tipo: 'reunion', fecha: '2026-12-03', hora: '10:00', alerta_min: 30 },
      { id: 2, tipo: 'reunion', fecha: '2026-11-30', hora: '10:00', alerta_min: 30, repeticion: 'semanal' },
      { id: 3, tipo: 'tarea', fecha: '2026-12-03', hora: '10:00', alerta_min: 30, hecho: true },
    ];
    expect(alertasEntre(items, '2026-12-03T09:25', '2026-12-03T09:30').map((a) => a.item.id)).toEqual([1]);
    expect(alertasEntre(items, '2026-12-03T09:30', '2026-12-03T09:35')).toEqual([]);
    expect(alertasEntre(items, '2026-12-07T09:00', '2026-12-07T09:30').map((a) => a.fecha)).toEqual(['2026-12-07']);
  });
});
