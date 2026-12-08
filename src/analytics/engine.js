import { generarPosesiones } from './posesiones';
import { calcularXGPartido, calcularXGEvento } from './xg';
import { detectarTransiciones } from './transiciones';
import { generarGrid } from './spatial';
import { generarInsights } from './insights';

/* ══════════════════════════════════════════════════════════════════════
   EL RELOJ DEL PARTIDO

   Cada período se registra con su propio reloj: el tracker arranca el ST de
   0 y, como corre en tiempo real, cada tiempo llega a 25' o 30'. Antes se
   suponía 20' fijos por tiempo ("ST y minuto < 20 → +20") y se ordenaba sólo
   por minuto: un evento del ST a los 22' quedaba ANTES de uno del PT a los
   28', y los cambios, los minutos jugados y los minutos por quinteto salían
   mezclados. Pasaba en casi todos los partidos.

   Ahora:
     · ordenarEventos: período, minuto, segundos e id (el orden real).
     · relojDelPartido: a cada período le suma lo que duró el anterior, si su
       reloj arranca de nuevo. Si el registro viene en minutos corridos (ST de
       20 a 40), no le suma nada.
   ══════════════════════════════════════════════════════════════════════ */
const ORDEN_PERIODO = { PT: 0, 'Primer Tiempo': 0, ST: 1, 'Segundo Tiempo': 1, ET: 2, 'Tiempo Extra': 2 };
export const indicePeriodo = (periodo) => ORDEN_PERIODO[periodo] ?? 0;

const relojCrudo = (ev) => (Number(ev?.minuto) || 0) + ((Number(ev?.segundos) || 0) / 60);

export function ordenarEventos(eventos = []) {
  return [...(Array.isArray(eventos) ? eventos : [])].sort((a, b) =>
    indicePeriodo(a.periodo) - indicePeriodo(b.periodo)
    || relojCrudo(a) - relojCrudo(b)
    || (Number(a.id) || 0) - (Number(b.id) || 0));
}

/** Devuelve (evento) => minuto absoluto del partido (PT 0-…, después ST, después alargue). */
export function relojDelPartido(eventos = []) {
  const rangos = [];
  (Array.isArray(eventos) ? eventos : []).forEach((ev) => {
    const k = indicePeriodo(ev.periodo);
    const m = relojCrudo(ev);
    if (!rangos[k]) rangos[k] = { min: m, max: m };
    else { rangos[k].min = Math.min(rangos[k].min, m); rangos[k].max = Math.max(rangos[k].max, m); }
  });

  const offset = [0];
  const periodos = []; // { inicio, fin } en minutos absolutos, por período
  let finAnterior = 0; // minuto absoluto en que terminó el período anterior
  for (let k = 0; k < Math.max(rangos.length, 1); k += 1) {
    const r = rangos[k];
    const arranque = k === 0 ? 0 : Math.max(finAnterior, 20 * k);
    // Reloj propio del período: arranca antes de donde terminó el anterior.
    if (k > 0) offset[k] = r && r.min < arranque - 0.01 ? arranque : 0;
    periodos[k] = { inicio: arranque, fin: r ? Math.max(offset[k] + r.max, arranque) : arranque };
    finAnterior = r ? Math.max(offset[k] + r.max, 20 * (k + 1)) : Math.max(finAnterior, 20 * (k + 1));
  }

  const reloj = (ev) => (offset[indicePeriodo(ev?.periodo)] || 0) + relojCrudo(ev);
  reloj.periodos = periodos;
  return reloj;
}

const leerQuinteto = (qa) => {
  if (!qa) return [];
  if (Array.isArray(qa)) return qa.map(String);
  if (typeof qa === 'string') {
    try { const j = JSON.parse(qa); return Array.isArray(j) ? j.map(String) : []; }
    catch { return qa.split(',').map((id) => String(id).trim()).filter(Boolean); }
  }
  return [];
};

