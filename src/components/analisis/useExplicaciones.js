import { useState } from 'react';

/* Si se muestran las explicaciones de los números ("qué significa").
   Arrancan visibles; la elección queda guardada en este dispositivo. */
const CLAVE = 'analisis_explicaciones';
const leer = () => { try { return localStorage.getItem(CLAVE) !== 'no'; } catch { return true; } };

export function useExplicaciones() {
  const [on, setOn] = useState(leer);
  const cambiar = () => setOn((x) => { const v = !x; try { localStorage.setItem(CLAVE, v ? 'si' : 'no'); } catch { /* sin storage */ } return v; });
  return [on, cambiar];
}
