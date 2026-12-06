import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

/* VOLVER SIN SALIRSE DE LA APP
 *
 * navigate(-1) a ciegas sale de la app cuando la pantalla se abrió directo
 * (un link, una notificación, una recarga): la entrada anterior del navegador
 * es el Landing o el login. React Router guarda en history.state.idx cuántas
 * pantallas de la app hay detrás; si no hay ninguna, se va al Centro de mando.
 */
export const hayPantallaAnterior = () => (window.history.state?.idx ?? 0) > 0;

export function useVolver(destino = '/inicio') {
  const navigate = useNavigate();
  return useCallback(() => {
    if (hayPantallaAnterior()) navigate(-1);
    else navigate(destino, { replace: true });
  }, [navigate, destino]);
}
