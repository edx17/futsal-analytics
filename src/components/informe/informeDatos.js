/* Lo que el informe del partido calcula y redacta, sin React: así se prueba.
 * Las coordenadas vienen normalizadas: nosotros atacamos hacia x = 100 y el
 * rival hacia x = 0 (como en el resto del Resumen). */

/* Las mismas acciones del selector del Mapeo táctico, cada una con lo que
   significa. La clave es la que entiende coincideAccionMapa del Resumen. */
export const ACCIONES_MAPA = [
  ['Gol', 'Goles', 'Desde dónde salió cada gol.'],
  ['Remate', 'Remates', 'Todos los tiros: goles, atajados, desviados y rebatidos.'],
  ['Recuperación', 'Recuperaciones', 'Dónde se robó la pelota. Cuanto más cerca del arco rival, mejor.'],
  ['Pérdida', 'Pérdidas', 'Dónde se perdió la pelota. Las cercanas al arco propio son las más peligrosas.'],
  ['Pase Incompleto', 'Pases incompletos', 'Pases que no llegaron a destino.'],
  ['Ocasión Fallada', 'Ocasiones falladas', 'Situaciones claras de gol que no terminaron en remate.'],
  ['DUELO_OFE_GAN', 'Duelos ofensivos ganados', 'Mano a mano atacando (con o sin pelota) que se ganaron.'],
  ['DUELO_OFE_PER', 'Duelos ofensivos perdidos', 'Mano a mano atacando que se perdieron.'],
  ['DUELO_DEF_GAN', 'Duelos defensivos ganados', 'Mano a mano defendiendo que se ganaron.'],
  ['DUELO_DEF_PER', 'Duelos defensivos perdidos', 'Mano a mano defendiendo que se perdieron.'],
  ['Falta', 'Faltas', 'Faltas cometidas y recibidas.'],
];

export const ZONAS = ['Z1 salida', 'Z2 elaboración', 'Z3 ataque', 'Z4 finalización'];

const coords = (ev) => {
  const x = ev?.zona_x_norm !== undefined ? ev.zona_x_norm : ev?.zona_x;
  const y = ev?.zona_y_norm !== undefined ? ev.zona_y_norm : ev?.zona_y;
  return x == null || y == null ? null : [Number(x), Number(y)];
};

/** La franja (Z1 a Z4) contada desde el arco propio del equipo que hizo la acción. */
export function zonaDe(ev, equipo) {
  const c = coords(ev);
  if (!c) return null;
  const x = equipo === 'Propio' ? c[0] : 100 - c[0];
  const i = x < 25 ? 0 : x < 50 ? 1 : x < 75 ? 2 : 3;
  return { i, zona: `Z${i + 1}`, nombre: ZONAS[i] };
}

/** Izquierda, centro o derecha, mirando hacia el arco que ataca ese equipo. */
export function ladoDe(ev, equipo) {
  const c = coords(ev);
  if (!c) return null;
  const y = equipo === 'Propio' ? c[1] : 100 - c[1];
  return y < 33.33 ? 'izquierda' : y < 66.66 ? 'centro' : 'derecha';
}

/** Dónde se concentraron unas acciones, en una frase. */
export function resumenZonas(eventos = [], equipo) {
  const porZona = [0, 0, 0, 0];
  const porLado = { izquierda: 0, centro: 0, derecha: 0 };
  let conLugar = 0;
  eventos.forEach((e) => {
    const z = zonaDe(e, equipo);
    if (!z) return;
    conLugar += 1;
    porZona[z.i] += 1;
    porLado[ladoDe(e, equipo)] += 1;
  });
  if (!eventos.length) return { porZona, porLado, texto: 'No hubo acciones de este tipo.' };
  if (!conLugar) return { porZona, porLado, texto: `${eventos.length} sin ubicación en la cancha.` };
  const max = Math.max(...porZona);
  const zonas = porZona.map((v, i) => (v === max ? ZONAS[i] : null)).filter(Boolean);
  const lado = Object.entries(porLado).sort((a, b) => b[1] - a[1])[0];
  const pct = Math.round((max / conLugar) * 100);
  const sinLugar = eventos.length - conLugar;
  const detalle = porZona.map((v, i) => `Z${i + 1}: ${v}`).join(' · ');
  return {
    porZona, porLado,
    texto: `Más en ${zonas.join(' y ')} (${pct}%)${lado[1] > 0 ? `, sobre todo por ${lado[0] === 'centro' ? 'el centro' : `la ${lado[0]}`}` : ''}. ${detalle}.${sinLugar ? ` ${sinLugar} sin ubicación.` : ''}`,
  };
}

