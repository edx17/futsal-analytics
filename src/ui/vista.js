import { createContext, useContext } from 'react';

/* ¿ESTA PANTALLA SE ESTÁ MOSTRANDO DENTRO DE LA INTERFAZ MODERNA?
 *
 * Sólo ShellModerno pone true. El kiosco y las rutas sin barra nunca pasan
 * por el shell, así que aunque el dispositivo tenga prendida la interfaz
 * nueva, las pantallas que comparten con el kiosco (Enfermería, Resumen,
 * Temporada, Perfil, Videoanálisis...) se ven allá exactamente como siempre.
 */
export const VistaModerna = createContext(false);
export const useVistaModerna = () => useContext(VistaModerna);

/* PANTALLAS EN PRUEBA: las rediseñadas que todavía no salen al público.
 *
 * Una pantalla rediseñada puede salir primero en prueba: con
 * useVistaEnPrueba() se ve sólo si el que entra es el superusuario (y tiene
 * prendida la interfaz moderna); el resto sigue viendo la versión de siempre
 * dentro del marco nuevo. Para soltarla a todos, la pantalla pasa a
 * useVistaModerna(). (Hoy no hay ninguna en prueba: el 08/12/2026 se soltaron todas.)
 */
export const VistaEnPrueba = createContext(false);
export const useVistaEnPrueba = () => {
  const moderna = useContext(VistaModerna);
  const superusuario = useContext(VistaEnPrueba);
  return moderna && superusuario;
};
