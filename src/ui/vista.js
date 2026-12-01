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
