import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabase';
import { normalizarConfig, vistaPorRama as vistaDeRama } from './configClub';

/* LA CONFIGURACIÓN DEL CLUB, UNA SOLA VEZ PARA TODA LA APP
 *
 * Cada pantalla armaba su lista de categorías por su cuenta (de los jugadores,
 * de los partidos…). Con el configurador general, todas tienen que mostrar lo
 * mismo y en el mismo orden. Esto lee clubes una vez por club (caché en
 * memoria) y avisa a todas las pantallas cuando se guarda el configurador.
 */

const cache = new Map();          // clubId → config normalizada
const pedidos = new Map();        // clubId → promesa en curso
const oyentes = new Set();
const VACIA = normalizarConfig({});

const clubActual = () => (typeof window !== 'undefined' ? localStorage.getItem('club_id') : null);

export function leerConfigClub(clubId = clubActual()) {
  if (!clubId || clubId === 'club_default') return Promise.resolve(VACIA);
  if (cache.has(clubId)) return Promise.resolve(cache.get(clubId));
  if (!pedidos.has(clubId)) {
    // '*' y no las columnas nuevas: sin la migración del configurador no tiene que fallar.
    pedidos.set(clubId, supabase.from('clubes').select('*').eq('id', clubId).maybeSingle()
      .then(({ data }) => { const c = normalizarConfig(data || {}); cache.set(clubId, c); return c; })
      .catch(() => VACIA)
      .finally(() => pedidos.delete(clubId)));
  }
  return pedidos.get(clubId);
}

/** Después de guardar el configurador: todas las pantallas vuelven a leer. */
export function invalidarConfigClub(clubId = clubActual()) {
  cache.delete(clubId);
  leerConfigClub(clubId).then(() => oyentes.forEach((f) => f()));
}

/* ── RAMA ELEGIDA (Masculino / Femenino / todas) ─────────────────────────────
 * Se elige una vez (selector en Inicio y en el menú) y queda guardada en el
 * dispositivo. Todas las listas de categorías la respetan: useConfigClub
 * devuelve la configuración ya recortada a esa rama, y segunClub saca las
 * categorías de las otras ramas aunque tengan datos. */
const LS_RAMA = 'rama_elegida';
let ramaElegida = (() => { try { return localStorage.getItem(LS_RAMA) || ''; } catch { return ''; } })();
const oyentesRama = new Set();

export const ramaActual = () => ramaElegida;
export function elegirRama(rama) {
  ramaElegida = rama || '';
  try { if (ramaElegida) localStorage.setItem(LS_RAMA, ramaElegida); else localStorage.removeItem(LS_RAMA); } catch { /* sin storage */ }
  oyentesRama.forEach((f) => f(ramaElegida));
}

/** [rama elegida, elegirRama]. */
export function useRama() {
  const [rama, setRama] = useState(ramaElegida);
  useEffect(() => {
    oyentesRama.add(setRama);
    return () => { oyentesRama.delete(setRama); };
  }, []);
  return [rama, elegirRama];
}

/** La configuración del club actual, o de `club` si se pasa (kiosco, paneles con club propio),
 *  recortada a la rama elegida (`{ todasLasRamas: true }` para verla entera).
 *  Vacía mientras llega o si no configuró nada. */
export function useConfigClub(club, { todasLasRamas = false } = {}) {
  const clubId = club || clubActual();
  const [config, setConfig] = useState(() => cache.get(clubId) || VACIA);
  const [rama] = useRama();
  useEffect(() => {
    let vivo = true;
    const actualizar = () => leerConfigClub(clubId).then((c) => { if (vivo) setConfig(c); });
    actualizar();
    oyentes.add(actualizar);
    return () => { vivo = false; oyentes.delete(actualizar); };
  }, [clubId]);
  return useMemo(() => (todasLasRamas ? config : vistaDeRama(config, rama)), [config, rama, todasLasRamas]);
}

export { segunClub, soloRama } from './configClub';
/** La configuración vista desde una rama (por defecto, la elegida). */
export const vistaPorRama = (config, rama = ramaElegida) => vistaDeRama(config, rama);

/* ── CATEGORÍA ELEGIDA (global, como la rama) ─────────────────────────────
 * La categoría que el usuario eligió para trabajar ('' = sin elegir,
 * 'Todas' = todas). Se elige en el encabezado (interfaz moderna) o en el
 * Inicio, y las pantallas que la adoptan la siguen. Usa la misma clave que
 * el Inicio de siempre ('dash_categoria'), así quedan sincronizados. */
const LS_CATEGORIA = 'dash_categoria';
const oyentesCategoria = new Set();
const leerCategoria = () => { try { return localStorage.getItem(LS_CATEGORIA) || ''; } catch { return ''; } };

export const categoriaActual = leerCategoria;
export function elegirCategoria(categoria) {
  const v = categoria || '';
  try { localStorage.setItem(LS_CATEGORIA, v); } catch { /* sin storage */ }
  oyentesCategoria.forEach((f) => f(v));
}

/** [categoría elegida, elegirCategoria]: todas las pantallas que la usan se enteran del cambio. */
export function useCategoriaElegida() {
  const [categoria, setCategoria] = useState(leerCategoria);
  useEffect(() => {
    oyentesCategoria.add(setCategoria);
    return () => { oyentesCategoria.delete(setCategoria); };
  }, []);
  return [categoria, elegirCategoria];
}
