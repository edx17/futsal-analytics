import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../supabase';

/* Períodos y marcas de la temporada para lo que se ve en el Microciclo.
 * Si la migración todavía no se corrió, devuelve listas vacías y
 * `disponible: false`: el Microciclo sigue igual que antes. */
export function useTemporada({ inicio, fin, categorias }) {
  const [datos, setDatos] = useState({ periodos: [], marcas: [], disponible: true });
  const [vuelta, setVuelta] = useState(0);
  const clave = (categorias || []).join('|');

  useEffect(() => {
    if (!inicio || !fin) return undefined;
    let vigente = true;
    const club = localStorage.getItem('club_id') || '';
    const cats = clave ? clave.split('|') : [];
    const conCat = (q) => (cats.length ? q.in('categoria', cats) : q);
    Promise.all([
      conCat(supabase.from('calendario_periodos').select('*').eq('club_id', club).lte('desde', fin).gte('hasta', inicio)),
      conCat(supabase.from('calendario_marcas').select('*').eq('club_id', club).gte('fecha', inicio).lte('fecha', fin)),
    ]).then(([p, m]) => {
      if (!vigente) return;
      if (p.error || m.error) { setDatos({ periodos: [], marcas: [], disponible: false }); return; }
      setDatos({ periodos: p.data || [], marcas: m.data || [], disponible: true });
    }).catch(() => { if (vigente) setDatos({ periodos: [], marcas: [], disponible: false }); });
    return () => { vigente = false; };
  }, [inicio, fin, clave, vuelta]);

  const recargar = useCallback(() => setVuelta((x) => x + 1), []);
  return { ...datos, recargar };
}

/* Todo lo cargado de una categoría, para la ventana «Temporada». */
export async function leerTemporada(categoria) {
  const club = localStorage.getItem('club_id') || '';
  const [p, m] = await Promise.all([
    supabase.from('calendario_periodos').select('*').eq('club_id', club).eq('categoria', categoria).order('desde'),
    supabase.from('calendario_marcas').select('*').eq('club_id', club).eq('categoria', categoria).order('fecha'),
  ]);
  if (p.error) throw p.error;
  if (m.error) throw m.error;
  return { periodos: p.data || [], marcas: m.data || [] };
}

/* Guarda la temporada de una categoría tal como quedó en la ventana:
 * borra lo que se sacó, actualiza lo que estaba y agrega lo nuevo. */
export async function guardarTemporada(categoria, antes, ahora) {
  const club = localStorage.getItem('club_id') || '';
  for (const [tabla, campos, ant, act] of [
    ['calendario_periodos', ['tipo', 'desde', 'hasta', 'dias'], antes.periodos, ahora.periodos],
    ['calendario_marcas', ['fecha', 'tipo', 'nota'], antes.marcas, ahora.marcas],
  ]) {
    const quedan = new Set(act.filter((x) => x.id).map((x) => x.id));
    const borrar = ant.filter((x) => !quedan.has(x.id)).map((x) => x.id);
    if (borrar.length) { const { error } = await supabase.from(tabla).delete().in('id', borrar); if (error) throw error; }
    const fila = (x) => Object.fromEntries(campos.map((c) => [c, x[c] ?? null]));
    for (const x of act.filter((y) => y.id)) {
      const previo = ant.find((y) => y.id === x.id);
      if (previo && campos.every((c) => JSON.stringify(previo[c] ?? null) === JSON.stringify(x[c] ?? null))) continue;
      const { error } = await supabase.from(tabla).update(fila(x)).eq('id', x.id); if (error) throw error;
    }
    const nuevas = act.filter((y) => !y.id).map((x) => ({ ...fila(x), club_id: club, categoria }));
    if (nuevas.length) { const { error } = await supabase.from(tabla).insert(nuevas); if (error) throw error; }
  }
}
