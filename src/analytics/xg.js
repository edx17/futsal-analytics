// src/analytics/xg.js

/* ── CALIBRACIÓN DEL MODELO ─────────────────────────────────────────────────
   Verificado contra 30 partidos reales (623 actuaciones):
     Propio: 133 goles vs 110.6 xG → ratio 1.20
     Rival : 130 goles vs 101.5 xG → ratio 1.28
   El modelo subestimaba las ocasiones ~22%: la penalización por ángulo
   (sin²) y las mesetas de distancia estaban calibradas para fútbol 11, no
   para futsal, donde el arco es más chico pero se remata mucho más cerca.

   Este factor escala la curva del modelo para que la suma de xG se parezca a
   los goles reales. NO se aplica a las sobreescrituras absolutas (2do palo,
   mano a mano, arquero adelantado): esos ya son valores fijos y observados.

   Para recalibrar: corré la pantalla de calibración y ajustá este número
   hasta que ambos ratios queden cerca de 1.00.                              */
const CALIBRACION_FUTSAL = 1.24;

export function calcularXGEvento(ev, esTransicion = false) {
  // Usamos la coordenada normalizada
  let x = ev.zona_x_norm !== undefined ? ev.zona_x_norm : ev.zona_x;
  let y = ev.zona_y_norm !== undefined ? ev.zona_y_norm : ev.zona_y;

  if (x == null || y == null) return 0;

  /* ── ESPEJO PARA EVENTOS DEL RIVAL ──────────────────────────────────────
     TomaDatos guarda TODO en el mismo marco absoluto: x=0 es nuestro arco y
     x=100 es el arco rival. Pero este modelo asume que el arco atacado está
     en x=100. Sin espejar, un remate rival pegado a nuestro arco (x~8) se
     calculaba como un tiro desde 37 metros: daba xG 0.01 SIEMPRE.
     Consecuencia: el xG rival era basura y todo arquero aparecía regalando
     goles (goles evitados ~= -goles recibidos). */
  if (ev.equipo === 'Rival') {
    x = 100 - x;
    y = 100 - y;
  }

  // Analizamos los modificadores guardados en TomaDatos
  const origen = ev.origen_gol || ev.contexto_juego || '';
  
  // Modificadores de situación
  const asistenciaSegundoPalo = origen.includes('2do Palo');
  const manoAMano = origen.includes('Mano a Mano');
  const punteo = origen.includes('Punteo');
  const arqueroAdelantado = origen.includes('Arq. Adelantado');

  // FASE 3: Modificadores de Postura y Presión
  const deEspaldas = origen.includes('De Espaldas');
  const bajoPresion = origen.includes('Bajo Presión');

  const distToGoalX = 100 - x; 
  
  // Escala Futsal: 40m largo x 20m ancho
  const dxMetros = distToGoalX * 0.4; 
  const dyMetros = Math.abs(50 - y) * 0.2; 
  const distMetros = Math.sqrt(Math.pow(dxMetros, 2) + Math.pow(dyMetros, 2));

  // 1. Curva de Distancia
  let xgBase = 0;
  if (distMetros < 4) xgBase = 0.45;       // Abajo del arco
  else if (distMetros < 8) xgBase = 0.20;  // Media distancia
  else if (distMetros < 12) xgBase = 0.08; // Lejos / Tiro libre
  else if (distMetros < 20) xgBase = 0.02; // Propia cancha
  else xgBase = 0.005;

  // 2. Penalización por Ángulo
  const anguloRadianes = Math.atan2(dxMetros, dyMetros);
  const factorAngulo = Math.sin(anguloRadianes);
  let xgFinal = xgBase * Math.pow(factorAngulo, 2); 

  // 3. Contexto Táctico Futsal
  if (esTransicion) xgFinal *= 1.45; 
  if (punteo) xgFinal *= 1.15; 
  
  // FASE 3: Aplicar multiplicadores de Postura y Presión
  if (deEspaldas) {
    xgFinal *= 0.60; // Fuerte penalización: patear o girar de espaldas es muy difícil
  }
  
  if (bajoPresion) {
    xgFinal *= 0.75; // Penalización media: defensor incomodando el remate
  }

  // 3.5 Calibración global del modelo contra goles reales
  xgFinal *= CALIBRACION_FUTSAL;

  // 4. Sobreescrituras Letales (Modificadores Absolutos)
  if (asistenciaSegundoPalo) {
    xgFinal = 0.85; // Pase de la muerte cruzado
  } else if (manoAMano) {
    xgFinal = 0.65; // Enfrentamiento directo
  } else if (arqueroAdelantado) {
    xgFinal = distMetros < 20 ? 0.90 : 0.40; // Sin arquero es casi gol
  }

  // 5. Clamping final para asegurar validez matemática
  return Number(Math.max(0.01, Math.min(0.99, xgFinal)).toFixed(3));
}

export function calcularXGPartido(eventos = []) {
  if (!eventos || eventos.length === 0) return 0;
  const xgTotal = eventos.reduce((total, ev) => {
    if (ev.accion?.includes('Remate') || ev.accion === 'Gol') {
      return total + calcularXGEvento(ev);
    }
    return total;
  }, 0);
  return Number(xgTotal.toFixed(2));
}
/** Distancia en metros desde el remate hasta el arco que ataca ese equipo
 *  (el mismo cálculo que usa calcularXGEvento; el rival ataca hacia x = 0). */
export function distanciaAlArco(ev) {
  let x = ev?.zona_x_norm !== undefined ? ev.zona_x_norm : ev?.zona_x;
  let y = ev?.zona_y_norm !== undefined ? ev.zona_y_norm : ev?.zona_y;
  if (x == null || y == null) return null;
  if (ev.equipo === 'Rival') { x = 100 - x; y = 100 - y; }
  const dx = (100 - x) * 0.4;
  const dy = Math.abs(50 - y) * 0.2;
  return Math.sqrt(dx * dx + dy * dy);
}