export const porcentaje = (a, b) => (Number(b) > 0 ? `${Math.round((Number(a) / Number(b)) * 100)}%` : '—');

export const esGol = (accion) => accion === 'Gol' || accion === 'Remate - Gol';

export function nombreDe(jugadores = [], id) {
  if (id == null) return '—';
  const j = jugadores.find((x) => String(x.id) === String(id));
  if (!j) return 'Desconocido';
  return `${j.dorsal != null ? `${j.dorsal} · ` : ''}${(j.apellido || j.nombre || '').toUpperCase()}`;
}

/** Primer tiempo antes que el segundo; dentro de cada uno, por minuto y segundo. */
export function ordenarCronologico(eventos = []) {
  const t = (e) => (Number(e.minuto) || 0) * 60 + (Number(e.segundos) || 0);
  return [...eventos].sort((a, b) => ((a.periodo === 'ST') - (b.periodo === 'ST')) || t(a) - t(b));
}

const num = (v) => Number(v) || 0;

/** El resultado en palabras y los puntos clave del partido. */
export function lecturaRapida(a, nombreRival = 'el rival') {
  const s = a.stats;
  const gp = num(a.marcadorReal?.propio); const gr = num(a.marcadorReal?.rival);
  const resultado = gp > gr ? 'Ganamos' : gp < gr ? 'Perdimos' : 'Empatamos';
  const puntos = [];
  puntos.push(`${resultado} ${gp} a ${gr} contra ${nombreRival}.`);

  const xp = num(a.xgPropio); const xr = num(a.xgRival);
  if (xp + xr > 0) {
    const merecido = xp - xr > 0.5 ? 'generamos bastante más peligro que el rival' : xr - xp > 0.5 ? 'el rival generó bastante más peligro que nosotros' : 'el peligro estuvo parejo';
    puntos.push(`Por las chances creadas (xG ${xp.toFixed(1)} contra ${xr.toFixed(1)}), ${merecido}.`);
  }
  const ctrl = num(a.matchControl);
  puntos.push(ctrl >= 55 ? `Controlamos el partido (índice de control ${ctrl}%).` : ctrl <= 45 ? `El rival controló el partido (índice de control ${ctrl}% para nosotros).` : `El control del partido estuvo repartido (${ctrl}% para nosotros).`);

  const alArcoP = num(s.propio.goles) + num(s.propio.atajados);
  const alArcoR = num(s.rival.goles) + num(s.rival.atajados);
  puntos.push(`Rematamos ${num(s.propio.remates)} veces (${alArcoP} al arco) y el rival ${num(s.rival.remates)} (${alArcoR} al arco).`);

  const dif = num(a.golesVsXg);
  if (num(s.propio.remates) > 0) {
    puntos.push(dif > 0.5 ? 'Estuvimos efectivos: hicimos más goles de los que valían nuestras chances.' : dif < -0.5 ? 'Nos faltó definición: hicimos menos goles de los que valían nuestras chances.' : 'Convertimos más o menos lo que valían nuestras chances.');
  }
  const pp = num(s.propio.perdidasPeligrosas);
  if (pp > 3) puntos.push(`Ojo con las pérdidas cerca de nuestro arco: ${pp} pérdidas peligrosas.`);
  const rec = num(s.propio.rec);
  if (rec > 0) puntos.push(`Recuperamos ${rec} pelotas, ${num(s.propio.recAltas)} de ellas en campo rival.`);
  const d = a.duelos;
  const dg = num(d?.ofensivos?.ganados) + num(d?.defensivos?.ganados);
  const dt = num(d?.ofensivos?.total) + num(d?.defensivos?.total);
  if (dt > 0) puntos.push(`Ganamos ${dg} de ${dt} duelos (${porcentaje(dg, dt)}).`);
  if (num(s.propio.rojas) || num(s.rival.rojas)) puntos.push(`Expulsiones: ${num(s.propio.rojas)} nuestras y ${num(s.rival.rojas)} del rival.`);
  return { resultado, puntos };
}

