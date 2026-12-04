import { calcularXGEvento } from './xg';

const clasificarTipoPosesion = (eventos = []) => {
  if (eventos.length === 0) return 'Desconocido';
  
  const inicioEnDefensa = (eventos[0].zona_x_norm !== undefined ? eventos[0].zona_x_norm : eventos[0].zona_x) < 33;
  
  if (inicioEnDefensa && eventos.length <= 4) return 'SalidaRapida';
  if (eventos.length >= 6) return 'PosicionalLargo';
  if (eventos.length <= 3) return 'Directo';
  return 'Combinado';
};

/* CUÁNDO TERMINA UN ATAQUE NUESTRO
 *
 * Antes sólo lo cortaban el remate y la "Pérdida": los pases incompletos y
 * los duelos ofensivos perdidos (que también entregan la pelota) quedaban
 * adentro del mismo ataque, que seguía hasta el próximo remate. Resultado:
 * había casi tantos ataques como remates y "de cada 100 ataques, 92
 * terminan en remate". Ahora:
 *  - lo termina un remate (o gol), o cualquier forma de perder la pelota;
 *  - una recuperación empieza uno nuevo (si había otro abierto, se cierra);
 *  - las acciones de defensa (duelos defensivos, faltas cometidas, tarjetas)
 *    y los cambios no abren ataques: si aparecen con uno abierto, es que la
 *    pelota ya era del rival y el ataque se cierra ahí. */
const PIERDE_PELOTA = new Set(['Pérdida', 'Pase Incompleto', 'Duelo OFE Perdido', 'Ocasión Fallada']);
const esRemate = (accion) => !!accion && (accion.includes('Remate') || accion === 'Gol');
const esDefensa = (accion) => /^Duelo DEF|^Falta cometida|^Tarjeta|^Penal en contra/.test(accion || '');
const noCuenta = (accion) => accion === 'Cambio';

export function generarPosesiones(eventos = [], jugadores = []) {
  const posesiones = [];
  let actual = null;

  const cerrar = (resultado, fin) => {
    if (!actual) return;
    actual.fin = fin ?? actual.fin;
    actual.resultado = resultado;
    actual.tipoJugada = clasificarTipoPosesion(actual.eventos);
    posesiones.push({ ...actual, jugadoresInvolucrados: Array.from(actual.jugadoresInvolucrados) });
    actual = null;
  };

  eventos.forEach(ev => {
    const accion = ev.accion || '';
    if (noCuenta(accion)) return;
    if (esDefensa(accion)) { cerrar('Defensa', ev.minuto); return; }
    if (accion === 'Recuperación' && actual) cerrar('Sin registro', ev.minuto);

    if (!actual) {
      actual = {
        equipo: ev.equipo,
        inicio: ev.minuto,
        eventos: [],
        xgGenerado: 0,
        jugadoresInvolucrados: new Set(),
        conexionArquero: false,
        tipoJugada: 'Desconocido'
      };
    }

    if (ev.equipo === actual.equipo) {
      actual.eventos.push(ev);
      if (ev.id_jugador) actual.jugadoresInvolucrados.add(ev.id_jugador);
      if (ev.id_asistencia) actual.jugadoresInvolucrados.add(ev.id_asistencia);
    }

    if (esRemate(accion)) {
      actual.xgGenerado = calcularXGEvento(ev);
      actual.rematadorId = ev.id_jugador;
      actual.asistidorId = ev.id_asistencia;

      if (actual.eventos.length > 0 && jugadores.length > 0) {
        const eventoInicio = actual.eventos[0];
        const jugInicio = jugadores.find(j => j.id === eventoInicio.id_jugador);

        if (jugInicio?.posicion?.toLowerCase().includes('arquero')) {
          const tInicio = (eventoInicio.minuto * 60) + (eventoInicio.segundos || 0);
          const tRemate = (ev.minuto * 60) + (ev.segundos || 0);
          actual.conexionArquero = (tRemate - tInicio) <= 8; // Tiempo levemente ampliado para salidas de arquero
        }
      }
      cerrar(accion, ev.minuto);
    } else if (PIERDE_PELOTA.has(accion)) {
      cerrar(accion, ev.minuto);
    }
  });

  return posesiones;
}

export function calcularCadenasValor(posesiones, idJugadorTarget) {
  let xgChain = 0;
  let xgBuildup = 0;

  posesiones.forEach(pos => {
    const participo = pos.jugadoresInvolucrados.includes(Number(idJugadorTarget)) || pos.jugadoresInvolucrados.includes(String(idJugadorTarget));
    
    if (participo) {
      xgChain += pos.xgGenerado;
      
      // xG Buildup: Participó en la jugada pero NO fue ni el que pateó ni el que asistió directo
      if (pos.rematadorId != idJugadorTarget && pos.asistidorId != idJugadorTarget) {
        xgBuildup += pos.xgGenerado;
      }
    }
  });

  return { xgChain, xgBuildup };
}