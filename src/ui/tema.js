/* EL TEMA DE LA INTERFAZ MODERNA
 *
 * Cada club define tres colores: primario (--p), secundario (--q) y acento
 * (--a). De ahí se calcula todo lo demás para que siempre se lea, también con
 * colores difíciles (amarillo, celeste, blanco, negro):
 *   --onp / --onq / --ona  texto sobre ese color: negro o blanco, el de más contraste.
 *   --pt                   el primario usado como TEXTO sobre el fondo: se aclara
 *                          u oscurece hasta llegar a 4.5:1 (WCAG AA).
 * El fondo puede ser oscuro, claro o automático. Los colores de ESTADO son
 * fijos (no cambian con el club) y nunca se comunican sólo con color.
 *
 * La MARCA (VIRTUAL.CLUB / VirtualFutsal) no usa nada de esto: ver Marca.jsx.
 */

export const SUPERFICIES = {
  oscuro: { bg: '#0C0D10', s1: '#15171B', s2: '#1F2227', line: '#2A2D33', tx: '#F5F6F7', mut: '#A4A9B2' },
  claro: { bg: '#F4F3EE', s1: '#FFFFFF', s2: '#ECEBE5', line: '#DAD8CF', tx: '#101114', mut: '#575B63' },
};

/** Estados fijos: ok/ganado, aviso/empate, alerta/perdido. */
export const ESTADOS = { ok: '#2BD576', aviso: '#F5B83D', alerta: '#FF5468' };

/** Si el club todavía no eligió colores: los de la app. */
export const TEMA_POR_DEFECTO = { p: '#00FF88', q: '#7C5CFF', a: '#FFFFFF', fondo: 'oscuro' };

/** Paletas sugeridas (primario, secundario, acento). */
export const PALETAS = [
  { nombre: 'Verde y amarillo', p: '#0B8F3C', q: '#FFD400', a: '#FFFFFF' },
  { nombre: 'Rojo y negro', p: '#D81E2B', q: '#141414', a: '#FF8A3D' },
  { nombre: 'Celeste y blanco', p: '#6CC3F0', q: '#FFFFFF', a: '#0E5A9C' },
  { nombre: 'Azul y oro', p: '#1F4FD8', q: '#F2C230', a: '#FFFFFF' },
  { nombre: 'Violeta y naranja', p: '#6D3FD6', q: '#FF8A00', a: '#F1F1F1' },
  { nombre: 'Bordó y celeste', p: '#7A1630', q: '#8FD3F4', a: '#F3E6C8' },
];

export const esHex = (c) => /^#([0-9a-f]{6})$/i.test(String(c || '').trim());
const normal = (c, def) => (esHex(c) ? String(c).trim().toUpperCase() : def);