/* Las claves DUELO_ juntan los duelos directos e indirectos; el resto se busca
   dentro del nombre de la acción (igual que el Mapeo táctico del Resumen). */
const DUELOS_MAPA = {
  DUELO_OFE_GAN: ['Duelo OFE Ganado', 'Duelo OFE Indirecto Ganado'],
  DUELO_OFE_PER: ['Duelo OFE Perdido', 'Duelo OFE Indirecto Perdido'],
  DUELO_DEF_GAN: ['Duelo DEF Ganado', 'Duelo DEF Indirecto Ganado'],
  DUELO_DEF_PER: ['Duelo DEF Perdido', 'Duelo DEF Indirecto Perdido'],
};
export function coincideAccion(accion, clave) {
  if (!accion) return false;
  const lista = DUELOS_MAPA[clave];
  return lista ? lista.includes(accion) : accion.includes(clave);
}

/** La temporada en palabras: balance, goles, peligro, rachas y figuras. */
export function lecturaTemporada({ statsEquipo: s, historialPartidos = [], topGoleadores = [], topAsistidores = [], partidosSinCaptura = 0 }, rachas) {
  const pj = num(s.victorias) + num(s.empates) + num(s.derrotas);
  const puntos = [];
  if (!pj) return { puntos };
  const pts = num(s.victorias) * 3 + num(s.empates);
  puntos.push(`Jugamos ${pj} ${pj === 1 ? 'partido' : 'partidos'}: ganamos ${num(s.victorias)}, empatamos ${num(s.empates)} y perdimos ${num(s.derrotas)}. Sacamos ${pts} de ${pj * 3} puntos (${porcentaje(pts, pj * 3)}).`);
  const gf = num(s.golesFavor); const gc = num(s.golesContra);
  puntos.push(`Hicimos ${gf} goles y nos hicieron ${gc} (${(gf / pj).toFixed(1)} y ${(gc / pj).toFixed(1)} por partido): diferencia de ${gf - gc > 0 ? '+' : ''}${gf - gc}.`);
  const xp = num(s.xgTotal); const xr = num(s.xgRival);
  if (xp + xr > 0) {
    puntos.push(xp - xr > 1 ? `Por las chances creadas dominamos: xG ${xp.toFixed(1)} a favor contra ${xr.toFixed(1)} en contra.` : xr - xp > 1 ? `Los rivales crearon más peligro que nosotros: xG ${xr.toFixed(1)} contra ${xp.toFixed(1)}.` : `El peligro creado estuvo parejo: xG ${xp.toFixed(1)} contra ${xr.toFixed(1)}.`);
  }
  if (rachas) {
    if (rachas.mejorGanando > 1) puntos.push(`Mejor racha: ${rachas.mejorGanando} partidos seguidos ganando y ${rachas.mejorInvicto} sin perder.`);
    if (rachas.peorSinGanar > 2) puntos.push(`Peor momento: ${rachas.peorSinGanar} partidos seguidos sin ganar.`);
  }
  const ult = historialPartidos.slice(-5);
  if (ult.length >= 3) {
    const g = ult.filter((h) => h.resultado === 'V').length; const p = ult.filter((h) => h.resultado === 'D').length;
    puntos.push(`En los últimos ${ult.length}: ${g} ${g === 1 ? 'ganado' : 'ganados'}, ${ult.length - g - p} ${ult.length - g - p === 1 ? 'empatado' : 'empatados'} y ${p} ${p === 1 ? 'perdido' : 'perdidos'}.`);
  }
  const gol = topGoleadores.find((j) => num(j.goles) > 0);
  if (gol) puntos.push(`Goleador: ${(gol.apellido || gol.nombre || '').toUpperCase()} con ${num(gol.goles)} ${num(gol.goles) === 1 ? 'gol' : 'goles'}.`);
  const asi = topAsistidores.find((j) => num(j.asistencias) > 0);
  if (asi) puntos.push(`Más asistencias: ${(asi.apellido || asi.nombre || '').toUpperCase()} con ${num(asi.asistencias)}.`);
  if (partidosSinCaptura > 0) puntos.push(`${partidosSinCaptura} de los ${pj} partidos no tienen acciones cargadas: cuentan para el resultado, pero no para remates, xG, duelos ni mapas.`);
  return { puntos };
}