/* Minutos por jugador según el `quinteto_activo` de cada evento: el tiempo
   entre un evento y el siguiente es de los que estaban en cancha. Cada
   período se cuenta desde su arranque hasta su último evento (el entretiempo
   no suma). Es la fuente principal: es lo que se ve y se corrige en los
   eventos. Devuelve null si el partido no tiene quintetos cargados. */
function minutosPorQuinteto(eventos, reloj) {
  const conQ = eventos.filter((e) => leerQuinteto(e.quinteto_activo).length > 0);
  if (conQ.length < 2 || conQ.length < eventos.length * 0.5) return null;

  const min = {};
  const sumar = (ids, dt) => { if (dt > 0) ids.forEach((id) => { min[id] = (min[id] || 0) + dt; }); };
  const porPeriodo = new Map();
  conQ.forEach((e) => {
    const k = indicePeriodo(e.periodo);
    if (!porPeriodo.has(k)) porPeriodo.set(k, []);
    porPeriodo.get(k).push(e);
  });
  porPeriodo.forEach((lista, k) => {
    const { inicio = reloj(lista[0]) } = reloj.periodos?.[k] || {};
    let t = Math.min(inicio, reloj(lista[0]));
    let enCancha = leerQuinteto(lista[0].quinteto_activo);
    lista.forEach((e) => {
      const ahora = reloj(e);
      sumar(enCancha, ahora - t);
      t = ahora;
      enCancha = leerQuinteto(e.quinteto_activo);
    });
  });
  return min;
}

/* PELOTA PARADA (ABP), a favor y en contra, por tipo y por zona.
 *   A favor: nuestros laterales y córners, y los tiros libres que nos dan
 *   (falta recibida por nosotros o cometida por el rival). En contra, al revés.
 *   "Falta cometida (Ventaja)" no cuenta: se siguió jugando.
 *   Resultado: remate del que la ejecutó en los 10 s siguientes (hasta 3
 *   eventos, mismo período), con su xG y si fue gol.
 * Espera eventos ordenados y con zona_x_norm / zona_y_norm. */
const TIPO_ABP = { 'Lateral': 'lateral', 'Córner': 'corner', 'Falta recibida': 'libre', 'Falta cometida': 'libre' };
export function analizarABP(eventos, equipoPropio) {
  const vacio = () => ({ lateral: {}, corner: {}, libre: {} });
  const zonas = { favor: vacio(), contra: vacio() };
  const totales = { favor: {}, contra: {} };
  eventos.forEach((ev, i) => {
    const tipo = TIPO_ABP[ev.accion];
    if (!tipo) return;
    const nuestro = ev.equipo === equipoPropio;
    // La falta la cometió uno y la patea el otro.
    const patea = tipo === 'libre' && ev.accion === 'Falta cometida' ? !nuestro : nuestro;
    const lado = patea ? 'favor' : 'contra';
    const ejecutor = patea ? equipoPropio : null;
    const t0 = (ev.minuto || 0) * 60 + (ev.segundos || 0);
    let remate = false, gol = false, xg = 0;
    eventos.slice(i + 1, i + 4).forEach((v) => {
      if (v.periodo !== ev.periodo || ((v.minuto || 0) * 60 + (v.segundos || 0)) - t0 > 10) return;
      const delQuePatea = patea ? v.equipo === ejecutor : v.equipo !== equipoPropio;
      if (!delQuePatea || !(v.accion?.includes('Remate') || v.accion === 'Gol')) return;
      remate = true; xg += calcularXGEvento(v) || 0;
      if (v.accion === 'Gol' || v.accion === 'Remate - Gol') gol = true;
    });
    const t = (totales[lado][tipo] ||= { n: 0, remates: 0, goles: 0, xg: 0 });
    t.n++; if (remate) t.remates++; if (gol) t.goles++; t.xg += xg;
    const mz = obtenerMicroZona(ev.zona_x_norm, ev.zona_y_norm);
    if (!mz) return;
    const z = (zonas[lado][tipo][mz] ||= { n: 0, remates: 0, goles: 0, xg: 0 });
    z.n++; if (remate) z.remates++; if (gol) z.goles++; z.xg += xg;
  });
  // La forma de siempre (todas las de a favor juntas), para el informe y los insights.
  const mapaClasico = {};
  Object.values(zonas.favor).forEach((porZona) => Object.entries(porZona).forEach(([mz, z]) => {
    const m = (mapaClasico[mz] ||= { favor: 0, rematesGenerados: 0, xGTotal: 0 });
    m.favor += z.n; m.rematesGenerados += z.remates; m.xGTotal += z.xg;
  }));
  return { zonas, totales, mapaClasico };
}

