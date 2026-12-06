import { describe, it, expect } from 'vitest';
import { ordenarClips } from './ordenClips';

const clips = [
  { id: 1, video_id: 'b', inicio: 30, etiqueta: 'Gol', jugador_id: 7 },
  { id: 2, video_id: 'a', inicio: 90, etiqueta: 'Ataque', jugador_id: null },
  { id: 3, video_id: 'a', inicio: 10, etiqueta: 'Gol', jugador_id: 3 },
  { id: 4, video_id: 'b', inicio: 5, etiqueta: 'Ataque', jugador_id: 3 },
];

describe('ordenarClips', () => {
  it('por tipo de corte, y adentro por video y minuto', () => expect(ordenarClips(clips, 'tipo')).toEqual([2, 4, 3, 1]));
  it('por minuto, video por video', () => expect(ordenarClips(clips, 'minuto')).toEqual([3, 2, 4, 1]));
  it('por jugador, sin jugador al final', () => expect(ordenarClips(clips, 'jugador')).toEqual([3, 4, 1, 2]));
  it('orden desconocido no cambia nada', () => expect(ordenarClips(clips, 'x')).toEqual([1, 2, 3, 4]));
});
