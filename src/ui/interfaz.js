import { useEffect, useState } from 'react';
import { variablesTema, TEMA_POR_DEFECTO } from './tema';

/* EL INTERRUPTOR DE LA INTERFAZ MODERNA Y EL TEMA DEL CLUB
 *
 * La interfaz nueva convive con la de siempre: se prende por dispositivo
 * (localStorage 'ui_moderna' = '1') desde el botón que ve el superusuario.
 * Prendida, <html> lleva data-ui="moderna" y las variables del tema del
 * club; apagada, no queda nada (la app se ve exactamente como antes).
 *
 * El tema del club, por ahora, se guarda en este navegador
 * ('tema_club_<id>'); con la migración de Personalizar pasa a la tabla clubes.
 */

const CLAVE = 'ui_moderna';
const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const escribir = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sin storage */ } };

export const interfazModerna = () => leer(CLAVE) === '1';

export function cambiarInterfaz(moderna) {
  escribir(CLAVE, moderna ? '1' : null);
  window.dispatchEvent(new Event('ui:cambio'));
}

export function useInterfazModerna() {
  const [moderna, setModerna] = useState(interfazModerna);
  useEffect(() => {
    const f = () => setModerna(interfazModerna());
    window.addEventListener('ui:cambio', f);
    window.addEventListener('storage', f);
    return () => { window.removeEventListener('ui:cambio', f); window.removeEventListener('storage', f); };
  }, []);
  return moderna;
}

const claveTema = (clubId) => `tema_club_${clubId || 'sin_club'}`;

export function leerTema(clubId) {
  try { return { ...TEMA_POR_DEFECTO, ...JSON.parse(leer(claveTema(clubId)) || '{}') }; } catch { return { ...TEMA_POR_DEFECTO }; }
}

export function guardarTema(clubId, tema) {
  escribir(claveTema(clubId), JSON.stringify(tema));
  window.dispatchEvent(new Event('tema:cambio'));
}

/** Aplica (o saca) el tema en <html>. Devuelve el tema vigente y el resultado de variablesTema. */
export function useTemaAplicado(activo, clubId) {
  const [tema, setTema] = useState(() => leerTema(clubId));
  const [sistemaOscuro, setSistemaOscuro] = useState(() => (typeof window === 'undefined' || !window.matchMedia ? true : window.matchMedia('(prefers-color-scheme: dark)').matches));

  useEffect(() => {
    const f = () => setTema(leerTema(clubId));
    f();
    window.addEventListener('tema:cambio', f);
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const g = (e) => setSistemaOscuro(e.matches);
    mq?.addEventListener?.('change', g);
    return () => { window.removeEventListener('tema:cambio', f); mq?.removeEventListener?.('change', g); };
  }, [clubId]);

  const calculado = variablesTema(tema, { sistemaOscuro });

  useEffect(() => {
    const raiz = document.documentElement;
    if (!activo) {
      raiz.removeAttribute('data-ui');
      raiz.removeAttribute('data-fondo');
      return undefined;
    }
    raiz.setAttribute('data-ui', 'moderna');
    raiz.setAttribute('data-fondo', calculado.modo);
    Object.entries(calculado.vars).forEach(([k, v]) => raiz.style.setProperty(k, v));
    return () => Object.keys(calculado.vars).forEach((k) => raiz.style.removeProperty(k));
  }, [activo, calculado.modo, JSON.stringify(calculado.vars)]);   // eslint-disable-line react-hooks/exhaustive-deps

  return { tema, ...calculado };
}
