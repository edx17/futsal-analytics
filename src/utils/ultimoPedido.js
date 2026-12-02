import { useCallback, useRef } from 'react';

/* SÓLO VALE LA RESPUESTA DEL ÚLTIMO PEDIDO
 *
 * Cuando una pantalla vuelve a cargar datos porque cambió un filtro
 * (torneo, categoría, jugador, fecha...), una respuesta vieja y lenta puede
 * llegar DESPUÉS que la nueva y pisarla: arriba se ve el filtro elegido y
 * abajo los datos del anterior. Regla: si usás un filtro, filtra todo.
 *
 *   const nuevoPedido = useUltimoPedido();
 *   const cargar = async () => {
 *     const vigente = nuevoPedido();
 *     const { data } = await supabase.from(...);
 *     if (!vigente()) return;      // ya se pidió otra cosa
 *     setDatos(data);
 *   };
 *
 * descartar() invalida lo que esté en camino sin pedir nada nuevo (por
 * ejemplo, cuando el filtro queda vacío y se limpia la pantalla).
 */
export function useUltimoPedido() {
  const ultimo = useRef(0);
  const nuevoPedido = useCallback(() => {
    ultimo.current += 1;
    const este = ultimo.current;
    return () => este === ultimo.current;
  }, []);
  return nuevoPedido;
}

/* Lo mismo, fuera de React (para módulos con estado propio). */
export function crearUltimoPedido() {
  let ultimo = 0;
  return () => {
    ultimo += 1;
    const este = ultimo;
    return () => este === ultimo;
  };
}
