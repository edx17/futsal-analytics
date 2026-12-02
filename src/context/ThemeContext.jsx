import React, { createContext, useContext, useState, useEffect } from 'react';
import { elegirFondoDispositivo } from '../ui/interfaz';

const ThemeContext = createContext();

/* Con la interfaz nueva prendida, el modo (claro / oscuro) lo maneja ella
   (ui/interfaz.js: el fondo del club o el que eligió este dispositivo) y
   pone el data-theme acorde. Este contexto sólo lo refleja y, al tocar el
   botón, elige el fondo de este dispositivo. Sin la interfaz nueva, funciona
   como siempre. */
const enModerna = () => document.documentElement.getAttribute('data-ui') === 'moderna';
const modoModerno = () => (document.documentElement.getAttribute('data-fondo') === 'claro' ? 'light' : 'dark');

export function ThemeProvider({ children }) {
  // Si ya tenía un tema guardado lo usamos; si no, arranca en dark.
  const [theme, setTheme] = useState(() => localStorage.getItem('virtualpro-theme') || 'dark');

  useEffect(() => {
    if (!enModerna()) document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const f = () => { if (enModerna()) setTheme(modoModerno()); };
    f();
    window.addEventListener('tema:aplicado', f);
    return () => window.removeEventListener('tema:aplicado', f);
  }, []);

  const toggleTheme = () => {
    const nuevo = theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('virtualpro-theme', nuevo); } catch { /* sin storage */ }
    if (enModerna()) elegirFondoDispositivo(nuevo === 'light' ? 'claro' : 'oscuro');
    setTheme(nuevo);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

// Hook personalizado para usarlo rápido en cualquier lado
export const useTheme = () => useContext(ThemeContext);
