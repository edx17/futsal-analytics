/* Ordena los clips de una playlist en armado. Devuelve los ids en el orden nuevo.
 *   tipo    → por tipo de corte, y adentro por video y minuto.
 *   minuto  → por video y minuto, como pasaron en el partido.
 *   jugador → por jugador; los que no tienen jugador van al final.
 */
export const ORDENES_PLAYLIST = [['tipo', 'Por tipo de corte'], ['minuto', 'Por minuto'], ['jugador', 'Por jugador']];

// Los videos, del más viejo al más nuevo; adentro de cada uno, por minuto.
const porVideoYMinuto = (a, b) => String(a.video?.created_at || '').localeCompare(String(b.video?.created_at || ''))
  || String(a.video_id).localeCompare(String(b.video_id)) || Number(a.inicio) - Number(b.inicio);

export function ordenarClips(clips, orden) {
  const comparar = {
    tipo: (a, b) => String(a.etiqueta || '').localeCompare(String(b.etiqueta || ''), 'es') || porVideoYMinuto(a, b),
    minuto: porVideoYMinuto,
    jugador: (a, b) => (a.jugador_id == null) - (b.jugador_id == null) || Number(a.jugador_id) - Number(b.jugador_id) || porVideoYMinuto(a, b),
  }[orden];
  return comparar ? [...clips].sort(comparar).map((c) => c.id) : clips.map((c) => c.id);
}
