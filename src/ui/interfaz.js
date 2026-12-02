import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { variablesTema, TEMA_POR_DEFECTO } from './tema';

/* EL INTERRUPTOR DE LA INTERFAZ MODERNA Y EL TEMA DEL CLUB
 *
 * La interfaz nueva es la de todos. Sólo el superusuario tiene el botón
 * para volver a la de siempre en su dispositivo (localStorage
 * 'ui_moderna' = '0'), para comparar o revisar algo viejo; al resto ese
 * valor no le cambia nada. Prendida, <html> lleva data-ui="moderna" y las
 * variables del tema del club; apagada, no queda nada (la app se ve
 * exactamente como antes).
 *
 * El tema del club (colores, fondo y el tablero de cada rol) vive en
 * clubes.tema y lo ve todo el club; lo cambian el manager y el superusuario
 * (la política de UPDATE de clubes ya los deja). Este navegador guarda una
 * copia ('tema_club_<id>') para pintar al toque, y la pisa con la de la base
 * apenas llega. Si la columna todavía no existe, queda sólo la copia local.
 */

const CLAVE = 'ui_moderna';
const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const escribir = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sin storage */ } };

/** ¿Este dispositivo ve la interfaz moderna? Para todos sí; el superusuario
    puede haberla apagado para él. */
export const interfazModerna = (esSuperUser = false) => !esSuperUser || leer(CLAVE) !== '0';

export function cambiarInterfaz(moderna) {
  escribir(CLAVE, moderna ? null : '0');
  window.dispatchEvent(new Event('ui:cambio'));
}

export function useInterfazModerna(esSuperUser = false) {
  const [apagada, setApagada] = useState(() => leer(CLAVE) === '0');
  useEffect(() => {
    const f = () => setApagada(leer(CLAVE) === '0');
    window.addEventListener('ui:cambio', f);
    window.addEventListener('storage', f);
    return () => { window.removeEventListener('ui:cambio', f); window.removeEventListener('storage', f); };
  }, []);
  return !esSuperUser || !apagada;
}

/** Densidad del tablero, preferencia de cada dispositivo: 'comoda' o 'compacta'. */
export const leerDensidad = () => (leer('ui_densidad') === 'compacta' ? 'compacta' : 'comoda');
export function cambiarDensidad(d) {
  escribir('ui_densidad', d === 'compacta' ? 'compacta' : null);
  window.dispatchEvent(new Event('tema:cambio'));
}

/* EL FONDO DE ESTE DISPOSITIVO
 *
 * El club elige su fondo en Personalizar (lo ven todos). Cada usuario puede
 * cambiarlo para su dispositivo con el botón de Configuración ("Claro" /
 * "Oscuro"): antes ese botón prendía el modo claro VIEJO encima de la
 * interfaz nueva y se mezclaban los dos (tarjetas blancas con filas negras
 * sobre fondo oscuro). Ahora es una sola cosa: cambia el fondo de la
 * interfaz nueva en este dispositivo.
 *
 * 'fondo_dispositivo': 'claro' | 'oscuro' | 'club' (seguir al club). Sin
 * valor, se respeta el modo claro que se haya elegido antes con el botón
 * viejo ('virtualpro-theme' = 'light'). */
export function fondoDelDispositivo() {
  const f = leer('fondo_dispositivo');
  if (f === 'claro' || f === 'oscuro') return f;
  if (f === 'club') return null;
  return leer('virtualpro-theme') === 'light' ? 'claro' : null;
}
export function elegirFondoDispositivo(fondo) {
  escribir('fondo_dispositivo', fondo === 'claro' || fondo === 'oscuro' ? fondo : 'club');
  window.dispatchEvent(new Event('tema:cambio'));
}

const claveTema = (clubId) => `tema_club_${clubId || 'sin_club'}`;

export function leerTema(clubId) {
  try { return { ...TEMA_POR_DEFECTO, ...JSON.parse(leer(claveTema(clubId)) || '{}') }; } catch { return { ...TEMA_POR_DEFECTO }; }
}

const guardarCopia = (clubId, tema) => {
  escribir(claveTema(clubId), JSON.stringify(tema));
  window.dispatchEvent(new Event('tema:cambio'));
};

/** Lo que va a la base: sólo lo que el club eligió (sin valores calculados). */
const paraLaBase = (t) => {
  const { p, q, a, fondo, tableros } = t || {};
  return { p, q, a, fondo, ...(tableros && Object.keys(tableros).length ? { tableros } : {}) };
};