const obtenerMicroZona = (x, y) => {
  if (x == null || y == null) return null;
  let zX = x < 25 ? 'Z1' : x < 50 ? 'Z2' : x < 75 ? 'Z3' : 'Z4';
  let zY = y < 33.33 ? 'I' : y < 66.66 ? 'C' : 'D';
  return `${zX}-${zY}`;
};

export function analizarPartido(eventos = [], equipoPropio, huboCambioDeLado = false) {
  /* IMPORTANTE: trabajamos sobre COPIAS.
     Antes escribíamos zona_x_norm / zona_y_norm sobre los objetos recibidos,
     que son los mismos que viven en el estado de React y que comparten varias
     pantallas. Si una llamada usaba huboCambioDeLado=true y otra false, la
     segunda leía coordenadas ya invertidas por la primera. */
  const evSeguros = ordenarEventos(eventos).map(ev => ({ ...ev }));
  const minutoAbs = relojDelPartido(evSeguros);

  const diccionarios = {
    porEquipo: { propio: [], rival: [] },
    porJugador: {},
    porPeriodo: { PT: [], ST: [] },
    porTramo: { '0-10': [], '10-20': [], '20-30': [], '30-40+': [] }
  };

  evSeguros.forEach((ev) => {
    // Normalización de coordenadas (sobre la copia, no sobre el evento original)
    if (huboCambioDeLado && ev.periodo === 'ST' && ev.zona_x !== undefined) {
      ev.zona_x_norm = 100 - ev.zona_x;
      ev.zona_y_norm = 100 - ev.zona_y;
    } else {
      ev.zona_x_norm = ev.zona_x;
      ev.zona_y_norm = ev.zona_y;
    }

    const equipoKey = ev.equipo === equipoPropio ? 'propio' : 'rival';
    diccionarios.porEquipo[equipoKey].push(ev);

    if (ev.id_jugador) {
      if (!diccionarios.porJugador[ev.id_jugador]) diccionarios.porJugador[ev.id_jugador] = [];
      diccionarios.porJugador[ev.id_jugador].push(ev);
    }

    const perKey = ev.periodo || 'PT';
    if (!diccionarios.porPeriodo[perKey]) diccionarios.porPeriodo[perKey] = [];
    diccionarios.porPeriodo[perKey].push(ev);

    let tramo = '0-10';
    if (ev.minuto > 10 && ev.minuto <= 20) tramo = '10-20';
    else if (ev.minuto > 20 && ev.minuto <= 30) tramo = '20-30';
    else if (ev.minuto > 30) tramo = '30-40+';
    diccionarios.porTramo[tramo].push(ev);

  });

  const abpZonas = analizarABP(evSeguros, equipoPropio);
  const abpMicroZonas = abpZonas.mapaClasico;
  const posesiones = generarPosesiones(diccionarios.porEquipo.propio);
  const transiciones = detectarTransiciones(diccionarios.porEquipo.propio);
  
  const gridPropio = generarGrid(diccionarios.porEquipo.propio);
  const gridRival = generarGrid(diccionarios.porEquipo.rival);

  const xgPropio = calcularXGPartido(diccionarios.porEquipo.propio);
  const xgRival = calcularXGPartido(diccionarios.porEquipo.rival);
  const goles = diccionarios.porEquipo.propio.filter(e => e.accion === 'Gol' || e.accion === 'Remate - Gol').length;

  const duelos = {
    defensivos: { total: 0, ganados: 0, perdidos: 0, eficacia: 0 },
    ofensivos: { total: 0, ganados: 0, perdidos: 0, eficacia: 0 },
    defensivosInd: { total: 0, ganados: 0, perdidos: 0, eficacia: 0 },
    ofensivosInd: { total: 0, ganados: 0, perdidos: 0, eficacia: 0 }
  };

  diccionarios.porEquipo.propio.forEach(ev => {
    if (ev.accion === 'Duelo DEF Ganado') { duelos.defensivos.total++; duelos.defensivos.ganados++; }
    if (ev.accion === 'Duelo DEF Perdido') { duelos.defensivos.total++; duelos.defensivos.perdidos++; }
    if (ev.accion === 'Duelo OFE Ganado') { duelos.ofensivos.total++; duelos.ofensivos.ganados++; }
    if (ev.accion === 'Duelo OFE Perdido') { duelos.ofensivos.total++; duelos.ofensivos.perdidos++; }
    if (ev.accion === 'Duelo DEF Indirecto Ganado') { duelos.defensivosInd.total++; duelos.defensivosInd.ganados++; }
    if (ev.accion === 'Duelo DEF Indirecto Perdido') { duelos.defensivosInd.total++; duelos.defensivosInd.perdidos++; }
    if (ev.accion === 'Duelo OFE Indirecto Ganado') { duelos.ofensivosInd.total++; duelos.ofensivosInd.ganados++; }
    if (ev.accion === 'Duelo OFE Indirecto Perdido') { duelos.ofensivosInd.total++; duelos.ofensivosInd.perdidos++; }
  });

  if (duelos.defensivos.total > 0) duelos.defensivos.eficacia = (duelos.defensivos.ganados / duelos.defensivos.total) * 100;
  if (duelos.ofensivos.total > 0) duelos.ofensivos.eficacia = (duelos.ofensivos.ganados / duelos.ofensivos.total) * 100;
  if (duelos.defensivosInd.total > 0) duelos.defensivosInd.eficacia = (duelos.defensivosInd.ganados / duelos.defensivosInd.total) * 100;
  if (duelos.ofensivosInd.total > 0) duelos.ofensivosInd.eficacia = (duelos.ofensivosInd.ganados / duelos.ofensivosInd.total) * 100;

  const trackingCancha = {};
  const plusMinusJugador = {};
  const trackingQuintetos = {};

  let ultimoTiempoQuinteto = 0;
  let ultimoQuintetoIds = null;

  evSeguros.forEach(ev => {
    if (ev.quinteto_activo) {
      let idsEnCancha = [];
      if (typeof ev.quinteto_activo === 'string') {
        try {
          idsEnCancha = JSON.parse(ev.quinteto_activo).map(String);
        } catch {
          idsEnCancha = ev.quinteto_activo.split(',').map(id => String(id).trim());
        }
      } else if (Array.isArray(ev.quinteto_activo)) {
        idsEnCancha = ev.quinteto_activo.map(String);
      }

      idsEnCancha.forEach(id => {
        if (!trackingCancha[id]) trackingCancha[id] = { pm: 0 };
      });

      const idsOrdenados = [...idsEnCancha].sort().join('-');
      if (idsOrdenados.length > 0) {
        if (!trackingQuintetos[idsOrdenados]) {
          trackingQuintetos[idsOrdenados] = { 
            ids: idsEnCancha, minutos: 0, golesFavor: 0, golesContra: 0, 
            rematesFavor: 0, rematesContra: 0, recuperaciones: 0, perdidas: 0,
            faltasRecibidas: 0, faltasCometidas: 0, amarillas: 0, rojas: 0 
          };
        }
        
        const m = minutoAbs(ev);

        if (ultimoQuintetoIds && ultimoQuintetoIds !== idsOrdenados) {
           let delta = m - ultimoTiempoQuinteto;
           if (delta > 0 && trackingQuintetos[ultimoQuintetoIds]) {
              trackingQuintetos[ultimoQuintetoIds].minutos += delta;
           }
           ultimoTiempoQuinteto = m;
           ultimoQuintetoIds = idsOrdenados;
        } else if (!ultimoQuintetoIds) {
           ultimoTiempoQuinteto = m;
           ultimoQuintetoIds = idsOrdenados;
        }

        const q = trackingQuintetos[idsOrdenados];
        const esPropio = ev.equipo === equipoPropio;
        const act = ev.accion || '';

        if (esPropio) {
          if (act === 'Gol' || act === 'Remate - Gol') q.golesFavor++;
          if (act.includes('Remate')) q.rematesFavor++;
          if (act === 'Recuperación' || act === 'Intercepción') q.recuperaciones++;
          if (act === 'Pérdida') q.perdidas++;
          if (act === 'Falta recibida') q.faltasRecibidas++;
          if (act === 'Falta cometida') q.faltasCometidas++;
          if (act === 'Tarjeta Amarilla') q.amarillas++;
          if (act === 'Tarjeta Roja') q.rojas++;
        } else {
          if (act === 'Gol' || act === 'Remate - Gol') q.golesContra++;
          if (act.includes('Remate')) q.rematesContra++;
        }
      }

      if (ev.accion === 'Gol' || ev.accion === 'Remate - Gol') {
        const esGolPropio = ev.equipo === equipoPropio;
        idsEnCancha.forEach(id => {
          if (trackingCancha[id]) {
            if (esGolPropio) trackingCancha[id].pm++;
            else trackingCancha[id].pm--;
          }
        });
      }
    }
  });

  if (ultimoQuintetoIds && trackingQuintetos[ultimoQuintetoIds] && evSeguros.length > 0) {
      const ultimoEv = evSeguros[evSeguros.length - 1];
      const m = minutoAbs(ultimoEv);
      const finAbsoluto = (indicePeriodo(ultimoEv.periodo) > 0 || m > 20) ? Math.max(m, 40) : Math.max(m, 20);
      const delta = finAbsoluto - ultimoTiempoQuinteto;
      
      if (delta > 0) {
          trackingQuintetos[ultimoQuintetoIds].minutos += delta;
      }
  }

  Object.keys(trackingCancha).forEach(id => {
    plusMinusJugador[id] = trackingCancha[id].pm || 0;
  });

  const minutosJugados = calcularMinutosPorJugador(evSeguros);
  const { participacion, totalEventos } = calcularParticipacion(evSeguros);

  const quintetos = Object.values(trackingQuintetos)
    .map(q => {
      let neto = (q.golesFavor * 5) - (q.golesContra * 4) + (q.rematesFavor * 0.5) - (q.rematesContra * 0.3) + (q.recuperaciones * 0.8) - (q.perdidas * 1.2);
      const volumenReal = q.golesFavor + q.golesContra + q.rematesFavor + q.rematesContra + q.recuperaciones + q.perdidas + q.faltasRecibidas + q.faltasCometidas + q.amarillas + q.rojas;
      const suavizadorPartido = Math.max(5, Math.round(evSeguros.length * 0.05));
      let volumenSuavizado = volumenReal + suavizadorPartido;
      
      let eficiencia = neto / volumenSuavizado;
      let score = 6.0 + (eficiencia * 25); 
      q.balanceRating = Number(Math.max(1, Math.min(10, score)).toFixed(1));
      return q;
    })
    .sort((a, b) => b.balanceRating - a.balanceRating);

  const insights = generarInsights({ posesiones, transiciones, xg: xgPropio, goles, diccionarios, duelos, abpMicroZonas });

  return {
    posesiones, xgPropio, xgRival, transiciones, gridPropio, gridRival, 
    duelos, insights, quintetos, plusMinusJugador, minutosJugados, diccionarios, abpMicroZonas, abpZonas,
    participacion, totalEventos
  };
}

