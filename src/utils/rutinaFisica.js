/* RUTINAS FÍSICAS: lo que comparten el Creador físico y el bloque físico
 * de cada sesión del Microciclo.
 *
 * Una rutina guardada es una tarea del Banco con
 *   editor_data = { tipo: 'rutina_fisica', sub_modo: 'gimnasio' | 'cancha', bloques: [...] }
 * - gimnasio: { id, nombre, tipo, series, reps, rir, pausa, notas }
 *   (rir es la intensidad: RIR, %RM o el peso)
 * - cancha:   { id, nombreBloque, distancia, tiempoTrabajo, micropausa, pasadas, series, macropausa }
 *   (tiempos en segundos, macropausa en minutos)
 *
 * El bloque físico de una sesión guarda en sesiones.detalle_fisico
 *   [{ id, ejercicio, tipo, series, reps, peso, pausa, notas }]
 * Con estas funciones se pasa de una forma a la otra sin perder datos.
 */

export const ENFOQUES_FISICOS = [
  'Activación / Core / Prevención',
  'Fuerza Máxima / Estructural',
  'Potencia / Pliometría',
  'RSA (Repeated Sprint Ability)',
  'Velocidad y Agilidad (COD)',
  'Resistencia Intermitente',
  'Recuperación Activa',
];

export const nuevoId = () => ((typeof crypto !== 'undefined' && crypto.randomUUID)
  ? crypto.randomUUID()
  : `pf-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);

export const nuevoEjercicioGimnasio = (tipo = 'Fuerza Máxima / Estructural') => ({ id: nuevoId(), nombre: '', tipo, series: '', reps: '', rir: '', pausa: '', notas: '' });
export const nuevoBloqueCancha = (n = 1) => ({ id: nuevoId(), nombreBloque: `Bloque ${n}`, distancia: '', tiempoTrabajo: '', micropausa: '', macropausa: '', pasadas: '', series: '' });

const num = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };

/* Lo que sale de un bloque de cancha. Duración: cada serie son `pasadas`
   de trabajo con micropausa entre una y otra; entre series, la macropausa.
   Si falta el tiempo de trabajo, la duración queda en 0 (no se inventa). */
export function calcularBloqueCancha(b) {
  const pasadas = num(b.pasadas); const series = num(b.series) || (pasadas ? 1 : 0);
  const trabajo = num(b.tiempoTrabajo); const micro = num(b.micropausa); const macro = num(b.macropausa);
  const pasadasTotales = pasadas * series;
  const metros = num(b.distancia) * pasadasTotales;
  const segundos = trabajo && pasadas
    ? series * (pasadas * trabajo + (pasadas - 1) * micro) + Math.max(0, series - 1) * macro * 60
    : 0;
  return { pasadasTotales, metros, segundos };
}

export function resumenCancha(bloques = []) {
  return bloques.reduce((a, b) => {
    const c = calcularBloqueCancha(b);
    return { pasadasTotales: a.pasadasTotales + c.pasadasTotales, metros: a.metros + c.metros, segundos: a.segundos + c.segundos };
  }, { pasadasTotales: 0, metros: 0, segundos: 0 });
}

export const minutosDe = (segundos) => Math.round(segundos / 60);

/* Formatos típicos de cancha para no cargarlos a mano cada vez. */
export const PLANTILLAS_CANCHA = [
  { id: '15-15', titulo: 'Intermitente 15-15', bloque: { nombreBloque: 'Intermitente 15-15', distancia: '60', tiempoTrabajo: '15', micropausa: '15', pasadas: '10', series: '2', macropausa: '3' } },
  { id: '30-30', titulo: 'Intermitente 30-30', bloque: { nombreBloque: 'Intermitente 30-30', distancia: '120', tiempoTrabajo: '30', micropausa: '30', pasadas: '8', series: '2', macropausa: '3' } },
  { id: 'rsa', titulo: 'RSA 6 × 20 m (1:6)', bloque: { nombreBloque: 'RSA 6 × 20 m', distancia: '20', tiempoTrabajo: '4', micropausa: '24', pasadas: '6', series: '2', macropausa: '3' } },
  { id: 'cod', titulo: 'COD 5-0-5', bloque: { nombreBloque: 'COD 5-0-5', distancia: '10', tiempoTrabajo: '3', micropausa: '30', pasadas: '6', series: '2', macropausa: '2' } },
];

/* Rutina guardada → ejercicios del bloque físico de una sesión. */
export function rutinaASesion(editorData) {
  if (!editorData || editorData.tipo !== 'rutina_fisica' || !Array.isArray(editorData.bloques)) return [];
  if (editorData.sub_modo === 'cancha') {
    return editorData.bloques.map((b) => {
      const partes = [b.pasadas && b.distancia ? `${b.pasadas} × ${b.distancia} m` : null, b.tiempoTrabajo ? `${b.tiempoTrabajo}" trabajo` : null, b.micropausa ? `${b.micropausa}" pausa` : null].filter(Boolean);
      return {
        id: nuevoId(), ejercicio: b.nombreBloque || 'Bloque', tipo: 'Resistencia Intermitente',
        series: b.series || '', reps: partes.join(' · '), peso: '', pausa: b.macropausa ? `${b.macropausa}' entre series` : '', notas: '',
      };
    });
  }
  return editorData.bloques.map((b) => ({
    id: nuevoId(), ejercicio: b.nombre || '', tipo: b.tipo || 'Fuerza Máxima / Estructural',
    series: b.series || '', reps: b.reps || '', peso: b.rir || '', pausa: b.pausa || '', notas: b.notas || '',
  }));
}

/* Bloque físico de una sesión → rutina de gimnasio para guardar en el Banco. */
export function sesionARutina(detalleFisico = []) {
  return {
    tipo: 'rutina_fisica', sub_modo: 'gimnasio',
    bloques: detalleFisico.filter((it) => String(it.ejercicio || '').trim()).map((it) => ({
      id: nuevoId(), nombre: it.ejercicio, tipo: it.tipo || '', series: it.series || '', reps: it.reps || '', rir: it.peso || '', pausa: it.pausa || '', notas: it.notas || '',
    })),
  };
}

/* Nombres de ejercicios ya usados, del más usado al menos, sin repetir
   (ignora mayúsculas y espacios de más). Para autocompletar. */
export function ejerciciosConocidos({ sesiones = [], rutinas = [] } = {}) {
  const cuenta = new Map();
  const sumar = (nombre) => {
    const limpio = String(nombre || '').replace(/\s+/g, ' ').trim();
    if (limpio.length < 2) return;
    const clave = limpio.toLowerCase();
    const prev = cuenta.get(clave);
    cuenta.set(clave, { nombre: prev?.nombre || limpio, n: (prev?.n || 0) + 1 });
  };
  sesiones.forEach((s) => (s.detalle_fisico || []).forEach((it) => sumar(it.ejercicio)));
  rutinas.forEach((t) => { const d = t.editor_data; if (d?.tipo === 'rutina_fisica' && d.sub_modo !== 'cancha') (d.bloques || []).forEach((b) => sumar(b.nombre)); });
  return [...cuenta.values()].sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre)).map((x) => x.nombre);
}

export const moverEnLista = (lista, i, delta) => {
  const j = i + delta;
  if (j < 0 || j >= lista.length) return lista;
  const copia = [...lista];
  [copia[i], copia[j]] = [copia[j], copia[i]];
  return copia;
};