/**
 * Guarda el tema del club: al toque en este navegador y, si hay club, en la
 * base. Devuelve { ok, error } de la base (error null si salió bien o si no
 * había club donde guardarlo).
 */
export async function guardarTema(clubId, tema) {
  const nuevo = { ...TEMA_POR_DEFECTO, ...paraLaBase(tema) };
  guardarCopia(clubId, nuevo);
  if (!clubId) return { ok: true, error: null };
  /* El selector de color dispara un cambio por cada movimiento: a la base va
     sólo el último, medio segundo después de soltar. */
  const previa = esperas.get(clubId);
  if (previa) { clearTimeout(previa.t); previa.r(false); }
  const sigue = await new Promise((r) => esperas.set(clubId, { r, t: setTimeout(() => r(true), 500) }));
  if (!sigue) return { ok: true, error: null, pisado: true };   // lo guarda el cambio siguiente
  esperas.delete(clubId);
  const { error } = await supabase.from('clubes').update({ tema: paraLaBase(nuevo) }).eq('id', clubId);
  return { ok: !error, error };
}
const esperas = new Map();

/** El tablero por defecto de un rol en el club (lo define el manager). null lo borra. */
export function guardarTableroDelRol(clubId, rol, ids) {
  const actual = leerTema(clubId);
  const tableros = { ...(actual.tableros || {}) };
  if (ids && ids.length) tableros[rol] = ids; else delete tableros[rol];
  return guardarTema(clubId, { ...actual, tableros });
}

/* Trae el tema de la base una vez por club y sesión. */
const pedidos = new Set();
function traerTemaDeLaBase(clubId) {
  if (!clubId || pedidos.has(clubId)) return;
  pedidos.add(clubId);
  supabase.from('clubes').select('tema').eq('id', clubId).maybeSingle().then(({ data, error }) => {
    if (error) { pedidos.delete(clubId); return; }       // sin columna o sin red: queda la copia local
    if (data?.tema && typeof data.tema === 'object') guardarCopia(clubId, { ...TEMA_POR_DEFECTO, ...data.tema });
  });
}

/** Aplica (o saca) el tema en <html>. Devuelve el tema vigente y el resultado de variablesTema. */
export function useTemaAplicado(activo, clubId) {
  const [tema, setTema] = useState(() => leerTema(clubId));
  const [fondoDisp, setFondoDisp] = useState(fondoDelDispositivo);
  const [densidad, setDensidad] = useState(leerDensidad);
  const [sistemaOscuro, setSistemaOscuro] = useState(() => (typeof window === 'undefined' || !window.matchMedia ? true : window.matchMedia('(prefers-color-scheme: dark)').matches));

  useEffect(() => {
    const f = () => { setTema(leerTema(clubId)); setDensidad(leerDensidad()); setFondoDisp(fondoDelDispositivo()); };
    f();
    if (activo) traerTemaDeLaBase(clubId);
    window.addEventListener('tema:cambio', f);
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const g = (e) => setSistemaOscuro(e.matches);
    mq?.addEventListener?.('change', g);
    return () => { window.removeEventListener('tema:cambio', f); mq?.removeEventListener?.('change', g); };
  }, [clubId, activo]);

  const calculado = variablesTema(fondoDisp ? { ...tema, fondo: fondoDisp } : tema, { sistemaOscuro });

  useEffect(() => {
    const raiz = document.documentElement;
    if (!activo) {
      raiz.removeAttribute('data-ui');
      raiz.removeAttribute('data-fondo');
      raiz.removeAttribute('data-densidad');
      raiz.setAttribute('data-theme', leer('virtualpro-theme') === 'light' ? 'light' : 'dark');
      window.dispatchEvent(new Event('tema:aplicado'));
      return undefined;
    }
    raiz.setAttribute('data-ui', 'moderna');
    raiz.setAttribute('data-fondo', calculado.modo);
    /* El modo de las pantallas de siempre va con el de la interfaz nueva:
       sus colores de estado (claros para fondo oscuro, oscuros para fondo
       claro) tienen que coincidir con el fondo que se ve. */
    raiz.setAttribute('data-theme', calculado.modo === 'claro' ? 'light' : 'dark');
    window.dispatchEvent(new Event('tema:aplicado'));
    raiz.setAttribute('data-densidad', densidad);
    Object.entries(calculado.vars).forEach(([k, v]) => raiz.style.setProperty(k, v));
    return () => Object.keys(calculado.vars).forEach((k) => raiz.style.removeProperty(k));
  }, [activo, densidad, calculado.modo, JSON.stringify(calculado.vars)]);   // eslint-disable-line react-hooks/exhaustive-deps

  return { tema, ...calculado };
}