/** El jugador en palabras: cuánto jugó, qué aportó y cómo le fue al equipo con él. */
export function lecturaJugador(perfil, nombre = 'El jugador') {
  const puntos = [];
  if (!perfil || perfil.vacio) return { puntos };
  const s = perfil.stats || {}; const r = perfil.record || {};
  const pj = num(perfil.partidosJugados);
  puntos.push(`Jugó ${pj} ${pj === 1 ? 'partido' : 'partidos'} y ${num(perfil.minutos)} minutos${num(s.titularidades) ? ` (${num(s.titularidades)} de titular)` : ''}.`);
  const rating = Number(perfil.impacto);
  if (!Number.isNaN(rating) && perfil.impacto !== '-') {
    puntos.push(`Su rating promedio es ${rating.toFixed(1)}: ${rating >= 7 ? 'muy por encima de lo normal' : rating >= 6.3 ? 'por encima de lo normal' : rating >= 5.7 ? 'normal' : 'por debajo de lo normal'} (6 = un partido normal).`);
  }
  if (perfil.esArqueroFijo) {
    const at = num(perfil.totalAtajadas); const gr = num(perfil.totalGolesRecibidos);
    puntos.push(`Atajó ${at} ${at === 1 ? 'tiro' : 'tiros'} y le hicieron ${gr} ${gr === 1 ? 'gol' : 'goles'} (${num(perfil.pctAtajadas)}% de atajadas).`);
    const gp = Number(perfil.golesPrevenidos);
    if (!Number.isNaN(gp) && gp !== 0) puntos.push(gp > 0 ? `Evitó ${gp.toFixed(1)} goles más de los que valían los tiros que recibió.` : `Recibió ${Math.abs(gp).toFixed(1)} goles más de los que valían los tiros.`);
  } else {
    const g = num(s.goles); const a = num(s.asistencias);
    puntos.push(`Hizo ${g} ${g === 1 ? 'gol' : 'goles'} y dio ${a} ${a === 1 ? 'asistencia' : 'asistencias'}${num(s.remates) ? `, con ${num(s.remates)} remates (${Math.round(num(s.pctArco))}% al arco)` : ''}.`);
    if (num(s.xG) > 0) {
      const dif = g - num(s.xG);
      puntos.push(dif > 0.5 ? `Definió mejor de lo esperado: ${g} goles con chances que valían ${num(s.xG).toFixed(1)}.` : dif < -0.5 ? `Le faltó definición: ${g} goles con chances que valían ${num(s.xG).toFixed(1)}.` : `Convirtió lo que valían sus chances (xG ${num(s.xG).toFixed(1)}).`);
    }
    const dd = num(s.duelosDefTotales);
    if (dd > 0) puntos.push(`Ganó ${num(s.duelosDefGanados)} de ${dd} duelos defendiendo (${Math.round(num(s.defPct))}%) y recuperó ${num(s.recuperaciones)} pelotas.`);
    if (num(s.perdidasPeligrosas) > 2) puntos.push(`Ojo con las pérdidas cerca de nuestro arco: ${num(s.perdidasPeligrosas)}.`);
  }
  if (num(r.pj) > 0) puntos.push(`Con él en cancha el equipo ganó ${num(r.pg)}, empató ${num(r.pe)} y perdió ${num(r.pp)}.`);
  const pm = num(perfil.plusMinus);
  puntos.push(pm > 0 ? `Mientras estuvo en cancha el equipo hizo ${pm} ${pm === 1 ? 'gol más' : 'goles más'} de los que recibió.` : pm < 0 ? `Mientras estuvo en cancha el equipo recibió ${Math.abs(pm)} ${pm === -1 ? 'gol más' : 'goles más'} de los que hizo.` : 'Mientras estuvo en cancha los goles a favor y en contra quedaron parejos.');
  if (perfil.playstyles?.length) puntos.push(`Su estilo: ${perfil.playstyles.map((p) => p.label.toLowerCase()).join(', ')}.`);
  return { puntos, nombre };
}