export function calcularStatsArquero(eventosArquero, eventosRivales) {
  const rematesAlArco = eventosRivales.filter(e => 
    e.accion === 'Remate - Gol' || e.accion === 'Remate - Atajado'
  );
  
  const goles = rematesAlArco.filter(e => e.accion === 'Remate - Gol').length;
  const atajadas = eventosArquero.filter(e => e.accion === 'Atajada').length;
  const xgConcedido = calcularXGPartido(rematesAlArco);
  
  return {
    tirosRecibidos: rematesAlArco.length,
    golesRecibidos: goles,
    atajadas: atajadas,
    xgRecibido: Number(xgConcedido.toFixed(2)),
    golesEvitables: Number((xgConcedido - goles).toFixed(2)),
    porcentajeAtajadas: rematesAlArco.length > 0 ? ((atajadas / rematesAlArco.length) * 100).toFixed(1) : 0
  };
}

export function calcularMinutosPorJugador(eventosCrudos = []) {
  const eventos = ordenarEventos(eventosCrudos);
  const minutoAbs = relojDelPartido(eventos);

  const porQuinteto = minutosPorQuinteto(eventos, minutoAbs);
  if (porQuinteto) {
    Object.keys(porQuinteto).forEach((id) => { porQuinteto[id] = Math.round(porQuinteto[id]); });
    return porQuinteto;
  }

  // Respaldo, para partidos sin quintetos: los eventos de cambio.
  const minJugados = {};
  const entradas = {};
  
  const primerEvento = eventos.find(e => e.quinteto_activo && e.quinteto_activo.length > 0);
  let titulares = [];
  
  if (primerEvento) {
    let qa = primerEvento.quinteto_activo;
    if (typeof qa === 'string') {
      try { qa = JSON.parse(qa); } catch { qa = qa.split(',').map(id => id.trim()); }
    }
    if (Array.isArray(qa)) titulares = qa.map(String);
  }

  titulares.forEach(id => {
    entradas[id] = 0; 
    minJugados[id] = 0;
  });

  const getMinutoAbsoluto = minutoAbs;

  eventos.forEach(ev => {
    if (ev.equipo !== 'Propio') return;
    const minActual = getMinutoAbsoluto(ev);
    const accion = ev.accion || '';
    
    if (accion === 'Cambio' || accion === 'Cambio Sale' || accion === 'Cambio Entra') {
      const idSale = (accion === 'Cambio' || accion === 'Cambio Sale') && ev.id_jugador ? String(ev.id_jugador) : null;
      const idEntra = (accion === 'Cambio') && ev.id_receptor ? String(ev.id_receptor) :
                      (accion === 'Cambio Entra') && ev.id_jugador ? String(ev.id_jugador) : null;

      if (idSale && entradas[idSale] !== undefined) {
         minJugados[idSale] = (minJugados[idSale] || 0) + Math.max(0, minActual - entradas[idSale]);
         delete entradas[idSale]; 
      }
      if (idEntra) {
         entradas[idEntra] = minActual;
         if (minJugados[idEntra] === undefined) minJugados[idEntra] = 0;
      }
    } else if (accion === 'Tarjeta Roja') {
       const idRojo = ev.id_jugador ? String(ev.id_jugador) : null;
       if (idRojo && entradas[idRojo] !== undefined) {
         minJugados[idRojo] = (minJugados[idRojo] || 0) + Math.max(0, minActual - entradas[idRojo]);
         delete entradas[idRojo];
       }
    } else {
      const idActor = ev.id_jugador ? String(ev.id_jugador) : null;
      if (idActor && entradas[idActor] === undefined && minJugados[idActor] === undefined) {
         entradas[idActor] = 0; 
         minJugados[idActor] = 0;
      }
    }
  });
  
  const ultimoEvento = eventos[eventos.length - 1];
  const finPartido = ultimoEvento ? getMinutoAbsoluto(ultimoEvento) : 40;
  
  Object.keys(entradas).forEach(id => {
    minJugados[id] = (minJugados[id] || 0) + Math.max(0, finPartido - entradas[id]);
  });
  
  /* Antes se forzaba un mínimo de 1' a todo el que apareciera en el mapa, y
     como aguas abajo `jugó = minutos > 0`, eso inflaba los PJ. Ahora el 0 se
     respeta: si querés saber si pisó la cancha, usá calcularParticipacion(),
     que no depende del reloj. */
  Object.keys(minJugados).forEach(id => {
    minJugados[id] = Math.round(minJugados[id]);
  });
  
  return minJugados;
}