export function rgb(hex) {
  const h = normal(hex, '#000000').slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
const aHex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

/** Luminancia relativa (WCAG 2.x). */
export function luminancia(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relación de contraste entre dos colores (1 a 21). */
export function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Texto sobre un color: negro o blanco, el que más contrasta. */
export const sobre = (color) => (contraste(color, '#000000') >= contraste(color, '#FFFFFF') ? '#000000' : '#FFFFFF');

/** Mezcla dos colores (t = 0 → a, 1 → b). */
export function mezclar(a, b, t) {
  const x = rgb(a); const y = rgb(b);
  return aHex(x.map((v, i) => v + (y[i] - v) * t));
}

/**
 * El color usado como texto sobre `fondo`: si no llega a `minimo` de
 * contraste, se lo acerca al blanco (fondo oscuro) o al negro (fondo claro)
 * de a poco hasta que llegue. Conserva el tono todo lo posible.
 */
export function legible(color, fondo, minimo = 4.5) {
  const c = normal(color, '#FFFFFF');
  if (contraste(c, fondo) >= minimo) return c;
  const hacia = luminancia(fondo) < 0.5 ? '#FFFFFF' : '#000000';
  for (let t = 0.05; t <= 1; t += 0.05) {
    const m = mezclar(c, hacia, t);
    if (contraste(m, fondo) >= minimo) return m;
  }
  return hacia;
}

/** Fondo efectivo: 'auto' sigue al sistema. */
export const fondoEfectivo = (fondo, sistemaOscuro = true) => (fondo === 'claro' || (fondo === 'auto' && !sistemaOscuro) ? 'claro' : 'oscuro');

/**
 * Todas las variables CSS del tema, listas para poner en <html>.
 * Devuelve también `ajustes`: qué colores se corrigieron para que se lean.
 */
export function variablesTema(tema = {}, { sistemaOscuro = true } = {}) {
  const p = normal(tema.p, TEMA_POR_DEFECTO.p);
  const q = normal(tema.q, TEMA_POR_DEFECTO.q);
  const a = normal(tema.a, TEMA_POR_DEFECTO.a);
  const modo = fondoEfectivo(tema.fondo || TEMA_POR_DEFECTO.fondo, sistemaOscuro);
  const s = SUPERFICIES[modo];
  const pt = legible(p, s.bg);
  const qt = legible(q, s.bg);
  const vars = {
    '--p': p, '--q': q, '--a': a,
    '--onp': sobre(p), '--onq': sobre(q), '--ona': sobre(a),
    '--pt': pt, '--qt': qt,
    '--bg': s.bg, '--s1': s.s1, '--s2': s.s2, '--line': s.line, '--tx': s.tx, '--mut': s.mut,
    '--ok': ESTADOS.ok, '--aviso': ESTADOS.aviso, '--alerta': ESTADOS.alerta,
    '--okt': legible(ESTADOS.ok, s.bg), '--avisot': legible(ESTADOS.aviso, s.bg), '--alertat': legible(ESTADOS.alerta, s.bg),
  };
  return {
    modo,
    vars,
    ajustes: {
      textoSobrePrimario: { color: vars['--onp'], contraste: Math.round(contraste(p, vars['--onp']) * 10) / 10 },
      primarioComoTexto: { color: pt, ajustado: pt !== p, contraste: Math.round(contraste(pt, s.bg) * 10) / 10 },
    },
  };
}

/**
 * Paleta sugerida a partir de los píxeles del escudo ([r,g,b,a, r,g,b,a…]):
 * los colores más frecuentes, sin transparentes ni grises casi neutros, y
 * distintos entre sí. Devuelve { p, q, a } o null si no hay color.
 */
export function paletaDePixeles(datos = []) {
  const cuenta = new Map();
  for (let i = 0; i + 3 < datos.length; i += 4) {
    const [r, g, b, al] = [datos[i], datos[i + 1], datos[i + 2], datos[i + 3]];
    if (al < 200) continue;
    const max = Math.max(r, g, b); const min = Math.min(r, g, b);
    const saturado = max - min > 40;
    const extremo = max > 235 || max < 25;   // blanco o negro puros: cuentan, pero aparte
    if (!saturado && !extremo) continue;
    const k = [r, g, b].map((v) => Math.round(v / 32) * 32).map((v) => Math.min(255, v)).join(',');
    cuenta.set(k, (cuenta.get(k) || 0) + 1);
  }
  const lista = [...cuenta.entries()].sort((x, y) => y[1] - x[1]).map(([k]) => aHex(k.split(',').map(Number)));
  const elegidos = [];
  for (const c of lista) {
    if (elegidos.every((e) => contraste(e, c) > 1.6 || Math.abs(rgb(e)[0] - rgb(c)[0]) + Math.abs(rgb(e)[1] - rgb(c)[1]) + Math.abs(rgb(e)[2] - rgb(c)[2]) > 160)) elegidos.push(c);
    if (elegidos.length === 3) break;
  }
  if (!elegidos.length) return null;
  // Primario: el color (no blanco ni negro) que más aparece; si no hay, el más frecuente.
  const saturacion = (c) => { const [r, g, b] = rgb(c); return Math.max(r, g, b) - Math.min(r, g, b); };
  const p = elegidos.find((c) => saturacion(c) > 40) || elegidos[0];
  const resto = elegidos.filter((c) => c !== p);
  return { p, q: resto[0] || mezclar(p, '#FFFFFF', 0.6), a: resto[1] || '#FFFFFF' };
}
