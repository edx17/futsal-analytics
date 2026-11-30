import React, { useEffect } from 'react';
import { useCategorias } from '../utils/useCategorias';
import { useCategoriaElegida } from '../club/useConfigClub';

/* LA CATEGORÍA, EN EL ENCABEZADO (global, como la rama)
 *
 * Las opciones son las de siempre (useCategorias): las del configurador del
 * club, de la rama elegida y, si el usuario tiene categorías asignadas, sólo
 * ésas (y sin "Todas"). Si lo guardado ya no vale (cambió de club, de rama o
 * de asignadas), pasa a la primera de la lista, que es la de más jerarquía
 * en el orden del club.
 */
export default function SelectorCategoria({ asignadas = [] }) {
  const { categorias, cargando } = useCategorias({ asignadas });
  const [categoria, elegir] = useCategoriaElegida();
  const conTodas = asignadas.length === 0;
  const valida = categorias.includes(categoria) || (conTodas && categoria === 'Todas');

  useEffect(() => {
    if (!cargando && categorias.length && !valida) elegir(categorias[0]);
  }, [cargando, categorias, valida, elegir]);

  if (categorias.length <= 1 && !conTodas) return null;
  return (
    <select className="m-input" aria-label="Categoría" value={valida ? categoria : ''} onChange={(e) => elegir(e.target.value)} style={{ maxWidth: 200 }}>
      {!valida && <option value="" disabled>Categoría…</option>}
      {conTodas && <option value="Todas">Todas las categorías</option>}
      {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
    </select>
  );
}