/* ══════════════════════════════════════════════════════════════════════
   PARTICIPACIÓN RELATIVA

   Alternativa a los minutos que NO depende del cronómetro: qué porcentaje
   de los eventos del partido ocurrieron con el jugador dentro de la cancha.
   Se reconstruye desde `quinteto_activo` (fuente principal) y desde los
   eventos de cambio (respaldo), que son datos duros del registro.

   Devuelve por jugador:
     - eventos:  cantidad de eventos del partido con él en cancha
     - pct:      ese número sobre el total de eventos (0-100)
     - presente: si pisó la cancha en algún momento
     - minutosEquivalentes: pct proyectado sobre `duracionPartido` (default 40')
   ══════════════════════════════════════════════════════════════════════ */
export function calcularParticipacion(eventos = [], duracionPartido = 40) {
  const evs = ordenarEventos(eventos);

  const parseQuinteto = (qa) => {
    if (!qa) return [];
    if (Array.isArray(qa)) return qa.map(String);
    if (typeof qa === 'string') {
      try {
        const j = JSON.parse(qa);
        return Array.isArray(j) ? j.map(String) : [];
      } catch {
        return qa.split(',').map(id => String(id).trim()).filter(Boolean);
      }
    }
    return [];
  };

  const primero = evs.find(e => e.quinteto_activo && e.quinteto_activo.length > 0);
  let enCancha = new Set(primero ? parseQuinteto(primero.quinteto_activo) : []);

  const conteo = {};
  let total = 0;

  evs.forEach(ev => {
    const q = parseQuinteto(ev.quinteto_activo);
    if (q.length) {
      enCancha = new Set(q);
    } else {
      const acc = ev.accion || '';
      if (acc === 'Cambio Entra' && ev.id_jugador != null) enCancha.add(String(ev.id_jugador));
      if ((acc === 'Cambio' || acc === 'Cambio Sale') && ev.id_jugador != null) enCancha.delete(String(ev.id_jugador));
      if (acc === 'Cambio' && ev.id_receptor != null) enCancha.add(String(ev.id_receptor));
      if (acc === 'Tarjeta Roja' && ev.id_jugador != null) enCancha.delete(String(ev.id_jugador));
    }

    total++;
    enCancha.forEach(id => { conteo[id] = (conteo[id] || 0) + 1; });
  });

  const participacion = {};
  Object.keys(conteo).forEach(id => {
    const pct = total > 0 ? (conteo[id] / total) * 100 : 0;
    participacion[id] = {
      eventos: conteo[id],
      pct: Number(pct.toFixed(1)),
      presente: conteo[id] > 0,
      minutosEquivalentes: Number(((pct / 100) * duracionPartido).toFixed(1))
    };
  });

  return { participacion, totalEventos: total };
}